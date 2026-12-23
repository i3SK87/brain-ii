import { sonar } from '../sonido'
import { Candado, Chincheta, Icono } from './Iconos'
import { nexoHecho, nexosEnFila } from '@shared/vista'
import { Fragment, useEffect, useRef, useState } from 'react'
import { createPortal, flushSync } from 'react-dom'
import { abrir, altoCon, cambiarFranja, cancelar, irseLados, recoger, sinMovimiento } from '../pliegue'
import type { Galaxia, Sintesis } from '@shared/tipos'
import { bloques, piezasDe, type Bloque, type Trozo } from '@shared/red'
import { Desarrollar, IconoCodigo } from './Desarrollar'
import { IconoPlegar, Tarjeta, fechaCorta } from './Tarjeta'
import { ordenPorFecha } from '@shared/galaxia'
import { Hexagono } from './Hexagono'
import { avanceDelOrden, hitosEnOrden, puntosDelOrden, type EstadoPunto } from '@shared/hitos'
import { ACEPTADA, puntosDe, sinPorDecidir } from '@shared/apartados'
import { idioma, locale, t, tn } from '@shared/i18n'

interface Props {
  sintesis: Sintesis
  galaxia: Galaxia
  usarClaude: boolean
  /** Abrir otra unión: de las que sale, con las que está conectada o de la que forma parte. */
  alVerUnion?: (id: string) => void
  /** El nodo que se lee en el carrusel brilla más en la galaxia; null al salir. */
  alEncender?: (id: string | null) => void
  /** La categoría o subcategoría que enseña el chip de sitios: su puntito brilla en el lienzo (16/12). */
  alEncenderSitio?: (id: string | null) => void
  /** Llevar la cámara a una de sus categorías (con sus nodos), o de vuelta al nexo con null, sin cerrar el panel (16/12). */
  alMirar?: (temaId: string | null, nodos: string[], ramaId?: string) => void
  /** Las subcategorías de una categoría, con sus nodos (16/12). */
  subcategoriasDe?: (temaId: string) => Array<{ id: string; nombre: string; nodos: string[] }>
  /** El nodo por el que empieza su carrusel (al llegar desde el buscador, 16/12). */
  empezarEn?: string | null
  /** Los nodos de la categoría misma: sueltos, ni en un nexo ni en una subcategoría (16/12). */
  nodosDeCategoria?: (temaId: string) => string[]
  /** La categoría en la que se está en la red, si se está en una: sus nexos van primero en la cuenta (18/12). */
  foco?: string | null
  alCerrar: () => void
  /** Al borrarlo: se despide en la red, y se resuelve cuando ya no se ve, para borrarlo entonces (20/12). */
  alBorrarse?: (id: string) => Promise<void>
  /** Las ideas de Claude para un nodo leído en «Sus nodos» (20/12, él): las mismas que en su tarjeta suelta. */
  /**
   * Leído dentro de su supernexo, en la tarjeta de al lado (20/12, él: «Dentro» como «Sus nodos»): uno cada vez,
   * con ‹ › entre los de dentro y el botón de plegar arriba; sin laterales propias ni «Unido a».
   */
  enSupernexo?: { posicion: number; total: number; alPasar: (paso: number) => void; alPlegar: () => void; despliega: boolean; sentido: number }
  ideasDe?: (id: string) => Pick<React.ComponentProps<typeof Tarjeta>['red'], 'ramas' | 'alPedirIdeas' | 'alOtras' | 'alAceptar' | 'alDescartar' | 'alCerrarRamas'>
}

/** Los primeros 140 caracteres del texto de un nexo, en llano: frases enteras, sin «…». */
function principio(texto: string): string {
  const llano = texto.replace(/\*\*[^*]+\*\*/g, ' ').replace(/^\s*[-*\d.]+\s+/gm, ' ').replace(/\s+/g, ' ').trim()
  if (llano.length <= 140) return llano
  // Sin «…» (20/12, él): hasta la última frase que quepa entera o, si ninguna cabe, por palabras con punto final.
  const frase = llano.slice(0, 141).search(/[.!?](?=\s[^.!?]*$)/)
  if (frase > 40) return llano.slice(0, frase + 1)
  const corte = llano.slice(0, 140).lastIndexOf(' ')
  return `${(corte > 0 ? llano.slice(0, corte) : llano.slice(0, 139)).replace(/[\s,;:·-]+$/, '')}.`
}

/** «Por decidir» se queda aparte, con sus botones; lo demás confluye en un solo apartado (20/12, él). */
const POR_DECIDIR = /^Por decidir\.?$/i
const ORDEN = /^Orden\.?$/i
/** Lo que no se enseña: «Fuera del plan» (20/12, él: «no lo necesito»); los nexos de antes aún lo traen. */
const FUERA = /^Fuera del plan\.?$/i

/** Una lista, en prosa (20/12, él: «todo en prosa, Orden incluido»): sus puntos seguidos, cada uno con su punto final. */
function enProsa(b: Bloque): Bloque {
  if (b.tipo === 'parrafo') return b
  const trozos = b.elementos.flatMap((el, k) => {
    const ultimo = el[el.length - 1]
    const cierra = ultimo && !/[.!?:…]\s*$/.test(ultimo.texto) ? [{ texto: '.', negrita: false }] : []
    return [...(k > 0 ? [{ texto: ' ', negrita: false }] : []), ...el, ...cierra]
  })
  return { tipo: 'parrafo', trozos }
}

/** La etiqueta en negrita con la que empieza un párrafo («Cómo encajan.»), si la tiene. */
function etiquetaDe(b: Bloque): string | null {
  if (b.tipo !== 'parrafo') return null
  const t = b.trozos[0]
  return t?.negrita && /\.\s*$/.test(t.texto.trim()) ? t.texto.trim() : null
}

/**
 * Todo el texto del nexo en un solo apartado, bien ordenado y en prosa (20/12, él): primero la entrada («Qué es»,
 * «Qué sale»), luego el «Orden» y después lo demás («Cómo encajan», «Qué se gana», «Decidido»…), sin sus etiquetas.
 * «Por decidir» va detrás, aparte. Solo al pintarlo: el texto guardado no cambia, y «Decidido» lo sigue llevando la app.
 */
function juntarApartados(todos: Bloque[], conHitos = false): Bloque[] {
  const entrada: Bloque[] = []
  const orden: Bloque[] = []
  const resto: Bloque[] = []
  const aparte: Bloque[] = []
  let donde: 'entrada' | 'orden' | 'resto' | 'aparte' | 'fuera' = 'entrada'
  for (const [k, b] of todos.entries()) {
    const etiqueta = etiquetaDe(b)
    if (etiqueta) {
      donde = FUERA.test(etiqueta) ? 'fuera' : POR_DECIDIR.test(etiqueta) ? 'aparte' : ORDEN.test(etiqueta) ? 'orden' : k === 0 ? 'entrada' : 'resto'
      if (donde === 'aparte') {
        aparte.push(b)
        continue
      }
      if (donde === 'fuera') continue
      // Sin su etiqueta: si solo era la etiqueta (la de una lista), no queda nada.
      const sin = b.tipo === 'parrafo' ? b.trozos.slice(1) : []
      if (sin[0]) sin[0] = { ...sin[0], texto: sin[0].texto.replace(/^\s+/, '') }
      if (sin.some((t) => t.texto.trim())) (donde === 'entrada' ? entrada : donde === 'orden' ? orden : resto).push({ tipo: 'parrafo', trozos: sin })
      continue
    }
    if (donde === 'fuera') continue
    if (donde === 'aparte') aparte.push(b)
    else if (donde === 'orden') orden.push(b)
    else (donde === 'entrada' ? entrada : resto).push(b)
  }
  // En desarrollo (21/12, él: «los hitos deberían salir y que se vayan marcando conforme se desarrolla»):
  // el «Orden» vuelve a ser lista, con su rótulo, y cada paso lleva su marca según los hitos de Claude Code.
  const listas = orden.filter((b) => b.tipo !== 'parrafo')
  if (conHitos && listas.length > 0) {
    const rotulo: Bloque = { tipo: 'parrafo', trozos: [{ texto: 'Orden.', negrita: true }] }
    const prosa = orden.filter((b) => b.tipo === 'parrafo')
    return [...[...entrada, ...prosa].map(enProsa), rotulo, ...listas, ...resto.map(enProsa), ...aparte]
  }
  // Si no, todo en prosa, el «Orden» incluido: sin listas ni casillas de hitos (20/12, él).
  const juntos = [...entrada, ...orden, ...resto].map(enProsa)
  // Sin nombre (20/12, él: «me vale con el texto en prosa»).
  return [...juntos, ...aparte]
}

/** Solo el día, «16 dic» (20/12): la hora sobra en la cabecera de un nexo. */
function diaCorto(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime()) || d.getTime() === 0) return ''
  const mes = d.toLocaleDateString(locale(), { month: 'short' }).replace('.', '')
  return t('{dia} {mes}{ano}', { dia: d.getDate(), mes, ano: d.getFullYear() === new Date().getFullYear() ? '' : ` ${d.getFullYear()}` })
}

function enFrase(nombre: string): string {
  // Con sus mayúsculas tal como se escribieron (16/12: «respeta las mayúsculas de los nombres»): solo la primera, en mayúscula.
  const t = nombre
  return t.charAt(0).toLocaleUpperCase('es-ES') + t.slice(1)
}

/**
 * El rótulo de un apartado («Por decidir.»), en el idioma de la app al pintarlo (21/12): en el texto guardado
 * se queda en español, que es su formato (los regex de arriba y `puntosDe` lo buscan así).
 */
function conRotulo(trozos: Trozo[]): Trozo[] {
  const etiqueta = etiquetaDe({ tipo: 'parrafo', trozos })
  if (!etiqueta) return trozos
  const rotulos: Record<string, string> = {
    orden: t('Orden'),
    'por decidir': t('Por decidir'),
    decidido: t('Decidido'),
    'cómo va': t('Cómo va'),
    'las piezas': t('Las piezas'),
    'qué es': t('Qué es'),
    'qué hace falta': t('Qué hace falta'),
    'qué sale': t('Qué sale'),
    'siguiente paso': t('Siguiente paso')
  }
  const r = rotulos[etiqueta.replace(/\.\s*$/, '').trim().toLocaleLowerCase('es-ES')]
  return r ? [{ ...trozos[0], texto: `${r}.` }, ...trozos.slice(1)] : trozos
}

function Linea({ trozos }: { trozos: Trozo[] }): React.JSX.Element {
  return (
    <>
      {trozos.map((t, i) => (t.negrita ? <b key={i}>{t.texto}</b> : <span key={i}>{t.texto}</span>))}
    </>
  )
}

/** Varias notas unidas en algo mayor: se lee, se edita, se rehace con Claude o se borra. */
/** El nombre de la categoría del nexo, junto a su cuenta: abre la lista de todos los nexos, agrupada (18/12). */
function ListaNexos({ fila, galaxia, actual, nombre, ultima, alElegir }: { fila: Array<{ id: string; tema: string | null }>; galaxia: Galaxia; actual: string; nombre: string; ultima: boolean; alElegir: (id: string) => void }): React.JSX.Element {
  const [abierta, setAbierta] = useState(false)
  const [sitio, setSitio] = useState<{ top: number; right: number } | null>(null)
  const boton = useRef<HTMLButtonElement>(null)
  const caja = useRef<HTMLDivElement>(null)
  useEffect(() => setAbierta(false), [actual])
  useEffect(() => {
    if (!abierta) return
    const r = boton.current?.getBoundingClientRect()
    if (r) setSitio({ top: r.bottom + 6, right: Math.max(12, window.innerWidth - r.right - 8) })
    const fuera = (e: MouseEvent): void => {
      const t = e.target as Node
      if (!caja.current?.contains(t) && !boton.current?.contains(t)) setAbierta(false)
    }
    // Esc cierra la lista, no el panel.
    const tecla = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopPropagation()
      setAbierta(false)
      boton.current?.focus()
    }
    document.addEventListener('mousedown', fuera)
    window.addEventListener('keydown', tecla, true)
    return () => {
      document.removeEventListener('mousedown', fuera)
      window.removeEventListener('keydown', tecla, true)
    }
  }, [abierta])
  useEffect(() => {
    if (abierta && sitio) caja.current?.querySelector('.actual')?.scrollIntoView({ block: 'nearest' })
  }, [abierta, sitio])
  const grupos: Array<{ tema: string | null; ids: string[] }> = []
  for (const x of fila) {
    const ultimo = grupos[grupos.length - 1]
    if (ultimo && ultimo.tema === x.tema) ultimo.ids.push(x.id)
    else grupos.push({ tema: x.tema, ids: [x.id] })
  }
  const titulos = new Map((galaxia.sintesis ?? []).map((s) => [s.id, s.titulo]))
  return (
    <>
      {/* El nombre de su categoría en la cabecera, como en la tarjeta del nodo (20/12): abre la lista de todos los nexos. */}
      <button ref={boton} type="button" className={ultima ? 'ruta-padre ultima' : 'ruta-padre'} aria-expanded={abierta} title={t('Todos los nexos, por categorías')} onClick={() => setAbierta((a) => !a)}>
        {nombre}
      </button>
      {abierta &&
        sitio &&
        createPortal(
          <div ref={caja} className="lista-nexos" role="menu" aria-label={t('Todos los nexos')} style={{ top: sitio.top, right: sitio.right, maxHeight: `calc(100vh - ${sitio.top + 24}px)` }}>
            {grupos.map((g) => {
              const tema = galaxia.temas.find((x) => x.id === g.tema)
              return (
                <div key={g.tema ?? ''} role="group" aria-label={tema ? enFrase(tema.nombre) : t('Sin categoría')}>
                  <div className="nombre-grupo">
                    <i style={{ background: tema?.color ?? 'var(--apagado)', color: tema?.color ?? 'var(--apagado)' }} />
                    {tema ? enFrase(tema.nombre) : t('Sin categoría')}
                    <span className="cuenta">{g.ids.length}</span>
                  </div>
                  {g.ids.map((id) => (
                    <button
                      key={id}
                      type="button"
                      role="menuitem"
                      className={id === actual ? 'actual' : undefined}
                      aria-current={id === actual ? 'true' : undefined}
                      onClick={() => {
                        setAbierta(false)
                        if (id !== actual) alElegir(id)
                      }}
                    >
                      {titulos.get(id) ?? ''}
                    </button>
                  ))}
                </div>
              )
            })}
          </div>,
          document.body
        )}
    </>
  )
}

/** La marca de un punto del «Orden» según sus hitos. */
const MARCA: Record<EstadoPunto, string> = { hecho: '✓', descartado: '–', parcial: '◐', pendiente: '' }
const nombrePunto = (e: EstadoPunto): string => ({ hecho: t('Hecho'), descartado: t('Descartado'), parcial: t('Hecho en parte'), pendiente: t('Por hacer') })[e]

/**
 * Al abrir un cuadro para escribir (responder un «Por decidir» o editar un punto del «Orden»): el foco en él y
 * el panel lo centra, para verlo entero (19/12, él: «a veces lo veo solamente por la mitad»). Fuera del
 * componente, para que React no lo vuelva a llamar en cada tecla.
 */
function centrarAlAbrir(el: HTMLTextAreaElement | null): void {
  if (!el) return
  el.focus({ preventScroll: true })
  el.scrollIntoView({ block: 'center', behavior: 'smooth' })
}

/**
 * De qué lado llega el próximo nexo al panel grande (20/12, él: «no escatimes con las animaciones»): +1 con ›, −1
 * con ‹ o al abrirlo desde «Dentro», que está a su izquierda. Lo pone quien pide el cambio y lo gasta el panel.
 */
let proximoSentido = 0

export function PanelSintesis({ sintesis, galaxia, usarClaude, alVerUnion, alEncender, empezarEn, foco = null, alCerrar, alBorrarse, ideasDe, enSupernexo }: Props): React.JSX.Element {
  const [editando, setEditando] = useState(false)
  const [titulo, setTitulo] = useState('')
  const [texto, setTexto] = useState('')
  const [rehaciendo, setRehaciendo] = useState(false)
  const [confirmar, setConfirmar] = useState(false)
  const [copiada, setCopiada] = useState(false)
  const [error, setError] = useState<string | null>(null)
  /** Replegado: solo la cabecera y el título (14/12, él: «poder replegar este menú, no solo cerrarlo»). */
  // Desde el 20/12 con su icono en la cabecera (él: «el propio panel grande»), y se recuerda para todos los nexos.
  const [plegada, setPlegadaYa] = useState(() => !enSupernexo && localStorage.getItem('nexo:panelPlegado') === '1')
  const setPlegadaYa2 = (si: boolean): void => {
    setPlegadaYa(si)
    localStorage.setItem('nexo:panelPlegado', si ? '1' : '0')
  }
  /**
   * Plegar y desplegar por pasos (20/12, él: «no escatimes»; «en el orden que tienen que ir, suaves, sin parpadeos»):
   * al plegar, se va la de al lado y luego el panel se recoge hasta su título; al desplegar, se abre hacia abajo, lo
   * de dentro llega escalonado y luego vuelve la de al lado. Con `pliegue.ts`.
   */
  const seccion = useRef<HTMLElement>(null)
  const [ladosEsperan, setLadosEsperan] = useState(false)
  const plegandose = useRef(false)
  const loDeDentro = (sec: HTMLElement): Element[] =>
    [...sec.children].filter((x) => !x.classList.contains('ruta-nodo') && !x.classList.contains('cabeza') && !x.classList.contains('titulo'))
  const setPlegada = async (si: boolean): Promise<void> => {
    const sec = seccion.current
    if (!sec || sinMovimiento()) return setPlegadaYa2(si)
    if (plegandose.current) return
    plegandose.current = true
    try {
      if (si) {
        const lados = [...(sec.parentElement?.querySelectorAll(':scope > .tarjeta.en-nexo, :scope > .tarjeta.lateral-nexo, :scope > .sintesis.en-supernexo') ?? [])]
        const fuera = await irseLados(lados)
        const hechas = await recoger(sec, altoCon(sec, 'plegada'), loDeDentro(sec), false)
        flushSync(() => setPlegadaYa2(true))
        cancelar([...hechas, ...fuera])
      } else {
        const alto = sec.getBoundingClientRect().height
        flushSync(() => {
          setLadosEsperan(true)
          setPlegadaYa2(false)
        })
        await abrir(sec, alto, loDeDentro(sec), false)
        setLadosEsperan(false)
      }
    } finally {
      plegandose.current = false
    }
  }
  /** El cuadro de «Desarrollar», abierto. */
  const [desarrollando, setDesarrollando] = useState(false)
  const [abriendo, setAbriendo] = useState(false)
  const campo = useRef<HTMLInputElement>(null)
  /**
   * El nodo desplegado en «Sus nodos» (20/12, él: las laterales como las de la tarjeta del nodo): sustituye al
   * carrusel; uno cada vez, y ninguno al abrir el nexo, salvo si se llega desde el buscador.
   */
  const [abierto, setAbierto] = useState<string | null>(null)
  /** Las laterales plegadas en su franja, como «Unido a» en el nodo: se recuerda para todos los nexos. */
  const [primeraPlegada, setPrimeraPlegada] = useState(() => localStorage.getItem('nexo:primeraPlegada') === '1')
  /** Plegada o desplegada a mano en este nexo: solo entonces se anima de lado (al abrir el nexo, no). */
  const [cambioPliegue, setCambioPliegue] = useState(false)
  /**
   * En un supernexo, el nexo de dentro que enseña su tarjeta de al lado (20/12), por su id: si cambia de sitio
   * (reanudado, pasa a esperar al final), la tarjeta lo sigue. `sentido`: hacia dónde se pasó, para su desliz.
   */
  const [hijaId, setHijaId] = useState<string | null>(null)
  const llegada = useRef({ id: sintesis.id, sentido: 0 })
  if (llegada.current.id !== sintesis.id) llegada.current = { id: sintesis.id, sentido: proximoSentido }
  useEffect(() => {
    proximoSentido = 0
  }, [sintesis.id])
  const sentidoPanel = enSupernexo ? enSupernexo.sentido : llegada.current.sentido
  const [sentido, setSentido] = useState(0)
  const plegarPrimera = (si: boolean): void => {
    localStorage.setItem('nexo:primeraPlegada', si ? '1' : '0')
    const lado = seccion.current?.parentElement?.querySelector(':scope > .tarjeta.lateral-nexo.de-nodos, :scope > .tarjeta.en-nexo:not(.propuestas), :scope > .sintesis.en-supernexo')
    void cambiarFranja(lado, () =>
      flushSync(() => {
        setCambioPliegue(true)
        setPrimeraPlegada(si)
      })
    )
  }
  /** El punto del «Orden» que se está editando, y su texto; el que pide confirmar para borrarse. */
  const [puntoEditado, setPuntoEditado] = useState<number | null>(null)
  /** Esc o Intro ya han cerrado el punto que se editaba: el `blur` de después no lo guarda otra vez (19/12). */
  const puntoSoltado = useRef(false)
  const [textoPunto, setTextoPunto] = useState('')
  const [puntoABorrar, setPuntoABorrar] = useState<number | null>(null)
  /** La pregunta de «Por decidir» que se está respondiendo, su respuesta, y la que pide confirmar para borrarse. */
  const [pregunta, setPregunta] = useState<number | null>(null)
  const [respuesta, setRespuesta] = useState('')
  const [preguntaABorrar, setPreguntaABorrar] = useState<number | null>(null)

  useEffect(() => {
    setEditando(false)
    setConfirmar(false)
    setError(null)
    setDesarrollando(false)
    setAbierto(empezarEn && sintesis.de.includes(empezarEn) ? empezarEn : null)
    setCambioPliegue(false)
    setHijaId(null)
    setSentido(0)
    setPuntoEditado(null)
    setPuntoABorrar(null)
    setPregunta(null)
    setPreguntaABorrar(null)
  }, [sintesis.id])

  useEffect(() => {
    if (preguntaABorrar === null) return
    const reloj = setTimeout(() => setPreguntaABorrar(null), 3000)
    return () => clearTimeout(reloj)
  }, [preguntaABorrar])

  useEffect(() => {
    if (puntoABorrar === null) return
    const reloj = setTimeout(() => setPuntoABorrar(null), 3000)
    return () => clearTimeout(reloj)
  }, [puntoABorrar])
  // Desde el buscador: abierto el nodo buscado.
  useEffect(() => {
    if (empezarEn && sintesis.de.includes(empezarEn)) setAbierto(empezarEn)
  }, [empezarEn]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!confirmar) return
    const reloj = setTimeout(() => setConfirmar(false), 3000)
    return () => clearTimeout(reloj)
  }, [confirmar])

  useEffect(() => {
    if (!copiada) return
    const reloj = setTimeout(() => setCopiada(false), 1500)
    return () => clearTimeout(reloj)
  }, [copiada])

  useEffect(() => {
    if (editando) campo.current?.focus()
  }, [editando])

  const hacer = async (fn: () => Promise<unknown>): Promise<void> => {
    try {
      setError(null)
      await fn()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  const rehacer = async (): Promise<void> => {
    setRehaciendo(true)
    await hacer(() => window.brain.red.rehacer(sintesis.id))
    setRehaciendo(false)
  }

  const guardar = (): Promise<void> =>
    hacer(async () => {
      await window.brain.red.cambiarSintesis(sintesis.id, titulo, texto)
      setEditando(false)
    })

  const borrar = async (): Promise<void> => {
    if (!confirmar) return setConfirmar(true)
    if (sintesis.bloqueada) return hacer(async () => {
      throw new Error(t('Este nexo está bloqueado: desbloquéalo para borrarlo.'))
    })
    if (alBorrarse) {
      // El panel se cierra ya, para ver cómo se despide en la red; se borra al acabar.
      const id = sintesis.id
      alCerrar()
      await alBorrarse(id)
      await window.brain.red.borrarSintesis(id)
      return
    }
    await hacer(async () => {
      await window.brain.red.borrarSintesis(sintesis.id)
      alCerrar()
    })
  }

  const copiar = (): Promise<void> =>
    hacer(async () => {
      await navigator.clipboard.writeText(`# ${sintesis.titulo}\n\n${sintesis.texto}\n`)
      setCopiada(true)
    })

  const abrirProyecto = async (): Promise<void> => {
    setAbriendo(true)
    await hacer(() => window.brain.red.abrirProyecto(sintesis.id))
    setAbriendo(false)
  }

  // Se puede desarrollar si Claude dice que es una app (y Claude está encendido: es quien la programa).
  const yaHecho = nexoHecho(sintesis, galaxia.ideas)
  // Cerrado (concluido o hecho), sin nada por decidir (18/12, él).
  const textoVisto = yaHecho || sintesis.proyecto?.terminado || sintesis.uniones ? sinPorDecidir(sintesis.texto) : sintesis.texto
  // Un todo no se desarrolla (19/12, él: «¿desarrollar qué?»): se desarrollan sus piezas.
  const desarrollable = usarClaude && !editando && !yaHecho && !sintesis.uniones && (sintesis.app || !!sintesis.proyecto)
  const hitos = avanceDelOrden(sintesis.texto, sintesis.proyecto?.hitos)
  // El «Orden», punto a punto (17/12): lo único que se edita a mano, salvo con el desarrollo concluido.
  const puntos = puntosDelOrden(sintesis.texto)
  const ordenEditable = !sintesis.proyecto?.terminado
  // Lo demás del nexo lo reescribe Claude a continuación: mientras, el texto se ve apagado.
  const guardarPuntos = async (lista: string[]): Promise<void> => {
    setPuntoEditado(null)
    setPuntoABorrar(null)
    setRehaciendo(true)
    await hacer(() => window.brain.red.fijarOrden(sintesis.id, lista))
    setRehaciendo(false)
  }
  const quitarPregunta = async (j: number): Promise<void> => {
    setPreguntaABorrar(null)
    // La última, con respuestas de antes, hace que Claude reescriba el nexo (19/12): mientras, sin botones.
    const ultima = preguntas.length === 1 && !!sintesis.porReescribir
    if (ultima) setRehaciendo(true)
    await hacer(() => window.brain.red.quitarPregunta(sintesis.id, preguntas[j]))
    if (ultima) setRehaciendo(false)
  }
  // «Por decidir», pregunta a pregunta (17/12): se responde sin crear nodos, o se quita.
  const preguntas = puntosDe(textoVisto, 'Por decidir')
  const responder = async (j: number, dada?: string): Promise<void> => {
    const r = (dada ?? respuesta).replace(/\s+/g, ' ').trim()
    if (!r) return setPregunta(null)
    // Solo la última hace que Claude reescriba el nexo (19/12); las demás se guardan al momento.
    const ultima = preguntas.length === 1
    if (ultima) setRehaciendo(true)
    await hacer(async () => {
      setPregunta(null)
      await window.brain.red.responder(sintesis.id, preguntas[j], r)
    })
    if (ultima) setRehaciendo(false)
  }
  const guardarPunto = (j: number): void => {
    const nuevo = textoPunto.replace(/\s+/g, ' ').trim()
    if (!nuevo || nuevo === puntos[j]) return setPuntoEditado(null)
    void guardarPuntos(puntos.map((p, k) => (k === j ? nuevo : p)))
  }
  const todosHechos = hitos.total > 0 && hitos.hechos === hitos.total && !sintesis.proyecto?.terminado
  const notas = sintesis.de.map((id) => galaxia.ideas.find((i) => i.id === id)).filter((i) => !!i)
  // «Sus nodos», del más antiguo al más nuevo, como iba el carrusel.
  const susNodos = notas.map((n) => n!).sort(ordenPorFecha)
  const conNodos = !sintesis.uniones && susNodos.length > 0
  // El que enseña su tarjeta (20/12, él: «Sus nodos» como la tarjeta del nodo): el elegido o, si no, el primero.
  const kNodo = conNodos ? Math.max(0, susNodos.findIndex((n) => n.id === abierto)) : -1
  const nodoVisto = kNodo >= 0 ? susNodos[kNodo] : null
  const pasarNodo = (paso: number): void => {
    if (!conNodos || susNodos.length < 2) return
    setAbierto(susNodos[(kNodo + paso + susNodos.length) % susNodos.length].id)
  }
  // ← y → pasan de nodo (antes que los atajos de la red), salvo escribiendo.
  const pasarRef = useRef(pasarNodo)
  // Leído dentro de un supernexo, pasan entre los nexos de dentro.
  pasarRef.current = enSupernexo ? enSupernexo.alPasar : pasarNodo
  const conTeclas = enSupernexo ? enSupernexo.total > 1 : conNodos
  useEffect(() => {
    if (!conTeclas || editando) return
    const tecla = (e: KeyboardEvent): void => {
      const el = e.target as HTMLElement | null
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) return
      if (e.ctrlKey || e.altKey || e.metaKey) return
      const paso = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
      if (!paso) return
      e.preventDefault()
      e.stopPropagation()
      pasarRef.current(paso)
    }
    window.addEventListener('keydown', tecla, true)
    return () => window.removeEventListener('keydown', tecla, true)
  }, [conTeclas, editando])
  // Una unión de uniones sale de uniones, no de notas sueltas.
  // Todas sus piezas: las absorbidas y sus hijos en espera (19/12, «Ciclo de vida del nexo»).
  const hijas = (sintesis.uniones ? piezasDe(sintesis) : []).map((id) => galaxia.sintesis?.find((s) => s.id === id)).filter((s) => !!s)
  const enEspera = new Set(sintesis.espera ?? [])
  // Los otros hexágonos conectados: los de sus líneas doradas (con el porqué) y la unión de uniones de la que forma parte.
  const conectadas = (galaxia.enlaces ?? [])
    .filter((e) => e.a === sintesis.id || e.b === sintesis.id)
    .map((e) => ({ union: galaxia.sintesis?.find((x) => x.id === (e.a === sintesis.id ? e.b : e.a)), motivo: e.motivo }))
    .filter((x) => !!x.union)
  const encima = (galaxia.sintesis ?? []).filter((x) => x.uniones?.includes(sintesis.id))
  // Hijo en espera (19/12): cuelga de su supernexo sin estar fusionado en él.
  const esperaDe = (galaxia.sintesis ?? []).filter((x) => x.espera?.includes(sintesis.id))

  // Pasar de un nexo a otro sin salir del menú (16/12: «estaría bien poder navegar entre nexos»): en fila por
  // categorías (18/12): la cuenta es la de su categoría y, al acabarla, las flechas siguen por la siguiente.
  // Su nombre abre la lista de todos, agrupada. Ir a otro es como pulsar su hexágono.
  const filaRed = nexosEnFila(galaxia, foco)
  // Dentro de un nexo mayor con sus nexos absorbidos (19/12, él: «¿por qué pone 6 de 6? Si solo hay dentro
  // 5»): las flechas van del nexo mayor a sus nexos, en el orden de su lista, y vuelven a él.
  const mayor = sintesis.uniones?.length && sintesis.plegada ? sintesis : galaxia.sintesis?.find((c) => c.uniones && c.plegada && c.uniones.includes(sintesis.id))
  const fila = mayor ? [mayor.id, ...mayor.uniones!].map((id) => filaRed.find((x) => x.id === id)).filter((x) => !!x) : filaRed
  const enNexos = fila.findIndex((x) => x.id === sintesis.id)
  const temaNexo = enNexos >= 0 ? fila[enNexos].tema : null
  const deSuTema = mayor ? fila.slice(1) : fila.filter((x) => x.tema === temaNexo)
  const catNexo = galaxia.temas.find((t) => t.id === temaNexo)
  const tituloNexo = (id: string): string => galaxia.sintesis?.find((x) => x.id === id)?.titulo ?? ''
  const vecino = (paso: number): string => fila[(enNexos + paso + fila.length) % fila.length].id
  const otroNexo = (paso: number): void => {
    if (fila.length < 2 || enNexos < 0) return
    proximoSentido = paso
    alVerUnion?.(vecino(paso))
  }

  // De dónde cuelga: el supernexo del que forma parte o, si es un hijo en espera, el que lo espera (20/12).
  const padre = encima[0] ?? esperaDe[0]
  const concluido = !!sintesis.proyecto?.terminado
  // Cerrado: con el desarrollo concluido o con todos sus nodos hechos. La ✓ de la cabecera, como la del nodo.
  const cerrado = concluido ? t('Desarrollo concluido') : yaHecho ? t('Todos sus nodos están hechos') : ''
  /** Leído en «Dentro» y concluido: sus iconos, apagados, como los del nodo de un nexo concluido (20/12, él). */
  const apagados = !!enSupernexo && !!cerrado
  const icono = (que: 'codigo' | 'hecho' | 'nexo'): React.JSX.Element =>
    que === 'codigo' ? (
      <IconoCodigo ancho={13} />
    ) : que === 'hecho' ? (
      <svg width="13" height="13" viewBox="0 0 11 11" aria-hidden="true">
        <path d="M2 5.7 4.3 8 9 3.2" stroke="currentColor" strokeWidth="1.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ) : (
      <Hexagono tam={9} />
    )
  // El estado, para animar su línea y la ✓ cuando cambia con el nexo abierto (20/12, él: «sorpréndeme»), no al abrirlo.
  const claveEstado = concluido ? 'concluido' : yaHecho ? 'hecho' : sintesis.proyecto ? 'desarrollo' : desarrollable ? 'desarrollable' : 'otro'
  const estadoVisto = useRef({ id: sintesis.id, clave: claveEstado })
  if (estadoVisto.current.id !== sintesis.id) estadoVisto.current = { id: sintesis.id, clave: claveEstado }
  const cambia = estadoVisto.current.clave !== claveEstado ? ' cambia' : ''
  const carpeta = sintesis.proyecto?.carpeta.split(/[\\/]/).filter(Boolean).pop() ?? ''
  const concluidosDentro = hijas.filter((h) => !!h!.proyecto?.terminado || nexoHecho(h!, galaxia.ideas)).length
  const lineaEstado: React.JSX.Element | null = editando ? null : !sintesis.auto && sintesis.desfasada ? (
    <div className="linea-nota desfasada">
      <Icono que="rehacer" tam={13} />
      <span>{t('Desfasado: sus nodos han cambiado')}</span>
      {usarClaude && (
        <button type="button" className="enlace" disabled={rehaciendo} onClick={() => void rehacer()}>
          {t('Rehacer')}
        </button>
      )}
    </div>
  ) : concluido ? (
    <div className={`linea-nota${cambia}`} key={claveEstado}>
      {icono('codigo')}
      {/* Sin fecha: ya va arriba, con su hora (20/12, él). */}
      <span>{t('Desarrollo concluido')}</span>
      {/* En «Dentro», sin la carpeta: no cabe (20/12, él). */}
      {!enSupernexo && (
        <span className="donde" title={sintesis.proyecto!.carpeta}>
          {carpeta}
        </span>
      )}
    </div>
  ) : yaHecho ? (
    <div className={`linea-nota${cambia}`} key={claveEstado}>
      {icono('hecho')}
      {/* Solo «Nexo concluido» (20/12, él: lo de sus nodos hechos «se da por hecho»). */}
      <span>{t('Nexo concluido')}</span>
    </div>
  ) : sintesis.proyecto && desarrollable ? (
    <div className={`linea-nota${cambia}`} key={claveEstado}>
      {icono('codigo')}
      <span>{t('En desarrollo · desde el {dia}', { dia: diaCorto(sintesis.proyecto.desde) })}</span>
    </div>
  ) : desarrollable ? (
    <div className={`linea-nota${cambia}`} key={claveEstado}>
      {icono('codigo')}
      <span>{t('Se puede desarrollar')}</span>
    </div>
  ) : sintesis.uniones ? (
    <div className={`linea-nota${cambia}`} key={claveEstado}>
      {icono('nexo')}
      <span>
        {tn(hijas.length, 'Supernexo · {hechos} de {n} nexo concluido', 'Supernexo · {hechos} de {n} nexos concluidos', { hechos: concluidosDentro })}
      </span>
    </div>
  ) : null
  // La acción de su estado, a la derecha del pie, como «Hecho» en el nodo (20/12). Un todo no tiene: se cierra con sus piezas.
  const accionEstado: React.JSX.Element | null = editando ? null : concluido ? (
    <button type="button" className="accion hecho activo" title={t('Reanudar el desarrollo, en {carpeta}', { carpeta: sintesis.proyecto!.carpeta })} onClick={() => void hacer(() => window.brain.red.terminarProyecto(sintesis.id, false))}>
      <Icono que="deshacer" tam={13} />
      {t('Reanudar')}
    </button>
  ) : yaHecho ? (
    sintesis.uniones ? null : (
      <button type="button" className="accion hecho activo" title={t('Sus nodos vuelven a estar pendientes')} onClick={() => void hacer(() => window.brain.red.darPorHecho(sintesis.id, false))}>
        <Icono que="deshacer" tam={13} />
        {t('Reanudar')}
      </button>
    )
  ) : sintesis.proyecto && desarrollable ? (
    <button
      type="button"
      className={todosHechos ? 'accion aceptar' : 'accion hecho'}
      title={todosHechos ? t('Están todos los hitos hechos: ¿lo das por concluido?') : t('Dar el desarrollo por concluido')}
      onClick={() => {
        sonar('nexo')
        void hacer(() => window.brain.red.terminarProyecto(sintesis.id, true))
      }}
    >
      <Icono que="copiado" tam={13} />
      {t('Concluir')}
    </button>
  ) : desarrollable ? (
    <button type="button" className="accion principal boton-desarrollar" title={t('Claude Code lo programa en una carpeta nueva')} onClick={() => setDesarrollando(true)}>
      <IconoCodigo ancho={13} />
      {t('Desarrollar')}
    </button>
  ) : sintesis.uniones ? null : (
    // Un nexo que no se programa (un plan, un viaje…) se cierra igual (18/12, él: «un botón y ya»).
    <button type="button" className="accion hecho" title={t('Sus nodos pasan a hechos y el nexo se pliega')} onClick={() => {
      sonar('nexo')
      void hacer(() => window.brain.red.darPorHecho(sintesis.id, true))
    }}>
      <Icono que="copiado" tam={13} />
      {t('Concluir')}
    </button>
  )

  // «Abrir el proyecto» y «Concluir sin desarrollar», del texto de la línea al pie, en medio, como «Editar» en el
  // nodo (20/12: pasaban desapercibidos y cortaban la línea).
  const accionMedio: React.JSX.Element | null = editando ? null : sintesis.proyecto && desarrollable && !concluido ? (
    <button type="button" className="accion" disabled={abriendo} title={t('Sigue donde lo dejaste, en {carpeta}', { carpeta: sintesis.proyecto.carpeta })} onClick={() => void abrirProyecto()}>
      <IconoCodigo ancho={13} />
      {abriendo ? t('Abriendo…') : t('Abrir')}
    </button>
  ) : desarrollable && !sintesis.proyecto ? (
    // Concluir sin programarlo (18/12, él): sus nodos pasan a hechos y el nexo se pliega.
    <button type="button" className="accion" title={t('Concluir sin desarrollar: sus nodos pasan a hechos')} onClick={() => {
      sonar('nexo')
      void hacer(() => window.brain.red.darPorHecho(sintesis.id, true))
    }}>
      <Icono que="copiado" tam={13} />
      {t('Concluir')}
    </button>
  ) : null

  const mayuscula = (t: string): string => t.charAt(0).toLocaleUpperCase('es-ES') + t.slice(1)
  // «Unido a», como la del nodo: primero de quién es (su supernexo, o el que lo espera), con el dorado de fondo;
  // luego los nexos de sus líneas doradas, con el porqué. Antes, «Forma parte de», «En espera de» y «Conectado con».
  const unidos = [
    ...encima.map((u) => ({ id: u.id, titulo: u.titulo, m: galaxia.resumenes?.[`s:${u.id}`] ?? tn(u.uniones?.length ?? 0, 'Su supernexo · {n} nexo', 'Su supernexo · {n} nexos'), suyo: true })),
    ...esperaDe.map((u) => ({ id: u.id, titulo: u.titulo, m: t('En espera: entra en él cuando esté desarrollado'), suyo: true })),
    ...conectadas.map((c) => ({ id: c.union!.id, titulo: c.union!.titulo, m: c.motivo ? mayuscula(c.motivo.trim()) : galaxia.resumenes?.[`s:${c.union!.id}`], suyo: false }))
  ]
  const hayPrimera = !editando && (conNodos || (!!sintesis.uniones && hijas.length > 0))
  const hayUnidos = !editando && unidos.length > 0
  const plegarBoton = (nombre: string, plegadaYa: boolean, alPlegar: (si: boolean) => void): React.JSX.Element => (
    <button type="button" className="flecha plegar" aria-label={plegadaYa ? t('Desplegar «{nombre}»', { nombre }) : t('Plegar «{nombre}»', { nombre })} aria-expanded={!plegadaYa} title={plegadaYa ? t('Desplegar «{nombre}»', { nombre }) : t('Plegar «{nombre}»', { nombre })} onClick={() => alPlegar(!plegadaYa)}>
      <IconoPlegar plegada={plegadaYa} />
    </button>
  )
  const listaUnidos = !hayUnidos ? null : (
    <div className="lista-unidos">
      {unidos.map((u) => (
        <div className={u.suyo ? 'hilo su-nexo' : 'hilo'} key={u.id}>
          <span className="hex">
            <Hexagono tam={8} />
          </span>
          <button type="button" className="ir" title={t('Ir a ese nexo')} onClick={() => alVerUnion?.(u.id)}>
            <span className="t">{u.titulo}</span>
            {u.m && <span className="m">{u.m}</span>}
          </button>
        </div>
      ))}
    </div>
  )
  // Sus nexos, uno cada vez en la tarjeta del nexo, con ‹ › (20/12, él: «Dentro» como «Sus nodos»); plegada, una
  // franja con un hexágono por nexo, hueco si espera fuera.
  const kVista = hijas.length ? Math.max(0, hijas.findIndex((h) => h!.id === hijaId)) : -1
  const hijaVista = sintesis.uniones && kVista >= 0 ? hijas[kVista]! : null
  // El que se enseña se queda apuntado, también el primero al abrir: si no, al reanudarlo (pasa a esperar, al final)
  // la tarjeta saltaba al que quedaba primero.
  useEffect(() => {
    if (hijaVista && hijaId !== hijaVista.id) setHijaId(hijaVista.id)
  }, [hijaVista?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const pasarHija = (paso: number): void => {
    if (hijas.length < 2) return
    setCambioPliegue(false)
    setSentido(paso)
    setHijaId(hijas[(kVista + paso + hijas.length) % hijas.length]!.id)
  }
  // Con el panel grande plegado, la de al lado se cierra, y vuelve como estaba al desplegarlo (20/12, él).
  const lateral = !hayPrimera || enSupernexo || plegada ? null : hijaVista && primeraPlegada ? (
    <div className={`tarjeta unidos anima lateral lateral-nexo de-nodos de-nexos plegada${cambioPliegue ? ' pliega' : ''}`} role="region" aria-label={t('Dentro')}>
      <div className="unidos-cabeza">
        <h4>{t('Dentro · {n}', { n: hijas.length })}</h4>
        {plegarBoton(t('Dentro'), true, plegarPrimera)}
      </div>
      <div className="puntos-plegada" aria-hidden="true">
        {hijas.map((h) =>
          enEspera.has(h!.id) ? (
            <svg key={h!.id} className="hexagono" width="8" height="8" viewBox="-6 -6 12 12">
              <polygon points="0,-5.6 4.85,-2.8 4.85,2.8 0,5.6 -4.85,2.8 -4.85,-2.8" fill="none" stroke="#f0c674" strokeWidth="1.4" />
            </svg>
          ) : (
            <Hexagono key={h!.id} tam={8} />
          )
        )}
      </div>
    </div>
  ) : hijaVista ? (
    <PanelSintesis
      key={hijaVista.id}
      sintesis={hijaVista}
      galaxia={galaxia}
      usarClaude={usarClaude}
      alVerUnion={alVerUnion}
      foco={foco}
      alCerrar={() => undefined}
      ideasDe={ideasDe}
      enSupernexo={{ posicion: kVista, total: hijas.length, alPasar: pasarHija, alPlegar: () => plegarPrimera(true), despliega: cambioPliegue, sentido }}
    />
  ) : nodoVisto && primeraPlegada ? (
    // Plegada en su franja (20/12, él: «sigo necesitando el icono de desplegar»): un punto por nodo, con su color.
    <div className={`tarjeta unidos anima lateral lateral-nexo de-nodos plegada${cambioPliegue ? ' pliega' : ''}`} role="region" aria-label={t('Sus nodos')}>
      <div className="unidos-cabeza">
        <h4>{t('Sus nodos · {n}', { n: susNodos.length })}</h4>
        {plegarBoton(t('Sus nodos'), true, plegarPrimera)}
      </div>
      <div className="puntos-plegada" aria-hidden="true">
        {susNodos.map((n) => {
          const color = galaxia.temas.find((t) => t.id === n.temas[0])?.color ?? '#5d5d66'
          return <i key={n.id} style={{ background: color, color }} />
        })}
      </div>
    </div>
  ) : nodoVisto ? (
    // Sus nodos, uno cada vez en la tarjeta del nodo, con ‹ › (20/12, él: «como los nodos, con sus opciones
    // pertinentes»): sin chincheta ni pedir ideas, que dentro del hexágono no pintan nada.
    <Tarjeta
      enNexo
      alPlegar={() => plegarPrimera(true)}
      despliega={cambioPliegue}
      idea={nodoVisto}
      titulo={galaxia.titulos?.[nodoVisto.id]}
      temas={galaxia.temas}
      hayIdeas
      posicion={kNodo}
      total={susNodos.length}
      alPasar={pasarNodo}
      alBorrar={async (id) => {
        if (galaxia.ideas.find((i) => i.id === id)?.bloqueada) throw new Error(t('Este nodo está bloqueado: desbloquéalo para borrarlo.'))
        sonar('borrar')
        if (susNodos.length > 1) pasarNodo(1)
        await window.brain.ideas.borrar(id)
      }}
      parecida={null}
      alVer={() => undefined}
      red={{
        hilos: [],
        // Concluido como en su cabecera (20/12): desarrollo terminado o todos sus nodos hechos.
        nexo: { id: sintesis.id, titulo: sintesis.titulo, concluido: !!cerrado },
        usarClaude,
        ...(ideasDe?.(nodoVisto.id) ?? {
          ramas: null,
          alPedirIdeas: () => undefined,
          alOtras: () => undefined,
          alAceptar: async () => undefined,
          alDescartar: () => undefined,
          alCerrarRamas: () => undefined
        })
      }}
    />
  ) : null

  return (
    <>
    {!ladosEsperan && lateral}
    <section
      key={sintesis.id}
      ref={seccion}
      className={`sintesis${plegada ? ' plegada' : ''}${enSupernexo ? ` en-supernexo${enSupernexo.despliega ? ' despliega' : ''}` : ''}${sentidoPanel > 0 ? ' pasa-der' : sentidoPanel < 0 ? ' pasa-izq' : ''}`}
      aria-label={t('Nexo: {titulo}', { titulo: sintesis.titulo })}
    >
      {/* Como la tarjeta del nodo (20/12, él: «basándonos en las nuevas»): arriba, de dónde es, con la ✓ si está
          cerrado; debajo, cuántos tiene y desde cuándo, las flechas entre nexos y sus iconos. Sin × ni encoger el panel:
          Esc lo cierra, como a la tarjeta. */}
      <div className="ruta-nodo">
        <div className="cabeza-grupo">
          <i style={{ background: catNexo?.color ?? 'var(--apagado)', color: catNexo?.color ?? 'var(--apagado)' }} />
          <ListaNexos fila={filaRed} galaxia={galaxia} actual={sintesis.id} nombre={catNexo ? enFrase(catNexo.nombre) : t('Sin categoría')} ultima={!padre} alElegir={(id) => alVerUnion?.(id)} />
          {padre && (
            <>
              <span className="ruta-sep" aria-hidden="true">
                ›
              </span>
              <button type="button" className="ruta-padre ultima dorado" title={esperaDe.length && !encima.length ? t('{nexo}: espera fuera y entra en él cuando esté concluido', { nexo: padre.titulo }) : t('Ir a {nombre}', { nombre: padre.titulo })} onClick={() => alVerUnion?.(padre.id)}>
                {/* Esperando fuera de su supernexo (20/12): el hexágono hueco, como en la red y en la franja de «Dentro». */}
                {esperaDe.length > 0 && !encima.length && (
                  <svg className="en-espera" width="9" height="9" viewBox="-6 -6 12 12" aria-label={t('En espera')}>
                    <polygon points="0,-5.6 4.85,-2.8 4.85,2.8 0,5.6 -4.85,2.8 -4.85,-2.8" fill="none" stroke="currentColor" strokeWidth="1.4" />
                  </svg>
                )}
                {padre.titulo}
              </button>
            </>
          )}
          {cerrado && (
            <span className={`hecha dorada${cambia}`} title={cerrado} aria-label={cerrado}>
              <svg width="13" height="13" viewBox="0 0 11 11" aria-hidden="true">
                <path d="M2 5.7 4.3 8 9 3.2" stroke="currentColor" strokeWidth="1.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
          )}
          {/* Plegar el panel grande en su cabecera y su título (20/12, él); el de «Dentro» pliega su franja. */}
          {!enSupernexo && (
            <button type="button" className="flecha plegar panel" aria-label={plegada ? t('Desplegar el nexo') : t('Plegar el nexo')} aria-expanded={!plegada} title={plegada ? t('Desplegar') : t('Plegar')} onClick={() => void setPlegada(!plegada)}>
              <IconoPlegar plegada={plegada} />
            </button>
          )}
          {enSupernexo && (
            <button type="button" className="flecha plegar" aria-label={t('Plegar «Dentro»')} aria-expanded={true} title={t('Plegar «Dentro»')} onClick={enSupernexo.alPlegar}>
              <IconoPlegar plegada={false} />
            </button>
          )}
        </div>
      </div>
      <div className="cabeza">
        <span className="fecha">
          {/* Sin cuántos nodos tiene (20/12, él: «o no cabrán todos los iconos»): ya se cuentan en ‹ › al leerlos. */}
          {sintesis.uniones && (
            <>
              {tn(hijas.length, '{n} nexo', '{n} nexos')}
              {enEspera.size > 0 && t(', {n} en espera', { n: enEspera.size })}
              {fechaCorta(sintesis.fecha) && ' · '}
            </>
          )}
          {/* Fecha y hora, como en la tarjeta del nodo (20/12, él). */}
          {fechaCorta(sintesis.fecha)}
        </span>
        {enSupernexo ? (
          <div className="pasar" role="group" aria-label={t('Dentro')}>
            <button type="button" className="flecha" disabled={enSupernexo.total < 2} aria-label={t('Anterior de dentro')} title={t('Anterior')} onClick={() => enSupernexo.alPasar(-1)}>
              ‹
            </button>
            <span>
              {enSupernexo.posicion + 1} / {enSupernexo.total}
            </span>
            <button type="button" className="flecha" disabled={enSupernexo.total < 2} aria-label={t('Siguiente de dentro')} title={t('Siguiente')} onClick={() => enSupernexo.alPasar(1)}>
              ›
            </button>
          </div>
        ) : enNexos >= 0 && mayor?.id !== sintesis.id && (
          // En el supernexo mismo, sin «‹ 7 dentro ›» (20/12, él): sus nexos se pasan en su tarjeta de «Dentro».
          <div className="pasar" role="group" aria-label={t('Nexos')}>
            <button type="button" className="flecha" disabled={fila.length < 2} aria-label={t('Nexo anterior')} title={fila.length > 1 ? t('Anterior: {titulo}', { titulo: tituloNexo(vecino(-1)) }) : t('Anterior')} onClick={() => otroNexo(-1)}>
              ‹
            </button>
            <span>
              {mayor?.id === sintesis.id
                ? t('{n} dentro', { n: deSuTema.length })
                : `${deSuTema.findIndex((x) => x.id === sintesis.id) + 1} / ${deSuTema.length}`}
            </span>
            <button type="button" className="flecha" disabled={fila.length < 2} aria-label={t('Nexo siguiente')} title={fila.length > 1 ? t('Siguiente: {titulo}', { titulo: tituloNexo(vecino(1)) }) : t('Siguiente')} onClick={() => otroNexo(1)}>
              ›
            </button>
          </div>
        )}
        {!editando && (
          <div className="pasar copiar">
            {/* En «Dentro», con el nexo concluido, como la tarjeta del nodo (20/12, él): pedir ideas, chincheta y candado apagados. */}
            {/* Reescribir es cosa de Claude: en su naranja; apagado con el nexo concluido, que ya no se rehace (20/12). */}
            {usarClaude && (
              <button type="button" className={rehaciendo ? 'flecha rehacer girando' : cerrado ? 'flecha rehacer apagada' : 'flecha rehacer'} disabled={rehaciendo || !!cerrado} aria-label={rehaciendo ? t('Reescribiendo…') : t('Reescribir con Claude')} title={rehaciendo ? t('Reescribiendo…') : cerrado ? t('El nexo está concluido') : t('Reescribir con Claude')} onClick={() => void rehacer()}>
                {/* Su propio icono (20/12, él: «otro»): el otro es pedir ideas en el nodo; esto reescribe el nexo. */}
                <Icono que="rehacer" tam={13} />
              </button>
            )}
            {/* Fijarlo y bloquearlo, como a un nodo (20/12, él). */}
            <button
              type="button"
              className={sintesis.fijada ? 'flecha fijada' : 'flecha'}
              aria-pressed={!!sintesis.fijada}
              disabled={apagados}
              aria-label={sintesis.fijada ? t('Soltar el nexo') : t('Fijar el nexo')}
              title={apagados ? t('El nexo está concluido') : sintesis.fijada ? t('Soltar') : t('Fijar')}
              onClick={() => void hacer(() => window.brain.red.fijarNexo(sintesis.id, !sintesis.fijada))}
            >
              <Chincheta llena={!!sintesis.fijada} />
            </button>
            <button
              type="button"
              className={sintesis.bloqueada ? 'flecha bloqueada' : 'flecha'}
              aria-pressed={!!sintesis.bloqueada}
              disabled={apagados}
              aria-label={sintesis.bloqueada ? t('Desbloquear el nexo') : t('Bloquear el nexo: no se borra mientras lo esté')}
              title={apagados ? t('El nexo está concluido') : sintesis.bloqueada ? t('Desbloquear') : t('Bloquear')}
              onClick={() => void hacer(() => window.brain.red.bloquearNexo(sintesis.id, !sintesis.bloqueada))}
            >
              <Candado cerrado={!!sintesis.bloqueada} />
            </button>
            {/* Sin absorber ni soltar (20/12, él): los nexos absorben siempre, con su aviso. */}
            <button type="button" className="flecha" title={copiada ? t('Copiado') : t('Copiar')} aria-label={copiada ? t('Copiado') : t('Copiar el nexo')} onClick={() => void copiar()}>
              <Icono que={copiada ? 'copiado' : 'copiar'} tam={13} />
            </button>
            {/* Abrirlo en el panel grande, con la tarjeta de sus nodos al lado (20/12, él: con los iconos, no en la cabecera). */}
            {enSupernexo && (
              <button type="button" className="flecha" aria-label={t('Abrir «{titulo}» en grande', { titulo: sintesis.titulo })} title={t('Abrir en grande')} onClick={() => {
                proximoSentido = -1
                alVerUnion?.(sintesis.id)
              }}>
                <Icono que="expandir" tam={13} />
              </button>
            )}
          </div>
        )}
      </div>
      {editando ? (
        <>
          <label className="sr" htmlFor="titulo-sintesis">
            {t('Título')}
          </label>
          <input id="titulo-sintesis" ref={campo} className="titulo-editar" value={titulo} maxLength={60} onChange={(e) => setTitulo(e.target.value)} />
          <label className="sr" htmlFor="texto-sintesis">
            {t('Texto')}
          </label>
          <textarea
            id="texto-sintesis"
            className="texto-editar"
            spellCheck
            lang={idioma()}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault()
                e.stopPropagation()
                setEditando(false)
              } else if (e.key === 'Enter' && e.ctrlKey) {
                e.preventDefault()
                void guardar()
              }
            }}
          />
        </>
      ) : (
        <>
          <h2 className="titulo" onClick={plegada ? () => void setPlegada(false) : undefined}>
            {sintesis.titulo}
          </h2>
          {/* Su estado en una línea, como la del aviso en la tarjeta del nodo (20/12): lo que era la etiqueta de
              arriba y las líneas pequeñas de debajo del botón grande. */}
          {lineaEstado}
          {/* Mientras Claude reescribe, una señal clara de qué pasa (18/12, él: «no sé qué está cargando»). */}
          {rehaciendo && (
            <div className="reescribiendo" role="status">
              <svg className="gira" width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
                <circle cx="7" cy="7" r="5.5" stroke="currentColor" strokeOpacity=".25" strokeWidth="1.6" fill="none" />
                <path d="M7 1.5a5.5 5.5 0 0 1 5.5 5.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" fill="none" />
              </svg>
              {t('Claude está reescribiendo el nexo con tu cambio…')}
            </div>
          )}
          {enSupernexo ? (
            // En «Dentro», como un nodo (20/12, él: «en 140 caracteres»): el resumen de 140 de Claude o, mientras
            // no lo hay, el principio del texto.
            <div className="cuerpo">
              <p className="corto">{galaxia.resumenes?.[`l:${sintesis.id}`] ?? principio(textoVisto)}</p>
            </div>
          ) : (
          <div className={rehaciendo ? 'cuerpo rehaciendo' : 'cuerpo'}>
            {juntarApartados(bloques(textoVisto), !!sintesis.proyecto).map((b, i, todos) => {
              if (b.tipo === 'parrafo')
                return (
                  <p key={i}>
                    <Linea trozos={conRotulo(b.trozos)} />
                  </p>
                )
              // La lista del «Orden», con sus hitos marcados (17/12): lo que Claude Code ya ha hecho, en cada punto.
              const antes = todos[i - 1]
              const etiqueta = antes?.tipo === 'parrafo' ? antes.trozos.map((t) => t.texto).join('').trim() : ''
              const esOrden = /^Orden\.?$/i.test(etiqueta)
              if (/^Por decidir\.?$/i.test(etiqueta)) {
                const editable = ordenEditable && preguntas.length === b.elementos.length
                return (
                  <Fragment key={i}>
                  {/* Una sola reescritura (19/12): se dice, para que una respuesta sin reescribir no parezca perdida. */}
                  {editable && !rehaciendo && (b.elementos.length > 1 || !!sintesis.porReescribir) && (
                    <p className="pista pista-decidir">
                      {b.elementos.length > 1 ? t('Cuando respondas o quites la última, Claude reescribe el nexo con todo.') : t('Es la última: al responderla, Claude reescribe el nexo con todo.')}
                    </p>
                  )}
                  <ul className="por-decidir">
                    {b.elementos.map((el, j) => (
                      <li key={j}>
                        <span className="texto-punto">
                          <Linea trozos={el} />
                        </span>
                        {/* Botones de verdad, siempre a la vista (17/12): el «No» aparte a la izquierda, el «Sí» a la derecha. */}
                        {editable && pregunta !== j && !rehaciendo && (
                          <span className="botones-decision">
                            <button
                              type="button"
                              className={preguntaABorrar === j ? 'accion mini peligro aparte confirmar' : 'accion mini peligro aparte'}
                              title={preguntaABorrar === j ? t('Pulsa otra vez para quitarla') : t('No: quitarla, y Claude no la vuelve a proponer')}
                              onClick={() => (preguntaABorrar === j ? void quitarPregunta(j) : setPreguntaABorrar(j))}
                            >
                              <Icono que="cerrar" tam={12} />
                              {preguntaABorrar === j ? t('¿Seguro?') : t('No')}
                            </button>
                            <button
                              type="button"
                              className="accion mini"
                              title={t('Cambiarla: escribe tú cómo lo quieres')}
                              onClick={() => {
                                setPreguntaABorrar(null)
                                setRespuesta('')
                                setPregunta(j)
                              }}
                            >
                              <Icono que="editar" tam={12} />
                              {t('Cambiar')}
                            </button>
                            <button
                              type="button"
                              className="accion mini principal"
                              title={t('Sí: que se haga así')}
                              onClick={() => {
                                setPreguntaABorrar(null)
                                void responder(j, ACEPTADA)
                              }}
                            >
                              <Icono que="copiado" tam={12} />
                              {t('Sí')}
                            </button>
                          </span>
                        )}
                        {pregunta === j && (
                          <textarea
                            ref={centrarAlAbrir}
                            className="punto-editar"
                            aria-label={t('Tu respuesta')}
                            placeholder={t('Lo que decides tú (Intro para guardar)')}
                            spellCheck
                            lang={idioma()}
                            rows={4}
                            value={respuesta}
                            onChange={(e) => setRespuesta(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Escape') {
                                e.preventDefault()
                                e.stopPropagation()
                                setPregunta(null)
                              } else if (e.key === 'Enter' && !e.shiftKey) {
                                e.preventDefault()
                                void responder(j)
                              }
                            }}
                          />
                        )}
                        {pregunta === j && (
                          <span className="botones-decision">
                            <button type="button" className="accion mini" onClick={() => setPregunta(null)}>
                              {t('Cancelar')}
                            </button>
                            <button type="button" className="accion mini principal" disabled={!respuesta.trim()} onClick={() => void responder(j)}>
                              <Icono que="copiado" tam={12} />
                              {t('Guardar')}
                            </button>
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                  </Fragment>
                )
              }
              if (!esOrden)
                return (
                  <ul key={i}>
                    {b.elementos.map((el, j) => (
                      <li key={j}>
                        <Linea trozos={el} />
                      </li>
                    ))}
                  </ul>
                )
              const marcas = sintesis.proyecto ? hitosEnOrden(puntos, sintesis.proyecto.hitos) : []
              const editable = ordenEditable && puntos.length === b.elementos.length
              return (
                <Fragment key={i}>
                <ul className="orden">
                  {b.elementos.map((el, j) => {
                    const m = marcas[j]
                    return (
                      <li key={j} className={m ? `punto-${m.estado}` : undefined} title={m ? m.hitos.map((h) => `${MARCA[h.estado]} ${h.texto}${h.fecha ? ` (${fechaCorta(h.fecha)})` : ''}`).join('\n') : undefined}>
                        <span className={`marca-hito ${m ? m.estado : sintesis.proyecto ? 'pendiente' : 'sin'}`} aria-label={m ? nombrePunto(m.estado) : undefined}>
                          {m ? MARCA[m.estado] : sintesis.proyecto ? '' : '•'}
                        </span>
                        {puntoEditado === j ? (
                          <textarea
                            ref={centrarAlAbrir}
                            className="punto-editar"
                            aria-label={t('Este punto del orden')}
                            spellCheck
                            lang={idioma()}
                            rows={4}
                            value={textoPunto}
                            onChange={(e) => setTextoPunto(e.target.value)}
                            onBlur={() => {
                              if (!puntoSoltado.current) guardarPunto(j)
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Escape') {
                                e.preventDefault()
                                e.stopPropagation()
                                puntoSoltado.current = true
                                setPuntoEditado(null)
                              } else if (e.key === 'Enter' && !e.shiftKey) {
                                e.preventDefault()
                                puntoSoltado.current = true
                                guardarPunto(j)
                              }
                            }}
                          />
                        ) : (
                          <span className="texto-punto">
                            <Linea trozos={el} />
                          </span>
                        )}
                        {editable && puntoEditado !== j && !rehaciendo && (
                          <span className="acciones-punto">
                            <button
                              type="button"
                              className="enlace icono"
                              title={t('Editar este punto')}
                              aria-label={t('Editar este punto')}
                              onClick={() => {
                                setPuntoABorrar(null)
                                setTextoPunto(puntos[j])
                                puntoSoltado.current = false
                                setPuntoEditado(j)
                              }}
                            >
                              <Icono que="editar" />
                            </button>
                            <button
                              type="button"
                              className={puntoABorrar === j ? 'enlace icono peligro' : 'enlace icono'}
                              title={puntoABorrar === j ? t('Pulsa otra vez para borrarlo') : t('Borrar este punto')}
                              aria-label={puntoABorrar === j ? t('¿Seguro? Pulsa otra vez para borrarlo') : t('Borrar este punto')}
                              onClick={() => (puntoABorrar === j ? void guardarPuntos(puntos.filter((_, k) => k !== j)) : setPuntoABorrar(j))}
                            >
                              <Icono que="borrar" />
                            </button>
                          </span>
                        )}
                      </li>
                    )
                  })}
                </ul>
                </Fragment>
              )
            })}
            {/* Sin «Ya hecho» (20/12, él: «quitarlo del todo»): los hitos no se enseñan en el panel. */}
          </div>
          )}
        </>
      )}
      {/* «Unido a» dentro del panel del nexo, en el hueco de debajo del texto (20/12, él). */}
      {hayUnidos && !enSupernexo && (
        <div className="unidos-dentro" role="region" aria-label={t('Unido a')}>
          <h4>{t('Unido a')}</h4>
          {listaUnidos}
        </div>
      )}
      {error && <span className="error">{error}</span>}
      <div className="pie">
        {editando ? (
          <>
            <button type="button" className="accion" onClick={() => setEditando(false)}>
              {t('Cancelar')}
            </button>
            <button type="button" className="accion principal" onClick={() => void guardar()}>
              <Icono que="copiado" tam={13} />
              {t('Guardar')}
            </button>
          </>
        ) : (
          <>
            <button type="button" className={confirmar ? 'accion peligro confirmar' : 'accion peligro'} disabled={!!sintesis.bloqueada} title={sintesis.bloqueada ? t('Bloqueado: desbloquéalo para poder borrarlo') : confirmar ? t('Pulsa otra vez para borrarlo') : t('Borrar el nexo')} onClick={() => void borrar()}>
              <Icono que="borrar" tam={13} />
              {confirmar ? t('¿Seguro?') : t('Borrar')}
            </button>
            {accionMedio}
            {accionEstado}
          </>
        )}
      </div>
      {desarrollando && createPortal(<Desarrollar sintesis={sintesis} alCerrar={() => setDesarrollando(false)} />, document.body)}
    </section>
    </>
  )
}
