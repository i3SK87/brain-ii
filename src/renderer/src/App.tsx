import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { EstadoClasificar, Galaxia, Idea } from '@shared/tipos'
import {
  ALTO,
  ANCHO,
  CAMARA_NORMAL,
  CX,
  CY,
  RELOJ_CERO,
  VIAJE,
  ZOOM_MAX,
  ZOOM_MIN,
  ZOOM_SUBTEMA,
  ZOOM_TEMA,
  anclaSubtema,
  anclaTema,
  crearPolvo,
  escena,
  normalizar,
  ordenPorFecha,
  giroPolvo,
  type Camara,
  type Escena,
  type Llegada,
  type Punto,
  type Reloj
} from '@shared/galaxia'
import { Actualizacion } from './piezas/Actualizacion'
import { Atajo } from './piezas/Atajo'
import { Buscador } from './piezas/Buscador'
import { Logo } from './piezas/Logo'
import { Tarjeta } from './piezas/Tarjeta'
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
/** Lo que tarda la cámara en entrar en un tema o subtema, o en salir, en segundos. */
const VIAJE_CAMARA = 1.3
/** Arranca y frena despacio. */
const suaveCamara = (p: number): number => (1 - Math.cos(Math.PI * p)) / 2
/** Lo que tarda un tema en abrirse o cerrarse del todo al pasar el ratón, en segundos (con arranque y frenada suaves). */
const APERTURA_DURA = 1.4
/** Lo cerca que tiene que estar el ratón de algo de un tema (su punto, un subtema o una idea) para abrirlo, en píxeles del lienzo. */
const APERTURA_ENTRA = 22
/** Ya abierto, lo que puede alejarse de lo más cercano del tema sin que se cierre. */
const APERTURA_SIGUE = 36
const suave = (p: number): number => p * p * (3 - 2 * p)
/**
 * Cuánto se separan las ideas al abrir un tema, según el zoom: del todo en la
 * galaxia entera y nada desde el zoom de un tema (ahí ya se ven grandes; si se
 * separasen, se escaparían del ratón). Frenar, frenan siempre.
 */
const separacion = (z: number): number => Math.min(1, Math.max(0, (ZOOM_TEMA - z) / (ZOOM_TEMA - 1)))
/** Con el ratón encima, las ideas de un tema van a esta fracción de su velocidad. */
const LENTO = 0.1
/** Lo que se acerca o aleja cada pulsación de + y −. */
const PASO_ZOOM = 1.4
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

function textoEstado(clas: EstadoClasificar, pendientes: number, total: number): string {
  // Mientras clasifica, basta con el icono de carga del botón.
  if (clas.fase === 'clasificando') return ''
  if (clas.fase === 'error') return clas.mensaje
  if (pendientes > 0) return `${pendientes} sin clasificar`
  return total > 0 ? 'Todo clasificado' : ''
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

export function App(): React.JSX.Element {
  const [galaxia, setGalaxia] = useState<Galaxia>({ ideas: [], temas: [] })
  const [clas, setClas] = useState<EstadoClasificar>({ fase: 'quieto' })
  const [sel, setSel] = useState<string | null>(null)
  const [foco, setFoco] = useState<string | null>(null)
  /** Dentro del tema elegido, el subtema elegido: una capa más. */
  const [subfoco, setSubfoco] = useState<string | null>(null)
  const [consulta, setConsulta] = useState('')
  const [arrastrando, setArrastrando] = useState(false)
  const [, setTic] = useState(0)
  const repintar = useCallback(() => setTic((n) => n + 1), [])

  const quieto = useRef(window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const reloj = useRef<Reloj>({ ...RELOJ_CERO, fases: {}, abiertos: {} })
  /** Por tema, por dónde va su apertura (0–1), antes de suavizarla. */
  const progreso = useRef<Record<string, number>>({})
  /** Por tema, hacia dónde va su apertura (1 abrirse, 0 cerrarse): no cambia hasta llegar. */
  const rumbo = useRef<Record<string, number>>({})
  /** Adónde va la cámara: el zoom y lo que se ha movido respecto a su ancla (el tema elegido o el centro). */
  const vista = useRef({ z: 1, ox: 0, oy: 0 })
  const camara = useRef<Camara>(CAMARA_NORMAL)
  /** Si la cámara va de camino a un tema (o fuera de él): desde dónde y desde cuándo. */
  const viajeCamara = useRef<{ desde: Camara; t0: number } | null>(null)
  const llegadas = useRef<Record<string, Llegada>>({})
  /** Dónde se vio por última vez cada idea sin clasificar: de ahí sale al clasificarse. */
  const enFila = useRef<Record<string, Punto>>({})
  const anterior = useRef<Galaxia | null>(null)
  const ultimaEscena = useRef<Escena | null>(null)
  const puntero = useRef<Punto | null>(null)
  const encima = useRef<string | null>(null)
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
      // Las reclasificadas viajan desde donde estaban hasta su sitio nuevo.
      const estaban = new Map((ultimaEscena.current?.ideas ?? []).map((n) => [n.id, n]))
      for (const idea of g.ideas) {
        const vieja = antes.ideas.find((i) => i.id === idea.id)
        const n = estaban.get(idea.id)
        if (vieja?.reclasificar && !idea.reclasificar && n) llegadas.current[idea.id] = { t0: reloj.current.t, x: n.x, y: n.y }
      }
    }
    anterior.current = g
    setGalaxia(g)
    setSel((s) => (s && g.ideas.some((i) => i.id === s) ? s : null))
    const { foco: f, subfoco: s } = estado.current
    const temaSigue = f ? g.temas.find((x) => x.id === f) : undefined
    if (f && !temaSigue) setFoco(null)
    if (s && !temaSigue?.subtemas.some((x) => x.id === s)) setSubfoco(null)
  }, [])

  useEffect(() => {
    const traer = (): void => {
      window.brain.galaxia.obtener().then(recibir, (e) => console.error(e))
    }
    traer()
    window.brain.clasificar.estado().then(setClas, () => undefined)
    const dejar1 = window.brain.galaxia.alCambiar(traer)
    const dejar2 = window.brain.clasificar.alCambiar(setClas)
    return () => {
      dejar1()
      dejar2()
    }
  }, [recibir])

  /** El sitio exacto al que apunta la cámara ahora mismo. */
  const objetivo = useCallback((): Camara => {
    const { galaxia: g, foco: f, subfoco: s } = estado.current
    const ancla = (f && s && anclaSubtema(g, f, s, reloj.current)) || (f && anclaTema(g, f, reloj.current)) || { x: CX, y: CY }
    const v = vista.current
    return { z: v.z, x: ancla.x + v.ox, y: ancla.y + v.oy }
  }, [])

  /**
   * El tema que tiene el ratón encima: el que tiene algo suyo (su punto, uno
   * de sus subtemas o una de sus ideas) pegado al ratón.
   *
   * Para abrirse cuenta dónde está cada cosa con el tema cerrado, que no se
   * mueve al abrirlo: si contase dónde está ahora, al abrirse se alejaría del
   * ratón, se cerraría, volvería y se abriría otra vez (el parpadeo). Ya
   * abierto, aguanta cerca de su sitio cerrado o del abierto, con algo más de
   * margen: así se puede ir tras una idea que se ha separado.
   */
  const temaBajoPuntero = useCallback((): string | null => {
    const p = puntero.current
    const ahora = ultimaEscena.current
    if (!p || !ahora || arrastre.current?.movido) return null
    const { galaxia: g, foco: f, subfoco: sf } = estado.current
    const cerrada = escena({
      galaxia: g,
      reloj: { ...reloj.current, abiertos: {} },
      foco: f,
      subfoco: sf,
      camara: camara.current,
      llegadas: {}
    })
    const temasDe = new Map(g.ideas.map((i) => [i.id, i.temas]))
    /** Lo más cerca que queda el ratón de algo de cada tema, en una escena. */
    const distancias = (e: Escena): Map<string, number> => {
      const cerca = new Map<string, number>()
      const anotar = (tema: string, x: number, y: number): void => {
        const d = Math.hypot(p.x - x, p.y - y)
        if (d < (cerca.get(tema) ?? Infinity)) cerca.set(tema, d)
      }
      for (const t of e.temas) anotar(t.id, t.x, t.y)
      for (const s of e.subtemas) anotar(s.tema, s.x, s.y)
      for (const n of e.ideas) if (n.hueco === null) for (const t of temasDe.get(n.id) ?? []) anotar(t, n.x, n.y)
      return cerca
    }
    const enCerrada = distancias(cerrada)
    const enAhora = distancias(ahora)
    let mejor: string | null = null
    let dist = Infinity
    for (const [tema, dc] of enCerrada) {
      const sigue = encima.current === tema
      const d = sigue ? Math.min(dc, enAhora.get(tema) ?? Infinity) : dc
      if (d < (sigue ? APERTURA_SIGUE : APERTURA_ENTRA) && d < dist) {
        mejor = tema
        dist = d
      }
    }
    return mejor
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
      encima.current = temaBajoPuntero()
      let maximo = 0
      for (const t of estado.current.galaxia.temas) {
        // Avanza a ritmo fijo y se suaviza al usarlo: arranca y frena despacio.
        const antes = progreso.current[t.id] ?? 0
        // Lo empezado se acaba: solo se cambia de rumbo del todo abierto o del todo cerrado (si no, parpadea).
        if (antes <= 0 || antes >= 1) rumbo.current[t.id] = encima.current === t.id ? 1 : 0
        const meta = rumbo.current[t.id] ?? 0
        const paso = dt / APERTURA_DURA
        const p = meta > antes ? Math.min(meta, antes + paso) : Math.max(meta, antes - paso)
        progreso.current[t.id] = p
        const a = suave(p)
        r.abiertos[t.id] = a * separacion(camara.current.z)
        r.fases[t.id] = (r.fases[t.id] ?? r.t) + dt * (1 - (1 - LENTO) * a)
        maximo = Math.max(maximo, a)
      }
      r.giro += dt * (1 - (1 - LENTO) * maximo)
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
  }, [objetivo, temaBajoPuntero, repintar])

  // Sin animación, la cámara salta y el tema se abre de golpe.
  if (quieto.current) {
    camara.current = objetivo()
    for (const t of galaxia.temas) {
      progreso.current[t.id] = encima.current === t.id ? 1 : 0
      reloj.current.abiertos[t.id] = progreso.current[t.id] * separacion(camara.current.z)
    }
  }

  const resaltar = useMemo(() => coincidencias(galaxia, consulta), [galaxia, consulta])
  const esc = escena({ galaxia, reloj: reloj.current, foco, subfoco, camara: camara.current, llegadas: llegadas.current, resaltar })
  ultimaEscena.current = esc
  for (const i of esc.ideas) if (i.hueco !== null) enFila.current[i.id] = { x: i.x, y: i.y }
  for (const [id, ll] of Object.entries(llegadas.current)) if (reloj.current.t > ll.t0 + VIAJE + 1) delete llegadas.current[id]
  fugaces.current = fugaces.current.filter((f) => reloj.current.t < f.t0 + FUGAZ)
  const despidiendose = new Set(fugaces.current.map((f) => f.id))

  /**
   * Borrar una idea: su estrella sale disparada hacia fuera de la galaxia, con
   * estela, y se apaga. Sin animaciones, se borra sin más.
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
    setSel(null)
    await window.brain.ideas.borrar(id)
  }

  /**
   * Elegir un tema (y, dentro, un subtema): la cámara va hacia él y se acerca.
   * Sin tema, vuelve a toda la galaxia.
   */
  const enfocar = useCallback(
    (id: string | null, sub: string | null = null) => {
      const s = id ? sub : null
      vista.current = { z: s ? ZOOM_SUBTEMA : id ? ZOOM_TEMA : 1, ox: 0, oy: 0 }
      viajeCamara.current = { desde: { ...camara.current }, t0: performance.now() }
      estado.current.foco = id
      estado.current.subfoco = s
      setFoco(id)
      setSubfoco(s)
      repintar()
    },
    [repintar]
  )

  /** Acercar o alejar dejando quieto lo que hay bajo el punto `p` del lienzo. */
  const zoom = useCallback(
    (factor: number, p: Punto = { x: CX, y: CY }) => {
      const o = objetivo()
      const z = limitarZoom(o.z * factor)
      // El punto del mundo que está bajo `p` tiene que seguir bajo `p` después.
      const wx = o.x + (p.x - CX) / o.z
      const wy = o.y + (p.y - CY) / o.z
      const ancla = { x: o.x - vista.current.ox, y: o.y - vista.current.oy }
      vista.current = { z, ox: wx - (p.x - CX) / z - ancla.x, oy: wy - (p.y - CY) / z - ancla.y }
      viajeCamara.current = null
      repintar()
    },
    [objetivo, repintar]
  )

  /** Encuadrar: vuelta a la galaxia entera, también desde dentro de un tema (lo sale). */
  const encuadrar = useCallback(() => enfocar(null), [enfocar])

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
    const a = arrastre.current
    if (a && p) {
      const dx = p.x - a.x
      const dy = p.y - a.y
      if (!a.movido && Math.hypot(dx, dy) > 4) {
        a.movido = true
        setArrastrando(true)
      }
      if (a.movido) {
        const z = vista.current.z
        vista.current = { ...vista.current, ox: a.ox - dx / z, oy: a.oy - dy / z }
        viajeCamara.current = null
        if (quieto.current) repintar()
      }
    }
    if (quieto.current) {
      const t = temaBajoPuntero()
      if (t !== encima.current) {
        encima.current = t
        repintar()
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
    if (arrastre.current && !arrastre.current.movido && !document.querySelector('.tarjeta textarea')) setSel(null)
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
  const hermanas = useMemo(() => {
    if (!ideaSel) return []
    const tema = temaDeNavegacion(ideaSel, foco)
    // Dentro de un subtema, se pasa solo por las suyas.
    const sub = tema && tema === foco && subfoco && ideaSel.subtemas[tema] === subfoco ? subfoco : null
    return galaxia.ideas
      .filter((i) => (tema ? i.temas.includes(tema) && (!sub || i.subtemas[tema] === sub) : i.temas.length === 0))
      .sort(ordenPorFecha)
  }, [galaxia, ideaSel, foco, subfoco])
  const posicion = ideaSel ? hermanas.findIndex((i) => i.id === ideaSel.id) : -1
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
      // Se va adonde vive: su subtema si lo tiene.
      if (tema) enfocar(tema, idea.temas.length === 1 ? (idea.subtemas[tema] ?? null) : null)
    },
    [enfocar]
  )

  // Atajos de la galaxia; no cuando se escribe en un cuadro de texto.
  useEffect(() => {
    const tecla = (e: KeyboardEvent): void => {
      if ((e.ctrlKey && e.key.toLowerCase() === 'f') || (e.key === '/' && !escribiendo(e))) {
        e.preventDefault()
        buscador.current?.focus()
        buscador.current?.select()
        return
      }
      if (escribiendo(e) || e.ctrlKey || e.altKey || e.metaKey) return
      if (e.key === '+' || e.key === '=') zoom(PASO_ZOOM)
      else if (e.key === '-') zoom(1 / PASO_ZOOM)
      else if (e.key === '0') encuadrar()
      else if (e.key === 'ArrowRight') pasar(1)
      else if (e.key === 'ArrowLeft') pasar(-1)
      else if (e.key === 'Escape') {
        if (sel) setSel(null)
        else if (estado.current.subfoco) enfocar(estado.current.foco)
        else if (estado.current.foco) enfocar(null)
      } else return
      e.preventDefault()
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [zoom, encuadrar, pasar, enfocar, sel])

  const pendientes = galaxia.ideas.filter((i) => i.temas.length === 0 || i.reclasificar).length
  const temaFoco = galaxia.temas.find((x) => x.id === foco)
  const subFoco = temaFoco?.subtemas.find((s) => s.id === subfoco)
  /** Los rótulos de los subtemas, al mirar su tema o pasar el ratón por él. */
  const conRotulo = (tema: string): boolean => tema === foco || (progreso.current[tema] ?? 0) > 0.5

  return (
    <div className="galaxia">
      <svg
        ref={lienzo}
        className={arrastrando ? 'arrastrando' : undefined}
        viewBox={`0 0 ${ANCHO} ${ALTO}`}
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label="Galaxia de ideas"
        onPointerMove={alMover}
        onPointerDown={alPulsar}
        onPointerUp={alSoltar}
        onPointerCancel={alSoltar}
        onPointerLeave={() => (puntero.current = null)}
        onWheel={alRodar}
      >
        <g aria-hidden="true" transform={esc.polvo}>
          <g transform={giroPolvo(esc.giro)}>
            <Polvo />
          </g>
        </g>

        {esc.rayos.map((r, i) => (
          <line key={i} x1={r.x1} y1={r.y1} x2={r.x2} y2={r.y2} stroke={r.color} strokeWidth="1.2" style={{ strokeOpacity: r.op, transition: 'stroke-opacity .6s ease' }} />
        ))}

        <g
          className="pinchable"
          role="button"
          tabIndex={0}
          aria-label="Encuadrar toda la galaxia"
          onClick={encuadrar}
          onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && encuadrar()}
          transform={`translate(${esc.sol.x.toFixed(1)} ${esc.sol.y.toFixed(1)}) scale(${esc.solEscala.toFixed(3)})`}
        >
          <image href={calavera} x={-80} y={-82} width={160} height={163} style={{ mixBlendMode: 'screen' }}>
            <title>Calavera: BodyParts3D © DBCLS (CC BY-SA 2.1 JP); animación de Jahobr, Wikimedia Commons</title>
          </image>
        </g>

        {esc.lineas.map((l, i) => (
          <line key={i} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} stroke={l.color} strokeWidth="1" style={{ strokeOpacity: l.op, transition: 'stroke-opacity .6s ease' }} />
        ))}

        {esc.temas.map((x) => (
          <g
            key={x.id}
            className="pinchable"
            role="button"
            tabIndex={0}
            aria-label={foco === x.id && !subfoco ? 'Volver a toda la galaxia' : `Acercar a ${x.nombre}`}
            onClick={() => enfocar(foco === x.id && !subfoco ? null : x.id)}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && enfocar(foco === x.id && !subfoco ? null : x.id)}
            style={{ opacity: x.o, transition: 'opacity .6s ease' }}
          >
            <circle cx={x.x} cy={x.y} r={30} fill="#ffffff" fillOpacity={0} />
            <circle cx={x.x} cy={x.y} r={3} fill={x.color} fillOpacity={0.6} />
            <text x={x.x} y={x.y - 16} fill={x.color} textAnchor="middle" className="rotulo-tema">
              {x.nombre.toLocaleUpperCase('es-ES')}
            </text>
          </g>
        ))}

        {esc.subtemas.map((s) => {
          const dentroDeEl = foco === s.tema && subfoco === s.id
          const tema = galaxia.temas.find((x) => x.id === s.tema)
          const ir = (): void => enfocar(s.tema, dentroDeEl ? null : s.id)
          return (
            <g
              key={`${s.tema}/${s.id}`}
              className="pinchable"
              role="button"
              tabIndex={0}
              aria-label={dentroDeEl ? `Volver a ${tema?.nombre ?? 'su tema'}` : `Acercar a ${tema?.nombre ?? ''} › ${s.nombre}`}
              onClick={ir}
              onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && ir()}
              style={{ opacity: s.o, transition: 'opacity .6s ease' }}
            >
              <circle cx={s.x} cy={s.y} r={16} fill="#ffffff" fillOpacity={0} />
              <circle cx={s.x} cy={s.y} r={2.5} fill={s.color} fillOpacity={0.6} />
              {conRotulo(s.tema) && (
                <text x={s.x} y={s.y - 12} fill={s.color} textAnchor="middle" className="rotulo-subtema">
                  {s.nombre.toLocaleUpperCase('es-ES')}
                </text>
              )}
            </g>
          )
        })}

        {esc.ideas.filter((n) => !despidiendose.has(n.id)).map((n, i) => (
          <g
            key={n.id}
            className="pinchable"
            role="button"
            tabIndex={0}
            aria-label={galaxia.ideas.find((x) => x.id === n.id)?.texto ?? 'Idea'}
            transform={`translate(${n.x.toFixed(1)} ${n.y.toFixed(1)})`}
            onClick={() => setSel(n.id)}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && setSel(n.id)}
            style={{ opacity: n.o, transition: 'opacity .6s ease' }}
          >
            <circle r={14} fill={n.color} style={{ fillOpacity: 0.1, transition: 'fill 1s ease' }} />
            <circle className="punto" r={n.r} fill={n.color} style={{ animation: `tw 4.5s ease-in-out ${((i * 0.7) % 4.5).toFixed(1)}s infinite`, transition: 'fill 1s ease' }} />
            {sel === n.id && <circle r={9} fill="none" stroke="#e6e6ea" strokeWidth={1.2} />}
          </g>
        ))}
        {fugaces.current.map((f) => {
          const p = Math.min(1, (reloj.current.t - f.t0) / FUGAZ)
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
              <circle cx={f.x} cy={f.y} r={6 + 22 * (1 - destello)} fill={f.color} fillOpacity={0.25 * destello} />
              <circle cx={hx} cy={hy} r={10} fill={f.color} fillOpacity={0.15} />
              <circle cx={hx} cy={hy} r={2.6} fill="#ffffff" />
            </g>
          )
        })}
      </svg>

      <header className="barra">
        <div className="marca">
          <Logo />
          <span>BRAIN II</span>
          {temaFoco && (
            <>
              <span className="barra-sep">/</span>
              <span>{temaFoco.nombre.toLocaleUpperCase('es-ES')}</span>
              {subFoco && (
                <>
                  <span className="barra-sep">/</span>
                  <span>{subFoco.nombre.toLocaleUpperCase('es-ES')}</span>
                </>
              )}
              <button type="button" className="enlace" onClick={() => (subFoco ? enfocar(temaFoco.id) : enfocar(null))}>
                {subFoco ? `← ${temaFoco.nombre}` : '← Toda la galaxia'}
              </button>
            </>
          )}
        </div>
        <div className="acciones">
          <Actualizacion />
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
          />
        </div>
      </header>

      <div className="clasificar">
        <span className={clas.fase === 'error' ? 'estado error' : 'estado'} role="status">
          {textoEstado(clas, pendientes, galaxia.ideas.length)}
        </span>
        <button
          type="button"
          className="boton"
          disabled={pendientes === 0 || clas.fase === 'clasificando'}
          aria-busy={clas.fase === 'clasificando'}
          onClick={() => void window.brain.clasificar.empezar().catch((e) => setClas({ fase: 'error', mensaje: String(e?.message ?? e) }))}
        >
          {clas.fase === 'clasificando' ? (
            <>
              <svg className="carga" width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
                <circle cx="7" cy="7" r="5.5" stroke="currentColor" strokeOpacity=".25" strokeWidth="1.6" fill="none" />
                <path d="M7 1.5a5.5 5.5 0 0 1 5.5 5.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" fill="none" />
              </svg>
              Clasificar
            </>
          ) : (
            'Clasificar'
          )}
        </button>
      </div>

      <div className="zoom" role="group" aria-label="Zoom">
        <button type="button" title="Acercar (+)" aria-label="Acercar" onClick={() => zoom(PASO_ZOOM)}>
          +
        </button>
        <button type="button" title="Alejar (−)" aria-label="Alejar" onClick={() => zoom(1 / PASO_ZOOM)}>
          −
        </button>
        <button type="button" title="Encuadrar (0)" aria-label="Encuadrar" onClick={encuadrar}>
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
            <path d="M1 5V1h4M9 1h4v4M13 9v4H9M5 13H1V9" stroke="currentColor" fill="none" strokeWidth="1.3" />
          </svg>
        </button>
      </div>

      <Atajo />

      <Tarjeta
        idea={ideaSel}
        temas={galaxia.temas}
        hayIdeas={galaxia.ideas.length > 0}
        posicion={posicion}
        total={hermanas.length}
        alPasar={pasar}
        alBorrar={borrarIdea}
      />
    </div>
  )
}

function escribiendo(e: KeyboardEvent): boolean {
  const el = e.target as HTMLElement | null
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)
}
