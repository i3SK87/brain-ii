import { sonar } from '../sonido'
import { Icono } from './Iconos'
import { nexoHecho, nexosEnFila } from '@shared/vista'
import { Fragment, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { Galaxia, Sintesis } from '@shared/tipos'
import { bloques, piezasDe, type Trozo } from '@shared/red'
import { Desarrollar, IconoCodigo } from './Desarrollar'
import { TextoConEnlaces, fechaCorta } from './Tarjeta'
import { ordenPorFecha } from '@shared/galaxia'
import { Hexagono } from './Hexagono'
import { Subcategorias } from './Subcategorias'
import { avanceDelOrden, hitosEnOrden, hitosSueltos, puntosDelOrden, type EstadoPunto, type Hito } from '@shared/hitos'
import { ACEPTADA, puntosDe, sinPorDecidir } from '@shared/apartados'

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
}

function enFrase(nombre: string): string {
  // Con sus mayúsculas tal como se escribieron (16/12: «respeta las mayúsculas de los nombres»): solo la primera, en mayúscula.
  const t = nombre
  return t.charAt(0).toLocaleUpperCase('es-ES') + t.slice(1)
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
function ListaNexos({ fila, galaxia, actual, nombre, color, alElegir }: { fila: Array<{ id: string; tema: string | null }>; galaxia: Galaxia; actual: string; nombre: string; color?: string; alElegir: (id: string) => void }): React.JSX.Element {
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
      <button ref={boton} type="button" className="cat-nexos" aria-expanded={abierta} title="Todos los nexos, por categorías" onClick={() => setAbierta((a) => !a)}>
        <i style={{ background: color ?? 'var(--apagado)', color: color ?? 'var(--apagado)' }} />
        <span className="corta">{nombre}</span>
      </button>
      {abierta &&
        sitio &&
        createPortal(
          <div ref={caja} className="lista-nexos" role="menu" aria-label="Todos los nexos" style={{ top: sitio.top, right: sitio.right, maxHeight: `calc(100vh - ${sitio.top + 24}px)` }}>
            {grupos.map((g) => {
              const t = galaxia.temas.find((x) => x.id === g.tema)
              return (
                <div key={g.tema ?? ''} role="group" aria-label={t ? enFrase(t.nombre) : 'Sin categoría'}>
                  <div className="nombre-grupo">
                    <i style={{ background: t?.color ?? 'var(--apagado)', color: t?.color ?? 'var(--apagado)' }} />
                    {t ? enFrase(t.nombre) : 'Sin categoría'}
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
const NOMBRE_PUNTO: Record<EstadoPunto, string> = { hecho: 'Hecho', descartado: 'Descartado', parcial: 'Hecho en parte', pendiente: 'Por hacer' }

/**
 * Los hitos del desarrollo que el «Orden» ya no nombra (19/12, él: «me ponen que están hechos, pero en el menú
 * del nexo no veo ningún hito que tenga que ver»): al reescribir Claude el plan mirando a lo que falta, lo
 * hecho no casaba con ningún punto y no salía. Aquí siempre se ve: lo hecho con su fecha, y lo que quedaba.
 */
function HitosSueltos({ hitos }: { hitos: Hito[] }): React.JSX.Element | null {
  if (hitos.length === 0) return null
  const lista = (hs: Hito[]): React.JSX.Element => (
    <ul className="orden sueltos">
      {hs.map((h) => (
        <li key={h.texto} className={`punto-${h.estado}`}>
          <span className={`marca-hito ${h.estado}`} aria-label={NOMBRE_PUNTO[h.estado]}>
            {MARCA[h.estado]}
          </span>
          <span className="texto-punto">{h.texto}</span>
          {h.fecha && <span className="cuando">{fechaCorta(h.fecha)}</span>}
        </li>
      ))}
    </ul>
  )
  const resueltos = hitos.filter((h) => h.estado !== 'pendiente')
  const pendientes = hitos.filter((h) => h.estado === 'pendiente')
  return (
    <>
      {resueltos.length > 0 && (
        <>
          <p>
            <b>Ya hecho.</b>
          </p>
          {lista(resueltos)}
        </>
      )}
      {pendientes.length > 0 && (
        <>
          <p>
            <b>Queda de antes.</b>
          </p>
          {lista(pendientes)}
        </>
      )}
    </>
  )
}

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

export function PanelSintesis({ sintesis, galaxia, usarClaude, alVerUnion, alEncender, alEncenderSitio, alMirar, nodosDeCategoria, subcategoriasDe, empezarEn, foco = null, alCerrar }: Props): React.JSX.Element {
  const [editando, setEditando] = useState(false)
  const [titulo, setTitulo] = useState('')
  const [texto, setTexto] = useState('')
  const [rehaciendo, setRehaciendo] = useState(false)
  const [confirmar, setConfirmar] = useState(false)
  const [copiada, setCopiada] = useState(false)
  const [error, setError] = useState<string | null>(null)
  /** Replegado: solo la cabecera y el título (14/12, él: «poder replegar este menú, no solo cerrarlo»). */
  const [plegada, setPlegada] = useState(false)
  /** El cuadro de «Desarrollar», abierto. */
  const [desarrollando, setDesarrollando] = useState(false)
  const [abriendo, setAbriendo] = useState(false)
  const campo = useRef<HTMLInputElement>(null)
  /** El nodo que se lee en el carrusel de «Sale de» (16/12: «prefiero ver el carrusel de notas ahí»). */
  const [leyendo, setLeyendo] = useState(0)
  /** El id del nodo que se leía: si la lista cambia (se borra uno de antes), se sigue en él y no en su sitio (18/12). */
  const leido = useRef<string | undefined>(undefined)
  /** Por dónde navega el carrusel: el nexo (null) o una de sus categorías, sin salir del panel (16/12). */
  const [donde, setDonde] = useState<string | null>(null)
  /** La subcategoría que enseña el chip y si el carrusel lee sus nodos (16/12). */
  const [sub, setSub] = useState(0)
  const [enSub, setEnSub] = useState(false)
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
    setPlegada(false)
    setDesarrollando(false)
    setLeyendo(0)
    leido.current = undefined
    setDonde(null)
    setSub(0)
    setEnSub(false)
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
  // Desde el buscador: el carrusel, en el nodo buscado.
  useEffect(() => {
    if (!empezarEn || !sintesis.de.includes(empezarEn)) return
    const orden = sintesis.de
      .map((id) => galaxia.ideas.find((i) => i.id === id))
      .filter((i) => !!i)
      .sort(ordenPorFecha)
    const k = orden.findIndex((i) => i!.id === empezarEn)
    if (k >= 0) setLeyendo(k)
  }, [sintesis.id, empezarEn]) // eslint-disable-line react-hooks/exhaustive-deps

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
  // Las categorías de las que parten sus nodos.
  const categorias = galaxia.temas.filter((t) => notas.some((n) => n!.temas.includes(t.id)))
  const enCategoria = donde && categorias.some((t) => t.id === donde) ? donde : null
  // Los de la categoría: los suyos sueltos. Los de un nexo se leen en el suyo, y los de una subcategoría
  // son de ella, no de la categoría (16/12: «no metas los nodos de esta última en el saco de la otra»).
  const deCategoria = (t: string): string[] => nodosDeCategoria?.(t) ?? []
  // Un solo chip para moverse por sus sitios (16/12: menos flechas). Con varias categorías, cada una y
  // detrás sus subcategorías («Compras», «Compras › Regalos»…); con una, solo sus subcategorías, porque la
  // categoría ya está arriba, en el selector.
  type Sitio = { tema: string; rama?: string; nombre: string; color: string; nodos: string[] }
  const sitios: Sitio[] = categorias.flatMap((t) => [
    ...(categorias.length > 1 ? [{ tema: t.id, nombre: enFrase(t.nombre), color: t.color, nodos: deCategoria(t.id) }] : []),
    ...(subcategoriasDe?.(t.id) ?? []).map((r) => ({ tema: t.id, rama: r.id, nombre: categorias.length > 1 ? `${enFrase(t.nombre)} › ${r.nombre}` : r.nombre, color: t.color, nodos: r.nodos }))
  ])
  const kSitio = sitios.length ? ((sub % sitios.length) + sitios.length) % sitios.length : 0
  const sitioLeido = enSub && enCategoria && sitios[kSitio]?.tema === enCategoria ? sitios[kSitio] : undefined
  // La categoría del selector: la elegida o, desde el nexo, la del chip.
  const catVisible = categorias.find((t) => t.id === (enCategoria ?? sitios[kSitio]?.tema)) ?? categorias[0]
  const suyos = sitioLeido ? new Set(sitioLeido.nodos) : enCategoria ? new Set(deCategoria(enCategoria)) : null
  // El carrusel: uno a uno, del más antiguo al más nuevo.
  const enOrden = (suyos ? galaxia.ideas.filter((i) => suyos.has(i.id)) : notas.map((n) => n!)).sort(ordenPorFecha)
  const ir = (t: string | null): void => {
    if (t === enCategoria && !sitioLeido) return
    setDonde(t)
    setEnSub(false)
    setLeyendo(0)
    leido.current = undefined
    alMirar?.(t, t ? deCategoria(t) : [])
  }
  const irASitio = (k: number): void => {
    const x = sitios[k]
    if (!x) return
    setDonde(x.tema)
    setSub(k)
    setEnSub(true)
    setLeyendo(0)
    leido.current = undefined
    alMirar?.(x.tema, x.nodos, x.rama)
  }
  const sitioVisto = sitios.length ? (sitios[kSitio].rama ?? sitios[kSitio].tema) : undefined
  useEffect(() => {
    if (!sitioVisto) return
    alEncenderSitio?.(sitioVisto)
    return () => alEncenderSitio?.(null)
  }, [sitioVisto])
  const nLeyendo = enOrden.length ? ((leyendo % enOrden.length) + enOrden.length) % enOrden.length : 0
  const actual = enOrden[nLeyendo]
  const pasar = (paso: number): void => setLeyendo((n) => n + paso)
  const claveOrden = enOrden.map((i) => i.id).join('|')
  useEffect(() => {
    const k = leido.current ? enOrden.findIndex((i) => i.id === leido.current) : -1
    if (k >= 0 && k !== nLeyendo) setLeyendo(k)
  }, [claveOrden]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    leido.current = actual?.id
  }, [actual?.id])
  const carrusel = !sintesis.uniones && notas.length > 0
  // El nodo que se lee brilla en la galaxia (16/12: «con cada nota que esté viendo en el carrusel, tiene que
  // brillar su nodo correspondiente»). Los plegados en el nexo no se ven, y su hexágono no se ilumina por ellos (16/12).
  const idActual = carrusel && !plegada ? actual?.id : undefined
  useEffect(() => {
    if (!idActual) return
    alEncender?.(idActual)
    return () => alEncender?.(null)
  }, [idActual])
  // Leyendo, ← y → pasan de nodo (antes que los atajos de la red), salvo escribiendo.
  useEffect(() => {
    if (!carrusel || editando || plegada || enOrden.length < 2) return
    const tecla = (e: KeyboardEvent): void => {
      const el = e.target as HTMLElement | null
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) return
      if (e.ctrlKey || e.altKey || e.metaKey) return
      if (e.key === 'ArrowLeft') pasar(-1)
      else if (e.key === 'ArrowRight') pasar(1)
      else return
      e.preventDefault()
      e.stopPropagation()
    }
    window.addEventListener('keydown', tecla, true)
    return () => window.removeEventListener('keydown', tecla, true)
  }, [carrusel, editando, plegada, enOrden.length])
  // Una unión de uniones sale de uniones, no de notas sueltas.
  // Todas sus piezas: las absorbidas y sus hijos en espera (19/12, «Ciclo de vida del nexo»).
  const hijas = (sintesis.uniones ? piezasDe(sintesis) : []).map((id) => galaxia.sintesis?.find((s) => s.id === id)).filter((s) => !!s)
  const enEspera = new Set(sintesis.espera ?? [])
  const sinAbsorber = !!sintesis.uniones && !sintesis.plegada && sintesis.uniones.length === 0
  /**
   * Absorber o soltar. Un nexo mayor absorbe en cadena (19/12, él: «quiero que sea una cadena»): primero
   * cada uno de sus nexos con los nodos fuera absorbe los suyos y, cuando han entrado, él absorbe a sus nexos.
   */
  const absorberOSoltar = async (): Promise<unknown> => {
    if (sintesis.uniones && !sintesis.plegada) {
      // Solo entran las absorbidas: los hijos en espera siguen fuera hasta que maduren.
      const sueltos = hijas.filter((h) => !h!.plegada && !enEspera.has(h!.id))
      for (const h of sueltos) await window.brain.red.plegarNexo(h!.id, true)
      // Lo que tardan en entrar sus nodos: uno tras otro, como en App (0,75 s y 0,06 s más por nodo).
      const mas = Math.max(0, ...sueltos.map((h) => h!.de.length))
      if (sueltos.length) await new Promise((r) => setTimeout(r, (0.75 + 0.06 * Math.max(0, mas - 1)) * 1000 + 250))
    }
    return window.brain.red.plegarNexo(sintesis.id, !sintesis.plegada)
  }
  // Los otros hexágonos conectados: los de sus líneas doradas (con el porqué) y la unión de uniones de la que forma parte.
  const conectadas = (galaxia.enlaces ?? [])
    .filter((e) => e.a === sintesis.id || e.b === sintesis.id)
    .map((e) => ({ union: galaxia.sintesis?.find((x) => x.id === (e.a === sintesis.id ? e.b : e.a)), motivo: e.motivo }))
    .filter((x) => !!x.union)
  const encima = (galaxia.sintesis ?? []).filter((x) => x.uniones?.includes(sintesis.id))
  // Hijo en espera (19/12): cuelga de su supernexo sin estar fusionado en él.
  const esperaDe = (galaxia.sintesis ?? []).filter((x) => x.espera?.includes(sintesis.id))
  const chipUnion = (u: { id: string; titulo: string }, motivo?: string): React.JSX.Element => (
    <button type="button" key={u.id} className="chip union" title={motivo ? `${u.titulo}: ${motivo}` : u.titulo} onClick={() => alVerUnion?.(u.id)}>
      <svg width="10" height="10" viewBox="-6 -6 12 12" aria-hidden="true">
        <polygon points="0,-5.6 4.85,-2.8 4.85,2.8 0,5.6 -4.85,2.8 -4.85,-2.8" fill="#f0c674" />
      </svg>
      <span className="corta">{u.titulo}</span>
    </button>
  )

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
    alVerUnion?.(vecino(paso))
  }

  return (
    <section className={plegada ? 'sintesis plegada' : 'sintesis'} aria-label={`Nexo: ${sintesis.titulo}`}>
      <div className="cabeza">
        <span className="origen">
          <svg width="11" height="12" viewBox="-6 -6.5 12 13" aria-hidden="true">
            <polygon points="0,-6 5.2,-3 5.2,3 0,6 -5.2,3 -5.2,-3" fill="currentColor" />
          </svg>
          {sintesis.uniones ? (
            <>
              {hijas.length} nexos{enEspera.size > 0 && <>, {enEspera.size} en espera</>}
            </>
          ) : (
            <>
              {/* Sin «Junta» (18/12, él: «me sobra»). */}
              {sintesis.de.length} {sintesis.de.length === 1 ? 'nodo' : 'nodos'}
              {/* Sin «sigue a sus nodos» (16/12: «ahorremos un poquito en cosas innecesarias»). */}
              {!sintesis.auto && sintesis.desfasada ? ' · desfasado: pulsa Rehacer' : ''}
            </>
          )}
        </span>
        {enNexos >= 0 && (
          <div className="pasar entre-nexos" role="group" aria-label="Nexos">
            <button type="button" className="flecha" disabled={fila.length < 2} aria-label="Nexo anterior" title={fila.length > 1 ? `Anterior: ${tituloNexo(vecino(-1))}` : 'Anterior'} onClick={() => otroNexo(-1)}>
              ‹
            </button>
            <span>
              {mayor?.id === sintesis.id
                ? `${deSuTema.length} dentro`
                : `${deSuTema.findIndex((x) => x.id === sintesis.id) + 1} / ${deSuTema.length}`}
            </span>
            <button type="button" className="flecha" disabled={fila.length < 2} aria-label="Nexo siguiente" title={fila.length > 1 ? `Siguiente: ${tituloNexo(vecino(1))}` : 'Siguiente'} onClick={() => otroNexo(1)}>
              ›
            </button>
            <ListaNexos fila={filaRed} galaxia={galaxia} actual={sintesis.id} nombre={catNexo ? enFrase(catNexo.nombre) : 'Sin categoría'} color={catNexo?.color} alElegir={(id) => alVerUnion?.(id)} />
          </div>
        )}
        {!editando && (
          <button
            type="button"
            className="enlace plegar-panel icono-cabeza"
            aria-label={plegada ? 'Mostrar el panel entero' : 'Encoger el panel'}
            aria-expanded={!plegada}
            title={plegada ? 'Mostrar el panel entero' : 'Encoger el panel'}
            onClick={() => setPlegada((p) => !p)}
          >
            {/* El de siempre para plegar un panel (18/12, él): la ventana con su franja arriba y la flecha hacia donde va. */}
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
              <rect x="2" y="2" width="12" height="12" rx="2.2" fill="none" stroke="currentColor" strokeWidth="1.3" />
              <path d="M2 4.2A2.2 2.2 0 0 1 4.2 2h7.6A2.2 2.2 0 0 1 14 4.2V6H2z" fill="currentColor" />
              <path d={plegada ? 'M5.8 9 8 11.2 10.2 9' : 'M5.8 11 8 8.8 10.2 11'} fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        )}
        <button type="button" className="enlace cerrar-panel icono-cabeza" aria-label="Cerrar (Esc)" title="Cerrar (Esc)" onClick={alCerrar}>
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M4.5 4.5l7 7M11.5 4.5l-7 7" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          </svg>
        </button>
      </div>
      {editando ? (
        <>
          <label className="sr" htmlFor="titulo-sintesis">
            Título
          </label>
          <input id="titulo-sintesis" ref={campo} className="titulo-editar" value={titulo} maxLength={60} onChange={(e) => setTitulo(e.target.value)} />
          <label className="sr" htmlFor="texto-sintesis">
            Texto
          </label>
          <textarea
            id="texto-sintesis"
            className="texto-editar"
            spellCheck
            lang="es"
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
          <h2 className="titulo" onClick={plegada ? () => setPlegada(false) : undefined}>
            {sintesis.titulo}
          </h2>
          {yaHecho && (
            <div className="se-puede hecho-ya" title="Todos sus nodos están hechos">
              ✓ HECHO · TODOS SUS NODOS
            </div>
          )}
          {desarrollable && (
            <div className="se-puede">
              <IconoCodigo ancho={14} />
              {sintesis.proyecto?.terminado
                ? `DESARROLLO CONCLUIDO · EL ${new Date(sintesis.proyecto.terminado).toLocaleDateString('es-ES', { day: 'numeric', month: 'numeric' })}`
                : sintesis.proyecto
                ? `EN DESARROLLO · DESDE EL ${new Date(sintesis.proyecto.desde).toLocaleDateString('es-ES', { day: 'numeric', month: 'numeric' })}`
                : 'SE PUEDE DESARROLLAR'}
            </div>
          )}
          {/* Mientras Claude reescribe, una señal clara de qué pasa (18/12, él: «no sé qué está cargando»). */}
          {rehaciendo && (
            <div className="reescribiendo" role="status">
              <svg className="gira" width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
                <circle cx="7" cy="7" r="5.5" stroke="currentColor" strokeOpacity=".25" strokeWidth="1.6" fill="none" />
                <path d="M7 1.5a5.5 5.5 0 0 1 5.5 5.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" fill="none" />
              </svg>
              Claude está reescribiendo el nexo con tu cambio…
            </div>
          )}
          <div className={rehaciendo ? 'cuerpo rehaciendo' : 'cuerpo'}>
            {bloques(textoVisto).map((b, i, todos) => {
              if (b.tipo === 'parrafo')
                return (
                  <p key={i}>
                    <Linea trozos={b.trozos} />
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
                      {b.elementos.length > 1 ? 'Cuando respondas o quites la última, Claude reescribe el nexo con todo.' : 'Es la última: al responderla, Claude reescribe el nexo con todo.'}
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
                              title={preguntaABorrar === j ? 'Pulsa otra vez para quitarla' : 'No: quitarla, y Claude no la vuelve a proponer'}
                              onClick={() => (preguntaABorrar === j ? void quitarPregunta(j) : setPreguntaABorrar(j))}
                            >
                              <Icono que="cerrar" tam={12} />
                              {preguntaABorrar === j ? '¿Seguro?' : 'No'}
                            </button>
                            <button
                              type="button"
                              className="accion mini"
                              title="Cambiarla: escribe tú cómo lo quieres"
                              onClick={() => {
                                setPreguntaABorrar(null)
                                setRespuesta('')
                                setPregunta(j)
                              }}
                            >
                              <Icono que="editar" tam={12} />
                              Cambiar
                            </button>
                            <button
                              type="button"
                              className="accion mini principal"
                              title="Sí: que se haga así"
                              onClick={() => {
                                setPreguntaABorrar(null)
                                void responder(j, ACEPTADA)
                              }}
                            >
                              <Icono que="copiado" tam={12} />
                              Sí
                            </button>
                          </span>
                        )}
                        {pregunta === j && (
                          <textarea
                            ref={centrarAlAbrir}
                            className="punto-editar"
                            aria-label="Tu respuesta"
                            placeholder="Lo que decides tú (Intro para guardar)"
                            spellCheck
                            lang="es"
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
                              Cancelar
                            </button>
                            <button type="button" className="accion mini principal" disabled={!respuesta.trim()} onClick={() => void responder(j)}>
                              <Icono que="copiado" tam={12} />
                              Guardar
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
                        <span className={`marca-hito ${m ? m.estado : sintesis.proyecto ? 'pendiente' : 'sin'}`} aria-label={m ? NOMBRE_PUNTO[m.estado] : undefined}>
                          {m ? MARCA[m.estado] : sintesis.proyecto ? '' : '•'}
                        </span>
                        {puntoEditado === j ? (
                          <textarea
                            ref={centrarAlAbrir}
                            className="punto-editar"
                            aria-label="Este punto del orden"
                            spellCheck
                            lang="es"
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
                              title="Editar este punto"
                              aria-label="Editar este punto"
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
                              title={puntoABorrar === j ? 'Pulsa otra vez para borrarlo' : 'Borrar este punto'}
                              aria-label={puntoABorrar === j ? '¿Seguro? Pulsa otra vez para borrarlo' : 'Borrar este punto'}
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
                {/* Los hitos que el «Orden» ya no nombra, justo debajo (19/12). */}
                {sintesis.proyecto && puntos.length > 0 && <HitosSueltos hitos={hitosSueltos(puntos, sintesis.proyecto.hitos)} />}
                </Fragment>
              )
            })}
            {/* Sin «Orden» en lista, todos los hitos van aquí: antes no salían en ningún sitio. */}
            {sintesis.proyecto && puntos.length === 0 && <HitosSueltos hitos={sintesis.proyecto.hitos ?? []} />}
          </div>
          {sintesis.uniones && hijas.length > 0 && (
            <>
              <h4>{sintesis.plegada && enEspera.size === 0 ? 'Dentro' : 'Sus piezas'}</h4>
              <div className="de">
                {hijas.map((u) => (
                  <button
                    type="button"
                    key={u!.id}
                    className={enEspera.has(u!.id) ? 'chip espera' : 'chip'}
                    title={enEspera.has(u!.id) ? `${u!.titulo}: en espera, sin desarrollar` : u!.titulo}
                    onClick={() => alVerUnion?.(u!.id)}
                  >
                    <svg width="10" height="10" viewBox="-6 -6 12 12" aria-hidden="true">
                      <polygon points="0,-5.6 4.85,-2.8 4.85,2.8 0,5.6 -4.85,2.8 -4.85,-2.8" fill={enEspera.has(u!.id) ? 'none' : '#f0c674'} stroke="#f0c674" strokeWidth="1.2" />
                    </svg>
                    <span className="corta">{u!.titulo}</span>
                    {enEspera.has(u!.id) && <em>en espera</em>}
                  </button>
                ))}
              </div>
            </>
          )}
          {carrusel && (
            <div className="carrusel" role="group" aria-label={`${enCategoria ? 'Nodos de la categoría' : 'Sus nodos'}: ${enOrden.length ? nLeyendo + 1 : 0} de ${enOrden.length}`}>
              {/* Dónde leer (16/12): el nexo o su categoría; la cámara va a ella sin cerrar el panel. */}
              <div className="carrusel-cabeza">
                {/* «Nexo», primero, y luego su categoría, por su nombre (16/12); con varias, se cambia con su chip, debajo. */}
                <div className="conmutador" role="group" aria-label="Navegar por">
                  <button type="button" className={enCategoria ? '' : 'activo'} aria-pressed={!enCategoria} title={sintesis.titulo} onClick={() => ir(null)}>
                    <Hexagono tam={9} />
                    Nexo
                  </button>
                  {catVisible && (
                    <button type="button" className={enCategoria && !sitioLeido?.rama ? 'activo' : ''} aria-pressed={!!enCategoria && !sitioLeido?.rama} title={enFrase(catVisible.nombre)} onClick={() => ir(catVisible.id)}>
                      <i style={{ background: catVisible.color, color: catVisible.color }} />
                      <span className="corta">{enFrase(catVisible.nombre)}</span>
                    </button>
                  )}
                </div>
                {/* Siempre, aunque haya uno solo: «1 / 1» con las flechas apagadas (16/12). */}
                <div className="pasar">
                    <button type="button" className="flecha" disabled={enOrden.length < 2} aria-label="Nodo anterior (←)" title="Anterior (←)" onClick={() => pasar(-1)}>
                      ‹
                    </button>
                    <span>
                      {enOrden.length ? nLeyendo + 1 : 0} / {enOrden.length}
                    </span>
                    <button type="button" className="flecha" disabled={enOrden.length < 2} aria-label="Nodo siguiente (→)" title="Siguiente (→)" onClick={() => pasar(1)}>
                      ›
                    </button>
                  </div>
              </div>
              {/* Sus sitios, en un solo chip con ‹ › (16/12): pulsarlo lleva a él; otra vez, de vuelta. */}
              <Subcategorias
                que="Sitio"
                subs={sitios.map((x) => ({ id: x.rama ?? x.tema, nombre: x.nombre, n: x.nodos.length, color: x.color }))}
                i={kSitio}
                activa={!!sitioLeido}
                color="#5d5d66"
                alPulsar={(k) => (sitioLeido ? ir(sitioLeido.rama ? sitioLeido.tema : null) : irASitio(k))}
                alCambiar={(k) => (sitioLeido ? irASitio(k) : setSub(k))}
              />
              <div className="carrusel-nodo">
                <div className="carrusel-meta">
                  {/* Su título corto, si lo tiene (17/12), en la línea de la fecha: el carrusel no cambia de alto. */}
                  {actual && galaxia.titulos?.[actual.id] && galaxia.titulos[actual.id] !== actual.texto && <span className="titulo-nodo">{galaxia.titulos[actual.id]}</span>}
                  {actual && (
                    <span className="fecha">
                      {fechaCorta(actual.fecha)}
                      {actual.hecha && <span className="hecha"> · ✓ Hecho</span>}
                    </span>
                  )}
                </div>
                {!actual ? (
                  <span className="texto vacio">No tiene nodos sueltos: todos están en un nexo o una subcategoría.</span>
                ) : actual.texto ? (
                  <TextoConEnlaces texto={actual.texto} />
                ) : (
                  <span className="texto vacio">Nodo de voz</span>
                )}
              </div>
            </div>
          )}
          {conectadas.length > 0 && (
            <>
              <h4>Conectado con</h4>
              <div className="de">{conectadas.map((c) => chipUnion(c.union!, c.motivo))}</div>
            </>
          )}
          {encima.length > 0 && (
            <>
              <h4>Forma parte de</h4>
              <div className="de">{encima.map((u) => chipUnion(u))}</div>
            </>
          )}
          {esperaDe.length > 0 && (
            <>
              <h4>En espera de</h4>
              <div className="de">{esperaDe.map((u) => chipUnion(u, 'entra en él cuando esté desarrollado'))}</div>
            </>
          )}
        </>
      )}
      {error && <span className="error">{error}</span>}
      <div className="pie">
        {editando ? (
          <>
            <button type="button" className="accion" onClick={() => setEditando(false)}>
              Cancelar
            </button>
            <button type="button" className="accion principal" onClick={() => void guardar()}>
              <Icono que="copiado" tam={13} />
              Guardar
            </button>
          </>
        ) : (
          <>
            <button type="button" className={confirmar ? 'accion icono peligro aparte confirmar' : 'accion icono peligro aparte'} title={confirmar ? 'Pulsa otra vez para borrarlo' : 'Borrar'} aria-label={confirmar ? '¿Seguro? Pulsa otra vez para borrar' : 'Borrar'} onClick={() => void borrar()}>
              {confirmar && <span>¿Seguro?</span>}
              <Icono que="borrar" />
            </button>
            {/* Absorber sus nodos en el hexágono o soltarlos en el lienzo (16/12): lo elige él, nexo a nexo. */}
            {/* Un todo, igual con sus nexos (19/12, él: «igual que se hace un nivel por debajo»). */}
            {(
              <button
                type="button"
                className="accion icono"
                // Con todas sus piezas en espera no hay nada que absorber (19/12): entran solas al concluirlas.
                disabled={sinAbsorber}
                title={sinAbsorber ? 'Nada que absorber todavía: sus piezas están en espera' : sintesis.uniones ? (sintesis.plegada ? 'Soltar sus nexos en el lienzo' : 'Absorber sus nexos en el hexágono') : sintesis.plegada ? 'Soltar sus nodos en el lienzo' : 'Absorber sus nodos en el hexágono'}
                aria-label={sintesis.uniones ? (sintesis.plegada ? 'Soltar sus nexos' : 'Absorber sus nexos') : sintesis.plegada ? 'Soltar sus nodos' : 'Absorber sus nodos'}
                onClick={() => void hacer(() => absorberOSoltar())}
              >
                <Icono que={sintesis.plegada ? 'desplegar' : 'plegar'} />
              </button>
            )}
            <button type="button" className="accion icono" title={copiada ? 'Copiado' : 'Copiar'} aria-label={copiada ? 'Copiado' : 'Copiar'} onClick={() => void copiar()}>
              <Icono que={copiada ? 'copiado' : 'copiar'} />
            </button>
            {usarClaude && (
              <button type="button" className="accion icono" disabled={rehaciendo} title={rehaciendo ? 'Rehaciendo…' : 'Rehacer'} aria-label={rehaciendo ? 'Rehaciendo…' : 'Rehacer'} onClick={() => void rehacer()}>
                <Icono que="rehacer" />
              </button>
            )}
          </>
        )}
      </div>
      {/* Concluido (16/12): «Desarrollo concluido» en vez de «Abrir el proyecto»; la carpeta sigue ahí y se puede reabrir. */}
      {editando ? null : sintesis.proyecto?.terminado ? (
        <div className="desarrollo">
          <div className="proyecto-terminado" role="status">
            ✓ DESARROLLO CONCLUIDO
          </div>
          <span className="pista">
            El {fechaCorta(sintesis.proyecto.terminado)}, en {sintesis.proyecto.carpeta} ·{' '}
            <button type="button" className="enlace reabrir" onClick={() => void hacer(() => window.brain.red.terminarProyecto(sintesis.id, false))}>
              Reanudar
            </button>
          </span>
        </div>
      ) : yaHecho ? (
        // Hecho sin desarrollo (18/12): cerrado, como un desarrollo concluido; «Reabrir» lo deja como estaba.
        <div className="desarrollo">
          <div className="proyecto-terminado" role="status">
            ✓ NEXO CONCLUIDO
          </div>
          <span className="pista">
            Todos sus nodos están hechos ·{' '}
            <button type="button" className="enlace reabrir" title="Sus nodos vuelven a estar pendientes" onClick={() => void hacer(() => window.brain.red.darPorHecho(sintesis.id, false))}>
              Reanudar
            </button>
          </span>
        </div>
      ) : sintesis.proyecto ? (
        desarrollable && (
          // Intercambiados (16/12): el botón grande da el desarrollo por concluido; abrirlo, en la línea de debajo.
          <div className="desarrollo">
            {todosHechos && <span className="hitos-listo">Están todos los hitos hechos: ¿lo das por concluido?</span>}
            <button type="button" className={todosHechos ? 'abrir-proyecto listo' : 'abrir-proyecto'} onClick={() => {
              sonar('nexo')
              void hacer(() => window.brain.red.terminarProyecto(sintesis.id, true))
            }}>
              CONCLUIR DESARROLLO
            </button>
            <span className="pista">
              En {sintesis.proyecto.carpeta} ·{' '}
              <button type="button" className="enlace reabrir" disabled={abriendo} title="Sigue donde lo dejaste" onClick={() => void abrirProyecto()}>
                {abriendo ? 'Abriendo…' : 'Abrir el proyecto'}
              </button>
            </span>
          </div>
        )
      ) : desarrollable ? (
        <div className="desarrollo">
          {/* Encima del botón (18/12, él). */}
          {!sintesis.uniones && (
            <span className="pista">
              <button type="button" className="enlace reabrir" title="Sus nodos pasan a hechos y el nexo se pliega" onClick={() => {
              sonar('nexo')
              void hacer(() => window.brain.red.darPorHecho(sintesis.id, true))
            }}>
                Concluir sin desarrollar
              </button>
            </span>
          )}
          <button type="button" className="boton-desarrollar" onClick={() => setDesarrollando(true)}>
            <IconoCodigo />
            DESARROLLAR
          </button>
          <span className="pista">Claude Code lo programa en una carpeta nueva</span>
        </div>
      ) : (
        !sintesis.uniones && (
          // Un nexo que no se programa (un plan, un viaje…) se cierra igual (18/12, él: «un botón y ya»).
          <div className="desarrollo">
            <button type="button" className="abrir-proyecto" onClick={() => {
              sonar('nexo')
              void hacer(() => window.brain.red.darPorHecho(sintesis.id, true))
            }}>
              CONCLUIR NEXO
            </button>
            <span className="pista">Sus nodos pasan a hechos y el nexo se pliega</span>
          </div>
        )
      )}
      {desarrollando && createPortal(<Desarrollar sintesis={sintesis} alCerrar={() => setDesarrollando(false)} />, document.body)}
    </section>
  )
}
