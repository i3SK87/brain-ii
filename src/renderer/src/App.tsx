import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { EstadoClasificar, Galaxia, Idea, InfoTerminal, Propuesta, Sintesis } from '@shared/tipos'
import { acortar, curvaFija, hilosDe, ramas as abanico, sitioJuntoATema, sitioSintesis, type Caja } from '@shared/red'
import { PanelSintesis } from './piezas/PanelSintesis'
import {
  ALTO,
  ANCHO,
  APAGADA,
  CAMARA_NORMAL,
  CX,
  CY,
  RELOJ_CERO,
  VIAJE,
  ZOOM_ENTRAR,
  PX,
  PY,
  sinCamara,
  sujetar,
  type Sujeta,
  ZOOM_MAX,
  ZOOM_MIN,
  anclaTema,
  anclaRama,
  crearPolvo,
  escena,
  normalizar,
  fijadasPrimero,
  giroPolvo,
  type Camara,
  type Escena,
  type IdeaEnEscena,
  type RamaEnEscena,
  type Llegada,
  type Punto,
  type Reloj,
  ordenPorFecha,
} from '@shared/galaxia'
import { Actualizacion } from './piezas/Actualizacion'
import { Ajustes } from './piezas/Ajustes'
import { Papelera } from './piezas/Papelera'
import { Consejos } from './piezas/Consejos'
import { Bienvenida, type EstadoClaude } from './piezas/Bienvenida'
import { MedidorUso } from './piezas/Uso'
import { Lista } from './piezas/Lista'
import { sinHechas } from '@shared/vista'
import { Atajo } from './piezas/Atajo'
import { Buscador } from './piezas/Buscador'
import { Logo } from './piezas/Logo'
import { Tarjeta } from './piezas/Tarjeta'
import { Terminal, textoEstado as queHaceClaude } from './piezas/Terminal'
import calavera from './recursos/calavera.webp'

const POLVO = crearPolvo()

/** Las motas del fondo, siempre las mismas: se pintan una vez y luego solo gira su capa. */
const Polvo = memo(function Polvo(): React.JSX.Element {
  return (
    <>
      {POLVO.map((m, i) => (
        <circle
          key={i}
          cx={m.px.toFixed(1)}
          cy={m.py.toFixed(1)}
          r={(m.r / 0.8).toFixed(2)}
          fill="#ffffff"
          fillOpacity={m.o.toFixed(2)}
          style={{ animation: `tw ${m.dur.toFixed(1)}s ease-in-out ${m.del.toFixed(1)}s infinite` }}
        />
      ))}
    </>
  )
})
/** Lo mínimo entre dos fotogramas, en ms: unos 30 por segundo (el movimiento es lento y así gasta poco). */
const MINIMO_MS = 31
/** Lo rápido que la cámara alcanza su sitio (más, más rápido). */
const CAMARA_RAPIDEZ = 6
/** Lo que tarda la cámara en entrar en un tema o en salir, en segundos. */
const VIAJE_CAMARA = 1.3
/** Arranca y frena despacio. */
const suaveCamara = (p: number): number => (1 - Math.cos(Math.PI * p)) / 2
/** Lo que tarda una nota o un hexágono soltado en volver a su órbita, en segundos. */
const SOLTAR_DURA = 0.45

/**
 * Los grupos (categorías) que se paran con el ratón encima de un nodo: los de
 * la nota, o los de las notas de un hexágono (y de sus uniones, si es una
 * unión de uniones).
 */
function gruposDe(g: Galaxia, id: string | null): Set<string> {
  const fuera = new Set<string>()
  if (!id) return fuera
  // Encima de una categoría o una subcategoría: se para su categoría (15/12, él).
  if (id.startsWith('tema:')) return fuera.add(id.slice(5))
  const temasDe = (nota: string): void => g.ideas.find((i) => i.id === nota)?.temas.forEach((t) => fuera.add(t))
  const union = (u: string): void => {
    const s = g.sintesis?.find((x) => x.id === u)
    if (!s) return
    s.de.forEach(temasDe)
    s.uniones?.forEach(union)
  }
  temasDe(id)
  union(id)
  return fuera
}
/** Lo que se acerca o aleja cada pulsación de + y −. */
const PASO_ZOOM = 1.4
/** Lo que tarda en irse el aviso de los temas juntados o renombrados, en ms. */
const AVISO_DURA = 12000
/** El verde del check de las ideas hechas. */
const VERDE_HECHA = '#6fd08c'
/** Lo que dura la estrella fugaz de una idea borrada. */
const FUGAZ = 1.3

/** Una idea borrada, despidiéndose como estrella fugaz. */
interface Fugaz {
  id: string
  x: number
  y: number
  /** Hacia dónde sale disparada (unitario). */
  dx: number
  dy: number
  color: string
  t0: number
}

const acercarse = (a: number, b: number, k: number): number => a + (b - a) * k
const limitarZoom = (z: number): number => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z))

/**
 * Lo que cambia con el tamaño de la ventana, para que quepa en una zona
 * estrecha. El lienzo de 1280 × 800 encoge entero para caber a lo ancho, así
 * que en una ventana estrecha:
 * - `lupa`: los puntos y los nombres crecen dentro del lienzo, para verse en
 *   pantalla como mucho a lo que se ven a 960 de ancho; con la ventana
 *   normal, 1.
 * - `base`: el zoom de partida. La galaxia mide unos 800 × 600 y le sobra
 *   alto, así que se acerca hasta casi llenar el ancho; con la ventana más
 *   ancha que alta, 1.
 */
function medidas(ancho: number, alto: number): { lupa: number; base: number } {
  const s = Math.min(ancho / ANCHO, alto / ALTO)
  const lupa = Math.min(2.2, Math.max(1, 0.75 / s))
  const base = Math.max(1, Math.min(ANCHO / 920, ANCHO / ALTO / (ancho / alto)))
  return { lupa, base }
}

/** Lo que se dice abajo: solo mientras clasifica, si falla o si hay algo que contar. */
/** El color de la red que piensa Claude: las síntesis y las notas elegidas para unir. */
const ORO = '#f0c674'

/** «MÚSICA» → «Música»: los nombres de las subcategorías, en frase. */
function enFrase(nombre: string): string {
  const t = nombre.toLocaleLowerCase('es-ES')
  return t.charAt(0).toLocaleUpperCase('es-ES') + t.slice(1)
}
const HEXAGONO = [0, 60, 120, 180, 240, 300].map((g) => `${(9 * Math.sin((g * Math.PI) / 180)).toFixed(2)},${(-9 * Math.cos((g * Math.PI) / 180)).toFixed(2)}`).join(' ')

function textoEstado(clas: EstadoClasificar): string {
  if (clas.fase === 'clasificando') return clas.que ?? 'Clasificando…'
  if (clas.fase === 'error') return clas.mensaje
  return clas.aviso ?? ''
}

/** Lo que se busca: las ideas cuyo texto, tema o subtema lo contiene. */
function coincidencias(g: Galaxia, consulta: string): Set<string> | null {
  const q = normalizar(consulta.trim())
  if (!q) return null
  const temas = new Map(g.temas.map((t) => [t.id, t]))
  return new Set(
    g.ideas
      .filter((i) => {
        if (normalizar(i.texto).includes(q)) return true
        return i.temas.some((id) => {
          const t = temas.get(id)
          if (!t) return false
          const sub = t.subtemas.find((s) => s.id === i.subtemas[id])
          return normalizar(t.nombre).includes(q) || (!!sub && normalizar(sub.nombre).includes(q))
        })
      })
      .map((i) => i.id)
  )
}

/** El tema por el que se pasa de una idea a otra: el elegido si es suyo; si no, el primero. */
function temaDeNavegacion(idea: Idea, foco: string | null): string | null {
  if (idea.temas.length === 0) return null
  return foco && idea.temas.includes(foco) ? foco : idea.temas[0]
}

/** Dentro de una categoría: la rama o el hexágono en el que se ha entrado (el hexágono, con su encuadre). */
type Subfoco = { tipo: 'rama'; id: string } | { tipo: 'hex'; id: string; ancla: Punto; notas: string[] } | null

export function App(): React.JSX.Element {
  const [galaxia, setGalaxia] = useState<Galaxia>({ ideas: [], temas: [] })
  const [clas, setClas] = useState<EstadoClasificar>({ fase: 'quieto' })
  /** Con Claude (clasifica, junta temas, resume la voz) o sin él (nada sale del equipo). */
  const [usarClaude, setUsarClaude] = useState(true)
  /** Si está Claude Code y con sesión; y la bienvenida con su tutorial, abierta. */
  const [claude, setClaude] = useState<EstadoClaude | null>(null)
  const [bienvenida, setBienvenida] = useState(false)
  const [ajustes, setAjustes] = useState(false)
  /** La galaxia o la lista de todas las notas por fecha. */
  const [modo, setModo] = useState<'galaxia' | 'lista'>('galaxia')
  /** Las hechas, fuera de la galaxia. La galaxia tal cual llega se guarda para volver a enseñarlas. */
  const [ocultarHechas, setOcultarHechas] = useState(false)
  const ocultar = useRef(false)
  const cruda = useRef<Galaxia | null>(null)
  const cerrarAjustes = useCallback(() => setAjustes(false), [])
  const [papelera, setPapelera] = useState(false)
  const cerrarPapelera = useCallback(() => setPapelera(false), [])
  /** El menú del clic derecho en una categoría: dónde sale y si ya se pulsó «Borrar» una vez. */
  /** El menú de una categoría o, con `rama`, el de una de sus ramas. */
  /** El menú del clic derecho: de una categoría, de una rama o (con `cosa`) de un nodo o un hexágono (15/12, él: «acercar y borrar como lo demás»). */
  const [menuTema, setMenuTema] = useState<{ id: string; x: number; y: number; confirmar: boolean; rama?: string; cosa?: { tipo: 'nodo' | 'hex'; abrir: () => void } } | null>(null)
  const [errorMenu, setErrorMenu] = useState<string | null>(null)
  const menu = useRef<HTMLDivElement>(null)
  const [sel, setSel] = useState<string | null>(null)
  /**
   * Expandir a mano una nota: mientras Claude piensa, y lo ya propuesto (para
   * que «Otras ideas» no repita). Lo propuesto se guarda en la nota y llega con
   * la galaxia: brota de ella y se acepta o se descarta en la tarjeta.
   */
  const [ramas, setRamas] = useState<{ origen: string; cargando: boolean; error: string | null; vistas: string[] } | null>(null)
  /** Eligiendo notas para unirlas: al pulsar una nota, entra o sale. */
  /** La síntesis abierta en su panel. */
  const [abierta, setAbierta] = useState<string | null>(null)
  // Claude Code dentro de la app: las terminales vivas, la que se ve y las que esperan sin verse.
  const [terminales, setTerminales] = useState<InfoTerminal[]>([])
  const [terminalVista, setTerminalVista] = useState<string | null>(null)
  const [teEsperan, setTeEsperan] = useState<Set<string>>(new Set())
  const vistaTerminal = useRef<string | null>(null)
  vistaTerminal.current = terminalVista
  useEffect(() => {
    window.brain.terminal.lista().then(setTerminales).catch(() => undefined)
    const poner = (t: InfoTerminal): void => setTerminales((ts) => (ts.some((x) => x.id === t.id) ? ts.map((x) => (x.id === t.id ? t : x)) : [...ts, t]))
    const quitarEspera = (id: string): void =>
      setTeEsperan((s) => {
        if (!s.has(id)) return s
        const n = new Set(s)
        n.delete(id)
        return n
      })
    const fuera = [
      window.brain.terminal.alMostrar((t) => {
        poner(t)
        setTerminalVista(t.id)
        quitarEspera(t.id)
      }),
      window.brain.terminal.alEstado((t) => {
        poner(t)
        // Acaba su turno o pide permiso sin que la estés mirando: aviso en la app.
        if (t.estado !== 'trabaja' && (vistaTerminal.current !== t.id || !document.hasFocus())) setTeEsperan((s) => new Set(s).add(t.id))
        if (t.estado === 'trabaja') quitarEspera(t.id)
      }),
      window.brain.terminal.alCerrada((id) => {
        setTerminales((ts) => ts.filter((x) => x.id !== id))
        setTerminalVista((v) => (v === id ? null : v))
        quitarEspera(id)
      })
    ]
    return () => fuera.forEach((f) => f())
  }, [])
  const verTerminal = (id: string): void => {
    setTerminalVista(id)
    setTeEsperan((s) => {
      const n = new Set(s)
      n.delete(id)
      return n
    })
  }
  /** La nota de «Unida a» o «Sale de» con el ratón encima: su nodo brilla más (14/12). */
  const [encendida, setEncendida] = useState<string | null>(null)
  useEffect(() => setEncendida(null), [sel, abierta])
  const [foco, setFoco] = useState<string | null>(null)
  /** Dentro de la categoría elegida, la subcategoría (rama) o el hexágono en el que se ha entrado. */
  const [subfoco, setSubfoco] = useState<Subfoco>(null)
  const [consulta, setConsulta] = useState('')
  const [arrastrando, setArrastrando] = useState(false)
  const [, setTic] = useState(0)
  const repintar = useCallback(() => setTic((n) => n + 1), [])

  const quieto = useRef(window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const reloj = useRef<Reloj>({ ...RELOJ_CERO, fases: {}, abiertos: {} })
  /** Adónde va la cámara: el zoom y lo que se ha movido respecto a su ancla (el tema elegido o el centro). */
  const vista = useRef({ z: 1, ox: 0, oy: 0 })
  /** Dónde se estaba al entrar en un hexágono: al salir se vuelve justo ahí (15/12, él). */
  const antesDelHex = useRef<{ foco: string | null; subfoco: Subfoco; vista: { z: number; ox: number; oy: number }; ze: number } | null>(null)
  /** El tamaño de la ventana manda en la lupa y en el zoom de partida (`vista.z` va respecto a este). */
  const [{ lupa, base }, setMedidas] = useState(() => medidas(window.innerWidth, window.innerHeight))
  /** Lo más que se puede acercar la red entera sin que un rótulo se salga por los lados (en ventanas estrechas). */
  const [tope, setTope] = useState(Infinity)
  /** La nota o el hexágono que tiene el ratón encima, y lo sujeto (quieto o volviendo). */
  const bajoRaton = useRef<string | null>(null)
  const sujetas = useRef(new Map<string, Sujeta>())
  /** Dónde se pintó cada nota y cada hexágono en el último fotograma, para sujetarlo justo ahí. */
  const sitiosNodos = useRef(new Map<string, Punto>())
  const zoomBase = useRef(base)
  zoomBase.current = Math.max(0.6, Math.min(base, tope))
  /** El zoom al que se entra en el tema elegido (menos que ZOOM_ENTRAR si sus ramas no caben). */
  const zoomEntrada = useRef(ZOOM_ENTRAR)
  /**
   * El zoom con el que se abren las notas: llegar al tema elegido cuenta como
   * ZOOM_ENTRAR aunque se haya entrado con menos, así se abren del todo.
   */
  const zoomDeAire = (): number => {
    const r = camara.current.z / zoomBase.current
    const ze = zoomEntrada.current
    return ze > 1.01 && ze < ZOOM_ENTRAR ? 1 + ((r - 1) * (ZOOM_ENTRAR - 1)) / (ze - 1) : r
  }
  const camara = useRef<Camara>(CAMARA_NORMAL)
  /** Si la cámara va de camino a un tema (o fuera de él): desde dónde y desde cuándo. */
  const viajeCamara = useRef<{ desde: Camara; t0: number } | null>(null)
  const llegadas = useRef<Record<string, Llegada>>({})
  /** Dónde se vio por última vez cada idea sin clasificar: de ahí sale al clasificarse. */
  const enFila = useRef<Record<string, Punto>>({})
  const anterior = useRef<Galaxia | null>(null)
  const ultimaEscena = useRef<Escena | null>(null)
  const puntero = useRef<Punto | null>(null)
  const arrastre = useRef<{ x: number; y: number; ox: number; oy: number; movido: boolean } | null>(null)
  const fugaces = useRef<Fugaz[]>([])
  const lienzo = useRef<SVGSVGElement>(null)
  const buscador = useRef<HTMLInputElement>(null)
  const estado = useRef({ galaxia, foco, subfoco })
  estado.current = { galaxia, foco, subfoco }

  const recibir = useCallback((g: Galaxia) => {
    const antes = anterior.current
    if (antes && !quieto.current) {
      const pendientesAntes = new Set(antes.ideas.filter((i) => i.temas.length === 0).map((i) => i.id))
      let k = 0
      for (const idea of g.ideas) {
        if (idea.temas.length > 0 && pendientesAntes.has(idea.id)) {
          const desde = enFila.current[idea.id] ?? { x: ANCHO / 2, y: ALTO - 84 }
          llegadas.current[idea.id] = { t0: reloj.current.t + k * 0.18, ...desde }
          k++
        }
      }
      // Las que cambian de tema (reclasificadas, cambiadas a mano o de un tema
      // que se ha juntado con otro) viajan desde donde estaban hasta su sitio nuevo.
      const estaban = new Map((ultimaEscena.current?.ideas ?? []).map((n) => [n.id, n]))
      for (const idea of g.ideas) {
        const vieja = antes.ideas.find((i) => i.id === idea.id)
        const n = estaban.get(idea.id)
        if (!vieja || !n || vieja.temas.length === 0 || idea.temas.length === 0) continue
        if ((vieja.reclasificar && !idea.reclasificar) || vieja.temas.join() !== idea.temas.join()) llegadas.current[idea.id] = { t0: reloj.current.t, x: n.x, y: n.y }
      }
    }
    anterior.current = g
    setGalaxia(g)
    setSel((s) => (s && g.ideas.some((i) => i.id === s) ? s : null))
    const f = estado.current.foco
    if (f && !g.temas.some((x) => x.id === f)) setFoco(null)
  }, [])

  useEffect(() => {
    const pintar = (): void => {
      const g = cruda.current
      if (g) recibir(ocultar.current ? sinHechas(g) : g)
    }
    const traer = (): void => {
      window.brain.galaxia.obtener().then((g) => {
        cruda.current = g
        pintar()
      }, (e) => console.error(e))
    }
    const alOcultar = (si: boolean): void => {
      ocultar.current = si
      setOcultarHechas(si)
      pintar()
    }
    window.brain.ajustes.ocultarHechas().then((si) => {
      ocultar.current = si
      setOcultarHechas(si)
      traer()
    }, traer)
    window.brain.clasificar.estado().then(setClas, () => undefined)
    window.brain.ajustes.usarClaude().then(setUsarClaude, () => undefined)
    // La primera vez, si falta Claude Code (o su sesión): la bienvenida con el tutorial.
    Promise.all([window.brain.claude.estado(), window.brain.ajustes.bienvenidaVista(), window.brain.ajustes.usarClaude()]).then(
      ([e, vista, usar]) => {
        setClaude(e)
        if (usar && !vista && !(e.encontrado && e.sesion)) setBienvenida(true)
      },
      () => undefined
    )
    const dejar1 = window.brain.galaxia.alCambiar(traer)
    const dejar2 = window.brain.clasificar.alCambiar(setClas)
    const dejar3 = window.brain.ajustes.alCambiarUsarClaude(setUsarClaude)
    const dejar4 = window.brain.ajustes.alCambiarOcultarHechas(alOcultar)
    // Al pulsar el aviso de una nota: se abre en la tarjeta.
    // De un aviso: una nota, o una unión (`union:<id>`).
    const abrirAviso = (id: string): void => {
      if (id.startsWith('union:')) {
        setSel(null)
        setAbierta(id.slice(6))
      } else setSel(id)
    }
    const dejar5 = window.brain.ideas.alAbrir(abrirAviso)
    window.brain.ideas.porAbrir().then((id) => id && abrirAviso(id), () => undefined)
    return () => {
      dejar1()
      dejar2()
      dejar3()
      dejar4()
      dejar5()
    }
  }, [recibir])

  // Expandir a mano es cosa de una nota: al abrir otra, se olvida (lo propuesto queda guardado en ella).
  useEffect(() => {
    setRamas((r) => (r && r.origen !== sel ? null : r))
  }, [sel])
  // Una síntesis borrada (o una nota que ya no está en la unión) no se queda colgando.
  useEffect(() => {
    setAbierta((a) => (a && !galaxia.sintesis?.some((s) => s.id === a) ? null : a))
  }, [galaxia])

  /** Pide a Claude ideas que salgan de una nota; `vistas`, lo ya propuesto (para no repetir). */
  const expandir = useCallback(async (origen: string, vistas: string[]) => {
    setRamas({ origen, cargando: true, error: null, vistas })
    try {
      const propuestas = await window.brain.red.expandir(origen, vistas)
      setRamas((r) => (r && r.origen === origen ? { ...r, cargando: false, vistas: [...vistas, ...propuestas.map((p) => p.texto)] } : r))
    } catch (e) {
      setRamas((r) => (r && r.origen === origen ? { ...r, cargando: false, error: e instanceof Error ? e.message : String(e) } : r))
    }
  }, [])

  /** Una propuesta pasa a ser nota (unida a la suya) y sale de la lista. */
  const aceptar = useCallback(async (origen: string, p: Propuesta) => {
    try {
      await window.brain.red.aceptar(origen, p.texto, p.motivo)
    } catch (e) {
      setRamas({ origen, cargando: false, error: e instanceof Error ? e.message : String(e), vistas: [] })
    }
  }, [])

  /** Al pulsar una nota: se abre (y se cierra la síntesis que hubiera). */
  const pulsarNota = (id: string): void => {
    setAbierta(null)
    setSel(id)
  }

  // El aviso de los temas juntados o renombrados se va solo al rato.
  useEffect(() => {
    if (clas.fase !== 'quieto' || !clas.aviso) return
    const reloj = setTimeout(() => setClas({ fase: 'quieto' }), AVISO_DURA)
    return () => clearTimeout(reloj)
  }, [clas])

  /** El sitio exacto al que apunta la cámara ahora mismo. */
  const objetivo = useCallback((): Camara => {
    const { galaxia: g, foco: f } = estado.current
    const s = estado.current.subfoco
    const ancla = (s?.tipo === 'hex' ? s.ancla : s?.tipo === 'rama' && f ? anclaRama(g, f, s.id, reloj.current, zoomDeAire()) : null) ?? (f ? anclaTema(g, f, reloj.current) : null) ?? { x: CX, y: CY }
    const v = vista.current
    return { z: v.z * zoomBase.current, x: ancla.x + v.ox, y: ancla.y + v.oy }
  }, [])


  // El reloj de la animación. Con «reducir animaciones» de Windows, todo quieto.
  useEffect(() => {
    if (quieto.current) return
    let ultimo = performance.now()
    let id = 0
    const bucle = (ahora: number): void => {
      id = requestAnimationFrame(bucle)
      if (ahora - ultimo < MINIMO_MS) return
      const dt = Math.min(0.1, (ahora - ultimo) / 1000)
      ultimo = ahora
      const r = reloj.current
      // Lo sujeto por el ratón: quieto; lo que se suelta vuelve a su órbita poco a poco.
      for (const [id, s] of sujetas.current) {
        if (id === bajoRaton.current) s.peso = 1
        else if ((s.peso -= dt / SOLTAR_DURA) <= 0) sujetas.current.delete(id)
      }
      // Con el ratón encima de una nota o un hexágono se para su grupo entero (15/12,
      // él): así no se estira ninguna línea ni hay nada que vuelva a su sitio.
      const parados = gruposDe(estado.current.galaxia, bajoRaton.current)
      for (const t of estado.current.galaxia.temas) if (!parados.has(t.id)) r.fases[t.id] = (r.fases[t.id] ?? r.t) + dt
      // El giro lento de toda la red también lo movería: se espera mientras tanto.
      if (!bajoRaton.current) r.giro += dt
      r.t += dt
      const o = objetivo()
      const c = camara.current
      const v = viajeCamara.current
      if (v) {
        // Entrar o salir de un tema: un viaje con su duración, suave al empezar y al acabar.
        const p = Math.min(1, (ahora - v.t0) / 1000 / VIAJE_CAMARA)
        const e = suaveCamara(p)
        camara.current = { z: v.desde.z * Math.pow(o.z / v.desde.z, e), x: acercarse(v.desde.x, o.x, e), y: acercarse(v.desde.y, o.y, e) }
        if (p >= 1) viajeCamara.current = null
      } else {
        // La rueda, los botones y el arrastre: la cámara los sigue enseguida.
        const k = 1 - Math.exp(-dt * CAMARA_RAPIDEZ)
        camara.current = { z: acercarse(c.z, o.z, k), x: acercarse(c.x, o.x, k), y: acercarse(c.y, o.y, k) }
      }
      repintar()
    }
    id = requestAnimationFrame(bucle)
    return () => cancelAnimationFrame(id)
  }, [objetivo, repintar])

  // Sin animación, la cámara salta y el tema se abre de golpe.
  if (quieto.current) {
    camara.current = objetivo()
  }

  const buscadas = useMemo(() => coincidencias(galaxia, consulta), [galaxia, consulta])
  // Dentro de un hexágono, solo brillan sus notas (como al buscar).
  const resaltar = subfoco?.tipo === 'hex' ? new Set(subfoco.notas) : buscadas
  const esc = escena({ galaxia, reloj: reloj.current, foco: subfoco?.tipo === 'hex' ? null : foco, focoRama: subfoco?.tipo === 'rama' ? subfoco.id : null, camara: camara.current, llegadas: llegadas.current, resaltar, zoomRelativo: zoomDeAire(), sujetas: sujetas.current })
  ultimaEscena.current = esc
  for (const i of esc.ideas) if (i.hueco !== null) enFila.current[i.id] = { x: i.x, y: i.y }
  for (const [id, ll] of Object.entries(llegadas.current)) if (reloj.current.t > ll.t0 + VIAJE + 1) delete llegadas.current[id]
  fugaces.current = fugaces.current.filter((f) => reloj.current.t < f.t0 + FUGAZ)
  const despidiendose = new Set(fugaces.current.map((f) => f.id))

  // La red, en la escena de ahora: dónde está cada nota y qué se pinta encima.
  const enEscena = new Map(esc.ideas.filter((n) => !despidiendose.has(n.id)).map((n) => [n.id, n]))
  // Los hilos no cambian de forma al moverse sus notas (14/12, él: «ondulan
  // constantemente»): el arco lo guían los centros de sus temas, no las notas.
  const temasEnEscena = new Map(esc.temas.map((t) => [t.id, t]))
  const ramasEnEscena = new Map(esc.ramas.map((r) => [r.id, r]))
  // Las de una rama, guiadas por el centro de su rama.
  const guia = (n: IdeaEnEscena): Punto => (n.rama ? (ramasEnEscena.get(n.rama)?.fijo ?? n) : n.temas.length ? (temasEnEscena.get(n.temas[0])?.fijo ?? n) : n)
  const radioSol = 150 * esc.solEscala
  const hilosPintados = (galaxia.hilos ?? []).flatMap((h) => {
    const a = enEscena.get(h.a)
    const b = enEscena.get(h.b)
    if (!a || !b) return []
    const clave = `${h.a}|${h.b}`
    const activo = sel === h.a || sel === h.b
    const { d } = curvaFija(a, b, guia(a), guia(b), esc.sol, radioSol, clave)
    // Se apagan con sus notas (al elegir un tema o al buscar), y brillan si su nota está abierta.
    // Con una síntesis abierta, casi apagados: manda la síntesis (14/12, pedido por él).
    // Con una nota abierta, igual: solo destacan las suyas (15/12, él: «pinchar en cualquier nodo»).
    const op = activo ? 0.75 : sel || abierta ? 0.04 : 0.24 * Math.min(a.o, b.o)
    return [{ clave, d, activo, op }]
  })
  // Lo que no debe tapar una síntesis: las notas y los
  // nombres de los temas (16 px por encima de su centro; 8 px por letra, más o menos).
  const estorbos: Caja[] = [
    ...esc.ideas,
    ...esc.temas.map((t) => ({ x: t.x, y: t.y - 16 * lupa, rx: (t.nombre.length * 4.1 + 6) * lupa, ry: 8 * lupa })),
    ...esc.ramas.map((r) => ({ x: r.x, y: r.y - 14 * lupa, rx: (r.nombre.length * 3.6 + 6) * lupa, ry: 7 * lupa }))
  ]
  // Las síntesis, junto al tema de la mayoría de sus notas, por fuera del cúmulo:
  // no saltan ni pisan nada (antes buscaban hueco entre las notas, y daban brincos).
  // La casa de una nota: su rama, si va en una; si no, su tema.
  const casaNota = (n: IdeaEnEscena): string | undefined => n.rama ?? n.temas[0]
  const sitioCasa = (id: string): { x: number; y: number; radio: number; fijo: Punto } | undefined => ramasEnEscena.get(id) ?? temasEnEscena.get(id)
  const casaDe = (s: Sintesis): string | null => {
    const cuenta = new Map<string, number>()
    for (const id of s.de) {
      const n = enEscena.get(id)
      const t = n && casaNota(n)
      if (t) cuenta.set(t, (cuenta.get(t) ?? 0) + 1)
    }
    let mejor: string | null = null
    for (const t of [...esc.ramas.map((r) => r.id), ...esc.temas.map((x) => x.id)]) if ((cuenta.get(t) ?? 0) > (mejor ? cuenta.get(mejor)! : 0)) mejor = t
    return mejor
  }
  const listaSintesis = [...(galaxia.sintesis ?? [])]
    .filter((s) => !s.uniones)
    .sort((x, y) => (x.fecha < y.fecha ? -1 : x.fecha > y.fecha ? 1 : x.id < y.id ? -1 : 1))
  const casas = new Map(listaSintesis.map((s) => [s.id, casaDe(s)]))
  const sintesisPintadas = listaSintesis.flatMap((s) => {
    const notas = s.de.map((id) => enEscena.get(id)).filter((n) => !!n)
    const casa = casas.get(s.id)
    const tema = casa ? sitioCasa(casa) : undefined
    let sitio: Punto
    if (tema) {
      const mismas = listaSintesis.filter((x) => casas.get(x.id) === casa)
      sitio = sitioJuntoATema(tema, tema.radio, esc.sol, mismas.indexOf(s), mismas.length, 34 * lupa)
    } else {
      sitio = sitioSintesis(notas, esc.sol, estorbos, acortar(s.titulo, 26).length * 7.2 + 8) ?? { x: esc.sol.x - 140, y: esc.sol.y - 100 }
    }
    // Sus líneas, de puntos dorados: las de su tema, casi rectas; las que van a
    // otro tema, guiadas por los dos temas, como los hilos.
    sitio = sujetar(s.id, sitio, sujetas.current, camara.current)
    const curvas = notas.map((n) => {
      const g = guia(n!)
      const propia = !tema || casaNota(n!) === casa
      return { d: curvaFija(sitio, n!, propia ? g : tema.fijo, g, esc.sol, radioSol, `${s.id}|${n!.id}`, 0.06).d, nota: n!.id }
    })
    // Dentro de un hexágono, los demás se apagan (salvo los que junta, si es una unión de uniones).
    const enHex = subfoco?.tipo === 'hex' ? subfoco.id === s.id || !!galaxia.sintesis?.find((x) => x.id === subfoco.id)?.uniones?.includes(s.id) : null
    const o = enHex !== null ? (enHex ? 1 : 0.2) : foco ? (notas.some((n) => n!.o > 0.5) ? 1 : 0.25) : 1
    // El nombre, al lado del hexágono y hacia fuera del tema: debajo pisaba las notas.
    const fuera: 'izquierda' | 'derecha' | 'abajo' = tema ? (sitio.x >= tema.x ? 'derecha' : 'izquierda') : 'abajo'
    return [{ id: s.id, titulo: s.titulo, notas: s.de, ...sitio, curvas, abierta: abierta === s.id, o, fuera, app: usarClaude && !!s.app && !s.proyecto, proyecto: usarClaude && !!s.proyecto }]
  })
  // Las líneas doradas entre uniones que tienen que ver (15/12), con su porqué en medio.
  const hexDe = new Map(sintesisPintadas.map((s) => [s.id, s]))
  const cumbres = (galaxia.sintesis ?? []).filter((s) => s.uniones)
  const enlacesPintados =
    modo === 'galaxia'
      ? (galaxia.enlaces ?? []).flatMap((e) => {
          const a = hexDe.get(e.a)
          const b = hexDe.get(e.b)
          if (!a || !b) return []
          const suyo = abierta === e.a || abierta === e.b || cumbres.some((c) => c.id === abierta && c.uniones!.includes(e.a) && c.uniones!.includes(e.b))
          const op = suyo ? 0.95 : abierta || sel ? 0.08 : 0.55 * Math.min(a.o, b.o)
          // El porqué, en medio y un poco hacia la calavera: por fuera va la unión de arriba.
          const mx = (a.x + b.x) / 2
          const my = (a.y + b.y) / 2
          const l = Math.hypot(esc.sol.x - mx, esc.sol.y - my) || 1
          const tx = mx + ((esc.sol.x - mx) / l) * 14 * lupa
          const ty = my + ((esc.sol.y - my) / l) * 14 * lupa
          return [{ clave: `${e.a}|${e.b}`, x1: a.x, y1: a.y, x2: b.x, y2: b.y, tx, ty, motivo: e.motivo, op, suyo }]
        })
      : []
  // Las uniones de uniones: más grandes, por fuera de las suyas, unidas a ellas con puntos dorados.
  const cumbresPintadas =
    modo === 'galaxia'
      ? cumbres.flatMap((s) => {
          const hijas = s.uniones!.map((id) => hexDe.get(id)).filter((h) => !!h)
          if (hijas.length < 2) return []
          const cx = hijas.reduce((t, h) => t + h!.x, 0) / hijas.length
          const cy = hijas.reduce((t, h) => t + h!.y, 0) / hijas.length
          const dx = cx - esc.sol.x
          const dy = cy - esc.sol.y
          const l = Math.hypot(dx, dy) || 1
          const sitio = sujetar(s.id, { x: cx + (dx / l) * 90 * lupa, y: cy + (dy / l) * 90 * lupa }, sujetas.current, camara.current)
          const o = subfoco?.tipo === 'hex' && subfoco.id !== s.id ? 0.2 : Math.max(...hijas.map((h) => h!.o))
          return [{ id: s.id, titulo: s.titulo, ...sitio, hijas: hijas.map((h) => ({ x: h!.x, y: h!.y })), abierta: abierta === s.id, o, app: usarClaude && !!s.app && !s.proyecto, proyecto: usarClaude && !!s.proyecto }]
        })
      : []
  sitiosNodos.current = new Map<string, Punto>([...esc.ideas.map((n): [string, Punto] => [n.id, { x: n.x, y: n.y }]), ...sintesisPintadas.map((s): [string, Punto] => [s.id, { x: s.x, y: s.y }]), ...cumbresPintadas.map((s): [string, Punto] => [s.id, { x: s.x, y: s.y }])])
  // Lo que propone Claude brota de su nota: con la nota abierta, con sus textos;
  // si no, solo unos puntitos tenues que dicen «aquí hay ideas esperando».
  const propuestasSel = sel ? (galaxia.propuestas?.[sel] ?? []) : []
  const pensandoSel = !!ramas && ramas.origen === sel && ramas.cargando
  const origenRamas = sel && (propuestasSel.length > 0 || pensandoSel) ? enEscena.get(sel) : undefined
  const ramasPintadas =
    origenRamas && modo === 'galaxia'
      ? {
          origen: origenRamas as Punto,
          color: origenRamas.gris ? '#b8b8c0' : origenRamas.color,
          cargando: pensandoSel,
          puntos: pensandoSel ? [] : abanico(origenRamas, propuestasSel.length, esc.sol).map((p, k) => ({ ...p, texto: propuestasSel[k].texto }))
        }
      : null
  const brotes =
    modo === 'galaxia'
      ? Object.entries(galaxia.propuestas ?? {}).flatMap(([id, lista]) => {
          const n = id === sel ? undefined : enEscena.get(id)
          if (!n || lista.length === 0) return []
          const color = n.gris ? '#b8b8c0' : n.color
          return abanico(n, lista.length, esc.sol, 16).map((p, k) => ({ clave: `${id}-${k}`, x: p.x, y: p.y, color, o: n.o }))
        })
      : []

  /**
   * Borrar una idea: su estrella sale disparada hacia fuera de la galaxia, con
   * estela, y se apaga. Sin animaciones, se borra sin más. La tarjeta pasa a
   * la siguiente de su tema, si queda alguna.
   */
  const borrarIdea = async (id: string): Promise<void> => {
    const n = ultimaEscena.current?.ideas.find((i) => i.id === id)
    if (n && !quieto.current) {
      // Hacia fuera desde el centro de la pantalla, algo inclinada hacia abajo, como cae una fugaz.
      let dx = n.x - CX
      let dy = n.y - CY
      const l = Math.hypot(dx, dy) || 1
      dx = dx / l + 0.35
      dy = dy / l + 0.55
      const m = Math.hypot(dx, dy) || 1
      fugaces.current.push({ id, x: n.x, y: n.y, dx: dx / m, dy: dy / m, color: n.gris ? '#b8b8c0' : n.color, t0: reloj.current.t })
    }
    const i = hermanas.findIndex((x) => x.id === id)
    setSel(i >= 0 && hermanas.length > 1 ? hermanas[(i + 1) % hermanas.length].id : null)
    await window.brain.ideas.borrar(id)
  }

  /**
   * El zoom que llena la pantalla con lo que hay alrededor de `centro` (15/12,
   * él: «quiero el zoom a full»): todo cabe a lo ancho (`libre`, sin el panel)
   * y a lo alto, con sitio para los rótulos, hasta el zoom máximo. Se mide en
   * el plano (la red va tumbada), así que no cambia mientras gira.
   */
  const zoomQueLlena = (centro: Punto, pts: { x: number; y: number; r?: number }[], libre: number = ANCHO): number => {
    let d = 24
    for (const p of pts) d = Math.max(d, Math.hypot(p.x - centro.x, ((p.y - centro.y) * PX) / PY) + (p.r ?? 0) + 16)
    const z = Math.min((libre / 2 - 110) / d, (ALTO / 2 - 100) / ((d * PY) / PX))
    return Math.min(ZOOM_MAX, Math.max(1, z / zoomBase.current))
  }

  /** Cuánto acercarse al entrar en un tema: que llene la pantalla, con sus notas y sus ramas. */
  const zoomParaEntrar = (id: string): number => {
    const g = estado.current.galaxia
    const e = escena({ galaxia: g, reloj: { ...reloj.current, abiertos: {} }, foco: id, camara: { x: CX, y: CY, z: 1 }, llegadas: {} })
    const t = e.temas.find((x) => x.id === id)
    if (!t) return ZOOM_ENTRAR
    const suyas = e.ideas.filter((n) => n.temas.length === 1 && n.temas[0] === id)
    return zoomQueLlena(t, [...suyas, ...e.ramas.filter((r) => r.tema === id).map((r) => ({ x: r.x, y: r.y, r: r.radio }))])
  }

  /** Elegir un tema: la cámara va hacia él y se acerca. Sin tema, vuelve a toda la galaxia. */
  const enfocar = useCallback(
    (id: string | null) => {
      zoomEntrada.current = id ? zoomParaEntrar(id) : ZOOM_ENTRAR
      vista.current = { z: id ? zoomEntrada.current : 1, ox: 0, oy: 0 }
      viajeCamara.current = { desde: { ...camara.current }, t0: performance.now() }
      // Salir de un hexágono hacia una categoría o la red cierra su panel.
      if (estado.current.subfoco?.tipo === 'hex') setAbierta(null)
      estado.current.foco = id
      estado.current.subfoco = null
      setFoco(id)
      setSubfoco(null)
      repintar()
    },
    [repintar]
  )

  /** Llevar la cámara a un sitio del lienzo sin cámara con un zoom, de viaje. */
  const viajarA = (z: number, temaId: string | null, sub: Subfoco, ox = 0): void => {
    vista.current = { z, ox, oy: 0 }
    viajeCamara.current = { desde: { ...camara.current }, t0: performance.now() }
    if (estado.current.subfoco?.tipo === 'hex' && sub?.tipo !== 'hex') setAbierta(null)
    estado.current.foco = temaId
    estado.current.subfoco = sub
    setFoco(temaId)
    setSubfoco(sub)
    repintar()
  }

  /**
   * Entrar en una subcategoría (rama): la cámara la encuadra a ella sola, con
   * sus notas abiertas, y lo demás de su categoría se apaga (15/12, él).
   */
  const enfocarRama = useCallback(
    (temaId: string, ramaId: string) => {
      const g = estado.current.galaxia
      const e = escena({ galaxia: g, reloj: { ...reloj.current, abiertos: {} }, foco: temaId, camara: { x: CX, y: CY, z: 1 }, llegadas: {}, zoomRelativo: ZOOM_ENTRAR })
      const r = e.ramas.find((x) => x.id === ramaId)
      if (!r) return enfocar(temaId)
      const z = zoomQueLlena(r, [{ x: r.x, y: r.y, r: r.radio }, ...e.ideas.filter((n) => n.rama === ramaId)])
      zoomEntrada.current = z
      viajarA(z, temaId, { tipo: 'rama', id: ramaId })
    },
    [enfocar] // eslint-disable-line react-hooks/exhaustive-deps
  )

  /**
   * Entrar en un hexágono: la cámara encuadra el hexágono y sus notas, aunque
   * sean de varias categorías (o sus uniones, si es una unión de uniones).
   */
  const enfocarHex = (id: string, sitio: Punto, notas: string[], extra: Punto[] = []): void => {
    const g = estado.current.galaxia
    // El panel del hexágono ocupa la derecha (420 px y sus márgenes): se encuadra en lo que queda libre.
    const escala = lienzo.current?.getScreenCTM()?.a || 1
    const panel = window.innerWidth >= 760 ? 468 / escala : 0
    const libre = ANCHO - panel
    const fijos = [sitio, ...extra].map((p) => sinCamara(p, camara.current))
    const e = escena({ galaxia: g, reloj: { ...reloj.current, abiertos: {} }, foco: null, camara: { x: CX, y: CY, z: 1 }, llegadas: {} })
    const pts = [...fijos, ...e.ideas.filter((n) => notas.includes(n.id)).map((n) => ({ x: n.x, y: n.y }))]
    const xs = pts.map((p) => p.x)
    const ys = pts.map((p) => p.y)
    const ancla = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 }
    const z = zoomQueLlena(ancla, [...pts, ...fijos.map((p) => ({ ...p, r: 30 }))], libre)
    if (estado.current.subfoco?.tipo !== 'hex') antesDelHex.current = { foco: estado.current.foco, subfoco: estado.current.subfoco, vista: { ...vista.current }, ze: zoomEntrada.current }
    zoomEntrada.current = z
    viajarA(z, estado.current.foco, { tipo: 'hex', id, ancla, notas }, panel / 2 / (z * zoomBase.current))
  }

  // Al cerrar el hexágono en el que se había entrado (por donde sea), la cámara vuelve a donde estaba.
  useEffect(() => {
    const s = estado.current.subfoco
    if (s?.tipo !== 'hex' || abierta === s.id) return
    const a = antesDelHex.current
    antesDelHex.current = null
    if (!a) return enfocar(estado.current.foco)
    // Justo donde se estaba antes de entrar: el mismo nivel, el mismo zoom y el mismo encuadre.
    zoomEntrada.current = a.ze
    viajarA(a.vista.z, a.foco, a.subfoco, a.vista.ox)
    vista.current = { ...a.vista }
  }, [abierta, enfocar])

  /** Pulsar una categoría o una rama: entrar en ella o, si ya se está dentro, subir un nivel. */
  // Un solo clic entra y enseña su información: el nodo que estuviera abierto se cierra,
  // para que la tarjeta pase a los nodos de la categoría o subcategoría (15/12, él).
  const pulsarTema = (temaId: string): void => {
    if (foco === temaId && !subfoco) return alejar()
    setSel(null)
    enfocar(temaId)
  }
  const pulsarRama = (temaId: string, ramaId: string): void => {
    if (subfoco?.tipo === 'rama' && subfoco.id === ramaId) return alejar()
    setSel(null)
    enfocarRama(temaId, ramaId)
  }
  /** Si ya se está dentro de esa categoría o rama (para decir «Alejar» en vez de «Acercar»). */
  const estaDentro = (temaId: string, ramaId?: string): boolean => (ramaId ? subfoco?.tipo === 'rama' && subfoco.id === ramaId : foco === temaId && !subfoco)
  /** Las notas de una unión de uniones: las de las uniones que junta. */
  const notasDeCumbre = (id: string): string[] => {
    const hijas = galaxia.sintesis?.find((x) => x.id === id)?.uniones ?? []
    return [...new Set((galaxia.sintesis ?? []).filter((x) => hijas.includes(x.id)).flatMap((x) => x.de))]
  }
  /** Pulsar un hexágono: entrar en él y abrir su panel; pulsarlo otra vez, salir. */
  const pulsarHex = (id: string, sitio: Punto, notas: string[], extra: Punto[] = []): void => {
    setSel(null)
    if (abierta === id) return setAbierta(null)
    enfocarHex(id, sitio, notas, extra)
    setAbierta(id)
  }

  /** Acercar o alejar dejando quieto lo que hay bajo el punto `p` del lienzo. */
  const zoom = useCallback(
    (factor: number, p: Punto = { x: CX, y: CY }) => {
      const o = objetivo()
      const z = limitarZoom(o.z * factor)
      // El punto del mundo que está bajo `p` tiene que seguir bajo `p` después.
      const wx = o.x + (p.x - CX) / o.z
      const wy = o.y + (p.y - CY) / o.z
      const ancla = { x: o.x - vista.current.ox, y: o.y - vista.current.oy }
      vista.current = { z: z / zoomBase.current, ox: wx - (p.x - CX) / z - ancla.x, oy: wy - (p.y - CY) / z - ancla.y }
      viajeCamara.current = null
      repintar()
    },
    [objetivo, repintar]
  )

  // Con la red entera a la vista, si un rótulo se sale por los lados (ventanas estrechas), se aleja lo
  // justo. Se mide al cambiar la red o la ventana, en unas pocas pasadas: los rótulos no encogen con el zoom.
  useEffect(() => {
    if (modo !== 'galaxia' || foco) return
    let vueltas = 0
    let reloj = 0
    const medir = (): void => {
      const svg = lienzo.current
      const v = vista.current
      if (!svg || estado.current.foco || v.z !== 1 || v.ox !== 0 || v.oy !== 0) return
      if (viajeCamara.current) {
        reloj = window.setTimeout(medir, 400)
        return
      }
      const r = svg.getBoundingClientRect()
      const esc = Math.min(r.width / ANCHO, r.height / ALTO)
      const x0 = r.left + (r.width - ANCHO * esc) / 2
      let izq = Infinity
      let der = -Infinity
      svg.querySelectorAll('.rotulo-tema:not(.hueco), .rotulo-subtema, .rotulo-sintesis, circle.punto').forEach((el) => {
        const b = el.getBoundingClientRect()
        if (!b.width) return
        izq = Math.min(izq, (b.left - x0) / esc)
        der = Math.max(der, (b.right - x0) / esc)
      })
      if (!Number.isFinite(izq)) return
      const f = (ANCHO / 2 - 16 / esc) / Math.max(CX - izq, der - CX)
      const z = camara.current.z
      if (f < 0.99 || (f > 1.04 && z < base)) setTope(z * f)
      if (++vueltas < 3) reloj = window.setTimeout(medir, 900)
    }
    reloj = window.setTimeout(medir, 700)
    return () => window.clearTimeout(reloj)
  }, [galaxia, base, lupa, modo, foco])

  /** Encuadrar: vuelta a la galaxia entera, también desde dentro de un tema (lo sale). */
  const encuadrar = useCallback(() => enfocar(null), [enfocar])

  /**
   * Alejar por niveles (15/12, él: «por fases, por jerarquía»): de la nota (o
   * la unión) abierta a su categoría, y de la categoría a toda la red, con la
   * calavera en el centro.
   */
  const alejar = useCallback(() => {
    const { galaxia: g, foco: f, subfoco: s } = estado.current
    if (sel) {
      // De la nota, a lo que la contiene: su rama o su categoría (si no se estaba ya dentro).
      const tema = g.ideas.find((i) => i.id === sel)?.temas[0]
      const rama = ultimaEscena.current?.ideas.find((n) => n.id === sel)?.rama
      setSel(null)
      if (tema && !f && !s) {
        if (rama) enfocarRama(tema, rama)
        else enfocar(tema)
      }
      return
    }
    // Del hexágono, a donde se estaba (el efecto de `abierta` mueve la cámara).
    if (abierta) return setAbierta(null)
    if (s?.tipo === 'rama') return enfocar(f)
    enfocar(null)
  }, [sel, abierta, enfocar, enfocarRama])

  /** Del ratón a las coordenadas del lienzo de 1280 × 800. */
  const aLienzo = (e: { clientX: number; clientY: number }): Punto | null => {
    const m = lienzo.current?.getScreenCTM()
    if (!m) return null
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse())
    return { x: p.x, y: p.y }
  }

  const alMover = (e: React.PointerEvent<SVGSVGElement>): void => {
    const p = aLienzo(e)
    puntero.current = p
    // Encima de una nota, un hexágono, una categoría o una subcategoría: se para su grupo entero (ver gruposDe), no
    // se clava el nodo en la pantalla (15/12, él: la línea se estiraba y volvía deslizándose).
    bajoRaton.current = arrastre.current?.movido ? null : ((e.target as Element).closest?.('[data-nodo]')?.getAttribute('data-nodo') ?? null)
    const a = arrastre.current
    if (a && p) {
      const dx = p.x - a.x
      const dy = p.y - a.y
      if (!a.movido && Math.hypot(dx, dy) > 4) {
        a.movido = true
        setArrastrando(true)
      }
      if (a.movido) {
        const z = vista.current.z * zoomBase.current
        vista.current = { ...vista.current, ox: a.ox - dx / z, oy: a.oy - dy / z }
        viajeCamara.current = null
        if (quieto.current) repintar()
      }
    }
  }

  const alPulsar = (e: React.PointerEvent<SVGSVGElement>): void => {
    if (e.button !== 0 || (e.target as Element).closest('.pinchable')) return
    const p = aLienzo(e)
    if (!p) return
    arrastre.current = { ...p, ox: vista.current.ox, oy: vista.current.oy, movido: false }
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  const alSoltar = (): void => {
    // Un clic en un hueco (sin arrastrar) cierra la nota abierta, salvo que se esté editando.
    // Eligiendo notas para unir, un clic en un hueco no cierra nada.
    if (arrastre.current && !arrastre.current.movido && !document.querySelector('.tarjeta textarea, .sintesis textarea')) {
      setSel(null)
      setAbierta(null)
    }
    arrastre.current = null
    setArrastrando(false)
  }

  const alRodar = (e: React.WheelEvent<SVGSVGElement>): void => {
    const p = aLienzo(e)
    if (!p) return
    const lineas = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 800 : 1
    zoom(Math.exp(-e.deltaY * lineas * 0.0015), p)
  }

  // La tarjeta: las ideas de su mismo tema, para pasar de una a otra.
  const ideaSel = galaxia.ideas.find((i) => i.id === sel) ?? null
  // Dentro de una categoría o subcategoría (no en un hexágono, que tiene su panel): sus nodos en la tarjeta (15/12, él):
  // primero los de la categoría misma y luego cada subcategoría, con su nombre, y los suyos.
  const grupoTarjeta = (() => {
    if (modo !== 'galaxia' || !foco || subfoco?.tipo === 'hex') return null
    const tema = galaxia.temas.find((t) => t.id === foco)
    if (!tema) return null
    const enRama = new Map(esc.ideas.filter((n) => n.rama).map((n) => [n.id, n.rama!]))
    const nodosDe = (filtro: (id: string) => boolean): Array<{ id: string; texto: string; hecha: boolean }> =>
      galaxia.ideas
        .filter((i) => i.temas.includes(foco) && filtro(i.id))
        .sort((a, b) => -ordenPorFecha(a, b))
        .map((i) => ({ id: i.id, texto: galaxia.titulos?.[i.id] ?? (i.texto || 'Nodo de voz'), hecha: !!i.hecha }))
    if (subfoco?.tipo === 'rama') {
      const rama = esc.ramas.find((r) => r.id === subfoco.id)
      return { nombre: rama?.nombre ?? tema.nombre, color: tema.color, nodos: nodosDe((id) => enRama.get(id) === subfoco.id), secciones: [] }
    }
    const secciones = esc.ramas
      .filter((r) => r.tema === foco)
      .map((r) => ({ id: r.id, nombre: r.nombre, nodos: nodosDe((id) => enRama.get(id) === r.id) }))
      .filter((x) => x.nodos.length > 0)
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
    const conRama = new Set(secciones.map((x) => x.id))
    return { nombre: tema.nombre, color: tema.color, nodos: nodosDe((id) => !conRama.has(enRama.get(id) ?? '')), secciones }
  })()
  const hermanas = useMemo(() => {
    if (!ideaSel) return []
    const tema = temaDeNavegacion(ideaSel, foco)
    return galaxia.ideas.filter((i) => (tema ? i.temas.includes(tema) : i.temas.length === 0)).sort(fijadasPrimero)
  }, [galaxia, ideaSel, foco])
  const posicion = ideaSel ? hermanas.findIndex((i) => i.id === ideaSel.id) : -1
  // La nota a la que se parece (si aún existe), con su primer tema.
  const otra = ideaSel?.parecida ? galaxia.ideas.find((i) => i.id === ideaSel.parecida) : undefined
  const parecida = otra ? { id: otra.id, tema: galaxia.temas.find((t) => t.id === otra.temas[0])?.nombre ?? null } : null
  const pasar = useCallback(
    (paso: number) => {
      if (posicion < 0 || hermanas.length < 2) return
      setSel(hermanas[(posicion + paso + hermanas.length) % hermanas.length].id)
    },
    [hermanas, posicion]
  )

  const elegirIdea = useCallback(
    (id: string) => {
      const idea = estado.current.galaxia.ideas.find((i) => i.id === id)
      if (!idea) return
      setSel(id)
      const tema = temaDeNavegacion(idea, estado.current.foco)
      if (tema) enfocar(tema)
    },
    [enfocar]
  )

  // Al cambiar el tamaño de la ventana (FancyZones, maximizar…), la cámara va sola al zoom nuevo.
  useEffect(() => {
    const cambiar = (): void => {
      setMedidas((m) => {
        const n = medidas(window.innerWidth, window.innerHeight)
        return n.lupa === m.lupa && n.base === m.base ? m : n
      })
      repintar()
    }
    window.addEventListener('resize', cambiar)
    return () => window.removeEventListener('resize', cambiar)
  }, [repintar])

  // Mientras falte Claude Code: se vuelve a mirar al volver a la ventana y cada medio minuto
  // (con la bienvenida abierta lo mira ella, más a menudo). Cuando aparece, se clasifica lo pendiente.
  const claudeListo = !!claude?.encontrado && !!claude.sesion
  const faltaClaude = usarClaude && !!claude && !claudeListo
  useEffect(() => {
    if (!faltaClaude || bienvenida) return
    const mirar = (): void => {
      window.brain.claude.estado().then(setClaude, () => undefined)
    }
    const reloj = setInterval(mirar, 30_000)
    window.addEventListener('focus', mirar)
    return () => {
      clearInterval(reloj)
      window.removeEventListener('focus', mirar)
    }
  }, [faltaClaude, bienvenida])
  const antesListo = useRef<boolean | null>(null)
  useEffect(() => {
    if (claude === null) return
    if (antesListo.current === false && claudeListo && usarClaude) window.brain.clasificar.empezar().catch(() => undefined)
    antesListo.current = claudeListo
  }, [claude, claudeListo, usarClaude])
  const cerrarBienvenida = useCallback((): void => {
    setBienvenida(false)
    window.brain.ajustes.verBienvenida().catch(() => undefined)
  }, [])
  const sinClaude = useCallback((): void => {
    setBienvenida(false)
    window.brain.ajustes.verBienvenida().catch(() => undefined)
    window.brain.ajustes.ponerUsarClaude(false).catch(() => undefined)
  }, [])

  // Atajos de la galaxia; no cuando se escribe en un cuadro de texto.
  useEffect(() => {
    const tecla = (e: KeyboardEvent): void => {
      // Lo que se teclea en Claude Code es suyo (Esc, Ctrl+F…).
      if ((e.target as HTMLElement | null)?.closest?.('.consola')) return
      if ((e.ctrlKey && e.key.toLowerCase() === 'f') || (e.key === '/' && !escribiendo(e))) {
        e.preventDefault()
        buscador.current?.focus()
        buscador.current?.select()
        return
      }
      if (escribiendo(e) || e.ctrlKey || e.altKey || e.metaKey) return
      if (e.key === '+' || e.key === '=') zoom(PASO_ZOOM)
      else if (e.key === '-') alejar()
      else if (e.key === '0') encuadrar()
      else if (e.key === 'ArrowRight') pasar(1)
      else if (e.key === 'ArrowLeft') pasar(-1)
      else if (e.key === 'Escape') {
        if (ajustes) setAjustes(false)
        else if (papelera) setPapelera(false)
        else if (abierta) setAbierta(null)
        else if (sel) setSel(null)
        else if (modo === 'lista') setModo('galaxia')
        else if (estado.current.foco || estado.current.subfoco) alejar()
      } else return
      e.preventDefault()
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [zoom, alejar, encuadrar, pasar, enfocar, sel, ajustes, papelera, modo, ramas, abierta])

  // El menú de una categoría se cierra con un clic fuera, Esc o la rueda.
  useEffect(() => {
    if (!menuTema) return
    const cerrar = (): void => {
      setMenuTema(null)
      setErrorMenu(null)
    }
    const fuera = (e: MouseEvent): void => {
      if (!menu.current?.contains(e.target as Node)) cerrar()
    }
    const tecla = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      e.preventDefault()
      cerrar()
    }
    document.addEventListener('mousedown', fuera)
    window.addEventListener('keydown', tecla, true)
    window.addEventListener('wheel', cerrar, { passive: true })
    return () => {
      document.removeEventListener('mousedown', fuera)
      window.removeEventListener('keydown', tecla, true)
      window.removeEventListener('wheel', cerrar)
    }
  }, [menuTema !== null]) // eslint-disable-line react-hooks/exhaustive-deps

  const abrirMenuTema = (id: string, x: number, y: number, rama?: string): void => {
    setErrorMenu(null)
    setMenuTema({ id, x: Math.min(x, window.innerWidth - 280), y: Math.min(y, window.innerHeight - 150), confirmar: false, ...(rama ? { rama } : {}) })
  }
  /** El clic derecho en un nodo o un hexágono: su menú, con Acercar y Borrar. */
  const abrirMenuCosa = (e: React.MouseEvent, tipo: 'nodo' | 'hex', id: string, abrir: () => void): void => {
    e.preventDefault()
    e.stopPropagation()
    setErrorMenu(null)
    setMenuTema({ id, x: Math.min(e.clientX, window.innerWidth - 280), y: Math.min(e.clientY, window.innerHeight - 150), confirmar: false, cosa: { tipo, abrir } })
  }
  /** El simbolito del centro de una categoría o rama: abre su menú junto a él. */
  const abrirMenuDesde = (e: React.MouseEvent | React.KeyboardEvent, id: string, rama?: string): void => {
    e.stopPropagation()
    const r = (e.currentTarget as Element).getBoundingClientRect()
    abrirMenuTema(id, r.right + 6, r.top + r.height / 2, rama)
  }
  const borrarSubtema = async (temaId: string, rama: RamaEnEscena): Promise<void> => {
    try {
      await window.brain.temas.borrarSubtema(temaId, rama.sub, rama.notas)
      setMenuTema(null)
    } catch (e) {
      setErrorMenu(e instanceof Error ? e.message : String(e))
    }
  }

  const borrarTema = async (id: string): Promise<void> => {
    // Las notas que se van salen disparadas a la vez, como una lluvia de estrellas:
    // todas hacia el mismo lado, cada una con un poco de retraso y de giro.
    const seVan = new Set(galaxia.ideas.filter((i) => i.temas.length === 1 && i.temas[0] === id).map((i) => i.id))
    if (!quieto.current) {
      const nodos = (ultimaEscena.current?.ideas ?? []).filter((n) => seVan.has(n.id))
      nodos.forEach((n, k) => {
        const giro = (Math.random() - 0.5) * 0.12
        const dx = 0.45 + giro
        const dy = 0.89 - giro * 0.5
        const m = Math.hypot(dx, dy)
        fugaces.current.push({ id: n.id, x: n.x, y: n.y, dx: dx / m, dy: dy / m, color: n.gris ? '#b8b8c0' : n.color, t0: reloj.current.t + k * 0.07 + Math.random() * 0.12 })
      })
    }
    if (sel && seVan.has(sel)) setSel(null)
    try {
      await window.brain.temas.borrar(id)
      if (estado.current.foco === id) enfocar(null)
      setMenuTema(null)
    } catch (e) {
      setErrorMenu(e instanceof Error ? e.message : String(e))
    }
  }

  const temaFoco = galaxia.temas.find((x) => x.id === foco)
  const ramaFoco = subfoco?.tipo === 'rama' ? esc.ramas.find((r) => r.id === subfoco.id) : undefined
  const sintesisAbierta = abierta ? (galaxia.sintesis?.find((s) => s.id === abierta) ?? null) : null

  return (
    <div className="galaxia">
      <svg
        ref={lienzo}
        className={arrastrando ? 'arrastrando' : undefined}
        viewBox={`0 0 ${ANCHO} ${ALTO}`}
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label="Red de ideas"
        onPointerMove={alMover}
        onPointerDown={alPulsar}
        onPointerUp={alSoltar}
        onPointerCancel={alSoltar}
        onPointerLeave={() => {
          puntero.current = null
          bajoRaton.current = null
        }}
        onWheel={alRodar}
      >
        <g aria-hidden="true" transform={esc.polvo}>
          <g transform={giroPolvo(esc.giro)}>
            <Polvo />
          </g>
        </g>

        {/* Los círculos de las categorías alrededor de la calavera (15/12): se abren hacia fuera al llenarse. */}
        {modo === 'galaxia' && (
          <g aria-hidden="true" style={{ pointerEvents: 'none' }}>
            <ellipse cx={esc.sol.x} cy={esc.sol.y} rx={esc.borde.rx} ry={esc.borde.ry} fill="#d8d8e0" fillOpacity={0.01} stroke="#d8d8e0" strokeOpacity={0.2} strokeDasharray="2 6" />
            {esc.circulos.map((c, i) => (
              <ellipse key={i} cx={esc.sol.x} cy={esc.sol.y} rx={c.rx} ry={c.ry} fill="none" stroke="#d8d8e0" strokeOpacity={0.12} />
            ))}
          </g>
        )}

        {esc.rayos.map((r, i) => (
          <line key={i} x1={r.x1} y1={r.y1} x2={r.x2} y2={r.y2} stroke={r.color} strokeWidth="1.2" style={{ strokeOpacity: abierta || sel ? r.op * 0.15 : r.op, transition: 'stroke-opacity .6s ease' }} />
        ))}

        <g
          className="pinchable"
          role="button"
          tabIndex={0}
          aria-label="Encuadrar toda la red"
          onClick={encuadrar}
          onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && encuadrar()}
          transform={`translate(${esc.sol.x.toFixed(1)} ${esc.sol.y.toFixed(1)}) scale(${esc.solEscala.toFixed(3)})`}
        >
          {/* Sin rótulo al pasar el ratón (lo pidió él): los créditos de la calavera van en el README. */}
          <image href={calavera} x={-80} y={-82} width={160} height={163} style={{ mixBlendMode: 'screen' }} />
        </g>

        {/* Las ramas: de cada categoría a sus subcategorías con bastantes notas (15/12). */}
        {esc.ramas.map((r) => {
          const mx = (r.desde.x + r.x) / 2 + (r.desde.y - r.y) * 0.12
          const my = (r.desde.y + r.y) / 2 + (r.x - r.desde.x) * 0.12
          return (
            <path
              key={r.id}
              d={`M${r.desde.x.toFixed(1)} ${r.desde.y.toFixed(1)} Q${mx.toFixed(1)} ${my.toFixed(1)} ${r.x.toFixed(1)} ${r.y.toFixed(1)}`}
              fill="none"
              stroke={r.color}
              strokeWidth={1.5}
              aria-hidden="true"
              style={{ strokeOpacity: (abierta || sel ? 0.12 : 0.5) * r.o, transition: 'stroke-opacity .6s ease' }}
            />
          )
        })}
        {esc.ramas.map((r) => (
          <g
            key={r.id}
            className="pinchable"
            role="button"
            tabIndex={0}
            aria-label={estaDentro(r.tema, r.id) ? `Salir de ${r.nombre}` : `Acercar a ${r.nombre}`}
            data-nodo={`tema:${r.tema}`}
            onClick={() => pulsarRama(r.tema, r.id)}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && pulsarRama(r.tema, r.id)}
            transform={`translate(${r.x.toFixed(1)} ${r.y.toFixed(1)}) scale(${lupa.toFixed(3)})`}
            style={{ opacity: r.o, transition: 'opacity .6s ease' }}
          >
            <circle r={22} fill="#ffffff" fillOpacity={0} />
          </g>
        ))}

        {esc.lineas.map((l, i) => (
          <line key={i} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} stroke={l.color} strokeWidth="1" style={{ strokeOpacity: abierta || (sel && l.idea !== sel) ? l.op * 0.12 : l.op, transition: 'stroke-opacity .6s ease' }} />
        ))}

        {/* La red: los hilos entre notas, curvos y punteados, por encima de las rectas de los temas. */}
        {modo === 'galaxia' &&
          hilosPintados.map((h) => (
            <path
              key={h.clave}
              d={h.d}
              fill="none"
              stroke="#e6e6ea"
              strokeWidth={h.activo ? 1.3 : 1}
              strokeDasharray="3 4"
              strokeLinecap="round"
              style={{ strokeOpacity: h.op, transition: 'stroke-opacity .4s ease' }}
              aria-hidden="true"
            />
          ))}
        {modo === 'galaxia' &&
          sintesisPintadas.map((s) =>
            s.curvas.map(({ d, nota }, k) => (
              <path
                key={`${s.id}-${k}`}
                d={d}
                fill="none"
                stroke={ORO}
                strokeWidth={2}
                strokeDasharray="0 5"
                strokeLinecap="round"
                style={{ strokeOpacity: s.abierta ? 0.9 : abierta ? 0.06 : sel ? (nota === sel ? 0.7 : 0.06) : 0.35, transition: 'stroke-opacity .4s ease' }}
                aria-hidden="true"
              />
            ))
          )}

        {esc.temas.map((x) => (
          <g
            key={x.id}
            className="pinchable"
            role="button"
            tabIndex={0}
            aria-label={foco === x.id ? 'Volver a toda la red' : `Acercar a ${x.nombre}`}
            aria-haspopup="menu"
            data-nodo={`tema:${x.id}`}
            onClick={() => pulsarTema(x.id)}
            onContextMenu={(e) => {
              e.preventDefault()
              abrirMenuTema(x.id, e.clientX, e.clientY)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') pulsarTema(x.id)
              else if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
                e.preventDefault()
                const r = e.currentTarget.getBoundingClientRect()
                abrirMenuTema(x.id, r.left + r.width / 2, r.top + r.height / 2)
              }
            }}
            style={{ opacity: x.o, transition: 'opacity .6s ease' }}
          >
            <g transform={`translate(${x.x.toFixed(1)} ${x.y.toFixed(1)}) scale(${lupa.toFixed(3)})`}>
              <circle r={30} fill="#ffffff" fillOpacity={0} />
              {/* Invisible: para que el nombre se siga pudiendo pulsar; el que se ve va encima de las notas. */}
              <text y={-16} fill="transparent" textAnchor="middle" className="rotulo-tema hueco" aria-hidden="true">
                {x.nombre.toLocaleUpperCase('es-ES')}
              </text>
            </g>
          </g>
        ))}

        {esc.ideas.filter((n) => !despidiendose.has(n.id)).map((n, i) => (
          <g
            key={n.id}
            className="pinchable"
            data-nodo={n.id}
            role="button"
            tabIndex={0}
            aria-label={galaxia.ideas.find((x) => x.id === n.id)?.texto || 'Nodo de voz'}
            transform={`translate(${n.x.toFixed(1)} ${n.y.toFixed(1)}) scale(${lupa.toFixed(3)})`}
            onClick={() => pulsarNota(n.id)}
            onContextMenu={(e) => abrirMenuCosa(e, 'nodo', n.id, () => elegirIdea(n.id))}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && pulsarNota(n.id)}
            style={{ opacity: encendida === n.id ? 1 : n.o, transition: 'opacity .6s ease' }}
          >
            {encendida === n.id && (
              <g className="encendida" aria-hidden="true">
                <circle r={26} fill={n.color} fillOpacity={0.22} />
                <circle r={12} fill="none" stroke={n.color} strokeWidth={1.6} />
              </g>
            )}
            <circle r={n.fijada ? 17 : 14} fill={n.color} style={{ fillOpacity: n.hecha ? 0 : n.fijada ? 0.26 : 0.1, transition: 'fill 1s ease' }} />
            {n.fijada && !n.hecha && <circle r={7} fill={n.color} fillOpacity={0.35} />}
            <circle
              className="punto"
              r={n.fijada ? n.r + 1.5 : n.r}
              fill={n.color}
              style={{ animation: n.hecha ? undefined : `tw 4.5s ease-in-out ${((i * 0.7) % 4.5).toFixed(1)}s infinite`, transition: 'fill 1s ease' }}
            />
            {sel === n.id && <circle r={9} fill="none" stroke="#e6e6ea" strokeWidth={1.2} />}
          </g>
        ))}
        {/* El circulito del centro de cada categoría y rama, donde se cruzan sus líneas: un clic acerca (o, ya dentro, aleja); el derecho abre su menú. */}
        {[...esc.temas.map((x) => ({ clave: x.id, tema: x.id, rama: undefined as string | undefined, nombre: x.nombre, color: x.color, x: x.x, y: x.y, o: x.o, r: 4 })), ...esc.ramas.map((r) => ({ clave: r.id, tema: r.tema, rama: r.id, nombre: r.nombre, color: r.color, x: r.x, y: r.y, o: r.o, r: 3.5 }))].map((m) => (
          <g
            key={`menu-${m.clave}`}
            className="pinchable simbolito"
            role="button"
            tabIndex={0}
            aria-label={estaDentro(m.tema, m.rama) ? `Salir de ${m.nombre}` : `Acercar a ${m.nombre}`}
            aria-haspopup="menu"
            data-nodo={`tema:${m.tema}`}
            onClick={(e) => {
              e.stopPropagation()
              if (m.rama) pulsarRama(m.tema, m.rama)
              else pulsarTema(m.tema)
            }}
            onContextMenu={(e) => {
              e.preventDefault()
              abrirMenuDesde(e, m.tema, m.rama)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                if (m.rama) pulsarRama(m.tema, m.rama)
                else pulsarTema(m.tema)
              } else if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
                e.preventDefault()
                abrirMenuDesde(e, m.tema, m.rama)
              }
            }}
            transform={`translate(${m.x.toFixed(1)} ${m.y.toFixed(1)}) scale(${lupa.toFixed(3)})`}
            style={{ opacity: m.o, transition: 'opacity .6s ease' }}
          >
            <circle r={14} fill="#ffffff" fillOpacity={0} />
            <circle r={m.r} fill="#0b0b0d" stroke={m.color} strokeOpacity={0.75} strokeWidth={1.2} />
          </g>
        ))}
        {/* Los nombres de los temas, encima de sus notas: que ninguna los tape al girar. */}
        <g aria-hidden="true" style={{ pointerEvents: 'none' }}>
          {esc.temas.map((x) => (
            <text
              key={x.id}
              transform={`translate(${x.x.toFixed(1)} ${x.y.toFixed(1)}) scale(${lupa.toFixed(3)})`}
              y={-16}
              fill={x.color}
              textAnchor="middle"
              className="rotulo-tema"
              style={{ opacity: x.o, transition: 'opacity .6s ease' }}
            >
              {x.nombre.toLocaleUpperCase('es-ES')}
            </text>
          ))}
          {esc.ramas.map((r) => (
            <text
              key={r.id}
              transform={`translate(${r.x.toFixed(1)} ${r.y.toFixed(1)}) scale(${lupa.toFixed(3)})`}
              y={-14}
              fill={r.color}
              textAnchor="middle"
              className="rotulo-subtema"
              style={{ opacity: r.o, transition: 'opacity .6s ease' }}
            >
              {enFrase(r.nombre)}
            </text>
          ))}
        </g>
        {/* Ideas esperando en otras notas: puntitos tenues alrededor. */}
        {brotes.map((b) => (
          <circle key={b.clave} cx={b.x} cy={b.y} r={1.8 * lupa} fill={b.color} style={{ opacity: 0.55 * Math.min(1, b.o) }} aria-hidden="true" />
        ))}
        {/* Las ideas que propone Claude: brotan de su nota, tenues, hasta que se aceptan. */}
        {ramasPintadas && (
          <g aria-hidden="true">
            {ramasPintadas.cargando && <circle className="pensando-anillo" cx={ramasPintadas.origen.x} cy={ramasPintadas.origen.y} r={16 * lupa} fill="none" stroke={ramasPintadas.color} strokeWidth={1.2} />}
            {ramasPintadas.puntos.map((p, k) => (
              <g key={k} className="rama">
                <line x1={ramasPintadas.origen.x} y1={ramasPintadas.origen.y} x2={p.x} y2={p.y} stroke={ramasPintadas.color} strokeOpacity={0.5} strokeDasharray="2 4" />
                <g transform={`translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) scale(${lupa.toFixed(3)})`}>
                  <circle r={5.5} fill="#0b0b0d" stroke={ramasPintadas.color} strokeOpacity={0.85} strokeDasharray="2 2" />
                  <text x={p.x >= ramasPintadas.origen.x ? 11 : -11} y={4} textAnchor={p.x >= ramasPintadas.origen.x ? 'start' : 'end'} className="rotulo-rama">
                    {acortar(p.texto)}
                  </text>
                </g>
              </g>
            ))}
          </g>
        )}
        {/* Las líneas doradas entre uniones, y las de cada unión de uniones a las suyas. */}
        {cumbresPintadas.map((c) =>
          c.hijas.map((h, k) => (
            <line
              key={`${c.id}-${k}`}
              x1={c.x}
              y1={c.y}
              x2={h.x}
              y2={h.y}
              stroke={ORO}
              strokeWidth={2}
              strokeDasharray="0 5"
              strokeLinecap="round"
              aria-hidden="true"
              style={{ strokeOpacity: c.abierta ? 0.9 : abierta || sel ? 0.06 : 0.45 * c.o, transition: 'stroke-opacity .4s ease' }}
            />
          ))
        )}
        {enlacesPintados.map((e) => (
          <g key={e.clave} aria-hidden="true" style={{ opacity: e.op, transition: 'opacity .4s ease' }}>
            <line x1={e.x1} y1={e.y1} x2={e.x2} y2={e.y2} stroke={ORO} strokeWidth={1.5} />
            <text
              transform={`translate(${e.tx.toFixed(1)} ${e.ty.toFixed(1)}) scale(${lupa.toFixed(3)})`}
              y={3}
              textAnchor="middle"
              className="rotulo-enlace"
            >
              {acortar(e.motivo, 30)}
            </text>
          </g>
        ))}
        {cumbresPintadas.map((s) => (
          <g
            key={s.id}
            className="pinchable"
            data-nodo={s.id}
            role="button"
            tabIndex={0}
            aria-label={`Unión de uniones: ${s.titulo}`}
            onClick={() => pulsarHex(s.id, s, notasDeCumbre(s.id), s.hijas)}
            onContextMenu={(e) => abrirMenuCosa(e, 'hex', s.id, () => pulsarHex(s.id, s, notasDeCumbre(s.id), s.hijas))}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && pulsarHex(s.id, s, notasDeCumbre(s.id), s.hijas)}
            transform={`translate(${s.x.toFixed(1)} ${s.y.toFixed(1)}) scale(${lupa.toFixed(3)})`}
            style={{ opacity: s.o, transition: 'opacity .6s ease' }}
          >
            <circle r={34} fill={ORO} fillOpacity={s.abierta ? 0.2 : 0.12} />
            <circle r={24} fill="none" stroke={ORO} strokeOpacity={0.6} strokeWidth={1.2} strokeDasharray="3 4" />
            <polygon points={HEXAGONO} fill={ORO} transform={s.abierta ? 'scale(1.75)' : 'scale(1.5)'} />
            {s.proyecto && <circle className="anillo-proyecto" r={30} fill="none" stroke={ORO} strokeOpacity={0.75} strokeWidth={1.3} strokeDasharray="4 4" />}
            {s.app && (
              <g className="marca-app" transform="translate(22 -22)" aria-hidden="true">
                <rect x={-11} y={-7} width={22} height={14} rx={4} fill="#0b0b0d" stroke={ORO} strokeOpacity={0.7} />
                <path d="M-4.5 -2.6 l-3 2.6 3 2.6 M4.5 -2.6 l3 2.6 -3 2.6 M1.3 -4 l-2.6 8" strokeWidth={1.2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
              </g>
            )}
            <text y={44} textAnchor="middle" className="rotulo-sintesis rotulo-cumbre">
              {acortar(s.titulo, 26).toLocaleUpperCase('es-ES')}
            </text>
          </g>
        ))}
        {/* Las síntesis: un hexágono dorado entre las notas de las que salen. */}
        {modo === 'galaxia' &&
          sintesisPintadas.map((s) => (
            <g
              key={s.id}
              className="pinchable"
              data-nodo={s.id}
              role="button"
              tabIndex={0}
              aria-label={`Síntesis: ${s.titulo}`}
              onClick={() => pulsarHex(s.id, s, s.notas)}
              onContextMenu={(e) => abrirMenuCosa(e, 'hex', s.id, () => pulsarHex(s.id, s, s.notas))}
              onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && pulsarHex(s.id, s, s.notas)}
              transform={`translate(${s.x.toFixed(1)} ${s.y.toFixed(1)}) scale(${lupa.toFixed(3)})`}
              style={{ opacity: s.o, transition: 'opacity .6s ease' }}
            >
              <circle r={22} fill={ORO} fillOpacity={s.abierta ? 0.18 : 0.1} />
              <polygon points={HEXAGONO} fill={ORO} transform={s.abierta ? 'scale(1.2)' : undefined} />
              {/* Una app que se puede desarrollar lleva su «</>»; una con proyecto, un anillo que gira. */}
              {s.proyecto && <circle className="anillo-proyecto" r={16} fill="none" stroke={ORO} strokeOpacity={0.75} strokeWidth={1.3} strokeDasharray="4 4" />}
              {s.app && (
                <g className="marca-app" transform="translate(15 -15)" aria-hidden="true">
                  <rect x={-11} y={-7} width={22} height={14} rx={4} fill="#0b0b0d" stroke={ORO} strokeOpacity={0.7} />
                  <path d="M-4.5 -2.6 l-3 2.6 3 2.6 M4.5 -2.6 l3 2.6 -3 2.6 M1.3 -4 l-2.6 8" strokeWidth={1.2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
                </g>
              )}
              <text
                x={s.fuera === 'derecha' ? 17 : s.fuera === 'izquierda' ? -17 : 0}
                y={s.fuera === 'abajo' ? 26 : 4}
                textAnchor={s.fuera === 'derecha' ? 'start' : s.fuera === 'izquierda' ? 'end' : 'middle'}
                className="rotulo-sintesis"
              >
                {acortar(s.titulo, 26).toLocaleUpperCase('es-ES')}
              </text>
            </g>
          ))}
        {/* El icono de las notas de voz: a la derecha del punto, o a la izquierda si ya lleva el check. */}
        {esc.ideas
          .filter((n) => n.voz && !despidiendose.has(n.id))
          .map((n) => (
            <g
              key={n.id}
              aria-hidden="true"
              transform={`translate(${(n.x + (n.hecha ? -10 : 10) * lupa).toFixed(1)} ${(n.y - 10 * lupa).toFixed(1)}) scale(${lupa.toFixed(3)})`}
              style={{ opacity: Math.min(1, n.o / (n.hecha ? APAGADA : 1)) }}
            >
              <circle r={7.5} fill="#0b0b0d" fillOpacity={0.85} />
              <path d="M-5 0h0M-2.5 -2.5v5M0 -4.5v9M2.5 -2v4M5 -0.5v1" stroke={n.gris ? '#b8b8c0' : n.color} strokeWidth={1.4} strokeLinecap="round" />
            </g>
          ))}
        {/* El check de las hechas, aparte: el punto está apagado, el check no. */}
        {esc.ideas
          .filter((n) => n.hecha && !despidiendose.has(n.id))
          .map((n) => (
            <g key={n.id} aria-hidden="true" transform={`translate(${(n.x + 9 * lupa).toFixed(1)} ${(n.y - 10 * lupa).toFixed(1)}) scale(${lupa.toFixed(3)})`} style={{ opacity: Math.min(1, n.o / APAGADA) }}>
              <g className="check-hecha">
                <circle r={7.5} fill="#0b0b0d" fillOpacity={0.85} />
                <path d="M-3.6 0.1 -1.1 2.6 3.7 -2.5" stroke={VERDE_HECHA} strokeWidth={1.9} fill="none" strokeLinecap="round" strokeLinejoin="round" />
              </g>
            </g>
          ))}
        {fugaces.current.map((f) => {
          // En una lluvia, cada una arranca con su retraso: hasta entonces, quieta en su sitio.
          const p = Math.max(0, Math.min(1, (reloj.current.t - f.t0) / FUGAZ))
          // Arranca despacio y acelera; la estela crece y todo se apaga al final.
          const d = 620 * p * p
          const cola = 150 * Math.min(1, p * 2.5)
          const hx = f.x + f.dx * d
          const hy = f.y + f.dy * d
          const op = 1 - Math.pow(p, 1.8)
          const destello = Math.max(0, 1 - p * 5)
          return (
            <g key={f.id} aria-hidden="true" style={{ opacity: op }}>
              <defs>
                <linearGradient id={`fugaz-${f.id}`} gradientUnits="userSpaceOnUse" x1={hx - f.dx * cola} y1={hy - f.dy * cola} x2={hx} y2={hy}>
                  <stop offset="0" stopColor={f.color} stopOpacity="0" />
                  <stop offset="1" stopColor={f.color} stopOpacity="0.9" />
                </linearGradient>
              </defs>
              <line x1={hx - f.dx * cola} y1={hy - f.dy * cola} x2={hx} y2={hy} stroke={`url(#fugaz-${f.id})`} strokeWidth={2} strokeLinecap="round" />
              {/* El destello no crece (15/12, él: nada de extender): se apaga en su sitio. */}
              <circle cx={f.x} cy={f.y} r={14} fill={f.color} fillOpacity={0.25 * destello} />
              <circle cx={hx} cy={hy} r={10} fill={f.color} fillOpacity={0.15} />
              <circle cx={hx} cy={hy} r={2.6} fill="#ffffff" />
            </g>
          )
        })}
      </svg>

      <header className="barra">
        <div className={temaFoco ? 'marca con-tema' : 'marca'}>
          <Logo />
          <span className="nombre-app">BRAIN II</span>
          {temaFoco && (
            <>
              <span className="barra-sep">/</span>
              <span className="tema-foco">{temaFoco.nombre.toLocaleUpperCase('es-ES')}</span>
              {ramaFoco && (
                <>
                  <span className="barra-sep">/</span>
                  <span className="tema-foco">{ramaFoco.nombre.toLocaleUpperCase('es-ES')}</span>
                </>
              )}
              <button type="button" className="enlace" title="Toda la red" onClick={() => enfocar(null)}>
                ←<span className="largo"> Toda la red</span>
              </button>
            </>
          )}
        </div>
        <div className="acciones">
          <Actualizacion />
          {usarClaude && claudeListo && (
            <MedidorUso
              alAbrir={() => {
                setPapelera(false)
                setAjustes(true)
              }}
            />
          )}
          <button
            type="button"
            className={modo === 'lista' ? 'rueda abierta' : 'rueda'}
            title={modo === 'lista' ? 'Ver la red' : 'Ver la lista'}
            aria-label={modo === 'lista' ? 'Ver la red' : 'Ver las categorías y las uniones en una lista'}
            aria-pressed={modo === 'lista'}
            onClick={() => setModo((v) => (v === 'lista' ? 'galaxia' : 'lista'))}
          >
            {modo === 'lista' ? (
              <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                <circle cx="8" cy="8" r="1.6" fill="currentColor" />
                <circle cx="3.2" cy="4" r="1.1" fill="currentColor" />
                <circle cx="12.6" cy="3.6" r="1.1" fill="currentColor" />
                <circle cx="12" cy="12.4" r="1.1" fill="currentColor" />
                <circle cx="3.6" cy="12" r="1.1" fill="currentColor" />
                <path d="M8 8 3.2 4M8 8l4.6-4.4M8 8l4 4.4M8 8l-4.4 4" stroke="currentColor" strokeWidth=".9" strokeOpacity=".6" />
              </svg>
            ) : (
              <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                <path d="M5.5 3.5h8M5.5 8h8M5.5 12.5h8" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" />
                <circle cx="2.6" cy="3.5" r="1" fill="currentColor" />
                <circle cx="2.6" cy="8" r="1" fill="currentColor" />
                <circle cx="2.6" cy="12.5" r="1" fill="currentColor" />
              </svg>
            )}
          </button>
          <button
            type="button"
            className={papelera ? 'rueda boton-papelera abierta' : 'rueda boton-papelera'}
            title="Papelera"
            aria-label="Papelera"
            aria-expanded={papelera}
            onClick={() => {
              setAjustes(false)
              setPapelera((p) => !p)
            }}
          >
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
              <path d="M2.5 4h11M6.2 4V2.4h3.6V4M3.8 4l.8 9.6h6.8l.8-9.6M6.6 6.6v4.8M9.4 6.6v4.8" fill="none" stroke="currentColor" strokeWidth="1.15" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          <button type="button" className={ajustes ? 'rueda abierta' : 'rueda'} title="Ajustes" aria-label="Ajustes" aria-expanded={ajustes} onClick={() => {
              setPapelera(false)
              setAjustes((a) => !a)
            }}>
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
              <path d="M6.72 2.86L6.87 0.89L9.13 0.89L9.28 2.86A5.3 5.3 0 0 1 10.73 3.46L10.73 3.46L12.23 2.18L13.82 3.77L12.54 5.27A5.3 5.3 0 0 1 13.14 6.72L13.14 6.72L15.11 6.87L15.11 9.13L13.14 9.28A5.3 5.3 0 0 1 12.54 10.73L12.54 10.73L13.82 12.23L12.23 13.82L10.73 12.54A5.3 5.3 0 0 1 9.28 13.14L9.28 13.14L9.13 15.11L6.87 15.11L6.72 13.14A5.3 5.3 0 0 1 5.27 12.54L5.27 12.54L3.77 13.82L2.18 12.23L3.46 10.73A5.3 5.3 0 0 1 2.86 9.28L2.86 9.28L0.89 9.13L0.89 6.87L2.86 6.72A5.3 5.3 0 0 1 3.46 5.27L3.46 5.27L2.18 3.77L3.77 2.18L5.27 3.46A5.3 5.3 0 0 1 6.72 2.86Z" fill="none" stroke="currentColor" strokeWidth="1.15" strokeLinejoin="round" />
              <circle cx="8" cy="8" r="2.2" fill="none" stroke="currentColor" strokeWidth="1.15" />
            </svg>
          </button>
          <Buscador
            ref={buscador}
            galaxia={galaxia}
            consulta={consulta}
            alCambiar={setConsulta}
            alElegirTema={(id) => {
              setConsulta('')
              enfocar(id)
            }}
            alElegirIdea={(id) => {
              setConsulta('')
              elegirIdea(id)
            }}
            alElegirUnion={(id) => {
              setConsulta('')
              setSel(null)
              setAbierta(id)
            }}
          />
        </div>
      </header>

      {ajustes && (
        <Ajustes
          usarClaude={usarClaude}
          ocultarHechas={ocultarHechas}
          alCerrar={cerrarAjustes}
          alTutorial={() => {
            setAjustes(false)
            setBienvenida(true)
          }}
        />
      )}
      {bienvenida && <Bienvenida estado={claude} alEstado={setClaude} alCerrar={cerrarBienvenida} alSinClaude={sinClaude} />}
      {papelera && <Papelera alCerrar={cerrarPapelera} />}

      {menuTema &&
        (() => {
          if (menuTema.cosa) {
            const { tipo, abrir } = menuTema.cosa
            const idea = tipo === 'nodo' ? galaxia.ideas.find((i) => i.id === menuTema.id) : undefined
            const union = tipo === 'hex' ? galaxia.sintesis?.find((x) => x.id === menuTema.id) : undefined
            if (!idea && !union) return null
            const titulo = idea ? (galaxia.titulos?.[idea.id] ?? (idea.texto || 'Nodo de voz')) : union!.titulo
            const color = idea ? (galaxia.temas.find((t) => t.id === idea.temas[0])?.color ?? '#b8b8c0') : ORO
            const dentro = idea ? sel === idea.id : abierta === union!.id
            const borrar = async (): Promise<void> => {
              try {
                if (idea) await borrarIdea(idea.id)
                else {
                  await window.brain.red.borrarSintesis(union!.id)
                  if (abierta === union!.id) setAbierta(null)
                }
                setMenuTema(null)
              } catch (e) {
                setErrorMenu(e instanceof Error ? e.message : String(e))
              }
            }
            return (
              <div className="menu-tema" ref={menu} role="menu" aria-label={idea ? `Nodo ${titulo}` : `Unión ${titulo}`} style={{ left: menuTema.x, top: menuTema.y }}>
                <div className="menu-titulo" style={{ color }}>
                  {acortar(titulo, 30).toLocaleUpperCase('es-ES')}
                </div>
                {!menuTema.confirmar && (
                  <button
                    type="button"
                    role="menuitem"
                    autoFocus
                    onClick={() => {
                      setMenuTema(null)
                      if (dentro) alejar()
                      else abrir()
                    }}
                  >
                    {dentro ? 'Alejar' : 'Acercar'}
                  </button>
                )}
                <button
                  type="button"
                  role="menuitem"
                  autoFocus={menuTema.confirmar}
                  className={menuTema.confirmar ? 'peligro' : undefined}
                  onClick={() => (menuTema.confirmar ? void borrar() : setMenuTema({ ...menuTema, confirmar: true }))}
                >
                  {menuTema.confirmar ? '¿Seguro? Va a la papelera' : idea ? 'Borrar nodo' : 'Borrar unión'}
                </button>
                {errorMenu && <div className="menu-nota aviso">{errorMenu}</div>}
              </div>
            )
          }
          const tema = galaxia.temas.find((t) => t.id === menuTema.id)
          if (!tema) return null
          if (menuTema.rama) {
            const rama = esc.ramas.find((r) => r.id === menuTema.rama)
            if (!rama) return null
            return (
              <div className="menu-tema" ref={menu} role="menu" aria-label={`Rama ${rama.nombre}`} style={{ left: menuTema.x, top: menuTema.y }}>
                <div className="menu-titulo" style={{ color: tema.color }}>
                  {rama.nombre.toLocaleUpperCase('es-ES')} <span className="menu-de">· en {tema.nombre}</span>
                </div>
                <button
                  type="button"
                  role="menuitem"
                  autoFocus
                  onClick={() => {
                    setMenuTema(null)
                    pulsarRama(tema.id, rama.id)
                  }}
                >
                  {estaDentro(tema.id, rama.id) ? 'Alejar' : 'Acercar'}
                </button>
                <button type="button" role="menuitem" onClick={() => void borrarSubtema(tema.id, rama)}>
                  {rama.sub ? 'Borrar subcategoría' : `Devolver a ${tema.nombre}`}
                </button>
                <div className="menu-nota">{rama.sub ? `Sus nodos se quedan en ${tema.nombre}, sin esta subcategoría.` : `Sus nodos vuelven al centro de ${tema.nombre}.`}</div>
                {errorMenu && <div className="menu-nota aviso">{errorMenu}</div>}
              </div>
            )
          }
          const suyas = galaxia.ideas.filter((i) => i.temas.includes(tema.id))
          const solo = suyas.filter((i) => i.temas.length === 1).length
          const compartidas = suyas.length - solo
          return (
            <div className="menu-tema" ref={menu} role="menu" aria-label={`Categoría ${tema.nombre}`} style={{ left: menuTema.x, top: menuTema.y }}>
              <div className="menu-titulo" style={{ color: tema.color }}>
                {tema.nombre.toLocaleUpperCase('es-ES')}
              </div>
              {!menuTema.confirmar && (
                <button
                  type="button"
                  role="menuitem"
                  autoFocus
                  onClick={() => {
                    setMenuTema(null)
                    pulsarTema(tema.id)
                  }}
                >
                  {estaDentro(tema.id) ? 'Alejar' : 'Acercar'}
                </button>
              )}
              <button
                type="button"
                role="menuitem"
                autoFocus={menuTema.confirmar}
                className={menuTema.confirmar ? 'peligro' : undefined}
                onClick={() => (menuTema.confirmar ? void borrarTema(tema.id) : setMenuTema({ ...menuTema, confirmar: true }))}
              >
                {menuTema.confirmar ? `¿Seguro? ${solo} ${solo === 1 ? 'nodo va' : 'nodos van'} a la papelera` : 'Borrar categoría'}
              </button>
              {menuTema.confirmar && compartidas > 0 && (
                <div className="menu-nota">
                  {compartidas === 1 ? 'Un nodo que también está en otra categoría se queda en esa.' : `${compartidas} nodos que también están en otra categoría se quedan en esa.`}
                </div>
              )}
              {errorMenu && <div className="menu-nota aviso">{errorMenu}</div>}
            </div>
          )
        })()}

      <div className="clasificar">
        {terminales.some((t) => t.id !== terminalVista) && (
          <div className="pastillas-terminal">
            {terminales
              .filter((t) => t.id !== terminalVista)
              .map((t) => (
                <button
                  type="button"
                  key={t.id}
                  className={`pastilla-terminal ${t.estado}${teEsperan.has(t.id) ? ' te-espera' : ''}`}
                  title={`Ver Claude Code en ${t.carpeta}`}
                  onClick={() => verTerminal(t.id)}
                >
                  <svg width="10" height="10" viewBox="-6 -6 12 12" aria-hidden="true">
                    <polygon points="0,-5.6 4.85,-2.8 4.85,2.8 0,5.6 -4.85,2.8 -4.85,-2.8" fill="none" stroke="currentColor" strokeWidth="1.4" />
                  </svg>
                  <span className="corta">{t.titulo}</span>
                  <span className="que">{teEsperan.has(t.id) ? (t.estado === 'fin' ? 'ha terminado' : 'te necesita') : queHaceClaude(t.estado)}</span>
                </button>
              ))}
          </div>
        )}
        {usarClaude && !faltaClaude && clas.fase === 'quieto' && !clas.aviso && (galaxia.descartadas ?? 0) > 0 && (
          <button
            type="button"
            className="enlace revisar"
            title="Claude busca una unión distinta con los nodos que quedan, sin repetir las que borraste"
            onClick={() => window.brain.red.pensarOtras().catch((e: unknown) => setClas({ fase: 'error', mensaje: e instanceof Error ? e.message : String(e) }))}
          >
            {galaxia.descartadas === 1 ? 'Pensar otra unión' : `Pensar otras uniones · ${galaxia.descartadas}`}
          </button>
        )}
        {faltaClaude && clas.fase !== 'clasificando' ? (
          // Sin Claude Code: en vez del error de cada vez, un recordatorio que abre el tutorial.
          <button type="button" className="enlace falta-claude" onClick={() => setBienvenida(true)}>
            Sin Claude Code la red no crece sola · Cómo instalarlo
          </button>
        ) : usarClaude && textoEstado(clas) ? (
          <span className={clas.fase === 'error' ? 'estado error' : 'estado'} role="status">
            {textoEstado(clas)}
          </span>
        ) : (
          <Consejos usarClaude={usarClaude} />
        )}
      </div>

      {modo === 'lista' && <Lista
          galaxia={galaxia}
          consulta={consulta}
          sel={sel}
          abierta={abierta}
          alElegir={(id) => {
            setAbierta(null)
            setSel(id)
          }}
          alElegirUnion={(id) => {
            setSel(null)
            setAbierta(id)
          }}
        />}

      <div className="zoom" role="group" aria-label="Zoom" hidden={modo === 'lista'}>
        <button type="button" title="Acercar (+)" aria-label="Acercar" onClick={() => zoom(PASO_ZOOM)}>
          +
        </button>
        <button type="button" title="Alejar un nivel (−)" aria-label="Alejar un nivel" onClick={alejar}>
          −
        </button>
        <button type="button" title="Encuadrar (0)" aria-label="Encuadrar" onClick={encuadrar}>
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
            <path d="M1 5V1h4M9 1h4v4M13 9v4H9M5 13H1V9" stroke="currentColor" fill="none" strokeWidth="1.3" />
          </svg>
        </button>
      </div>

      <Atajo cual="nota" nombre="Nuevo nodo" para="Apuntar un nodo" alPulsar={() => void window.brain.captura.abrir()} />

      {terminales.map((t) => (
        <Terminal key={t.id} info={t} visible={terminalVista === t.id} conPanel={!!sintesisAbierta} alContraer={() => setTerminalVista(null)} alError={(m) => setClas({ fase: 'error', mensaje: m } as EstadoClasificar)} />
      ))}

      {sintesisAbierta && (
        <PanelSintesis
          sintesis={sintesisAbierta}
          galaxia={galaxia}
          usarClaude={usarClaude}
          alVer={(id) => {
            setAbierta(null)
            setSel(id)
          }}
          alVerUnion={(id) => {
            // Como pulsar su hexágono: la cámara va a él y se abre su panel.
            const h = sintesisPintadas.find((x) => x.id === id)
            const c = cumbresPintadas.find((x) => x.id === id)
            if (h) pulsarHex(id, h, h.notas)
            else if (c) pulsarHex(id, c, notasDeCumbre(id), c.hijas)
            else setAbierta(id)
          }}
          alEncender={setEncendida}
          alCerrar={() => setAbierta(null)}
        />
      )}

      {!sintesisAbierta && (
        <Tarjeta
          idea={ideaSel}
          temas={galaxia.temas}
          hayIdeas={galaxia.ideas.length > 0}
          posicion={posicion}
          total={hermanas.length}
          alPasar={pasar}
          alBorrar={borrarIdea}
          parecida={parecida}
          alVer={setSel}
          alEncender={setEncendida}
          enLista={modo === 'lista'}
          grupo={grupoTarjeta}
          red={{
            hilos: ideaSel
              ? hilosDe(galaxia, ideaSel.id).map((h) => {
                  const otra = galaxia.ideas.find((i) => i.id === h.otra)!
                  // Con su título corto, si es larga: entera, sin «…» (14/12).
                  return { otra: { ...otra, texto: galaxia.titulos?.[otra.id] ?? otra.texto }, motivo: h.motivo, color: galaxia.temas.find((t) => t.id === otra.temas[0])?.color ?? '#5d5d66' }
                })
              : [],
            usarClaude,
            ramas:
              ideaSel && (propuestasSel.length > 0 || (ramas && ramas.origen === ideaSel.id))
                ? { propuestas: pensandoSel ? [] : propuestasSel, cargando: pensandoSel, error: ramas && ramas.origen === ideaSel.id ? ramas.error : null }
                : null,
            alOtras: () => ideaSel && void expandir(ideaSel.id, [...(ramas && ramas.origen === ideaSel.id ? ramas.vistas : []), ...propuestasSel.map((p) => p.texto)]),
            alAceptar: async (p) => {
              if (ideaSel) await aceptar(ideaSel.id, p)
            },
            alDescartar: (p) => ideaSel && void window.brain.red.descartar(ideaSel.id, p.texto),
            alAceptarTodas: async () => {
              if (ideaSel) for (const p of [...propuestasSel]) await aceptar(ideaSel.id, p)
            },
            alCerrarRamas: () => {
              if (ideaSel) void window.brain.red.descartar(ideaSel.id, null)
              setRamas(null)
            }
          }}
        />
      )}
    </div>
  )
}

function escribiendo(e: KeyboardEvent): boolean {
  const el = e.target as HTMLElement | null
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)
}
