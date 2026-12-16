/**
 * Dónde está cada cosa de la galaxia en un instante.
 *
 * Todo vive en un «plano» centrado en 0,0 que gira despacio (una vuelta cada
 * 5 minutos) y se ve tumbado, como un disco: al proyectarlo, la x se
 * multiplica por 0,92 y la y por 0,43 (15/12, él: le gustó así en la maqueta).
 * Encima va la cámara (acercar, alejar, mover). Las coordenadas de salida son
 * las del lienzo de 1280 × 800.
 *
 * Lo único que se mueve solo es lo que gira (15/12, él: «ninguna animación que
 * no sea la de rotar»): ni vaivén de los temas ni notas que se abren de cerca.
 * Las categorías van en círculos alrededor de la calavera; cuando se llenan,
 * sus círculos se abren hacia fuera en vez de apretarlas.
 *
 * Los giros no salen del reloj directamente sino de «fases» que avanza quien
 * pinta: así un tema puede frenar (al pasar el ratón por encima) sin que sus
 * ideas den un salto.
 */
import type { Galaxia, Idea } from './tipos'

export const ANCHO = 1280
export const ALTO = 800
export const CX = ANCHO / 2
export const CY = ALTO / 2

/** Una vuelta cada 5 minutos. */
// Más lento (15/12, él): una vuelta de toda la red cada 10 minutos.
const GIRO = (2 * Math.PI) / 600
export const PX = 0.92
export const PY = 0.43
/** La columna de las ideas sin clasificar, a la izquierda, centrada en alto. */
const FILA_X = 56
const FILA_ALTO = 540
/**
 * Lo que gira cada cúmulo (radianes por segundo de su fase): todos sus anillos a la
 * vez, como una pieza (14/12). Antes cada anillo iba a 6/r y los de dentro corrían
 * más: las notas cambiaban de distancia entre sí sin parar y sus hilos ondulaban.
 */
// Más lento (15/12, él): la mitad que antes, una vuelta en unos 105 s.
const GIRO_CUMULO = 3 / 50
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
/** Hacia dónde sale cada rama, respecto a «hacia fuera» de la red (por fuera quedan las uniones): a un lado y a otro, abriéndose. */
const RAMA_ANGULOS = [0.85, -0.85, 1.6, -1.6, 2.35, -2.35]
/**
 * Cuánto se abren las notas de cada grupo con el zoom: nada (15/12, él: nada
 * de expandir ni contraer). Antes casi el doble al entrar en un tema.
 */
export function aireDe(_zoom: number): number {
  return 1
}

export const ZOOM_TEMA = 2.4
/** El zoom al entrar en un tema (15/12, él: «quiero que haya más zoom»; antes, ZOOM_TEMA). */
export const ZOOM_ENTRAR = 4
export const ZOOM_MIN = 0.5
// Lo justo para que una subcategoría pequeña llene la pantalla al entrar (15/12, él: «el zoom a full»),
// sin pasarse: con 30 la cámara y la animación hacían cosas raras.
export const ZOOM_MAX = 10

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
  /** Sale de su nexo al soltarla (16/12): viaja con su color, sin pasar por gris. */
  conColor?: boolean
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
  /** Lo que ocupa su cúmulo en pantalla. */
  radio: number
  /** Su centro sin el vaivén: solo gira con toda la galaxia. Guía la forma de los hilos. */
  fijo: Punto
}

export interface IdeaEnEscena extends Punto {
  id: string
  color: string
  r: number
  o: number
  /** Sin clasificar (o aún de camino): en gris. */
  gris: boolean
  /** Hecha: apagada y sin titilar. */
  hecha: boolean
  /** Nota de voz: lleva su icono de onda al lado. */
  voz: boolean
  /** Fijada: brilla más. */
  fijada: boolean
  /** Si está en la fila de abajo, su sitio en ella. */
  hueco: number | null
  /** Sus temas (los que existen); vacío si espera a clasificarse. */
  temas: string[]
  /** Si va en la rama de su subcategoría: su clave («tema/subtema»). */
  rama?: string
  /** Si está plegada en un nexo: el nexo. No se pinta en el lienzo; sale en el panel de su nexo. */
  nexo?: string
}

/** Una subcategoría con bastantes notas, separada de su categoría como un cúmulo propio (15/12). */
export interface RamaEnEscena extends Punto {
  /** «tema/la nota más antigua de la rama». */
  id: string
  tema: string
  /** La subcategoría que la nombra (null si la nombra el título de una nota). */
  sub: string | null
  /** Sus notas: al devolverla a su categoría, se recuerda por ellas. */
  notas: string[]
  nombre: string
  color: string
  o: number
  radio: number
  /** Su centro sin el vaivén: guía la forma de los hilos, como el de los temas. */
  fijo: Punto
  /** El centro de su tema, del que sale la rama. */
  desde: Punto
}

/**
 * Un nexo con sus nodos plegados dentro (16/12, «Grafo más legible»): sus
 * nodos dejan la categoría y no se pintan (solo salen en su panel); el
 * hexágono ocupa el sitio de una rama de su casa. Sus nodos van en `ideas`
 * con `nexo`, en el centro del hexágono: de ahí salen sus hilos hacia fuera.
 */
export interface NexoEnEscena extends Punto {
  id: string
  /** La categoría donde vive: la de la mayoría de sus nodos. */
  tema: string
  notas: string[]
  radio: number
  /** Su centro sin el vaivén: guía la forma de los hilos, como el de las ramas. */
  fijo: Punto
}

export interface Linea {
  x1: number
  y1: number
  x2: number
  y2: number
  color: string
  op: number
  /** La nota de la que sale (en las rectas de nota a tema). */
  idea?: string
}

export interface Escena {
  temas: TemaEnEscena[]
  ramas: RamaEnEscena[]
  nexos: NexoEnEscena[]
  ideas: IdeaEnEscena[]
  lineas: Linea[]
  rayos: Linea[]
  sol: Punto
  /** Los círculos de los temas, alrededor de la calavera, y el borde de la red: sus radios en pantalla (es una elipse: tumbada). */
  circulos: { rx: number; ry: number }[]
  borde: { rx: number; ry: number }
  /** Cuánto mide la calavera (crece con el zoom, menos que la galaxia). */
  solEscala: number
  /** Para el polvo de fondo: gira con todo y se acerca menos que la galaxia. */
  giro: { cos: number; sin: number }
  polvo: string
}

/** Lo que separa, como mínimo, dos ideas vecinas de un tema (en el plano, sin abrir). */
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

/** Cuánto hay que encoger la galaxia entera para que quepa en el lienzo, según lo que ocupa (`fuera`, en el plano). */
export function escalaParaCaber(fuera: number): number {
  return Math.min(1, 300 / (PY * fuera), 600 / (PX * fuera))
}

/** Lo mínimo entre dos cúmulos vecinos, y entre la calavera y los del primer círculo. */
const HUECO_CUMULOS = 34
const LIBRE_CALAVERA = 150

/** En qué círculo va el tema `i` (por su orden de creación, como `centrosTemas`). */
function anilloDe(i: number): number {
  let acumulado = 0
  for (let k = 0; k < ANILLOS.length - 1; k++) {
    acumulado += ANILLOS[k].cabe
    if (i < acumulado) return k
  }
  return ANILLOS.length - 1
}

export interface Circulos {
  /** El centro de cada tema en el plano, ya en su círculo. */
  centros: Punto[]
  /** El radio de cada círculo ocupado, en el plano. */
  radios: number[]
  /** Hasta dónde llega lo más lejano, en el plano. */
  fuera: number
}

/**
 * Los círculos de la red (15/12, él: «si se carga, que se expanda hacia los
 * lados, en círculos circundantes»): cada tema en su círculo alrededor de la
 * calavera, y cada círculo tan grande como haga falta para que sus cúmulos
 * (con sus ramas) no se pisen entre sí, ni con la calavera, ni con los del
 * círculo de dentro. Sin llenarse, los de siempre (320, 540, 760).
 */
export function circulos(galaxia: Galaxia, reloj: Reloj): Circulos {
  const base = centrosTemas(galaxia.temas.length)
  const plegados = nexosPlegados(galaxia)
  const info = galaxia.temas.map((tema, i) => {
    const c = base[i]
    const d = disponer(galaxia, tema.id, c, c, reloj, 1, plegados)
    let ext = 30
    for (const { p } of d.ideas) ext = Math.max(ext, Math.hypot(p.x - c.x, p.y - c.y) + 14)
    for (const r of [...d.ramas, ...d.nexos]) ext = Math.max(ext, Math.hypot(r.centro.x - c.x, r.centro.y - c.y) + r.alcance + 10)
    return { c, r: Math.hypot(c.x, c.y) || 1, a: Math.atan2(c.y, c.x), anillo: anilloDe(i), ext, k: 1 }
  })
  const radios: number[] = []
  let antes = 0
  let extAntes = 0
  for (let k = 0; k < ANILLOS.length; k++) {
    const suyos = info.filter((x) => x.anillo === k).sort((a, b) => a.a - b.a)
    if (!suyos.length) break
    const extMax = Math.max(...suyos.map((x) => x.ext))
    let R = k === 0 ? Math.max(ANILLOS[0].radio, LIBRE_CALAVERA + extMax) : Math.max(ANILLOS[k].radio + (antes - ANILLOS[k - 1].radio), antes + extAntes + extMax + HUECO_CUMULOS)
    if (suyos.length > 1) {
      suyos.forEach((x, j) => {
        const y = suyos[(j + 1) % suyos.length]
        let d = Math.abs(y.a - x.a)
        if (d > Math.PI) d = 2 * Math.PI - d
        R = Math.max(R, (x.ext + y.ext + HUECO_CUMULOS) / (2 * Math.sin(Math.max(0.05, d) / 2)))
      })
    }
    radios.push(R)
    for (const x of suyos) x.k = R / x.r
    antes = R
    extAntes = extMax
  }
  return {
    centros: info.map((x) => ({ x: x.c.x * x.k, y: x.c.y * x.k })),
    radios,
    fuera: Math.max(ANILLOS[0].radio + RADIO_CUMULO, ...info.map((x) => x.r * x.k + x.ext))
  }
}

/** Para pasar de una a otra en la tarjeta y en la lista: las fijadas primero, y luego por fecha. */
export function fijadasPrimero(a: Idea, b: Idea): number {
  return (b.fijada ? 1 : 0) - (a.fijada ? 1 : 0) || ordenPorFecha(a, b)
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
  const c = circulos(galaxia, reloj)
  return proyectar(c.centros[i], reloj.giro, escalaParaCaber(c.fuera))
}

/**
 * El centro de una rama, en el lienzo sin cámara (como `anclaTema`): adonde
 * mira la cámara al entrar en una subcategoría. Null si ya no existe.
 */
export function anclaRama(galaxia: Galaxia, temaId: string, ramaId: string, reloj: Reloj, zoomRelativo: number): Punto | null {
  const i = galaxia.temas.findIndex((x) => x.id === temaId)
  if (i < 0) return null
  const c = circulos(galaxia, reloj)
  const d = disponer(galaxia, temaId, c.centros[i], c.centros[i], reloj, aireDe(zoomRelativo))
  const r = d.ramas.find((x) => x.id === ramaId)
  return r ? proyectar(r.centro, reloj.giro, escalaParaCaber(c.fuera)) : null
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
  camara: Camara
  llegadas: Record<string, Llegada>
  /** Si hay búsqueda, las ideas que coinciden; las demás se apagan. */
  resaltar?: Set<string> | null
  /** El zoom respecto a la vista normal (la ventana tiene el suyo de base): abre las notas de cerca. */
  zoomRelativo?: number
  /**
   * Las notas sujetas por el ratón (15/12, él: solo se para la que tiene
   * debajo): su sitio en el plano sin cámara y cuánto pesa (1, quieta; al
   * soltarla baja a 0 y vuelve a su órbita sin saltos).
   */
  sujetas?: Map<string, Sujeta>
  /** La rama (subcategoría) en la que se ha entrado: lo demás de su tema se apaga. */
  focoRama?: string | null
}

export interface Sujeta {
  p: Punto
  peso: number
}

/** De la pantalla al plano sin cámara (donde se guarda lo sujeto), y al revés. */
export function sinCamara(p: Punto, cam: Camara): Punto {
  return { x: cam.x + (p.x - CX) / cam.z, y: cam.y + (p.y - CY) / cam.z }
}
export function sujetar(id: string, p: Punto, sujetas: Map<string, Sujeta> | undefined, cam: Camara): Punto {
  const s = sujetas?.get(id)
  if (!s) return p
  const q = { x: CX + (s.p.x - cam.x) * cam.z, y: CY + (s.p.y - cam.y) * cam.z }
  return { x: p.x + (q.x - p.x) * s.peso, y: p.y + (q.y - p.y) * s.peso }
}

/**
 * Dónde va en el plano cada idea de un solo tema: en anillos alrededor del
 * tema. También lo que ocupa el cúmulo, para saber su radio.
 */
interface Dispuestas {
  ideas: { idea: Idea; p: Punto; rama?: string; nexo?: string }[]
  alcance: number
  ramas: { id: string; sub: string; nucleo: string; notas: string[]; centro: Punto; fijo: Punto; alcance: number }[]
  nexos: { id: string; notas: string[]; centro: Punto; fijo: Punto; alcance: number }[]
}

/** Un nexo que pliega sus nodos: cuáles y en qué categoría vive. */
export interface NexoPlegado {
  id: string
  casa: string
  notas: string[]
}

/**
 * Los nexos que pliegan sus nodos (16/12, «Grafo más legible»: «una vez
 * absorbidos por el nexo solo necesito verlos dentro de este»). Los de abajo,
 * no los nexos de nexos. De cada uno, sus nodos clasificados; una nota va en
 * un solo nexo (el más antiguo, si alguna vez cae en dos). Vive en la
 * categoría de la mayoría de sus nodos (a igualdad, la creada antes), como su
 * hexágono en el almacén.
 */
export function nexosPlegados(galaxia: Galaxia): NexoPlegado[] {
  const orden = new Map(galaxia.temas.map((t, i) => [t.id, i]))
  const ideas = new Map(galaxia.ideas.map((i) => [i.id, i]))
  const cogidas = new Set<string>()
  const fuera: NexoPlegado[] = []
  // Solo los que él ha plegado (16/12: «elegir yo»): los demás se ven desplegados, con sus nodos.
  const lista = (galaxia.sintesis ?? []).filter((s) => !s.uniones && s.plegada).sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : a.id < b.id ? -1 : 1))
  for (const s of lista) {
    const notas = [...new Set(s.de)].filter((id) => !cogidas.has(id) && !!ideas.get(id)?.temas.some((t) => orden.has(t)))
    if (notas.length === 0) continue
    const cuenta = new Map<string, number>()
    for (const id of notas) {
      const t = ideas.get(id)!.temas.find((x) => orden.has(x))!
      cuenta.set(t, (cuenta.get(t) ?? 0) + 1)
    }
    const casa = [...cuenta].sort((a, b) => b[1] - a[1] || orden.get(a[0])! - orden.get(b[0])!)[0][0]
    for (const id of notas) cogidas.add(id)
    fuera.push({ id: s.id, casa, notas })
  }
  return fuera
}

/** Lo que ocupa en el plano un nexo con sus nodos plegados: el sitio de su hexágono y su número. */
const HUECO_NEXO = 30

export interface RamaDe {
  /** «tema/la nota más antigua de la rama»: no cambia mientras siga esa nota. */
  id: string
  /** La subcategoría que más se repite entre sus notas ('' si ninguna tiene). */
  sub: string
  /** La nota con más hilos: su título nombra la rama si no hay subcategoría. */
  nucleo: string
  ideas: Idea[]
}

/**
 * Las ramas de una categoría, sin números fijos (15/12, él: «definir es
 * limitar»): «líneas que no se tocan». Cada grupo de notas unidas por hilos es
 * una línea de pensamiento; si la categoría tiene dos o más que no se tocan,
 * salen en rama, y las sueltas (sin hilos) se quedan en la categoría. Sin
 * sueltas, la línea mayor se queda como categoría. Las devueltas a mano
 * (`fundidas`) se quedan dentro.
 *
 * Cada nexo con sus nodos plegados en la categoría cuenta como una línea más
 * (`nexos`), que ya ocupa su sitio fuera del centro (16/12: al plegarse los 10
 * de un nexo, la rama de al lado no puede quedarse sin salir por estar sola).
 */
export function ramasDe(suyas: Idea[], temaId: string, hilos: { a: string; b: string }[] = [], fundidas: string[] = [], nexos = 0): RamaDe[] {
  const ids = new Set(suyas.map((i) => i.id))
  const padre = new Map([...ids].map((id) => [id, id]))
  const raiz = (x: string): string => {
    while (padre.get(x) !== x) x = padre.get(x)!
    return x
  }
  const grado = new Map<string, number>()
  for (const h of hilos) {
    if (!ids.has(h.a) || !ids.has(h.b) || h.a === h.b) continue
    padre.set(raiz(h.a), raiz(h.b))
    grado.set(h.a, (grado.get(h.a) ?? 0) + 1)
    grado.set(h.b, (grado.get(h.b) ?? 0) + 1)
  }
  const grupos = new Map<string, Idea[]>()
  for (const i of suyas) grupos.set(raiz(i.id), [...(grupos.get(raiz(i.id)) ?? []), i])
  const fuera = new Set(fundidas)
  const clave = (g: Idea[]): string => g.map((i) => i.id).sort().join(',')
  const lineas = [...grupos.values()]
    .filter((g) => g.length >= 2 && !fuera.has(clave(g)))
    .map((g) => [...g].sort((a, b) => (a.id < b.id ? -1 : 1)))
    .sort((a, b) => b.length - a.length || (a[0].id < b[0].id ? -1 : 1))
  if (lineas.length + nexos < 2) return []
  const enLinea = lineas.reduce((n, l) => n + l.length, 0)
  const salen = enLinea === suyas.length && !nexos ? lineas.slice(1) : lineas
  return salen.map((l) => {
    const cuenta = new Map<string, number>()
    for (const i of l) if (i.subtemas[temaId]) cuenta.set(i.subtemas[temaId], (cuenta.get(i.subtemas[temaId]) ?? 0) + 1)
    const sub = [...cuenta].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0]?.[0] ?? ''
    const nucleo = [...l].sort((a, b) => (grado.get(b.id) ?? 0) - (grado.get(a.id) ?? 0) || (a.id < b.id ? -1 : 1))[0].id
    return { id: `${temaId}/${l[0].id}`, sub, nucleo, ideas: l }
  })
}

// ── Una marañita más legible (16/12: «que se organizara automáticamente, en grupos más pequeños
// o con las líneas en un entramado más claro») ──────────────────────────────────────────────────
// Los nodos de un cúmulo no van en el orden en que llegaron: se buscan sus grupos dentro (los que
// tienen más hilos entre sí que con los demás) y cada grupo va seguido en el anillo, con un hueco
// antes del siguiente; dentro de cada grupo, cada nodo junto a uno con el que tiene un hilo. Así
// los hilos unen vecinos en vez de cruzar el cúmulo.

/** Desde cuántos nodos un cúmulo se parte en grupos. */
export const MIN_PARTIR = 7
/** Hasta cuántos nodos (y huecos) caben en un solo anillo; más, en anillos, sin huecos. */
const MAX_UN_ANILLO = 20
/** El hueco entre dos grupos, en sitios de nodo. */
const HUECO_GRUPO = 1.5

/**
 * Los grupos de un cúmulo por sus hilos (modularidad, juntando de dos en dos mientras mejore), en
 * orden: cada grupo junto al que más hilos tiene con él, y dentro, cada nodo junto a uno de los
 * suyos. Los que no tienen hilos dentro van al final, juntos. Siempre igual con los mismos datos.
 */
export function gruposDeCumulo(lista: Idea[], hilos: { a: string; b: string }[]): Idea[][] {
  // Se piensa una vez por cúmulo y hilos, no en cada fotograma.
  const ids = new Set(lista.map((i) => i.id))
  const clave = `${lista.map((i) => i.id).join(',')}#${hilos
    .filter((h) => ids.has(h.a) && ids.has(h.b))
    .map((h) => `${h.a}-${h.b}`)
    .join(',')}`
  const porId = new Map(lista.map((i) => [i.id, i]))
  const guardado = GRUPOS_PENSADOS.get(clave)
  if (guardado) return guardado.map((g) => g.map((id) => porId.get(id)!))
  const fuera = pensarGrupos(lista, hilos)
  if (GRUPOS_PENSADOS.size > 300) GRUPOS_PENSADOS.clear()
  GRUPOS_PENSADOS.set(clave, fuera.map((g) => g.map((i) => i.id)))
  return fuera
}
const GRUPOS_PENSADOS = new Map<string, string[][]>()

/** Cuántos hilos se cruzan con los nodos en este orden, en un anillo. */
function cruces(orden: number[], aristas: [number, number][]): number {
  const p = new Map(orden.map((k, i) => [k, i]))
  const cuerdas = aristas.map(([a, b]) => [p.get(a)!, p.get(b)!].sort((x, y) => x - y))
  let c = 0
  for (let i = 0; i < cuerdas.length; i++) {
    const [a, b] = cuerdas[i]
    for (let j = i + 1; j < cuerdas.length; j++) {
      const [x, y] = cuerdas[j]
      if ((a < x && x < b && b < y) || (x < a && a < y && y < b)) c++
    }
  }
  return c
}

function pensarGrupos(lista: Idea[], hilos: { a: string; b: string }[]): Idea[][] {
  const n = lista.length
  const pos = new Map(lista.map((i, k) => [i.id, k]))
  const vecinos: Set<number>[] = lista.map(() => new Set())
  for (const h of hilos) {
    const a = pos.get(h.a)
    const b = pos.get(h.b)
    if (a === undefined || b === undefined || a === b) continue
    vecinos[a].add(b)
    vecinos[b].add(a)
  }
  const m = vecinos.reduce((t, v) => t + v.size, 0) / 2
  if (m === 0) return n ? [lista] : []
  // Cada nodo, su grupo; se juntan los dos que más suben la modularidad, mientras suba.
  const grupoDe = lista.map((_, k) => k)
  if (n >= MIN_PARTIR) {
    for (;;) {
      const entre = new Map<string, number>()
      const grado = new Map<number, number>()
      for (let a = 0; a < n; a++) {
        grado.set(grupoDe[a], (grado.get(grupoDe[a]) ?? 0) + vecinos[a].size)
        for (const b of vecinos[a]) if (grupoDe[a] < grupoDe[b]) entre.set(`${grupoDe[a]},${grupoDe[b]}`, (entre.get(`${grupoDe[a]},${grupoDe[b]}`) ?? 0) + 1)
      }
      let mejor: [number, number, number] | null = null
      for (const [clave, e] of entre) {
        const [i, j] = clave.split(',').map(Number)
        const dq = e / m - (grado.get(i)! * grado.get(j)!) / (2 * m * m)
        if (dq > 1e-9 && (!mejor || dq > mejor[2] + 1e-9 || (Math.abs(dq - mejor[2]) <= 1e-9 && (i < mejor[0] || (i === mejor[0] && j < mejor[1]))))) mejor = [i, j, dq]
      }
      if (!mejor) break
      for (let k = 0; k < n; k++) if (grupoDe[k] === mejor[1]) grupoDe[k] = mejor[0]
    }
  } else {
    // Pocos: un solo grupo (los que no tienen hilos, aparte, al final).
    for (let k = 0; k < n; k++) grupoDe[k] = vecinos[k].size ? 0 : k
  }
  const porGrupo = new Map<number, number[]>()
  for (let k = 0; k < n; k++) porGrupo.set(grupoDe[k], [...(porGrupo.get(grupoDe[k]) ?? []), k])
  const sueltos = [...porGrupo.values()].filter((g) => g.length === 1 && vecinos[g[0]].size === 0).flat()
  let grupos = [...porGrupo.values()].filter((g) => !(g.length === 1 && vecinos[g[0]].size === 0))
  // Los grupos, en cadena: primero el mayor; luego, el que más hilos tiene con el último puesto.
  const hilosEntre = (x: number[], y: number[]): number => x.reduce((t, a) => t + y.filter((b) => vecinos[a].has(b)).length, 0)
  const cadena: number[][] = []
  grupos = grupos.sort((x, y) => y.length - x.length || x[0] - y[0])
  while (grupos.length) {
    const ultimo = cadena.at(-1)
    let k = 0
    if (ultimo) {
      let mejor = -1
      grupos.forEach((g, i) => {
        const v = hilosEntre(g, ultimo) * 1000 + hilosEntre(g, cadena.flat())
        if (v > mejor) [mejor, k] = [v, i]
      })
    }
    cadena.push(grupos.splice(k, 1)[0])
  }
  // Dentro de cada grupo, un camino: se empieza por el más unido al grupo de antes (o el de menos
  // hilos) y se sigue por el vecino con menos vecinos por poner; si no queda ninguno, el más unido.
  const fuera: Idea[][] = []
  let antes: number[] = []
  for (const g of cadena) {
    const dentro = new Set(g)
    const libres = (k: number): number => [...vecinos[k]].filter((b) => dentro.has(b) && !puestos.has(b)).length
    const puestos = new Set<number>()
    const orden: number[] = []
    const elegir = (cands: number[], valor: (k: number) => number): number => cands.reduce((x, y) => (valor(y) > valor(x) || (valor(y) === valor(x) && y < x) ? y : x))
    let actual = elegir(g, (k) => [...vecinos[k]].filter((b) => antes.includes(b)).length * 1000 - libres(k))
    for (;;) {
      orden.push(actual)
      puestos.add(actual)
      if (puestos.size === g.length) break
      const cerca = [...vecinos[actual]].filter((b) => dentro.has(b) && !puestos.has(b))
      actual = cerca.length
        ? elegir(cerca, (k) => -libres(k))
        : elegir(
            g.filter((k) => !puestos.has(k)),
            (k) => [...vecinos[k]].filter((b) => puestos.has(b)).length
          )
    }
    fuera.push(orden.map((k) => lista[k]))
    antes = orden
  }
  // Luego se afina: dentro de cada grupo se da la vuelta a tramos mientras se crucen menos hilos.
  const aristas: [number, number][] = []
  for (let a = 0; a < n; a++) for (const b of vecinos[a]) if (a < b) aristas.push([a, b])
  const bloques = fuera.map((g) => g.map((i) => pos.get(i.id)!))
  const todo = (): number[] => [...bloques.flat(), ...sueltos]
  let mejor = cruces(todo(), aristas)
  for (let vuelta = 0, mejora = true; mejora && vuelta < 12; vuelta++) {
    mejora = false
    for (const b of bloques)
      for (let i = 0; i < b.length - 1; i++)
        for (let j = i + 1; j < b.length; j++) {
          const antes = [...b]
          b.splice(i, j - i + 1, ...b.slice(i, j + 1).reverse())
          const c = cruces(todo(), aristas)
          if (c < mejor) {
            mejor = c
            mejora = true
          } else b.splice(0, b.length, ...antes)
        }
  }
  const afinados = bloques.map((b) => b.map((k) => lista[k]))
  if (sueltos.length) afinados.push(sueltos.map((k) => lista[k]))
  return afinados
}

/** Si un cúmulo va en un solo anillo, con huecos entre sus grupos, y de qué radio. */
function unAnillo(grupos: Idea[][], r0: number): number | null {
  const n = grupos.reduce((t, g) => t + g.length, 0)
  const sitios = n + (grupos.length > 1 ? grupos.length * HUECO_GRUPO : 0)
  if (grupos.length < 2 || sitios > MAX_UN_ANILLO) return null
  return Math.max(r0, (sitios * ESPACIO) / (2 * Math.PI))
}

/** Lo que ocupa un cúmulo hasta su último anillo (sin abrir). */
function radioCumulo(grupos: Idea[][], r0: number, paso: number): number {
  return unAnillo(grupos, r0) ?? anillos(grupos.reduce((t, g) => t + g.length, 0), r0, paso).at(-1)?.r ?? 0
}

/** `n` ideas en anillos alrededor de `centro`, girando con la fase de su tema; con sus grupos seguidos. */
function enAnillos(sinOrden: Idea[], centro: Punto, r0: number, paso: number, fase: number, abre: number, rama?: string, hilos: { a: string; b: string }[] = []): { ideas: Dispuestas['ideas']; alcance: number } {
  const ideas: Dispuestas['ideas'] = []
  const grupos = gruposDeCumulo(sinOrden, hilos)
  const lista = grupos.flat()
  const solo = unAnillo(grupos, r0)
  if (solo !== null) {
    // Un anillo, cada grupo seguido y un hueco antes del siguiente.
    const sitios = lista.length + grupos.length * HUECO_GRUPO
    let q = 0
    for (const g of grupos) {
      for (const idea of g) {
        const a = (q * 2 * Math.PI) / sitios + fase * GIRO_CUMULO
        ideas.push({ idea, p: { x: centro.x + Math.cos(a) * solo * abre, y: centro.y + Math.sin(a) * solo * abre }, ...(rama ? { rama } : {}) })
        q++
      }
      q += HUECO_GRUPO
    }
    return { ideas, alcance: solo * abre + 8 }
  }
  let j = 0
  const an = anillos(lista.length, r0, paso)
  an.forEach((anillo, m) => {
    for (let q = 0; q < anillo.n; q++, j++) {
      const a = (q * 2 * Math.PI) / anillo.n + m * 0.7 + fase * GIRO_CUMULO
      const r = anillo.r * abre
      ideas.push({ idea: lista[j], p: { x: centro.x + Math.cos(a) * r, y: centro.y + Math.sin(a) * r }, ...(rama ? { rama } : {}) })
    }
  })
  return { ideas, alcance: (an.at(-1)?.r ?? 0) * abre + 8 }
}

function disponer(galaxia: Galaxia, temaId: string, base: Punto, quieto: Punto, reloj: Reloj, aire: number, plegados: NexoPlegado[] = nexosPlegados(galaxia)): Dispuestas {
  const validos = new Set(galaxia.temas.map((x) => x.id))
  // Las plegadas en un nexo no están en su categoría: van en el cúmulo de su nexo.
  const plegadas = new Set(plegados.flatMap((n) => n.notas))
  const suyas = [...galaxia.ideas].sort(ordenPorFecha).filter((i) => {
    const v = i.temas.filter((id) => validos.has(id))
    return v.length === 1 && v[0] === temaId && !plegadas.has(i.id)
  })
  const fase = reloj.fases[temaId] ?? reloj.t
  const abre = (1 + APERTURA * (reloj.abiertos[temaId] ?? 0)) * aire
  // Sin las plegadas: una rama que es el grupo de un nexo ya no sale (16/12: «rama y nexo, una sola cosa»).
  const enRama = ramasDe(suyas, temaId, galaxia.hilos ?? [], galaxia.fundidas ?? [], plegados.filter((x) => x.casa === temaId).length)
  const aparte = new Set(enRama.flatMap((r) => r.ideas.map((i) => i.id)))
  const hilos = galaxia.hilos ?? []
  const centro = enAnillos(suyas.filter((i) => !aparte.has(i.id)), base, 42, 20, fase, abre, undefined, hilos)
  const alcance = Math.max(30, centro.alcance)
  const ideas = [...centro.ideas]
  const ramas: Dispuestas['ramas'] = []
  const nexos: Dispuestas['nexos'] = []
  const porId = new Map(galaxia.ideas.map((i) => [i.id, i]))
  // Los cúmulos aparte de la categoría: sus ramas y, después, sus nexos, en el sitio de una rama más.
  const cumulos = [
    ...enRama.map((r) => ({ id: r.id, ideas: r.ideas, r0: 32, rama: r })),
    ...plegados.filter((n) => n.casa === temaId).map((n) => ({ id: n.id, ideas: n.notas.map((id) => porId.get(id)!).sort(ordenPorFecha), r0: 0, rama: null }))
  ]
  // Hacia fuera de la red, desde su tema: las ramas salen a los lados; por fuera del todo, las uniones.
  const fuera = Math.atan2(quieto.y, quieto.x)
  cumulos.forEach((x, k) => {
    // Un nexo solo ocupa su hexágono: sus nodos no se pintan en el lienzo (16/12: «solo saldrán dentro de su menú»).
    const suAlcance = x.rama ? Math.max(22, radioCumulo(gruposDeCumulo(x.ideas, hilos), x.r0, 20) * abre + 8) : HUECO_NEXO * aire
    // Pasadas las seis direcciones, otra vuelta más lejos.
    const vuelta = Math.floor(k / RAMA_ANGULOS.length)
    const d = alcance + 48 * aire + suAlcance + vuelta * (2 * suAlcance + 40)
    const a = fuera + RAMA_ANGULOS[k % RAMA_ANGULOS.length] + vuelta * 0.4
    const c = { x: base.x + Math.cos(a) * d, y: base.y + Math.sin(a) * d }
    const fijo = { x: quieto.x + Math.cos(a) * d, y: quieto.y + Math.sin(a) * d }
    const notas = x.ideas.map((i) => i.id)
    if (x.rama) {
      ideas.push(...enAnillos(x.ideas, c, x.r0, 20, fase, abre, x.id, hilos).ideas)
      ramas.push({ id: x.id, sub: x.rama.sub, nucleo: x.rama.nucleo, notas, centro: c, fijo, alcance: suAlcance })
    } else {
      // Sus nodos, en el centro del hexágono: no se pintan, pero sus hilos hacia fuera salen de ahí.
      ideas.push(...x.ideas.map((idea) => ({ idea, p: c, nexo: x.id })))
      nexos.push({ id: x.id, notas, centro: c, fijo, alcance: suAlcance })
    }
  })
  return { ideas, alcance, ramas, nexos }
}

/** Lo que brilla una idea hecha, respecto a las demás. */
export const APAGADA = 0.3

export function escena({ galaxia, reloj, foco, camara, llegadas, resaltar, zoomRelativo, sujetas, focoRama }: Entrada): Escena {
  const { t } = reloj
  const vivos = circulos(galaxia, reloj)
  const k = escalaParaCaber(vivos.fuera)
  const pantalla = (p: Punto): Punto => {
    const q = proyectar(p, reloj.giro, k)
    return { x: CX + (q.x - camara.x) * camara.z, y: CY + (q.y - camara.y) * camara.z }
  }
  const aPantalla = k * camara.z * PX

  const indice = new Map(galaxia.temas.map((x, i) => [x.id, i]))
  const quietos = vivos.centros
  const centros = quietos
  const enPlano = new Map(galaxia.temas.map((x, j) => [x.id, centros[j]]))
  const enPantalla = new Map(galaxia.temas.map((x, j) => [x.id, pantalla(centros[j])]))
  const dentro = (temas: string[]): boolean => !foco || temas.includes(foco)
  const brilla = (id: string): boolean => !resaltar || resaltar.has(id)

  const ideas: IdeaEnEscena[] = []
  const lineas: Linea[] = []
  const radioTema = new Map<string, number>()
  const ramasPuestas: { id: string; tema: string; sub: string; nucleo: string; notas: string[]; centro: Punto; fijo: Punto; radio: number }[] = []
  const nexos: NexoEnEscena[] = []
  const aire = aireDe(zoomRelativo ?? camara.z)
  const plegados = nexosPlegados(galaxia)
  const plegadas = new Set(plegados.flatMap((n) => n.notas))

  /**
   * Una idea en su órbita, unida a sus temas: la pone en escena, con su viaje si acaba de clasificarse.
   * `rama`: el cúmulo aparte en el que va (una rama o, con `nexo`, el nexo que la pliega).
   */
  const colocar = (idea: Idea, temasValidos: string[], orbita: Punto, rama?: { id: string; centro: Punto; nexo?: boolean }): void => {
    const ll = llegadas[idea.id]
    const p = ll ? limitar((t - ll.t0) / VIAJE) : 1
    const e = ease(p)
    const { x, y } = sujetar(idea.id, ll ? { x: ll.x + (orbita.x - ll.x) * e, y: ll.y + (orbita.y - ll.y) * e } : orbita, sujetas, camara)
    const gris = p < 0.55 && !ll?.conColor
    const color = gris ? '#5d5d66' : galaxia.temas[indice.get(temasValidos[0])!].color
    const hecha = !!idea.hecha
    const fuera = !!focoRama && rama?.id !== focoRama
    const o = (dentro(temasValidos) && !fuera ? 1 : 0.12) * (brilla(idea.id) ? 1 : 0.15) * (hecha ? APAGADA : 1)
    ideas.push({ id: idea.id, x, y, color, r: gris ? 3.5 : 4.5, o, gris, hecha, voz: !!idea.audio, fijada: !!idea.fijada, hueco: null, temas: temasValidos, ...(rama ? (rama.nexo ? { nexo: rama.id } : { rama: rama.id }) : {}) })
    const op = (p >= 1 ? (dentro(temasValidos) && !fuera && brilla(idea.id) ? 0.3 : 0.04) : 0) * (hecha ? APAGADA : 1)
    // Las de un nexo, una sola recta a su hexágono (aunque sean de dos temas).
    for (const id of rama?.nexo ? temasValidos.slice(0, 1) : temasValidos) {
      // Las de una rama, unidas al centro de su rama (que a su vez sale del tema).
      const c = rama ? rama.centro : enPantalla.get(id)!
      lineas.push({ x1: x, y1: y, x2: c.x, y2: c.y, color: galaxia.temas[indice.get(id)!].color, op, idea: idea.id })
    }
  }

  // Las ideas de un solo tema, alrededor del tema.
  const ordenadas = [...galaxia.ideas].sort(ordenPorFecha)
  const validosDe = (i: Idea): string[] => i.temas.filter((id) => indice.has(id))
  for (const tema of galaxia.temas) {
    const d = disponer(galaxia, tema.id, enPlano.get(tema.id)!, quietos[indice.get(tema.id)!], reloj, aire, plegados)
    const centros = new Map(d.ramas.map((r) => [r.id, pantalla(r.centro)]))
    const centrosNexo = new Map(d.nexos.map((n) => [n.id, pantalla(n.centro)]))
    for (const { idea, p, rama, nexo } of d.ideas)
      colocar(idea, nexo ? validosDe(idea) : [tema.id], pantalla(p), rama ? { id: rama, centro: centros.get(rama)! } : nexo ? { id: nexo, centro: centrosNexo.get(nexo)!, nexo: true } : undefined)
    radioTema.set(tema.id, d.alcance * aPantalla)
    for (const r of d.ramas) ramasPuestas.push({ id: r.id, tema: tema.id, sub: r.sub, nucleo: r.nucleo, notas: r.notas, centro: centros.get(r.id)!, fijo: pantalla(r.fijo), radio: r.alcance * aPantalla })
    for (const n of d.nexos) nexos.push({ id: n.id, tema: tema.id, notas: n.notas, ...centrosNexo.get(n.id)!, radio: n.alcance * aPantalla, fijo: pantalla(n.fijo) })
  }

  // Las de dos temas, entre los dos (las plegadas en un nexo ya van en él).
  let mixtas = 0
  for (const idea of ordenadas) {
    const v = validosDe(idea)
    if (v.length < 2 || plegadas.has(idea.id)) continue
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
    const a = mixtas * 2.399 + (reloj.fases[v[0]] ?? t) * GIRO_CUMULO
    mixtas++
    colocar(idea, v, pantalla({ x: base.x + Math.cos(a) * r, y: base.y + Math.sin(a) * r }))
  }

  // Las que esperan a clasificarse, en la fila de abajo.
  const pendientes = sinClasificar(galaxia)
  pendientes.forEach((idea, h) => {
    const p = huecoFila(h, pendientes.length, t)
    const o = (foco ? 0.35 : 1) * (brilla(idea.id) ? 1 : 0.15) * (idea.hecha ? APAGADA : 1)
    ideas.push({ id: idea.id, ...p, color: '#5d5d66', r: 3.5, o, gris: true, hecha: !!idea.hecha, voz: !!idea.audio, fijada: !!idea.fijada, hueco: h, temas: [] })
  })
  // Una idea con temas que ya no existen se trata como pendiente; aquí no llega nunca, pero por si acaso.
  for (const idea of ordenadas) {
    if (validosDe(idea).length === 0 && idea.temas.length > 0) {
      const p = huecoFila(pendientes.length, pendientes.length + 1, t)
      ideas.push({ id: idea.id, ...p, color: '#5d5d66', r: 3.5, o: 1, gris: true, hecha: !!idea.hecha, voz: !!idea.audio, fijada: !!idea.fijada, hueco: pendientes.length, temas: [] })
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
    fijo: pantalla(quietos[indice.get(x.id)!])
  }))

  const ramas: RamaEnEscena[] = ramasPuestas.map((r) => {
    const t = temas.find((x) => x.id === r.tema)!
    const tema = galaxia.temas[indice.get(r.tema)!]
    // Sin subcategoría, la nombra el título corto de su nota con más hilos.
    const nombre = tema.subtemas.find((s) => s.id === r.sub)?.nombre ?? galaxia.titulos?.[r.nucleo] ?? galaxia.ideas.find((i) => i.id === r.nucleo)?.texto.slice(0, 24) ?? tema.nombre
    return { id: r.id, tema: r.tema, sub: r.sub || null, notas: r.notas, nombre, color: t.color, o: t.o * (focoRama && focoRama !== r.id ? 0.3 : 1), radio: r.radio, fijo: r.fijo, desde: { x: t.x, y: t.y }, ...r.centro }
  })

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
  const elipse = (r: number): { rx: number; ry: number } => ({ rx: r * k * PX * camara.z, ry: r * k * PY * camara.z })
  return {
    temas,
    ramas,
    nexos,
    ideas,
    lineas,
    rayos,
    sol,
    circulos: vivos.radios.map(elipse),
    borde: elipse(vivos.fuera + 20),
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

/**
 * El giro y la inclinación del polvo, como una transformación de su capa
 * entera: así las motas no se recolocan una a una en cada fotograma. (Sin la
 * escala de los temas: el fondo llena siempre.)
 */
export function giroPolvo(giro: { cos: number; sin: number }): string {
  const c = giro.cos.toFixed(5)
  const s = giro.sin.toFixed(5)
  return `translate(${CX} ${CY}) scale(${PX} ${PY}) matrix(${c} ${s} ${(-giro.sin).toFixed(5)} ${c} 0 0)`
}

/** Para buscar: sin tildes ni mayúsculas. */
export function normalizar(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
}
