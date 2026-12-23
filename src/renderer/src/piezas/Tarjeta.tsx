import { sonar } from '../sonido'
import { useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { abrir, altoCon, cambiarFranja, cancelar, irseLados, recoger, sinMovimiento } from '../pliegue'
import { createPortal } from 'react-dom'
import { leerEtiqueta } from '@shared/temas'
import { normalizar } from '@shared/galaxia'
import { MAX_TEXTO, type Idea, type Propuesta, type Tema } from '@shared/tipos'
import { Contador } from './Contador'
import { ElegirCategoria } from './ElegirCategoria'
import { Reproductor } from './Reproductor'
import { trozosConEnlaces } from '@shared/vista'
import { textoAvisoCorto } from '@shared/avisos'
import { Reloj, Candado, Chincheta, Clip, Icono } from './Iconos'
import { tipoImagen } from '@shared/adjuntos'
import { Subcategorias } from './Subcategorias'
import { Hexagono } from './Hexagono'
import { idioma, locale, t } from '@shared/i18n'

export function fechaCorta(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime()) || d.getTime() === 0) return ''
  const mes = d.toLocaleDateString(locale(), { month: 'short' }).replace('.', '')
  const hora = d.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })
  const año = d.getFullYear() === new Date().getFullYear() ? '' : ` ${d.getFullYear()}`
  return t('{dia} {mes}{ano} · {hora}', { dia: d.getDate(), mes, ano: año, hora })
}

/** Un nodo en la tarjeta de una categoría: su título, y lo que enseña el lector. */
export interface NodoDeGrupo {
  id: string
  texto: string
  hecha: boolean
  completo: string
  fecha: string
}

/** El texto de un nodo con sus enlaces pulsables. */
export function TextoConEnlaces({ texto }: { texto: string }): React.JSX.Element {
  return (
    <span className="texto">
      {trozosConEnlaces(texto).map((t, i) =>
        t.enlace ? (
          <a
            key={i}
            href={t.url}
            title={t.url}
            onClick={(e) => {
              e.preventDefault()
              void window.brain.abrirEnlace(t.url).catch(() => undefined)
            }}
          >
            {t.texto}
          </a>
        ) : (
          t.texto
        )
      )}
    </span>
  )
}

/** El tema con la primera letra en mayúscula y el resto como se escribió («BRAIN II» sigue siendo «BRAIN II»). */
/**
 * El porqué de un hilo en «Unido a» (20/12, él: «los subtextos no me cuadran»): con mayúscula; y en una propuesta
 * aceptada, de qué lado salió y qué es, en vez de «propuesta de Claude: siguiente paso».
 */
function textoDelHilo(h: { motivo: string; rama?: boolean; deAqui?: boolean }): string {
  const mayuscula = (t: string): string => t.charAt(0).toLocaleUpperCase('es-ES') + t.slice(1)
  if (!h.rama) return mayuscula(h.motivo.trim())
  const dicho = h.motivo.replace(/^propuesta de Claude:?\s*/i, '').trim()
  // Qué es se guarda como lo escribió Claude (los de antes, en español): los de siempre, en el idioma de la app (21/12).
  const conocidos: Record<string, string> = { 'siguiente paso': t('siguiente paso'), solución: t('solución'), variante: t('variante'), riesgo: t('riesgo'), 'idea nueva': t('idea nueva') }
  const que = conocidos[dicho.toLocaleLowerCase('es-ES')] ?? (dicho || t('propuesta'))
  return h.deAqui ? t('{que} de este nodo', { que: mayuscula(que) }) : t('Este nodo es su {que}', { que })
}

function enFrase(nombre: string): string {
  // Con sus mayúsculas tal como se escribieron (16/12: «respeta las mayúsculas de los nombres»): solo la primera, en mayúscula.
  const t = nombre
  return t.charAt(0).toLocaleUpperCase('es-ES') + t.slice(1)
}

interface Props {
  idea: Idea | null
  /** Su título corto (17/12: «cuando entro en un nodo, también me gustaría ver su título»), si lo tiene. */
  titulo?: string
  temas: Tema[]
  hayIdeas: boolean
  /** Su sitio entre las ideas de su mismo tema (o entre las sin clasificar). */
  posicion: number
  total: number
  /** Pasar a la idea siguiente (1) o a la anterior (−1) de su tema. */
  alPasar: (paso: number) => void
  /** «Ocultar los hechos» encendido: una hecha se oculta al dejar de leerla (19/12). */
  ocultaHechas?: boolean
  /** Borra la idea (la galaxia se encarga de despedirla). */
  alBorrar: (id: string) => Promise<void>
  /** La nota a la que se parece, si Claude ha visto una, y su tema. */
  parecida: { id: string; tema: string | null } | null
  /** Abrir otra nota en la tarjeta. */
  alVer: (id: string) => void
  /** Con el ratón (o el foco) en una nota unida: su nodo brilla más en la galaxia; null al salir. */
  alEncender?: (id: string | null) => void
  /** El de «Unido a» con el ratón encima: brilla él y su hilo, sin apagar el que se lee (18/12). */
  alEncenderHilo?: (id: string | null) => void
  /** La subcategoría que enseña el chip: brilla en la galaxia (16/12); null al salir. */
  alEncenderRama?: (id: string | null) => void
  /** Dentro de una categoría o subcategoría, sin nodo elegido: sus nodos, para abrirlos (15/12, él). */
  grupo?: {
    nombre: string
    color: string
    /** Los de la categoría misma (o los de la subcategoría, si se está en una). */
    nodos: NodoDeGrupo[]
    /** Cada subcategoría con los suyos, debajo. */
    secciones: Array<{ id: string; nombre: string; nodos: NodoDeGrupo[] }>
    /** En una subcategoría: su categoría, para volver a ella (16/12). */
    padre?: { id: string; nombre: string }
  } | null
  /** La subcategoría en la que se ve el nodo en la red: la cabecera dice esa (23/12, él: «yo en la red veo 2 nodos en la subcategoría»). */
  enRama?: { tema: string; nombre: string }
  /** Leyendo un nodo desde la tarjeta de su categoría (18/12): arriba, la categoría y sus subcategorías. */
  enCategoria?: boolean
  /**
   * Uno de los nodos de un nexo, junto a su panel (20/12, él: «Sus nodos» como la tarjeta del nodo): sin la chincheta
   * (dentro del hexágono no brilla), sin el icono de pedir ideas ni sus tarjetas de al lado (no caben), y la cabecera solo dice dónde vive.
   */
  enNexo?: boolean
  /** En un nexo, plegarla en su franja, como las tarjetas de al lado (20/12, él). */
  alPlegar?: () => void
  /** Desplegándose desde su franja: crece hacia la izquierda, como las de al lado, en vez de subir (20/12, él). */
  despliega?: boolean
  /** Volver a la categoría desde una de sus subcategorías. */
  alIrCategoria?: (id: string) => void
  /** Entrar en una subcategoría desde su chip, como al pincharla en el lienzo. */
  alIrSubcategoria?: (id: string) => void
  /** Ir a la subcategoría donde está el nodo, desde la cabecera (20/12). */
  alIrSubDelNodo?: (tema: string, nodo: string) => void
  /** La red: sus hilos y lo que propone Claude al expandirla. */
  red: {
    /** `rama`: una propuesta de Claude aceptada; `deAqui`: salió de este nodo (el otro es la propuesta). */
    hilos: Array<{ otra: Idea; motivo: string; color: string; enNexo?: string; rama?: boolean; deAqui?: boolean; resumen?: string }>
    /** El nexo del que es este nodo, si es de alguno (19/12, él: «en su menú de unido a no aparece el nexo»). */
    nexo?: { id: string; titulo: string; concluido?: boolean; resumen?: string }
    alNexo?: (id: string) => void
    usarClaude: boolean
    /** Lo propuesto al expandir esta nota, si se ha pedido. */
    ramas: { propuestas: Propuesta[]; cargando: boolean; error: string | null } | null
    /** Pedirle ideas a Claude para este nodo: solo cuando él quiere (20/12, el icono junto al candado). */
    alPedirIdeas: () => void
    alOtras: () => void
    alAceptar: (p: Propuesta) => Promise<void>
    alDescartar: (p: Propuesta) => void
    alCerrarRamas: () => void
  }
}

/** La tarjeta de abajo a la derecha: la idea elegida, con Editar y Borrar. */
/**
 * La foto en grande, dentro de la app (18/12, él: «hay que abrirla en la app, no con Windows»):
 * en el centro, con buen margen y la app oscurecida detrás («tampoco a pantalla completa»).
 * Esc, la × o un clic fuera de la foto la cierran; con varias, ← → pasan de una a otra.
 * Mientras está abierta, las teclas son suyas: no llegan a la red ni a la tarjeta.
 */
/** Mientras Claude piensa las propuestas (20/12, él): huecos con rayas grises, quietos, donde van a salir.
 *  Tres, como las que propone Claude cada vez (`PROPUESTAS` en main/red.ts). */
/** El icono de plegar una tarjeta de al lado hacia la derecha, hacia el nodo (20/12, él): las propuestas y «Unido a». */
export function IconoPlegar({ plegada }: { plegada: boolean }): React.JSX.Element {
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true">
      <rect x="2" y="2" width="12" height="12" rx="2.2" fill="none" stroke="currentColor" strokeWidth="1.3" />
      <path d="M10 2h1.8A2.2 2.2 0 0 1 14 4.2v7.6A2.2 2.2 0 0 1 11.8 14H10z" fill="currentColor" />
      <path d={plegada ? 'M7.2 5.8 5 8l2.2 2.2' : 'M5 5.8 7.2 8 5 10.2'} fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function PensandoHuecos(): React.JSX.Element {
  return (
    <div className="pensando-huecos" role="status" aria-label={t('Claude está pensando propuestas')}>
      {[0, 1, 2].map((k) => (
        <div className="hueco" key={k} aria-hidden="true">
          <span className="raya larga" />
          <span className="raya corta" />
        </div>
      ))}
    </div>
  )
}

function Visor({ fotos, imagenes, inicial, alCerrar }: { fotos: string[]; imagenes: Record<string, string>; inicial: number; alCerrar: () => void }): React.JSX.Element {
  const [i, setI] = useState(inicial)
  const n = fotos.length
  const cerrar = useRef(alCerrar)
  cerrar.current = alCerrar
  const boton = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    boton.current?.focus()
    const tecla = (e: KeyboardEvent): void => {
      e.stopPropagation()
      if (e.key === 'Escape') cerrar.current()
      else if (e.key === 'ArrowLeft' && n > 1) setI((x) => (x - 1 + n) % n)
      else if (e.key === 'ArrowRight' && n > 1) setI((x) => (x + 1) % n)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', tecla, true)
    return () => window.removeEventListener('keydown', tecla, true)
  }, [n])
  const pasar = (paso: number) => (e: React.MouseEvent): void => {
    e.stopPropagation()
    setI((x) => (x + paso + n) % n)
  }
  const url = imagenes[fotos[i]]
  return createPortal(
    <div className="visor" role="dialog" aria-modal="true" aria-label={t('Imagen {nombre}', { nombre: fotos[i] })} onClick={() => cerrar.current()}>
      <div className="marco-visor" onClick={(e) => e.stopPropagation()}>
        <div className="cabeza-visor">
          <span className="nombre-foto">{fotos[i]}</span>
          <button type="button" ref={boton} className="accion icono" title={t('Cerrar (Esc)')} aria-label={t('Cerrar la imagen')} onClick={() => cerrar.current()}>
            <Icono que="cerrar" tam={14} />
          </button>
        </div>
        <div className="foto-visor">{url ? <img src={url} alt="" /> : <span className="cargando" />}</div>
        {n > 1 && (
          <div className="pie-visor">
            <button type="button" className="accion icono" aria-label={t('Foto anterior')} onClick={pasar(-1)}>
              <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M8.5 3 4.5 7l4 4" stroke="currentColor" strokeWidth="1.5" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </button>
            <span className="cuenta-fotos">
              {i + 1} / {n}
            </span>
            <button type="button" className="accion icono" aria-label={t('Foto siguiente')} onClick={pasar(1)}>
              <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="m5.5 3 4 4-4 4" stroke="currentColor" strokeWidth="1.5" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body
  )
}

/**
 * Los adjuntos de un nodo (de Telegram): las imágenes en miniatura y los demás
 * archivos por su nombre. Un clic en una foto la abre en grande aquí mismo; los
 * demás archivos, con su programa.
 */
function Adjuntos({ id, archivos, alError }: { id: string; archivos: string[]; alError: (e: string) => void }): React.JSX.Element {
  const [imagenes, setImagenes] = useState<Record<string, string>>({})
  const [viendo, setViendo] = useState<number | null>(null)
  // Por sus nombres, no por la lista: llega una nueva con cada cambio de la red y las fotos se volvían a
  // leer y mandar enteras cada vez (18/12). Las ya traídas no se piden otra vez.
  const claveArchivos = archivos.join('|')
  useEffect(() => {
    let vivo = true
    for (const a of claveArchivos.split('|').filter((x) => tipoImagen(x)))
      window.brain.ideas.imagen(id, a).then(
        (url) => vivo && setImagenes((antes) => ({ ...antes, [a]: url })),
        () => undefined
      )
    return () => {
      vivo = false
    }
  }, [id, claveArchivos])
  const abrir = (a: string): void => {
    window.brain.ideas.abrirAdjunto(id, a).catch((e: unknown) => alError(e instanceof Error ? e.message : String(e)))
  }
  const fotos = archivos.filter((a) => tipoImagen(a))
  const otros = archivos.filter((a) => !tipoImagen(a))
  return (
    <div className="adjuntos">
      {fotos.length > 0 && (
        <div className="fotos">
          {fotos.map((a, j) => (
            <button type="button" key={a} className="foto" title={t('Ver {nombre}', { nombre: a })} aria-label={t('Ver la imagen {nombre}', { nombre: a })} onClick={() => setViendo(j)}>
              {imagenes[a] ? <img src={imagenes[a]} alt="" /> : <span className="cargando" />}
            </button>
          ))}
        </div>
      )}
      {viendo !== null && <Visor fotos={fotos} imagenes={imagenes} inicial={Math.min(viendo, fotos.length - 1)} alCerrar={() => setViendo(null)} />}
      {otros.map((a) => (
        <button type="button" key={a} className="archivo" title={t('Abrir {nombre}', { nombre: a })} onClick={() => abrir(a)}>
          <Clip />
          <span>{a}</span>
        </button>
      ))}
    </div>
  )
}

/** Lo que dura la salida de una tarjeta (20/12, él: «se cierran y se abren de golpe»); va con `tarjeta-sale` del CSS. */
const SALIDA_MS = 150

/**
 * Para que una tarjeta pueda irse con su animación: mientras `valor` está, lo devuelve; cuando pasa a no estar,
 * sigue devolviendo el último durante `SALIDA_MS` con `saliendo` a true, y luego nada.
 */
function useSaliente<T>(valor: T | null | undefined): [T | null, boolean] {
  const ultimo = useRef<T | null>(valor ?? null)
  const [habia, setHabia] = useState(!!valor)
  const [saliendo, setSaliendo] = useState(false)
  // Al cambiar de «hay» a «no hay» se sabe en el mismo render, sin pintar un fotograma vacío entre medias.
  if (!!valor !== habia) {
    setHabia(!!valor)
    setSaliendo(!valor)
  }
  if (valor) ultimo.current = valor
  useEffect(() => {
    if (!saliendo) return
    const t = window.setTimeout(() => setSaliendo(false), SALIDA_MS)
    return () => window.clearTimeout(t)
  }, [saliendo])
  if (valor) return [valor, false]
  return saliendo && ultimo.current ? [ultimo.current, true] : [null, false]
}

export function Tarjeta({ idea: ideaActual, titulo, temas, hayIdeas, posicion, total, alPasar, ocultaHechas, alBorrar, parecida, alVer, alEncender, alEncenderHilo, alEncenderRama, grupo, alIrCategoria, alIrSubcategoria, alIrSubDelNodo, red: redActual, enRama, enCategoria, enNexo = false, alPlegar, despliega = false }: Props): React.JSX.Element | null {
  // Al cerrarse el nodo, su tarjeta (y las de al lado) se quedan un momento con lo último que enseñaban, saliendo.
  const [idea, saleNodo] = useSaliente(ideaActual)
  const redGuardado = useRef(redActual)
  if (ideaActual) redGuardado.current = redActual
  const redBase = saleNodo ? redGuardado.current : redActual
  // Las propuestas también se van solas (Descartar, el icono de pedirlas): con lo último que había.
  const [ramasVista, salenRamas] = useSaliente(redBase.ramas)
  const red = ramasVista === redBase.ramas ? redBase : { ...redBase, ramas: ramasVista }
  /** De qué nodo son las propuestas que se ven: al pasar a otro, las que se van siguen siendo del anterior (20/12). */
  const ramasDe = useRef<string | null>(null)
  if (redBase.ramas && idea) ramasDe.current = idea.id
  /** El lector de la tarjeta de una categoría (16/12, él): el nodo que se lee, o la lista. */
  const [leyendo, setLeyendo] = useState<string | null>(null)
  const ultimoBorrado = useRef(0)
  /**
   * Plegada en su cabecera y su título, como el panel del nexo (20/12, él: «replegar y desplegar nodos»): se recuerda
   * para todos los nodos; las de al lado se cierran mientras tanto. Dentro de un nexo no: ahí se pliega en su franja.
   * Se queda abajo, donde está (él: «que lo pliegue abajo»). Por pasos y sin parpadeos, con `pliegue.ts`.
   */
  const [nodoPlegadoYa, setNodoPlegadoYa] = useState(() => localStorage.getItem('nodo:tarjetaPlegada') === '1')
  /** Las de al lado, fuera mientras ella se abre: entran después. */
  const [ladosEsperan, setLadosEsperan] = useState(false)
  const caja = useRef<HTMLDivElement>(null)
  const plegandose = useRef(false)
  const guardarPlegado = (si: boolean): void => {
    setNodoPlegadoYa(si)
    localStorage.setItem('nodo:tarjetaPlegada', si ? '1' : '0')
  }
  /** Lo que se apaga y vuelve al plegar y desplegar: todo menos la cabecera y el título (o, sin título, el texto). */
  const loDeDentro = (c: HTMLElement): Element[] => {
    const tit = c.querySelector(':scope > .titulo-nodo') ?? c.querySelector(':scope > .texto')
    return [...c.children].filter((x) => x !== tit && !x.classList.contains('ruta-nodo') && !x.classList.contains('cabeza'))
  }
  const plegarNodo = async (si: boolean): Promise<void> => {
    const c = caja.current
    if (!c || sinMovimiento()) return guardarPlegado(si)
    if (plegandose.current) return
    plegandose.current = true
    try {
      if (si) {
        const lados = [...(c.parentElement?.querySelectorAll(':scope > .tarjeta.lateral') ?? [])]
        const fuera = await irseLados(lados)
        const hechas = await recoger(c, altoCon(c, 'nodo-plegado'), loDeDentro(c), true)
        flushSync(() => guardarPlegado(true))
        cancelar([...hechas, ...fuera])
      } else {
        const alto = c.getBoundingClientRect().height
        flushSync(() => {
          setLadosEsperan(true)
          guardarPlegado(false)
        })
        await abrir(c, alto, loDeDentro(c), true)
        setLadosEsperan(false)
      }
    } finally {
      plegandose.current = false
    }
  }
  /** El primer clic en Borrar pregunta «¿Seguro?» (20/12, él: como en el resto); se olvida a los 3 s o al cambiar de nodo. */
  const [confirmarBorrar, setConfirmarBorrar] = useState(false)
  useEffect(() => {
    if (!confirmarBorrar) return
    const reloj = setTimeout(() => setConfirmarBorrar(false), 3000)
    return () => clearTimeout(reloj)
  }, [confirmarBorrar])
  useEffect(() => setConfirmarBorrar(false), [ideaActual?.id])
  // Se entra leyendo, en el carrusel (16/12: «quiero ver el carrusel de nodos»). Cada saco por su lado (16/12:
  // «no es lo mismo una categoría que una subcategoría»): solo los de la categoría misma; los de una
  // subcategoría se leen entrando en ella, con su chip o en el lienzo.
  /** La subcategoría que enseña el chip (16/12). */
  const [subVista, setSubVista] = useState(0)
  const listaGrupo = grupo ? grupo.nodos : []
  const enLector = !idea && listaGrupo.length > 0 ? Math.max(0, listaGrupo.findIndex((n) => n.id === leyendo)) : -1
  const moverLector = (paso: number): void => {
    if (enLector < 0 || listaGrupo.length < 2) return
    setLeyendo(listaGrupo[(enLector + paso + listaGrupo.length) % listaGrupo.length].id)
  }
  // Otra categoría o subcategoría: empieza por su primer nodo, en el carrusel.
  useEffect(() => {
    setLeyendo(null)
    setSubVista(0)
  }, [grupo?.nombre])
  // El nodo que se lee brilla en la galaxia (16/12: «con cada nota que esté viendo en el carrusel, tiene que
  // brillar su nodo correspondiente»).
  const idLeyendo = enLector >= 0 ? listaGrupo[enLector].id : undefined
  useEffect(() => {
    if (!idLeyendo) return
    alEncender?.(idLeyendo)
    return () => alEncender?.(null)
  }, [idLeyendo])
  // La subcategoría del chip brilla en la galaxia, y cambia con ‹ › (16/12: «al cambiar entre
  // subcategorías no veo que se iluminen en el lienzo»).
  // Leyendo un nodo de una subcategoría desde su categoría (23/12), brilla la suya.
  const ramaVista = !idea || enCategoria ? (grupo?.secciones.find((x) => x.nodos.some((n) => n.id === idea?.id)) ?? grupo?.secciones[subVista])?.id : undefined
  useEffect(() => {
    if (!ramaVista) return
    alEncenderRama?.(ramaVista)
    return () => alEncenderRama?.(null)
  }, [ramaVista])
  // Leyendo, ← y → pasan de nodo (antes que los atajos de la red). Con lo último por una referencia: así
  // la escucha se pone una vez y no en cada repintado (18/12).
  const mover = useRef(moverLector)
  mover.current = moverLector
  useEffect(() => {
    if (enLector < 0) return
    const tecla = (e: KeyboardEvent): void => {
      const el = e.target as HTMLElement | null
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) return
      if (e.ctrlKey || e.altKey || e.metaKey) return
      if (e.key === 'ArrowLeft') mover.current(-1)
      else if (e.key === 'ArrowRight') mover.current(1)
      else return
      e.preventDefault()
      e.stopPropagation()
    }
    window.addEventListener('keydown', tecla, true)
    return () => window.removeEventListener('keydown', tecla, true)
  }, [enLector < 0])
  /** Aceptando una propuesta: no se puede pulsar otra a la vez. */
  const [aceptando, setAceptando] = useState(false)
  /** Los nodos con sus propuestas plegadas (20/12, él: «por si me gustan pero quiero volver luego a verlas»):
   *  la tarjeta se queda en su cabecera; las propuestas siguen guardadas. Dura lo que la app esté abierta. */
  const [plegadas, setPlegadas] = useState<Set<string>>(() => new Set())
  // Saliendo al pasar a otro nodo, plegadas o no según el suyo (20/12, él: se desplegaban un momento al cambiar).
  const propuestasPlegadas = !!idea && plegadas.has(salenRamas && ramasDe.current ? ramasDe.current : idea.id)
  const plegarPropuestas = (plegar: boolean): void => {
    if (!idea) return
    const id = idea.id
    void cambiarFranja(caja.current?.parentElement?.querySelector(':scope > .tarjeta.propuestas'), () =>
      flushSync(() =>
        setPlegadas((p) => {
          const n = new Set(p)
          if (plegar) n.add(id)
          else n.delete(id)
          return n
        })
      )
    )
  }
  /** «Unido a» plegada (20/12, él: «plegar la tarjeta como en la de las propuestas»). Para todos los nodos y guardada
   *  entre arranques: es cómo quiere ver la tarjeta, no algo de un nodo. */
  const [unidosPlegada, setUnidosPlegada] = useState(() => localStorage.getItem('tarjeta:unidosPlegada') === '1')
  const plegarUnidos = (plegar: boolean): void => {
    localStorage.setItem('tarjeta:unidosPlegada', plegar ? '1' : '0')
    void cambiarFranja(caja.current?.parentElement?.querySelector(':scope > .tarjeta.unidos'), () => flushSync(() => setUnidosPlegada(plegar)))
  }
  /** Las propuestas elegidas con un clic (20/12, él): se bordean en verde y «Aceptar» apunta solo esas. */
  const [elegidas, setElegidas] = useState<Set<string>>(() => new Set())
  const clavePropuestas = red.ramas?.propuestas.map((p) => p.texto).join('\n') ?? ''
  // Si cambia la lista (nuevas, aceptadas, otro nodo), se olvidan las que ya no están.
  useEffect(() => {
    setElegidas((e) => {
      const hay = new Set(clavePropuestas.split('\n'))
      const quedan = [...e].filter((t) => hay.has(t))
      return quedan.length === e.size ? e : new Set(quedan)
    })
  }, [clavePropuestas])
  const [editando, setEditando] = useState(false)
  const [borrador, setBorrador] = useState('')
  /** Tras editar una idea con tema: ¿se vuelve a clasificar o se queda donde está? */
  const [preguntar, setPreguntar] = useState(false)
  const [error, setError] = useState<string | null>(null)
  /** Recién copiada: el icono pasa a ser una marca un momento. */
  const [copiada, setCopiada] = useState(false)
  /** Cambiando la categoría desde un chip: el id del tema que se cambia ('' si estaba sin clasificar). */
  const [cambiando, setCambiando] = useState<string | null>(null)
  const campo = useRef<HTMLTextAreaElement>(null)
  // Al editar, «#» al principio saca las categorías, como al apuntar (16/12: «editar una nota no deja
  // añadir una categoría manual»): «#Tema#» o «#Tema/Subtema#» la lleva a esa categoría al guardar.
  const [cursorEd, setCursorEd] = useState(0)
  const [activaEd, setActivaEd] = useState(0)
  const [sinListaEd, setSinListaEd] = useState(false)
  const consultaEd = useMemo(() => {
    const m = /^\s*#([^#\n]*)$/.exec(borrador.slice(0, cursorEd))
    return m ? m[1] : null
  }, [borrador, cursorEd])
  const sugerenciasEd = useMemo(() => {
    if (consultaEd === null || sinListaEd) return []
    const comparable = (s: string): string => normalizar(s).replace(/\s*\/\s*/g, '/')
    const q = comparable(consultaEd)
    const fuera: { tema: string; subtema: string; color: string }[] = []
    for (const t of temas) {
      if (comparable(t.nombre).includes(q)) fuera.push({ tema: t.nombre, subtema: '', color: t.color })
      for (const s of t.subtemas) if (comparable(`${t.nombre}/${s.nombre}`).includes(q)) fuera.push({ tema: t.nombre, subtema: s.nombre, color: t.color })
    }
    return fuera
  }, [consultaEd, sinListaEd, temas])
  const elegidaEd = Math.min(activaEd, Math.max(0, sugerenciasEd.length - 1))
  const elegirEd = (s: { tema: string; subtema: string }): void => {
    const etiqueta = `#${s.subtema ? `${s.tema}/${s.subtema}` : s.tema}# `
    const linea = borrador.indexOf('\n')
    const finLinea = linea < 0 ? borrador.length : linea
    const cierre = borrador.indexOf('#', cursorEd)
    const fin = cierre >= 0 && cierre < finLinea ? cierre + 1 : cursorEd
    setBorrador(etiqueta + borrador.slice(fin).replace(/^[ \t]+/, ''))
    setCursorEd(etiqueta.length)
    setActivaEd(0)
    requestAnimationFrame(() => campo.current?.setSelectionRange(etiqueta.length, etiqueta.length))
  }
  // La lista sigue a la elegida con las flechas.
  const listaEd = useRef<HTMLUListElement>(null)
  useEffect(() => {
    listaEd.current?.querySelector('.activa')?.scrollIntoView({ block: 'nearest' })
  }, [elegidaEd])

  // Otra idea: fuera lo que estuviera a medias.
  useEffect(() => {
    setEditando(false)
    setPreguntar(false)
    setCopiada(false)
    setCambiando(null)
    setError(null)
  }, [idea?.id])

  useEffect(() => {
    if (!copiada) return
    const reloj = setTimeout(() => setCopiada(false), 1500)
    return () => clearTimeout(reloj)
  }, [copiada])

  useEffect(() => {
    if (editando) campo.current?.focus()
  }, [editando])

  if (!idea) {
    // Sin ideas no hay nada que leer: el atajo ya se ve abajo a la izquierda.
    if (!hayIdeas) return null
    const total = grupo ? grupo.nodos.length + grupo.secciones.reduce((t, x) => t + x.nodos.length, 0) : 0
    if (grupo && total > 0) {
      const n = enLector >= 0 ? listaGrupo[enLector] : null
      return (
          <div className="tarjeta grupo lector anima" role="region" aria-label={n ? t('Leyendo {nodo}, de {grupo}', { nodo: n.texto, grupo: grupo.nombre }) : t('{grupo}, sin nodos sueltos', { grupo: grupo.nombre })}>
            <div className="cabeza-grupo">
              {/* Fuera de un nexo, la categoría va por su cuenta (16/12: «el nexo es una zona de control»): su nombre y ya. */}
              <i style={{ background: grupo.color, color: grupo.color }} />
              <span className="nombre">{enFrase(grupo.nombre)}</span>
              {/* Siempre, aunque haya uno solo: «1 / 1» con las flechas apagadas (16/12). */}
              <div className="pasar">
                  <button type="button" className="flecha" disabled={listaGrupo.length < 2} aria-label={t('Nodo anterior (←)')} title={t('Anterior (←)')} onClick={() => moverLector(-1)}>
                    ‹
                  </button>
                  <span>
                    {n ? enLector + 1 : 0} / {listaGrupo.length}
                  </span>
                  <button type="button" className="flecha" disabled={listaGrupo.length < 2} aria-label={t('Nodo siguiente (→)')} title={t('Siguiente (→)')} onClick={() => moverLector(1)}>
                    ›
                  </button>
                </div>
            </div>
            {/* En una subcategoría, su categoría en un chip, debajo (al revés que las subcategorías en la
                categoría, 16/12): pulsarlo vuelve a ella. */}
            {grupo.padre && (
              <div className="subcategorias">
                <button type="button" className="chip-sub" style={{ '--tema': grupo.color } as React.CSSProperties} title={t('Volver a {nombre}', { nombre: enFrase(grupo.padre.nombre) })} onClick={() => alIrCategoria?.(grupo.padre!.id)}>
                  <i style={{ background: grupo.color, color: grupo.color }} />
                  <span className="corta">{enFrase(grupo.padre.nombre)}</span>
                </button>
              </div>
            )}
            {/* Su chip navega como el de la categoría padre: pulsarlo es entrar en la subcategoría, como en el
                lienzo; ‹ › solo cambian cuál enseña (16/12). */}
            <Subcategorias
              subs={grupo.secciones.map((x) => ({ id: x.id, nombre: x.nombre, n: x.nodos.length }))}
              i={subVista}
              activa={false}
              color={grupo.color}
              alPulsar={(k) => alIrSubcategoria?.(grupo.secciones[k].id)}
              alCambiar={setSubVista}
            />
            <div className="fecha">
              {n && fechaCorta(n.fecha)}
              {n?.hecha && <span className="hecha">✓ {t('Hecho')}</span>}
            </div>
            {!n ? (
              <span className="texto vacio">{t('No tiene nodos sueltos: están en sus subcategorías.')}</span>
            ) : n.completo ? (
              <TextoConEnlaces texto={n.completo} />
            ) : (
              <span className="texto vacio">{t('Nodo de voz')}</span>
            )}
          </div>
        )
    }
    // Sin nodo elegido no hay tarjeta (20/12, él: el «Pulsa un nodo para leerlo» sobraba).
    return null
  }

  const guardar = async (): Promise<void> => {
    if (!borrador.trim()) return
    try {
      const cambiada = borrador.trim() !== idea.texto.trim()
      await window.brain.ideas.editar(idea.id, borrador)
      setEditando(false)
      setError(null)
      // Con su categoría puesta a mano, no se pregunta si reclasificarla.
      if (cambiada && idea.temas.length > 0 && !leerEtiqueta(borrador)) setPreguntar(true)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  const reclasificar = async (): Promise<void> => {
    setPreguntar(false)
    try {
      await window.brain.ideas.reclasificar(idea.id)
      await window.brain.clasificar.empezar()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  const copiar = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(idea.texto)
      setCopiada(true)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  const cambiarCategoria = async (tema: string, subtema: string): Promise<void> => {
    const viejo = cambiando || null
    setCambiando(null)
    try {
      await window.brain.ideas.cambiarCategoria(idea.id, viejo, tema, subtema)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  const marcarHecha = async (): Promise<void> => {
    if (!idea.hecha) sonar('hecho')
    try {
      await window.brain.ideas.marcarHecha(idea.id, !idea.hecha)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  /** Fijar, quitar el aviso o quitar la marca de parecida. */
  const hacer = async (fn: () => Promise<unknown>): Promise<void> => {
    try {
      await fn()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  /** Con dos clics: el primero pregunta, el segundo lo manda a la papelera, que lo guarda 24 h. */
  const borrar = async (): Promise<void> => {
    // Un doble clic no vale como confirmación (19/12: el segundo clic caía ya sobre otro nodo).
    if (performance.now() - ultimoBorrado.current < 400) return
    ultimoBorrado.current = performance.now()
    if (!confirmarBorrar) return setConfirmarBorrar(true)
    setConfirmarBorrar(false)
    try {
      await alBorrar(idea.id)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  const suyos = idea.temas.map((id) => temas.find((t) => t.id === id)).filter((t): t is Tema => !!t)
  /** La categoría de la cabecera (20/12): leyendo desde una, esa; si no, la primera del nodo. */
  const deGrupo = enCategoria && grupo ? enFrase(grupo.padre?.nombre ?? grupo.nombre) : null
  const principal = suyos.find((t) => deGrupo !== null && enFrase(t.nombre) === deGrupo) ?? suyos[0]
  const subPrincipal = enRama && enRama.tema === principal?.id ? enRama : principal?.subtemas.find((x) => x.id === idea.subtemas[principal.id])
  /** Hecho y de un nexo con el desarrollo concluido (20/12, él): ya no se deshace, ni se edita, ni se borra. */
  const sinDeshacer = !!idea.hecha && !!red.nexo?.concluido
  /** Leído dentro de un nexo concluido (20/12, él): pedir ideas, la chincheta y el candado, a la vista pero deshabilitados. */
  const nexoCerrado = enNexo && !!red.nexo?.concluido
  /** Plegada de verdad (editando, nunca); y las de al lado, fuera mientras tanto. */
  const nodoPlegado = nodoPlegadoYa && !enNexo && !editando
  const plegable = !enNexo && !editando
  const lados = (lado: React.JSX.Element): React.JSX.Element | null => (plegable && (nodoPlegado || ladosEsperan) ? null : lado)

  return (
    <>
    <div
      ref={caja}
      className={`tarjeta anima${enCategoria ? ' en-categoria' : ''}${enNexo ? ' en-nexo' : ''}${despliega ? ' despliega' : ''}${saleNodo ? ' saliendo' : ''}${nodoPlegado ? ' nodo-plegado' : ''}`}
      // Plegada, el título (o el texto, sin título) la despliega.
      onClick={
        nodoPlegado
          ? (e) => {
              if ((e.target as Element).closest('.titulo-nodo, .texto')?.parentElement === e.currentTarget) void plegarNodo(false)
            }
          : undefined
      }
    >
      {/* La misma cabecera desde el nodo, la subcategoría o la categoría (20/12, él: «más coherente»): dónde vive el
          nodo, «● Categoría › Subcategoría», que lleva a ellas; y a la derecha, la ✓ si está hecho. */}
      <div className="ruta-nodo">
        <div className="cabeza-grupo">
          {principal ? (
            <>
              <i style={{ background: principal.color, color: principal.color }} />
              <button type="button" className={subPrincipal ? 'ruta-padre' : 'ruta-padre ultima'} disabled={enNexo} title={enNexo ? undefined : t('Ir a {nombre}', { nombre: enFrase(principal.nombre) })} onClick={() => alIrCategoria?.(principal.id)}>
                {enFrase(principal.nombre)}
              </button>
              {subPrincipal && (
                <>
                  <span className="ruta-sep" aria-hidden="true">›</span>
                  <button type="button" className="ruta-padre ultima" disabled={enNexo} title={enNexo ? undefined : t('Ir a {nombre}', { nombre: enFrase(subPrincipal.nombre) })} onClick={() => alIrSubDelNodo?.(principal.id, idea.id)}>
                    {enFrase(subPrincipal.nombre)}
                  </button>
                </>
              )}
            </>
          ) : (
            <>
              <i style={{ background: '#5d5d66', color: '#5d5d66' }} />
              {/* Sin categoría, como hacía su chip: pulsarlo abre la lista para elegirla. */}
              <button type="button" className="ruta-padre ultima" title={t('Elegir categoría')} disabled={editando} onClick={() => setCambiando('')}>
                {t('sin clasificar')}
              </button>
            </>
          )}
          {idea.hecha && (
            <span className="hecha" title={t('Hecho')} aria-label={t('Hecho')}>
              <svg width="13" height="13" viewBox="0 0 11 11" aria-hidden="true">
                <path d="M2 5.7 4.3 8 9 3.2" stroke="currentColor" strokeWidth="1.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
          )}
          {/* Fuera de un nexo, plegarla en su título, como el panel del nexo (20/12, él). */}
          {plegable && (
            <button type="button" className="flecha plegar panel" aria-label={nodoPlegado ? t('Desplegar el nodo') : t('Plegar el nodo')} aria-expanded={!nodoPlegado} title={nodoPlegado ? t('Desplegar') : t('Plegar')} onClick={() => void plegarNodo(!nodoPlegado)}>
              <IconoPlegar plegada={nodoPlegado} />
            </button>
          )}
          {/* En un nexo, plegarla en su franja, arriba a la derecha (20/12, él: «arriba en la cabecera»). */}
          {alPlegar && (
            <button type="button" className="flecha plegar" aria-label={t('Plegar «Sus nodos»')} aria-expanded={true} title={t('Plegar «Sus nodos»')} onClick={alPlegar}>
              <IconoPlegar plegada={false} />
            </button>
          )}
        </div>
      </div>
      <div className="cabeza">
        <span className="fecha">
          {fechaCorta(idea.fecha)}
          {idea.audio && (
            <span className="voz">
              <svg width="12" height="11" viewBox="0 0 12 11" aria-hidden="true">
                <path d="M1 5.5h0M3.5 3v5M6 1v9M8.5 3.5v4M11 5v1" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
              </svg>
              {t('Voz')}
            </span>
          )}
          {idea.hecha && ocultaHechas && <span className="se-oculta">· {t('se oculta al cerrarla')}</span>}
        </span>
        {/* Siempre, aunque haya uno solo: «1 / 1» con las flechas apagadas (20/12, él), como en la tarjeta de la categoría. */}
        {!editando && (
          <div className="pasar">
            <button type="button" className="flecha" disabled={total < 2} aria-label={t('Nodo anterior de la categoría (←)')} title={t('Anterior (←)')} onClick={() => alPasar(-1)}>
              ‹
            </button>
            <span>
              {Math.min(posicion + 1, Math.max(total, 1))} / {Math.max(total, 1)}
            </span>
            <button type="button" className="flecha" disabled={total < 2} aria-label={t('Nodo siguiente de la categoría (→)')} title={t('Siguiente (→)')} onClick={() => alPasar(1)}>
              ›
            </button>
          </div>
        )}
        {!editando && (
          <div className="pasar copiar">
            {/* Las ideas de Claude, solo si las pide (20/12), la primera y en naranja Claude: enciende «Claude propone» y, encendido, lo apaga y las descarta. */}
            {/* Con Claude apagado sigue a la vista, pero deshabilitada (20/12, él). */}
            {/* Con el nodo hecho, también a la vista pero deshabilitada (20/12, él). */}
            {!!idea.texto.trim() && (
              <button
                type="button"
                className={!red.usarClaude || nexoCerrado || (idea.hecha && !red.ramas) ? 'flecha ideas sin-claude' : red.ramas?.cargando ? 'flecha ideas on girando' : red.ramas ? 'flecha ideas on' : 'flecha ideas'}
                aria-pressed={!!red.ramas}
                disabled={!red.usarClaude || nexoCerrado || !!red.ramas?.cargando || (!!idea.hecha && !red.ramas)}
                aria-label={!red.usarClaude ? t('Pedir ideas a Claude (Claude está apagado en los ajustes)') : red.ramas ? t('Quitar las ideas de Claude') : idea.hecha ? t('Pedir ideas a Claude (el nodo ya está hecho)') : t('Pedirle ideas a Claude para este nodo')}
                title={!red.usarClaude ? t('Claude está apagado en los ajustes') : nexoCerrado ? t('El nexo está concluido') : red.ramas?.cargando ? t('Pensando ideas…') : red.ramas ? t('Quitar las ideas') : idea.hecha ? t('El nodo ya está hecho') : t('Pedir ideas a Claude')}
                onClick={red.ramas ? red.alCerrarRamas : red.alPedirIdeas}
              >
                <Icono que="proponer" tam={13} />
              </button>
            )}
            <button
              type="button"
              className={idea.fijada ? 'flecha fijada' : 'flecha'}
              aria-pressed={!!idea.fijada}
              disabled={nexoCerrado}
              aria-label={idea.fijada ? t('Soltar el nodo') : t('Fijar el nodo')}
              title={nexoCerrado ? t('El nexo está concluido') : idea.fijada ? t('Soltar') : t('Fijar')}
              onClick={() => void hacer(() => window.brain.ideas.fijar(idea.id, !idea.fijada))}
            >
              <Chincheta llena={!!idea.fijada} />
            </button>
            <button
              type="button"
              className={idea.bloqueada ? 'flecha bloqueada' : 'flecha'}
              aria-pressed={!!idea.bloqueada}
              disabled={nexoCerrado}
              aria-label={idea.bloqueada ? t('Desbloquear el nodo') : t('Bloquear el nodo: no se borra mientras lo esté')}
              title={nexoCerrado ? t('El nexo está concluido') : idea.bloqueada ? t('Desbloquear') : t('Bloquear')}
              onClick={() => void hacer(() => window.brain.ideas.bloquear(idea.id, !idea.bloqueada))}
            >
              <Candado cerrado={!!idea.bloqueada} />
            </button>
            {idea.texto && (
              <button
                type="button"
                className="flecha"
                aria-label={copiada ? t('Copiado') : t('Copiar el texto')}
                title={copiada ? t('Copiado') : t('Copiar')}
                onClick={() => void copiar()}
              >
                {copiada ? (
                  <svg width="13" height="13" viewBox="0 0 13 13" aria-hidden="true">
                    <path d="M2.5 6.8 5.2 9.4 10.5 3.8" stroke="currentColor" strokeWidth="1.3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                ) : (
                  <svg width="13" height="13" viewBox="0 0 13 13" aria-hidden="true">
                    <rect x="4.15" y="4.15" width="7.2" height="7.2" rx="1.4" stroke="currentColor" strokeWidth="1.2" fill="none" />
                    <path d="M8.85 2.6V2.4a1.4 1.4 0 0 0-1.4-1.4H2.4A1.4 1.4 0 0 0 1 2.4v5.05a1.4 1.4 0 0 0 1.4 1.4h.2" stroke="currentColor" strokeWidth="1.2" fill="none" />
                  </svg>
                )}
              </button>
            )}
          </div>
        )}
      </div>
      {editando ? (
        <>
          <label htmlFor="editar" className="sr">
            {t('Texto del nodo')}
          </label>
          <textarea
            id="editar"
            ref={campo}
            spellCheck
            lang={idioma()}
            maxLength={Math.max(MAX_TEXTO, idea.texto.length) + (leerEtiqueta(borrador)?.largo ?? 0)}
            value={borrador}
            aria-autocomplete="list"
            aria-expanded={sugerenciasEd.length > 0}
            onChange={(e) => {
              setBorrador(e.target.value)
              setCursorEd(e.target.selectionStart)
              setActivaEd(0)
              setSinListaEd(false)
            }}
            onSelect={(e) => setCursorEd(e.currentTarget.selectionStart)}
            onKeyDown={(e) => {
              if (sugerenciasEd.length > 0) {
                if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                  e.preventDefault()
                  e.stopPropagation()
                  const n = sugerenciasEd.length
                  setActivaEd((elegidaEd + (e.key === 'ArrowDown' ? 1 : -1) + n) % n)
                  return
                }
                if (e.key === 'Tab' || (e.key === 'Enter' && !e.ctrlKey)) {
                  e.preventDefault()
                  elegirEd(sugerenciasEd[elegidaEd])
                  return
                }
                if (e.key === 'Escape') {
                  e.preventDefault()
                  e.stopPropagation()
                  setSinListaEd(true)
                  return
                }
              }
              if (e.key === 'Escape') {
                e.preventDefault()
                setEditando(false)
              } else if (e.key === 'Enter' && e.ctrlKey) {
                e.preventDefault()
                void guardar()
              }
            }}
          />
          {sugerenciasEd.length > 0 && (
            <ul ref={listaEd} className="categorias" role="listbox" aria-label={t('Categorías')}>
              {sugerenciasEd.map((x, i) => (
                <li
                  key={`${x.tema}/${x.subtema}`}
                  role="option"
                  aria-selected={i === elegidaEd}
                  className={i === elegidaEd ? 'activa' : undefined}
                  onMouseEnter={() => setActivaEd(i)}
                  onMouseDown={(e) => {
                    e.preventDefault()
                    elegirEd(x)
                  }}
                >
                  <i style={{ background: x.color, color: x.color }} />
                  {x.tema}
                  {x.subtema && <span className="sub">/ {x.subtema}</span>}
                </li>
              ))}
            </ul>
          )}
          <span className="pista-editar">{t('Empieza por «#» para cambiar su categoría.')}</span>
        </>
      ) : idea.texto ? (
        <>
          {titulo && titulo !== idea.texto && (
            // Del color de su categoría (17/12).
            <h3 className="titulo-nodo" style={suyos[0] ? { color: suyos[0].color } : undefined}>
              {titulo}
            </h3>
          )}
          <TextoConEnlaces texto={idea.texto} />
        </>
      ) : (
        <span className="texto vacio">{t('Nodo de voz')}</span>
      )}
      {idea.audio && !editando && <Reproductor key={idea.id} id={idea.id} duracion={idea.duracion ?? 0} />}
      {idea.adjuntos?.length && !editando ? <Adjuntos key={idea.id} id={idea.id} archivos={idea.adjuntos} alError={setError} /> : null}
      {idea.aviso && !editando && (
        <div className={idea.avisada ? 'linea-nota pasada' : 'linea-nota'}>
          <Reloj />
          <span>
            {idea.avisada
              ? t('Avisó {cuando}', { cuando: textoAvisoCorto(idea.aviso) })
              : idea.avisoLuego
                ? t('{cuando} y {luego}', { cuando: textoAvisoCorto(idea.aviso), luego: textoAvisoCorto(idea.avisoLuego) })
                : textoAvisoCorto(idea.aviso)}
          </span>
          <button type="button" className="enlace" onClick={() => void hacer(() => window.brain.ideas.quitarAviso(idea.id))}>
            {t('Quitar')}
          </button>
        </div>
      )}
      {parecida && !editando && (
        <div className="linea-nota parecida">
          <span className="igual" aria-hidden="true">
            ≈
          </span>
          <span>{parecida.tema ? t('Parecida a otra en {tema}', { tema: enFrase(parecida.tema) }) : t('Parecida a otra')}</span>
          <button type="button" className="enlace" onClick={() => alVer(parecida.id)}>
            {t('Ver')}
          </button>
          <button type="button" className="enlace" title={t('No es el mismo: quitar el aviso')} aria-label={t('No es el mismo: quitar el aviso')} onClick={() => void hacer(() => window.brain.ideas.quitarParecida(idea.id))}>
            ×
          </button>
        </div>
      )}
      {/* Abajo, los chips solo si tiene más de una categoría (20/12): con una, ya la dice la cabecera. La categoría
          se cambia al editar, con «#»; sin categoría, desde la cabecera. */}
      {cambiando !== null ? (
        <ElegirCategoria temas={temas} alElegir={(t, s) => void cambiarCategoria(t, s)} alCerrar={() => setCambiando(null)} />
      ) : suyos.length < 2 ? null : (
        <div className="chips">
          {(
            suyos.map((tm) => {
              const sub = tm.subtemas.find((s) => s.id === idea.subtemas[tm.id])
              return (
                <button type="button" className="chip" key={tm.id} title={t('Cambiar categoría')} disabled={editando} onClick={() => setCambiando(tm.id)} style={{ ['--tema' as string]: tm.color }}>
                  <i style={{ background: tm.color, color: tm.color }} />
                  {enFrase(tm.nombre)}
                  {sub && <span className="sub">· {enFrase(sub.nombre)}</span>}
                </button>
              )
            })
          )}
        </div>
      )}
      {editando && (
        <span className="cuenta">
          <Contador largo={borrador.length} />
        </span>
      )}
      {error && <span className="error">{error}</span>}
      <div className="pie">
        {cambiando !== null ? (
          <button type="button" className="accion" onClick={() => setCambiando(null)}>
            {t('Cancelar')}
          </button>
        ) : preguntar ? (
          <>
            <span className="pregunta">{t('¿Lo vuelves a clasificar?')}</span>
            <button type="button" className="accion" onClick={() => setPreguntar(false)}>
              {t('Dejarlo')}
            </button>
            <button type="button" className="accion principal" onClick={() => void reclasificar()}>
              <Icono que="rehacer" tam={13} />
              {t('Reclasificar')}
            </button>
          </>
        ) : editando ? (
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
            <button
              type="button"
              className={confirmarBorrar ? 'accion peligro aparte confirmar' : 'accion peligro aparte'}
              disabled={!!idea.bloqueada || sinDeshacer}
              title={sinDeshacer ? t('Su nexo está concluido: ya no se puede borrar') : idea.bloqueada ? t('Bloqueado: desbloquéalo para poder borrarlo') : confirmarBorrar ? t('Pulsa otra vez: va a la papelera (24 h)') : t('A la papelera (24 h)')}
              onClick={() => void borrar()}
            >
              <Icono que="borrar" tam={13} />
              {confirmarBorrar ? t('¿Seguro?') : t('Borrar')}
            </button>
            {idea.texto && (
              <button
                type="button"
                className="accion"
                disabled={sinDeshacer}
                title={sinDeshacer ? t('Su nexo está concluido: ya no se puede editar') : undefined}
                onClick={() => {
                  setBorrador(idea.texto)
                  setEditando(true)
                }}
              >
                <Icono que="editar" tam={13} />
                {t('Editar')}
              </button>
            )}
            {/* «Deshacer» (20/12, él, antes «Sin hacer»); con su nexo concluido, a la vista pero deshabilitado. */}
            <button
              type="button"
              className={idea.hecha ? 'accion hecho activo' : 'accion hecho'}
              aria-pressed={!!idea.hecha}
              disabled={sinDeshacer}
              title={sinDeshacer ? t('Su nexo está concluido: ya no se puede deshacer') : undefined}
              onClick={() => void marcarHecha()}
            >
              <Icono que={idea.hecha ? 'deshacer' : 'copiado'} tam={13} />
              {idea.hecha ? t('Deshacer') : t('Hecho')}
            </button>
          </>
        )}
      </div>
    </div>
      {/* Las ideas que propone Claude, en una tarjeta aparte a la izquierda de la del nodo (16/12): la del
          nodo se queda con lo suyo, sin crecer hasta tener que desplazarse. */}
      {red.ramas && !editando && lados(
        <div className={`tarjeta propuestas propone anima lateral${enNexo ? ' en-nexo' : ''}${propuestasPlegadas ? ' plegada' : ''}${saleNodo || salenRamas ? ' saliendo' : ''}`} role="region" aria-label={t('Propuestas')} aria-live="polite">
          {/* Arriba, el título, plegar y «Descartar», como los iconos de la cabecera del nodo (20/12, él). */}
          <div className="propone-cabeza">
            <h4>{t('Propuestas')}</h4>
            <span className="iconos">
            {/* Desplegada, la × primero y plegar a la derecha del todo, junto al nodo (20/12, él); plegada, al revés (CSS). */}
            <button
              type="button"
              className="flecha descartar"
              disabled={red.ramas.cargando || aceptando}
              title={t('Descartar las propuestas')}
              aria-label={t('Descartar las propuestas')}
              onClick={red.alCerrarRamas}
            >
              <Icono que="cerrar" tam={13} />
            </button>
            {/* Como el que pliega el panel de un nexo (18/12, él), pero de lado: se pliega hacia la derecha, hacia el nodo (20/12, él). */}
            <button
              type="button"
              className="flecha plegar"
              aria-label={propuestasPlegadas ? t('Desplegar las propuestas') : t('Plegar las propuestas')}
              aria-expanded={!propuestasPlegadas}
              title={propuestasPlegadas ? t('Desplegar las propuestas') : t('Plegar las propuestas (se guardan para luego)')}
              onClick={() => plegarPropuestas(!propuestasPlegadas)}
            >
              <IconoPlegar plegada={propuestasPlegadas} />
            </button>
            </span>
          </div>
          {red.ramas.error && <span className="error">{red.ramas.error}</span>}
          {/* Solo la lista se desplaza; el título y las acciones se quedan fijos y siempre a la vista (16/12). */}
          <div className="lista-propuestas">
          {/* Pensando (20/12, él): sin texto, huecos con rayas donde van a salir. */}
          {red.ramas.cargando && <PensandoHuecos />}
          {!red.ramas.cargando &&
            red.ramas.propuestas.map((p) => {
              const elegida = elegidas.has(p.texto)
              return (
                // Un bloque por idea, sin botones (20/12, él): un clic la elige (borde verde) y otro la suelta.
                <button
                  type="button"
                  className={elegida ? 'propuesta elegida' : 'propuesta'}
                  key={p.texto}
                  aria-pressed={elegida}
                  disabled={aceptando}
                  onClick={() =>
                    setElegidas((e) => {
                      const n = new Set(e)
                      if (n.has(p.texto)) n.delete(p.texto)
                      else n.add(p.texto)
                      return n
                    })
                  }
                >
                  {p.texto}
                </button>
              )
            })}
          </div>
          {/* Las acciones de las ideas, en su caja (15/12): el pie se queda con Borrar, Hecha y Editar. */}
          <div className="propone-acciones">
            {/* Cambia la lista entera por otras que no repiten las vistas. Con Claude apagado, a la vista pero deshabilitado, como el icono de pedir ideas. */}
            <button
              type="button"
              className="accion"
              disabled={!red.usarClaude || red.ramas.cargando || aceptando}
              onClick={red.alOtras}
              title={red.usarClaude ? t('Cambiarlas por otras ideas de Claude') : t('Claude está apagado en los ajustes')}
            >
              <Icono que="rehacer" tam={13} />
              {t('Nuevas||propuestas')}
            </button>
            {/* En verde, como el borde de las elegidas (20/12, él). Sin ninguna elegida no hace nada (20/12, él). */}
            <button
              type="button"
              className="accion aceptar"
              disabled={red.ramas.cargando || aceptando || elegidas.size === 0}
              title={elegidas.size ? t('Apuntar como nodos las elegidas') : t('Elige al menos una propuesta')}
              onClick={async () => {
                if (!elegidas.size) return
                setAceptando(true)
                for (const p of red.ramas?.propuestas ?? []) if (elegidas.has(p.texto)) await red.alAceptar(p)
                setElegidas(new Set())
                setAceptando(false)
              }}
            >
              <Icono que="todas" tam={13} />
              {elegidas.size ? t('Aceptar {n}', { n: elegidas.size }) : t('Aceptar')}
            </button>
</div>
        </div>
      )}
      {(red.hilos.length > 0 || red.nexo) && !editando && !enNexo && lados(
        <div className={`tarjeta unidos anima lateral${unidosPlegada ? ' plegada' : ''}${red.ramas ? (propuestasPlegadas ? ' con-propone-plegada' : ' con-propone') : ''}${saleNodo ? ' saliendo' : ''}`} role="region" aria-label={t('Unido a')}>
          {/* Como la cabecera de las propuestas (20/12, él): el título y, a la derecha, plegar hacia el nodo. */}
          <div className="unidos-cabeza">
            <h4>{t('Unido a')}</h4>
            <button
              type="button"
              className="flecha plegar"
              aria-label={unidosPlegada ? t('Desplegar «Unido a»') : t('Plegar «Unido a»')}
              aria-expanded={!unidosPlegada}
              title={unidosPlegada ? t('Desplegar «Unido a»') : t('Plegar «Unido a»')}
              onClick={() => plegarUnidos(!unidosPlegada)}
            >
              <IconoPlegar plegada={unidosPlegada} />
            </button>
          </div>
          {/* Plegada, lo que tiene dentro de un vistazo (20/12, él): su nexo con el hexágono y un punto por unido, con su color. */}
          <div className="puntos-plegada" aria-hidden="true">
            {red.nexo && <Hexagono tam={8} />}
            {red.hilos.map((h) => (
              <i key={h.otra.id} style={{ background: h.color, color: h.color }} />
            ))}
          </div>
          {/* En su menú, a la izquierda, como «Claude propone» (18/12, él): todos, con su barra si no caben. */}
          <div className="lista-unidos">
          {/* Lo primero, su nexo: es de él, no solo tiene que ver. */}
          {red.nexo && (
            <div className="hilo su-nexo">
              <span className="hex"><Hexagono tam={8} /></span>
              <button type="button" className="ir" title={t('Ir a su nexo')} onClick={() => red.alNexo?.(red.nexo!.id)}>
                <span className="t">{red.nexo.titulo}</span>
                {/* De qué va (20/12, él): su miniresumen, cuando Claude lo tenga. */}
                {red.nexo.resumen && <span className="m">{red.nexo.resumen}</span>}
              </button>
            </div>
          )}
          {red.hilos.map((h) => (
            <div className="hilo" key={h.otra.id}>
              <i style={{ background: h.color, color: h.color }} />
              <button type="button" className="ir" title={t('Abrir ese nodo')} onClick={() => alVer(h.otra.id)} onMouseEnter={() => alEncenderHilo?.(h.otra.id)} onMouseLeave={() => alEncenderHilo?.(null)} onFocus={() => alEncenderHilo?.(h.otra.id)} onBlur={() => alEncenderHilo?.(null)}>
                <span className="t">{h.otra.texto || t('Nodo de voz')}</span>
                {/* Una propuesta aceptada, con su miniresumen (20/12, él: «este nodo es su siguiente paso» era vago);
                    los demás, con el porqué de Claude. */}
                {h.rama && h.resumen ? <span className="m">{h.resumen}</span> : h.motivo && <span className="m">{textoDelHilo(h)}</span>}
                {/* De quién se habla: del otro nodo, no de este (19/12: se leía como si este fuera del nexo). */}
                {h.enNexo && <span className="en-nexo">⬢ {t('ese nodo es del nexo «{nexo}»', { nexo: h.enNexo })}</span>}
              </button>
            </div>
          ))}
          </div>
        </div>
      )}
    </>
  )
}
