/**
 * Dónde está cada cosa de la galaxia en un instante.
 *
 * Todo vive en un «plano» centrado en 0,0 que gira despacio (una vuelta cada
 * 5 minutos) y se ve algo inclinado, como un disco: al proyectarlo, la x se
 * multiplica por 0,92 y la y por 0,69. Encima va la cámara (acercar, alejar,
 * mover). Las coordenadas de salida son las del lienzo de 1280 × 800.
 *
 * Los giros no salen del reloj directamente sino de «fases» que avanza quien
 * pinta: así un tema puede frenar (al pasar el ratón por encima) sin que sus
 * ideas den un salto.
 *
 * Dentro de cada tema, las ideas se juntan por subtema: cada subtema es un
 * nodo propio (una capa más) que gira alrededor del tema, unido a él, y sus
 * ideas giran alrededor del subtema, unidas a él.
 */
import type { Galaxia, Idea } from './tipos'

export const ANCHO = 1280
export const ALTO = 800
export const CX = ANCHO / 2
export const CY = ALTO / 2

/** Una vuelta cada 5 minutos. */
const GIRO = (2 * Math.PI) / 300
const PX = 0.92
const PY = 0.69
/** La columna de las ideas sin clasificar, a la izquierda, centrada en alto. */
const FILA_X = 56
const FILA_ALTO = 540
/** Lo que tarda una idea recién clasificada en llegar a su órbita. */
export const VIAJE = 1.6
const ANILLOS = [
  { radio: 320, cabe: 10 },
  { radio: 540, cabe: 16 },
  { radio: 760, cabe: 22 }
]
/** Lo que se aleja del centro de su tema la idea más lejana, más o menos. */
const RADIO_CUMULO = 100
/** Cuánto se abre un tema con el ratón encima. */
const APERTURA = 1.1
/** Lo más cerca del centro que puede quedar una idea de dos temas. */
const MEDIO_MINIMO = 220

export const ZOOM_TEMA = 2.4
export const ZOOM_SUBTEMA = 4.6
export const ZOOM_MIN = 0.5
export const ZOOM_MAX = 6

export interface Camara {
  z: number
  x: number
  y: number
}

export const CAMARA_NORMAL: Camara = { z: 1, x: CX, y: CY }

/** Una idea que acaba de clasificarse: cuándo sale y desde dónde. */
export interface Llegada {
  t0: number
  x: number
  y: number
}

export interface Punto {
  x: number
  y: number
}

/** El estado de los relojes: `t` real (segundos); el resto, fases que pueden frenar. */
export interface Reloj {
  t: number
  /** Fase del giro de toda la galaxia. */
  giro: number
  /** Fase de las órbitas de cada tema. */
  fases: Record<string, number>
  /** Cuánto está abierto cada tema, de 0 a 1. */
  abiertos: Record<string, number>
}

export const RELOJ_CERO: Reloj = { t: 0, giro: 0, fases: {}, abiertos: {} }

export interface TemaEnEscena extends Punto {
  id: string
  nombre: string
  color: string
  /** Opacidad: los demás se apagan al acercarse a uno. */
  o: number
  /** Lo que ocupa su cúmulo en pantalla ahora (abierto o no): mientras el ratón siga dentro, sigue abierto. */
  radio: number
  /** Lo que ocupa cerrado: para abrirse, el ratón tiene que entrar aquí. */
  radioCerrado: number
}

export interface SubtemaEnEscena extends Punto {
  tema: string
  id: string
  nombre: string
  color: string
  /** Opacidad: se apaga si se mira otro tema u otro subtema. */
  o: number
}

export interface IdeaEnEscena extends Punto {
  id: string
  color: string
  r: number
  o: number
  /** Sin clasificar (o aún de camino): en gris. */
  gris: boolean
  /** Si está en la fila de abajo, su sitio en ella. */
  hueco: number | null
}

export interface Linea {
  x1: number
  y1: number
  x2: number
  y2: number
  color: string
  op: number
}

export interface Escena {
  temas: TemaEnEscena[]
  subtemas: SubtemaEnEscena[]
  ideas: IdeaEnEscena[]
  lineas: Linea[]
  rayos: Linea[]
  sol: Punto
  /** Cuánto mide la calavera (crece con el zoom, menos que la galaxia). */
  solEscala: number
  /** Para el polvo de fondo: gira con todo y se acerca menos que la galaxia. */
  giro: { cos: number; sin: number }
  polvo: string
}

/** Lo que separa, como mínimo, dos ideas vecinas de un corrillo (en el plano, sin abrir). */
const ESPACIO = 22

/**
 * Cómo se reparten `n` ideas en anillos alrededor de un centro: el primero a
 * `r0`, cada uno `paso` más allá, y en cada anillo tantas como quepan a
 * `ESPACIO` unas de otras, a la misma distancia entre sí.
 */
function anillos(n: number, r0: number, paso: number): { r: number; n: number }[] {
  const fuera: { r: number; n: number }[] = []
  for (let r = r0; n > 0; r += paso) {
    const cabe = Math.max(1, Math.floor((2 * Math.PI * r) / ESPACIO))
    const aqui = Math.min(cabe, n)
    fuera.push({ r, n: aqui })
    n -= aqui
  }
  return fuera
}

const ease = (p: number): number => 1 - Math.pow(1 - p, 3)
const limitar = (p: number): number => Math.min(1, Math.max(0, p))

function perpendicular(a: Punto, b: Punto): Punto {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const l = Math.hypot(dx, dy) || 1
  return { x: -dy / l, y: dx / l }
}

/** El centro de cada tema en el plano, por su orden de creación. */
export function centrosTemas(n: number): Punto[] {
  const puntos: Punto[] = []
  let quedan = n
  for (let k = 0; k < ANILLOS.length && quedan > 0; k++) {
    const { radio, cabe } = ANILLOS[k]
    const aqui = k === ANILLOS.length - 1 ? quedan : Math.min(cabe, quedan)
    for (let i = 0; i < aqui; i++) {
      const a = ((200 + k * 17 + (i * 360) / aqui) * Math.PI) / 180
      puntos.push({ x: radio * Math.cos(a), y: radio * Math.sin(a) })
    }
    quedan -= aqui
  }
  return puntos
}

/** Cuánto hay que encoger la galaxia para que quepa: 1 con un solo anillo. */
export function escalaParaCaber(n: number): number {
  let r = ANILLOS[0].radio
  let acumulado = 0
  for (const a of ANILLOS) {
    if (n > acumulado) r = a.radio
    acumulado += a.cabe
  }
  const fuera = r + RADIO_CUMULO
  return Math.min(1, 300 / (PY * fuera), 600 / (PX * fuera))
}

export function ordenPorFecha(a: Idea, b: Idea): number {
  return a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : a.id < b.id ? -1 : 1
}

/** Las ideas sin clasificar, en el orden de la fila de abajo. */
export function sinClasificar(g: Galaxia): Idea[] {
  return g.ideas.filter((i) => i.temas.length === 0).sort(ordenPorFecha)
}

/** Dónde se pinta el hueco `i` de la columna de la izquierda (de `n`). */
export function huecoFila(i: number, n: number, t: number): Punto {
  const paso = n > 1 ? Math.min(64, FILA_ALTO / (n - 1)) : 0
  return { x: FILA_X + Math.sin(t * 0.9 + i * 1.3) * 4, y: CY - ((n - 1) * paso) / 2 + i * paso }
}

/** El vaivén de unos píxeles de cada tema. */
function mecer(c: Punto, j: number, t: number): Punto {
  return { x: c.x + Math.sin(t * 0.07 + j * 1.7) * 10, y: c.y + Math.cos(t * 0.06 + j * 2.3) * 7 }
}

/** Del plano al lienzo, sin cámara: girado e inclinado. */
function proyectar(p: Punto, giro: number, k: number): Punto {
  const g = giro * GIRO
  const c = Math.cos(g)
  const s = Math.sin(g)
  return { x: CX + k * PX * (p.x * c - p.y * s), y: CY + k * PY * (p.x * s + p.y * c) }
}

/** Dónde está el tema `id` en el lienzo, sin cámara: a lo que se ancla la cámara al acercarse. */
export function anclaTema(galaxia: Galaxia, id: string, reloj: Reloj): Punto | null {
  const i = galaxia.temas.findIndex((x) => x.id === id)
  if (i < 0) return null
  const c = centrosTemas(galaxia.temas.length)[i]
  return proyectar(mecer(c, i, reloj.t), reloj.giro, escalaParaCaber(galaxia.temas.length))
}

/** De un punto de la pantalla al lienzo sin cámara, y al revés. */
export function deCamara(p: Punto, cam: Camara): Punto {
  return { x: cam.x + (p.x - CX) / cam.z, y: cam.y + (p.y - CY) / cam.z }
}

export interface Entrada {
  galaxia: Galaxia
  reloj: Reloj
  /** El tema elegido: los demás se apagan. */
  foco: string | null
  /** Dentro del tema elegido, el subtema elegido: lo demás del tema se apaga. */
  subfoco?: string | null
  camara: Camara
  llegadas: Record<string, Llegada>
  /** Si hay búsqueda, las ideas que coinciden; las demás se apagan. */
  resaltar?: Set<string> | null
}

/** Los subtemas de un tema con alguna idea de un solo tema, en su orden. */
function corrillos(galaxia: Galaxia, temaId: string, ideas: Idea[]): { id: string; ideas: Idea[] }[] {
  const tema = galaxia.temas.find((t) => t.id === temaId)
  const orden = new Map((tema?.subtemas ?? []).map((s, i) => [s.id, i]))
  const grupos = new Map<string, Idea[]>()
  for (const idea of ideas) {
    const sub = idea.subtemas[temaId]
    const clave = sub && orden.has(sub) ? sub : ''
    if (!grupos.has(clave)) grupos.set(clave, [])
    grupos.get(clave)!.push(idea)
  }
  return [...grupos.entries()]
    .sort(([a], [b]) => (a === '' ? -1 : b === '' ? 1 : orden.get(a)! - orden.get(b)!))
    .map(([id, lista]) => ({ id, ideas: lista }))
}

/** Un corrillo de un tema: su centro en el plano y dónde va cada una de sus ideas. */
interface Corrillo {
  /** El id de su subtema, o '' para las ideas del tema sin subtema. */
  id: string
  centro: Punto
  ideas: { idea: Idea; p: Punto }[]
}

/**
 * Cómo se reparten en el plano las ideas de un solo tema. Sin subtemas, giran
 * alrededor del tema. Con subtemas, cada subtema es un nodo que gira alrededor
 * del tema, lo bastante lejos para no pisarse, con sus ideas en anillos a su
 * alrededor.
 */
function disponer(
  galaxia: Galaxia,
  temaId: string,
  base: Punto,
  reloj: Reloj
): { solo: boolean; corrillos: Corrillo[]; alcance: number; alcanceCerrado: number } {
  const validos = new Set(galaxia.temas.map((x) => x.id))
  const suyas = [...galaxia.ideas].sort(ordenPorFecha).filter((i) => {
    const v = i.temas.filter((id) => validos.has(id))
    return v.length === 1 && v[0] === temaId
  })
  const fase = reloj.fases[temaId] ?? reloj.t
  const abre = 1 + APERTURA * (reloj.abiertos[temaId] ?? 0)
  const grupos = corrillos(galaxia, temaId, suyas)
  // «Solo» es un tema sin subtemas: sus ideas, alrededor del tema mismo.
  const solo = grupos.length === 1 && grupos[0].id === ''
  const anillosDe = grupos.map((g) => anillos(g.ideas.length, solo ? 42 : 24, solo ? 20 : 18))
  const radioMayor = Math.max(0, ...anillosDe.map((a) => a.at(-1)?.r ?? 0))
  const n = grupos.length
  const dist = solo ? 0 : Math.max(radioMayor + 56, 96, n > 1 ? (2 * radioMayor + 2 * ESPACIO) / (2 * Math.sin(Math.PI / n)) : 0)
  let alcance = 30
  let alcanceCerrado = 30
  const fuera = grupos.map((g, kk) => {
    // Cada corrillo gira muy despacio alrededor del tema.
    const ac = (kk * 2 * Math.PI) / n + 0.6 + fase * 0.05
    const centro = { x: base.x + Math.cos(ac) * dist * abre, y: base.y + Math.sin(ac) * dist * abre }
    const ideas: Corrillo['ideas'] = []
    let j = 0
    anillosDe[kk].forEach((anillo, m) => {
      for (let q = 0; q < anillo.n; q++, j++) {
        const a = (q * 2 * Math.PI) / anillo.n + m * 0.7 + fase * (6 / anillo.r)
        const r = anillo.r * abre
        ideas.push({ idea: g.ideas[j], p: { x: centro.x + Math.cos(a) * r, y: centro.y + Math.sin(a) * r } })
      }
    })
    const rMax = anillosDe[kk].at(-1)?.r ?? 0
    alcance = Math.max(alcance, (dist + rMax) * abre + 8)
    alcanceCerrado = Math.max(alcanceCerrado, dist + rMax + 8)
    return { id: g.id, centro, ideas }
  })
  return { solo, corrillos: fuera, alcance, alcanceCerrado }
}

/** Dónde está el subtema `sub` del tema `tema` en el lienzo, sin cámara: a lo que se ancla la cámara al acercarse a él. */
export function anclaSubtema(galaxia: Galaxia, tema: string, sub: string, reloj: Reloj): Punto | null {
  const i = galaxia.temas.findIndex((x) => x.id === tema)
  if (i < 0) return null
  const base = mecer(centrosTemas(galaxia.temas.length)[i], i, reloj.t)
  const d = disponer(galaxia, tema, base, reloj)
  const c = d.solo ? null : d.corrillos.find((x) => x.id === sub)
  return c ? proyectar(c.centro, reloj.giro, escalaParaCaber(galaxia.temas.length)) : null
}

export function escena({ galaxia, reloj, foco, subfoco = null, camara, llegadas, resaltar }: Entrada): Escena {
  const { t } = reloj
  const k = escalaParaCaber(galaxia.temas.length)
  const pantalla = (p: Punto): Punto => {
    const q = proyectar(p, reloj.giro, k)
    return { x: CX + (q.x - camara.x) * camara.z, y: CY + (q.y - camara.y) * camara.z }
  }
  const aPantalla = k * camara.z * PX

  const indice = new Map(galaxia.temas.map((x, i) => [x.id, i]))
  const centros = centrosTemas(galaxia.temas.length).map((c, j) => mecer(c, j, t))
  const enPlano = new Map(galaxia.temas.map((x, j) => [x.id, centros[j]]))
  const enPantalla = new Map(galaxia.temas.map((x, j) => [x.id, pantalla(centros[j])]))
  const dentro = (temas: string[]): boolean => !foco || temas.includes(foco)
  const brilla = (id: string): boolean => !resaltar || resaltar.has(id)

  const ideas: IdeaEnEscena[] = []
  const lineas: Linea[] = []
  const subtemas: SubtemaEnEscena[] = []
  const radioTema = new Map<string, number>()
  const radioCerrado = new Map<string, number>()

  /** Dentro de lo que se mira: su tema y, si se mira un subtema, ese subtema. */
  const mirada = (idea: Idea, temasValidos: string[]): boolean =>
    dentro(temasValidos) && (!foco || !subfoco || idea.subtemas[foco] === subfoco)

  /**
   * Una idea en su órbita: la pone en escena, con su viaje si acaba de
   * clasificarse. Se une a su subtema si lo tiene (`nodo`); si no, a sus temas.
   */
  const colocar = (idea: Idea, temasValidos: string[], orbita: Punto, nodo: Punto | null = null): void => {
    const ll = llegadas[idea.id]
    const p = ll ? limitar((t - ll.t0) / VIAJE) : 1
    const e = ease(p)
    const x = ll ? ll.x + (orbita.x - ll.x) * e : orbita.x
    const y = ll ? ll.y + (orbita.y - ll.y) * e : orbita.y
    const gris = p < 0.55
    const color = gris ? '#5d5d66' : galaxia.temas[indice.get(temasValidos[0])!].color
    const o = (mirada(idea, temasValidos) ? 1 : dentro(temasValidos) ? 0.3 : 0.12) * (brilla(idea.id) ? 1 : 0.15)
    ideas.push({ id: idea.id, x, y, color, r: gris ? 3.5 : 4.5, o, gris, hueco: null })
    const op = p >= 1 ? (mirada(idea, temasValidos) && brilla(idea.id) ? 0.3 : 0.04) : 0
    if (nodo) lineas.push({ x1: x, y1: y, x2: nodo.x, y2: nodo.y, color: galaxia.temas[indice.get(temasValidos[0])!].color, op })
    else
      for (const id of temasValidos) {
        const c = enPantalla.get(id)!
        lineas.push({ x1: x, y1: y, x2: c.x, y2: c.y, color: galaxia.temas[indice.get(id)!].color, op })
      }
  }

  // Las ideas de un solo tema: alrededor del tema o, si tienen subtema, de su subtema.
  const ordenadas = [...galaxia.ideas].sort(ordenPorFecha)
  const validosDe = (i: Idea): string[] => i.temas.filter((id) => indice.has(id))
  for (const tema of galaxia.temas) {
    const d = disponer(galaxia, tema.id, enPlano.get(tema.id)!, reloj)
    const ct = enPantalla.get(tema.id)!
    for (const c of d.corrillos) {
      const sub = d.solo ? undefined : tema.subtemas.find((s) => s.id === c.id)
      const nodo = sub ? pantalla(c.centro) : null
      for (const { idea, p } of c.ideas) colocar(idea, [tema.id], pantalla(p), nodo)
      if (sub && nodo) {
        const aqui = foco === tema.id && (!subfoco || subfoco === sub.id)
        const visible = !resaltar || c.ideas.some(({ idea }) => resaltar.has(idea.id))
        const o = (aqui || !foco ? 1 : foco === tema.id ? 0.3 : 0.12) * (visible ? 1 : 0.3)
        subtemas.push({ tema: tema.id, id: sub.id, nombre: sub.nombre, color: tema.color, x: nodo.x, y: nodo.y, o })
        lineas.push({ x1: nodo.x, y1: nodo.y, x2: ct.x, y2: ct.y, color: tema.color, op: dentro([tema.id]) && visible ? (aqui || !subfoco ? 0.35 : 0.1) : 0.04 })
      }
    }
    radioTema.set(tema.id, d.alcance * aPantalla)
    radioCerrado.set(tema.id, d.alcanceCerrado * aPantalla)
  }

  // Las de dos temas, entre los dos.
  let mixtas = 0
  for (const idea of ordenadas) {
    const v = validosDe(idea)
    if (v.length < 2) continue
    const ps = v.map((id) => enPlano.get(id)!)
    let base = { x: ps.reduce((s, p) => s + p.x, 0) / ps.length, y: ps.reduce((s, p) => s + p.y, 0) / ps.length }
    // Dos temas muy separados dejan el punto medio encima de la calavera: se saca hacia fuera.
    const d = Math.hypot(base.x, base.y)
    if (d < MEDIO_MINIMO) {
      const dir = d > 1 ? { x: base.x / d, y: base.y / d } : perpendicular(ps[0], ps[1])
      base = { x: dir.x * MEDIO_MINIMO, y: dir.y * MEDIO_MINIMO }
    }
    const abre = 1 + APERTURA * Math.max(...v.map((id) => reloj.abiertos[id] ?? 0))
    const r0 = 22 + (mixtas % 2) * 8
    const r = r0 * abre
    const a = mixtas * 2.399 + (reloj.fases[v[0]] ?? t) * (6 / r0)
    mixtas++
    colocar(idea, v, pantalla({ x: base.x + Math.cos(a) * r, y: base.y + Math.sin(a) * r }))
  }

  // Las que esperan a clasificarse, en la fila de abajo.
  const pendientes = sinClasificar(galaxia)
  pendientes.forEach((idea, h) => {
    const p = huecoFila(h, pendientes.length, t)
    const o = (foco ? 0.35 : 1) * (brilla(idea.id) ? 1 : 0.15)
    ideas.push({ id: idea.id, ...p, color: '#5d5d66', r: 3.5, o, gris: true, hueco: h })
  })
  // Una idea con temas que ya no existen se trata como pendiente; aquí no llega nunca, pero por si acaso.
  for (const idea of ordenadas) {
    if (validosDe(idea).length === 0 && idea.temas.length > 0) {
      const p = huecoFila(pendientes.length, pendientes.length + 1, t)
      ideas.push({ id: idea.id, ...p, color: '#5d5d66', r: 3.5, o: 1, gris: true, hueco: pendientes.length })
    }
  }

  const temaVisible = (id: string): boolean => !resaltar || galaxia.ideas.some((i) => i.temas.includes(id) && resaltar.has(i.id))
  const temas: TemaEnEscena[] = galaxia.temas.map((x) => ({
    id: x.id,
    nombre: x.nombre,
    color: x.color,
    ...enPantalla.get(x.id)!,
    o: (!foco || foco === x.id ? 1 : 0.25) * (temaVisible(x.id) ? 1 : 0.3),
    radio: radioTema.get(x.id) ?? 30,
    radioCerrado: radioCerrado.get(x.id) ?? 30
  }))

  const sol = pantalla({ x: 0, y: 0 })
  // La calavera crece con el zoom, pero menos, para no tapar los temas al acercarse.
  const solEscala = Math.min(1.6, Math.max(0.6, Math.sqrt(camara.z)))
  const rayos: Linea[] = galaxia.temas.map((x) => {
    const c = enPantalla.get(x.id)!
    const dx = c.x - sol.x
    const dy = c.y - sol.y
    const l = Math.hypot(dx, dy) || 1
    return {
      x1: sol.x + (dx / l) * 92 * solEscala,
      y1: sol.y + (dy / l) * 96 * solEscala,
      x2: c.x,
      y2: c.y,
      color: x.color,
      op: !foco ? 0.3 : foco === x.id ? 0.35 : 0.06
    }
  })

  // El polvo se acerca menos que la galaxia: da profundidad.
  const dz = 1 + (camara.z - 1) * 0.3
  const dfx = CX + (camara.x - CX) * 0.3
  const dfy = CY + (camara.y - CY) * 0.3
  const g = reloj.giro * GIRO
  return {
    temas,
    subtemas,
    ideas,
    lineas,
    rayos,
    sol,
    solEscala,
    giro: { cos: Math.cos(g), sin: Math.sin(g) },
    polvo: `translate(${CX} ${CY}) scale(${dz.toFixed(3)}) translate(${(-dfx).toFixed(1)} ${(-dfy).toFixed(1)})`
  }
}

/** Las estrellitas del fondo, siempre las mismas: en el plano, hasta 1000 del centro. */
export interface Mota {
  px: number
  py: number
  r: number
  o: number
  dur: number
  del: number
}

export function crearPolvo(n = 160): Mota[] {
  let semilla = 7
  const azar = (): number => (semilla = (semilla * 16807) % 2147483647) / 2147483647
  return Array.from({ length: n }, () => {
    const a = azar() * Math.PI * 2
    const d = Math.sqrt(azar()) * 1300
    return {
      px: Math.cos(a) * d,
      py: Math.sin(a) * d,
      r: 0.5 + azar() * 0.8,
      o: 0.12 + azar() * 0.3,
      dur: 3 + azar() * 5,
      del: azar() * 6
    }
  })
}

/** Dónde se pinta una mota con el giro de este instante (sin la escala de los temas: el fondo llena siempre). */
export function posicionMota(m: Mota, giro: { cos: number; sin: number }): Punto {
  return { x: CX + PX * (m.px * giro.cos - m.py * giro.sin), y: CY + PY * (m.px * giro.sin + m.py * giro.cos) }
}

/** Para buscar: sin tildes ni mayúsculas. */
export function normalizar(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
}
