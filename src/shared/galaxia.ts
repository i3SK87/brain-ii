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
import type { Galaxia, Idea, Sintesis } from './tipos'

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
  /** Bloqueada: lleva un candado. */
  bloqueada: boolean
  /** Con un aviso por saltar (19/12, «Recordatorios por voz»): lleva una campana. */
  alarma: boolean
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
  /** La categoría a la que llega: con ella se reconoce la línea aunque cambie de puesto en la lista. */
  tema: string
}

/** El hueco de un nexo con sus nodos sueltos, o de un nexo mayor, en su categoría (19/12): dónde va su hexágono. */
export interface HuecoEnEscena extends Punto {
  id: string
  tema: string
  fijo: Punto
}

export interface Escena {
  temas: TemaEnEscena[]
  ramas: RamaEnEscena[]
  nexos: NexoEnEscena[]
  /** Los nexos sueltos y los nexos mayores, cada uno en su hueco (19/12, él: «que sea legible»). */
  huecos: HuecoEnEscena[]
  ideas: IdeaEnEscena[]
  lineas: Linea[]
  rayos: Linea[]
  sol: Punto
  /** Los círculos de los temas, alrededor de la calavera: sus radios en pantalla (es una elipse: tumbada). */
  circulos: { rx: number; ry: number }[]
  /** Cuánto mide la calavera (crece con el zoom, menos que la galaxia, y encoge con la red). */
  solEscala: number
  /** Para el polvo de fondo: gira con todo y se acerca menos que la galaxia. */
  giro: { cos: number; sin: number }
  polvo: string
  /** Dónde está cada nodo y cada cúmulo respecto al centro de su tema, en el plano: de ahí parte una transición. */
  planos: Map<string, Punto>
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
  // A lo ancho, sin llegar a la columna del zoom de la derecha (18/12: los nombres quedaban debajo).
  return Math.min(1, 300 / (PY * fuera), 510 / (PX * fuera))
}

/** Lo mínimo entre dos cúmulos vecinos. */
const HUECO_CUMULOS = 34

/** Cuánto aire, de más, se deja entre dos cúmulos vecinos de un mismo círculo antes de abrir otro (18/12). */
const AIRE_CIRCULO = 1.15
/**
 * Los círculos, siempre a la misma distancia (22/12, él: «del mismo tamaño, que
 * se creen por falta de espacio»), también de la calavera al primero: lo justo
 * para dos categorías normales (medido en su red: hasta 200 de radio, con
 * nexos; las de la demo, hasta 380, se aprietan).
 */
const PASO_CIRCULO = 440
/** Lo más que se aprieta una categoría grande para caber en su banda: más, y sus nodos se amontonan. */
const APRIETO_MINIMO = 0.6

export interface Circulos {
  /** El centro de cada tema en el plano, ya en su círculo. */
  centros: Punto[]
  /** El radio de cada círculo ocupado, en el plano: 440, 880, 1320… */
  radios: number[]
  /** Cuánto se aprieta cada tema para caber en su banda (1, nada). */
  aprieto: number[]
  /** Hasta dónde llega lo más lejano, en el plano. */
  fuera: number
}

/**
 * Los círculos de la red (15/12, él: «si se carga, que se expanda hacia los
 * lados, en círculos circundantes»; 18/12: «que se cree uno nuevo y se expanda
 * la red»). Las categorías, por su orden de creación, van llenando el círculo
 * de dentro; cuando la siguiente ya no cabe con aire entre sus vecinas (cuenta
 * lo que ocupa cada una, no cuántas son), se abre un círculo nuevo por fuera,
 * sin límite. Los círculos, siempre a la misma distancia (22/12, él: «del mismo
 * tamaño»): 440, 880, 1320… Una categoría más ancha que su banda no empuja a las
 * demás: se aprieta (hasta `APRIETO_MINIMO`).
 */
export function circulos(galaxia: Galaxia, reloj: Reloj): Circulos {
  // Con categorías ocultas (21/12), las que quedan, en el sitio que tienen en la red entera.
  if (galaxia.molde) {
    const c = circulos(galaxia.molde, reloj)
    const indice = new Map(galaxia.molde.temas.map((t, i) => [t.id, i]))
    return { ...c, centros: galaxia.temas.map((t) => c.centros[indice.get(t.id) ?? -1] ?? { x: 0, y: 0 }), aprieto: galaxia.temas.map((t) => c.aprieto[indice.get(t.id) ?? -1] ?? 1) }
  }
  // Solo dependen de la galaxia y de cuánto está abierta cada categoría (el giro no cambia distancias).
  const porAbiertos = deMemoria(memoriaCirculos, galaxia, () => new Map<string, Circulos>())
  const clave = Object.entries(reloj.abiertos)
    .filter(([, v]) => v > 0)
    .map(([k, v]) => `${k}:${v}`)
    .join('|')
  let hecho = porAbiertos.get(clave)
  if (!hecho) {
    // Mientras se abre una categoría, cada fotograma es otra clave: no se guardan sin fin.
    if (porAbiertos.size > 8) porAbiertos.clear()
    hecho = calcularCirculos(galaxia, reloj)
    porAbiertos.set(clave, hecho)
  }
  return hecho
}
const memoriaCirculos = new WeakMap<Galaxia, Map<string, Circulos>>()

function calcularCirculos(galaxia: Galaxia, reloj: Reloj): Circulos {
  const base = centrosTemas(galaxia.temas.length)
  const plegados = nexosPlegados(galaxia)
  // Lo que ocupa cada categoría alrededor de su centro (con sus ramas y sus nexos).
  const medir = (r: Reloj): number[] => galaxia.temas.map((tema, i) => {
    const c = base[i]
    const d = disponer(galaxia, tema.id, c, c, r, 1, plegados)
    let e = 30
    for (const { p } of d.ideas) e = Math.max(e, Math.hypot(p.x - c.x, p.y - c.y) + 14)
    // Con su nombre, que va a lo ancho: lo que asoma por los lados también cuenta para encuadrar (18/12).
    for (const r of [...d.ramas, ...d.nexos, ...d.huecos]) e = Math.max(e, Math.hypot(r.centro.x - c.x, r.centro.y - c.y) + Math.max(r.alcance, r.ancho ?? 0) + 10)
    return e
  })
  const ext = medir(reloj)
  // Cada categoría, en su banda: medio paso a cada lado, menos el hueco con la vecina
  // (en el primero, hacia dentro, lo mismo hasta la calavera).
  // Lo que se aprieta, según lo que ocupa cerrada: abrirla la sigue ensanchando.
  const banda = (PASO_CIRCULO - HUECO_CUMULOS) / 2
  const cerradas = Object.values(reloj.abiertos).some((v) => v > 0) ? medir({ ...reloj, abiertos: {} }) : ext
  const aprieto = cerradas.map((e) => Math.min(1, Math.max(APRIETO_MINIMO, banda / e)))
  const ocupa = ext.map((e, i) => e * aprieto[i])
  const radioDe = (k: number): number => PASO_CIRCULO * (k + 1)
  // Repartidas a partes iguales por el círculo: dos vecinas no se pisan, con aire.
  const caben = (R: number, suyos: number[]): boolean => {
    if (suyos.length < 2) return true
    const cuerda = 2 * R * Math.sin(Math.PI / suyos.length)
    return suyos.every((i, j) => cuerda >= (ocupa[i] + ocupa[suyos[(j + 1) % suyos.length]]) * AIRE_CIRCULO + HUECO_CUMULOS)
  }
  const grupos: number[][] = []
  galaxia.temas.forEach((_, i) => {
    const k = grupos.length - 1
    if (k >= 0 && caben(radioDe(k), [...grupos[k], i])) grupos[k].push(i)
    else grupos.push([i])
  })
  const radios = grupos.map((_, k) => radioDe(k))
  const centros: Punto[] = galaxia.temas.map(() => ({ x: 0, y: 0 }))
  grupos.forEach((suyos, k) => {
    suyos.forEach((i, j) => {
      const a = ((200 + k * 17 + (j * 360) / suyos.length) * Math.PI) / 180
      centros[i] = { x: radios[k] * Math.cos(a), y: radios[k] * Math.sin(a) }
    })
  })
  const fuera = grupos.flatMap((suyos, k) => suyos.map((i) => radios[k] + ocupa[i]))
  return { centros, radios, aprieto, fuera: Math.max(ANILLOS[0].radio + RADIO_CUMULO, ...fuera) }
}

/**
 * Si el nodo lleva la alarma en la red (19/12, «Recordatorios por voz»): tiene un
 * aviso que aún no ha saltado y no está hecho. Al saltar o al hacerse, se quita.
 */
export function alarmaPendiente(idea: Pick<Idea, 'aviso' | 'avisada' | 'hecha'>): boolean {
  return !!idea.aviso && !idea.avisada && !idea.hecha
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
  const d = disponer(galaxia, temaId, c.centros[i], c.centros[i], reloj, aireDe(zoomRelativo) * c.aprieto[i])
  const r = d.ramas.find((x) => x.id === ramaId)
  return r ? proyectar(r.centro, reloj.giro, escalaParaCaber(c.fuera)) : null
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
  /**
   * Al absorber o soltar los nodos de un nexo (16/12: «hace que el nodo salte»), lo de su categoría se
   * recoloca: cada nodo y cada cúmulo va de donde estaba (`desde`, respecto al centro de su tema) a su
   * sitio nuevo, en `dura` segundos, girando con todo.
   */
  transicion?: Transicion | null
}

export interface Transicion {
  t0: number
  dura: number
  /** Dónde estaba cada cosa respecto al centro de su tema, en el plano: `Escena.planos` de antes. */
  desde: Map<string, Punto>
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
  ramas: { id: string; sub: string; nucleo: string; notas: string[]; centro: Punto; fijo: Punto; alcance: number; ancho?: number }[]
  nexos: { id: string; notas: string[]; centro: Punto; fijo: Punto; alcance: number; ancho?: number }[]
  huecos: { id: string; centro: Punto; fijo: Punto; alcance: number; ancho?: number }[]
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
  return deMemoria(memoriaPlegados, galaxia, () => calcularPlegados(galaxia))
}

/**
 * Lo que solo depende de los datos (18/12, auditoría): la animación pinta ~30 veces por segundo y
 * rehacía en cada fotograma, por cada categoría, lo mismo (ordenar todas las notas, sus ramas, sus
 * nexos, los círculos…). Se guarda por galaxia: una galaxia nueva (llega una por cada cambio) lo rehace.
 */
const memoriaPlegados = new WeakMap<Galaxia, NexoPlegado[]>()
function deMemoria<K extends object, V>(memoria: WeakMap<K, V>, clave: K, calcular: () => V): V {
  let v = memoria.get(clave)
  if (v === undefined) {
    v = calcular()
    memoria.set(clave, v)
  }
  return v
}

function calcularPlegados(galaxia: Galaxia): NexoPlegado[] {
  const orden = new Map(galaxia.temas.map((t, i) => [t.id, i]))
  const ideas = new Map(galaxia.ideas.map((i) => [i.id, i]))
  const cogidas = new Set<string>()
  const fuera: NexoPlegado[] = []
  // Solo los que él ha plegado (16/12: «elegir yo»): los demás se ven desplegados, con sus nodos.
  // Y los que ha absorbido su nexo mayor, enteros (19/12, él: absorber un nexo es meterlo con sus nodos).
  const enMayor = new Set((galaxia.sintesis ?? []).filter((s) => s.uniones && s.plegada).flatMap((s) => s.uniones!))
  const lista = (galaxia.sintesis ?? []).filter((s) => !s.uniones && (s.plegada || enMayor.has(s.id))).sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : a.id < b.id ? -1 : 1))
  for (const s of lista) {
    // Solo entran los completos, a mano o por el desarrollo del nexo (20/12, él: «un nexo no puede absorber
    // nodos a menos que estén completados»); los demás siguen en la red, unidos a él por su curva.
    const notas = [...new Set(s.de)].filter((id) => !cogidas.has(id) && !!ideas.get(id)?.hecha && !!ideas.get(id)?.temas.some((t) => orden.has(t)))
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

/**
 * Los nexos que no pliegan sus nodos y los nexos mayores (19/12, él: «recuerdas lo que dijimos sobre los
 * círculos concéntricos?»): cada uno con su hueco en su categoría, como un nexo plegado, para que su
 * hexágono y su nombre no se pisen y la categoría crezca con ellos (y, si no cabe, se abra otro círculo).
 * Un nexo absorbido por su nexo mayor no tiene hueco: va dentro del de su nexo mayor (`dentro`).
 */
export interface NexoConHueco {
  id: string
  casa: string
  mayor: boolean
  /** Las piezas de un nexo mayor (las que tienen hueco en su misma categoría), para ponerlo por fuera de ellas. */
  piezas: string[]
  /** Los nexos plegados que ha absorbido: sus nodos van en su hueco. */
  dentro: NexoPlegado[]
}
const memoriaHuecos = new WeakMap<Galaxia, NexoConHueco[]>()
export function nexosConHueco(galaxia: Galaxia): NexoConHueco[] {
  return deMemoria(memoriaHuecos, galaxia, () => {
    const orden = new Map(galaxia.temas.map((t, i) => [t.id, i]))
    const ideas = new Map(galaxia.ideas.map((i) => [i.id, i]))
    const plegados = nexosPlegados(galaxia)
    const plegado = new Map(plegados.map((n) => [n.id, n]))
    const mayores = (galaxia.sintesis ?? []).filter((s) => s.uniones)
    const absorbido = new Map(mayores.filter((m) => m.plegada).flatMap((m) => m.uniones!.map((u) => [u, m.id] as const)))
    const casaDe = (notas: string[]): string | undefined => {
      const cuenta = new Map<string, number>()
      for (const id of notas) {
        const t = ideas.get(id)?.temas.find((x) => orden.has(x))
        if (t) cuenta.set(t, (cuenta.get(t) ?? 0) + 1)
      }
      return [...cuenta].sort((a, b) => b[1] - a[1] || orden.get(a[0])! - orden.get(b[0])!)[0]?.[0]
    }
    const porFecha = (a: Sintesis, b: Sintesis): number => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : a.id < b.id ? -1 : 1)
    const fuera: NexoConHueco[] = []
    const casaNexo = new Map<string, string>()
    for (const s of (galaxia.sintesis ?? []).filter((x) => !x.uniones).sort(porFecha)) {
      const casa = plegado.get(s.id)?.casa ?? s.vacio ?? casaDe(s.de)
      if (!casa) continue
      casaNexo.set(s.id, casa)
      if (!plegado.has(s.id) && !absorbido.has(s.id)) fuera.push({ id: s.id, casa, mayor: false, piezas: [], dentro: [] })
    }
    for (const m of [...mayores].sort(porFecha)) {
      const cuenta = new Map<string, number>()
      // Su casa, por todas sus piezas: también los hijos en espera (19/12, «Ciclo de vida del nexo»).
      const espera = m.espera ?? []
      for (const u of [...m.uniones!, ...espera]) {
        const c = casaNexo.get(u)
        if (c) cuenta.set(c, (cuenta.get(c) ?? 0) + 1)
      }
      const casa = m.vacio ?? [...cuenta].sort((a, b) => b[1] - a[1] || orden.get(a[0])! - orden.get(b[0])!)[0]?.[0]
      if (!casa) continue
      const dentro = m.plegada ? m.uniones!.map((u) => plegado.get(u)).filter((n): n is NexoPlegado => !!n) : []
      // Plegado, sus hijos en espera siguen fuera, a la vista.
      fuera.push({ id: m.id, casa, mayor: true, piezas: (m.plegada ? espera : [...m.uniones!, ...espera]).filter((u) => casaNexo.get(u) === casa), dentro })
    }
    return fuera
  })
}

/** La categoría en la que tiene su sitio un nexo (el suyo, no el de dentro de su nexo mayor), si lo tiene. */
export function casaDeNexo(galaxia: Galaxia, id: string): string | undefined {
  const hueco = nexosConHueco(galaxia).find((h) => h.id === id)
  if (hueco) return hueco.casa
  const dentro = new Set(nexosConHueco(galaxia).flatMap((h) => h.dentro.map((n) => n.id)))
  return dentro.has(id) ? undefined : nexosPlegados(galaxia).find((n) => n.id === id)?.casa
}

/** Lo que ocupa en el plano un nexo con sus nodos plegados: el sitio de su hexágono y su número. */
const HUECO_NEXO = 30
/** Y un nexo mayor, que es más grande. */
const HUECO_MAYOR = 44
/** Lo que ocupa una letra de los nombres del lienzo, en el plano y más o menos (18/12: que no se pisen). */
const LETRA_PLANO = 5.8

export interface RamaDe {
  /** «tema/la nota más antigua de la rama»: no cambia mientras siga esa nota. */
  id: string
  /** Su subcategoría ('' si ninguna de sus notas tiene). */
  sub: string
  /** La nota con más hilos: su título nombra la rama si no hay subcategoría. */
  nucleo: string
  ideas: Idea[]
}

/**
 * Las ramas de una categoría: sus subcategorías a la vista.
 *
 * - Cada subcategoría con dos nodos o más sale en rama, los una un hilo o no (23/12, él: el dentista y la
 *   rodilla son citas médicas y van juntos). Con uno solo, el nodo se queda suelto en la categoría.
 * - Un hilo no cambia de subcategoría a un nodo que tiene la suya. El que no tiene va con los que está
 *   unido, también a través de otros sin ella.
 * - Los que no tienen y solo se unen entre sí forman una línea sin subcategoría, con el nombre de su nota
 *   con más hilos. Sale solo si no es lo único de la categoría y, si no hay sueltas ni subcategorías, la
 *   línea mayor se queda como categoría (15/12, él: «líneas que no se tocan»).
 *
 * Las devueltas a mano (`fundidas`) se quedan dentro. Cada nexo con sus nodos plegados en la categoría
 * cuenta como una línea más (`nexos`), que ya ocupa su sitio fuera del centro (16/12).
 */
export function ramasDe(suyas: Idea[], temaId: string, hilos: { a: string; b: string }[] = [], fundidas: string[] = [], nexos = 0): RamaDe[] {
  const subDe = new Map(suyas.map((i) => [i.id, i.subtemas[temaId] ?? '']))
  const padre = new Map([...subDe.keys()].map((id) => [id, id]))
  const raiz = (x: string): string => {
    while (padre.get(x) !== x) x = padre.get(x)!
    return x
  }
  const suyos = hilos.filter((h) => subDe.has(h.a) && subDe.has(h.b) && h.a !== h.b)
  const grado = new Map<string, number>()
  for (const h of suyos) {
    grado.set(h.a, (grado.get(h.a) ?? 0) + 1)
    grado.set(h.b, (grado.get(h.b) ?? 0) + 1)
    if (!subDe.get(h.a) && !subDe.get(h.b)) padre.set(raiz(h.a), raiz(h.b))
  }
  // A qué subcategorías están unidos los que no tienen, grupo a grupo: van a la que más se repite.
  const vecinas = new Map<string, Map<string, number>>()
  for (const h of suyos)
    for (const [sin, con] of [[h.a, h.b], [h.b, h.a]]) {
      const sub = subDe.get(con)
      if (subDe.get(sin) || !sub) continue
      const cuenta = vecinas.get(raiz(sin)) ?? new Map<string, number>()
      vecinas.set(raiz(sin), cuenta.set(sub, (cuenta.get(sub) ?? 0) + 1))
    }
  const grupos = new Map<string, { sub: string; ideas: Idea[] }>()
  for (const i of suyas) {
    const sub = subDe.get(i.id) || ([...(vecinas.get(raiz(i.id)) ?? [])].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0]?.[0] ?? '')
    const clave = sub ? `s:${sub}` : `n:${raiz(i.id)}`
    const g = grupos.get(clave)
    if (g) g.ideas.push(i)
    else grupos.set(clave, { sub, ideas: [i] })
  }
  const fuera = new Set(fundidas)
  const lineas = [...grupos.values()]
    .filter((g) => g.ideas.length >= 2)
    .map((g) => ({ sub: g.sub, ideas: g.ideas.sort((a, b) => (a.id < b.id ? -1 : 1)) }))
    .filter((g) => !fuera.has(g.ideas.map((i) => i.id).join(',')))
    .sort((a, b) => b.ideas.length - a.ideas.length || (a.ideas[0].id < b.ideas[0].id ? -1 : 1))
  let salen = lineas
  if (!lineas.some((g) => g.sub)) {
    if (lineas.length + nexos < 2) return []
    if (!nexos && lineas.reduce((n, g) => n + g.ideas.length, 0) === suyas.length) salen = lineas.slice(1)
  }
  return salen.map(({ sub, ideas }) => {
    const nucleo = [...ideas].sort((a, b) => (grado.get(b.id) ?? 0) - (grado.get(a.id) ?? 0) || (a.id < b.id ? -1 : 1))[0].id
    return { id: `${temaId}/${ideas[0].id}`, sub, nucleo, ideas }
  })
}

/** `n` ideas en anillos alrededor de `centro`, girando con la fase de su tema. */
function enAnillos(lista: Idea[], centro: Punto, r0: number, paso: number, fase: number, abre: number, rama?: string): { ideas: Dispuestas['ideas']; alcance: number } {
  const ideas: Dispuestas['ideas'] = []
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

/** Lo de una categoría que solo depende de los datos: sus notas, sus ramas y sus nexos, con sus nombres. */
interface Cumulo {
  id: string
  ideas: Idea[]
  r0: number
  rama: RamaDe | null
  nombre: string
  /** Un nexo con sus nodos sueltos o un nexo mayor: solo su hexágono (19/12). */
  hueco?: NexoConHueco
}
interface Estructura {
  centro: Idea[]
  cumulos: Cumulo[]
  porNombres: number
}
const memoriaEstructura = new WeakMap<Galaxia, WeakMap<NexoPlegado[], Map<string, Estructura>>>()

function estructura(galaxia: Galaxia, temaId: string, plegados: NexoPlegado[]): Estructura {
  const porTema = deMemoria(deMemoria(memoriaEstructura, galaxia, () => new WeakMap()), plegados, () => new Map<string, Estructura>())
  let e = porTema.get(temaId)
  if (e) return e
  const validos = new Set(galaxia.temas.map((x) => x.id))
  // Las plegadas en un nexo no están en su categoría: van en el cúmulo de su nexo.
  const plegadas = new Set(plegados.flatMap((n) => n.notas))
  const suyas = [...galaxia.ideas].sort(ordenPorFecha).filter((i) => {
    const v = i.temas.filter((id) => validos.has(id))
    return v.length === 1 && v[0] === temaId && !plegadas.has(i.id)
  })
  // Sin las plegadas: una rama que es el grupo de un nexo ya no sale (16/12: «rama y nexo, una sola cosa»).
  const enRama = ramasDe(suyas, temaId, galaxia.hilos ?? [], galaxia.fundidas ?? [], plegados.filter((x) => x.casa === temaId).length)
  const aparte = new Set(enRama.flatMap((r) => r.ideas.map((i) => i.id)))
  const porId = new Map(galaxia.ideas.map((i) => [i.id, i]))
  const tema = galaxia.temas.find((t) => t.id === temaId)
  // Los cúmulos aparte de la categoría: sus ramas y, después, sus nexos, en el sitio de una rama más.
  const titulo = (id: string): string => galaxia.sintesis?.find((z) => z.id === id)?.titulo ?? ''
  // Los nexos, plegados o no, en el orden en que nacieron: al plegar o soltar uno, no cambia de hueco (19/12).
  // Los absorbidos por su nexo mayor van dentro del de él; los nexos mayores, después de todos.
  const todosHuecos = nexosConHueco(galaxia)
  const huecos = todosHuecos.filter((h) => h.casa === temaId)
  // Los de dentro de cualquier nexo mayor, también de uno que vive en otra categoría (19/12: si no, la pieza se
  // colocaba dos veces y dejaba aquí un hueco invisible).
  const dentroDeMayor = new Set(todosHuecos.flatMap((h) => h.dentro.map((n) => n.id)))
  const fecha = (id: string): string => galaxia.sintesis?.find((z) => z.id === id)?.fecha ?? ''
  const nexosAqui: Cumulo[] = [
    ...plegados.filter((n) => n.casa === temaId && !dentroDeMayor.has(n.id)).map((n): Cumulo => ({ id: n.id, ideas: n.notas.map((id) => porId.get(id)!).sort(ordenPorFecha), r0: 0, rama: null, nombre: titulo(n.id) })),
    ...huecos.filter((h) => !h.mayor).map((h): Cumulo => ({ id: h.id, ideas: [], r0: 0, rama: null, nombre: titulo(h.id), hueco: h }))
  ].sort((a, b) => (fecha(a.id) < fecha(b.id) ? -1 : fecha(a.id) > fecha(b.id) ? 1 : a.id < b.id ? -1 : 1))
  const cumulos: Cumulo[] = [
    ...enRama.map((r) => ({ id: r.id, ideas: r.ideas, r0: 32, rama: r, nombre: tema?.subtemas.find((st) => st.id === r.sub)?.nombre ?? galaxia.titulos?.[r.nucleo] ?? '' })),
    ...nexosAqui,
    ...huecos.filter((h) => h.mayor).map((h): Cumulo => ({ id: h.id, ideas: [], r0: 0, rama: null, nombre: titulo(h.id), hueco: h }))
  ]
  // Con varios, lo bastante lejos para que sus nombres no se pisen (18/12, él: «lo importante es que sea legible»):
  // dos vecinos quedan a 0,75 radianes, así que su cuerda tiene que dar para el nombre más largo.
  const porNombres = cumulos.length > 1 ? (Math.max(...cumulos.map((x) => x.nombre.length)) * LETRA_PLANO + 24) / (2 * Math.sin(0.375)) : 0
  e = { centro: suyas.filter((i) => !aparte.has(i.id)), cumulos, porNombres }
  porTema.set(temaId, e)
  return e
}

function disponer(galaxia: Galaxia, temaId: string, base: Punto, quieto: Punto, reloj: Reloj, aire: number, plegados: NexoPlegado[] = nexosPlegados(galaxia)): Dispuestas {
  const { centro: enCentro, cumulos, porNombres } = estructura(galaxia, temaId, plegados)
  const fase = reloj.fases[temaId] ?? reloj.t
  const abre = (1 + APERTURA * (reloj.abiertos[temaId] ?? 0)) * aire
  const centro = enAnillos(enCentro, base, 42, 20, fase, abre)
  const alcance = Math.max(30, centro.alcance)
  const ideas = [...centro.ideas]
  const ramas: Dispuestas['ramas'] = []
  const nexos: Dispuestas['nexos'] = []
  const huecos: Dispuestas['huecos'] = []
  // Hacia fuera de la red, desde su tema: las ramas salen a los lados; por fuera del todo, las uniones.
  const fuera = Math.atan2(quieto.y, quieto.x)
  const nombre = (x: (typeof cumulos)[number]): string => x.nombre
  /** Dónde ha ido cada cúmulo: el ángulo y la distancia (para poner un nexo mayor por fuera de sus piezas). */
  const puestos = new Map<string, { a: number; d: number; alcance: number }>()
  let k = 0
  for (const x of cumulos) {
    // Un nexo solo ocupa su hexágono: sus nodos no se pintan en el lienzo (16/12: «solo saldrán dentro de su menú»).
    const mayor = !!x.hueco?.mayor
    const suAlcance = x.rama ? Math.max(22, (anillos(x.ideas.length, x.r0, 20).at(-1)?.r ?? 0) * abre + 8) : (mayor ? HUECO_MAYOR : HUECO_NEXO) * aire
    // Un nexo mayor, por fuera de sus piezas (19/12): recto hacia fuera de la red, más allá de lo más lejano
    // de su categoría (sus piezas la rodean: su dirección media podía apuntar a la calavera).
    const piezas = (x.hueco?.piezas ?? []).map((id) => puestos.get(id)).filter((p) => !!p)
    let a: number
    let d: number
    if (piezas.length) {
      a = fuera
      d = Math.max(alcance, ...[...puestos.values()].map((p) => p.d + p.alcance)) + suAlcance + 40 * aire
    } else {
      // Pasadas las seis direcciones, otra vuelta más lejos.
      const vuelta = Math.floor(k / RAMA_ANGULOS.length)
      d = Math.max(alcance + 48 * aire + suAlcance, porNombres * aire) + vuelta * (2 * suAlcance + 40)
      a = fuera + RAMA_ANGULOS[k % RAMA_ANGULOS.length] + vuelta * 0.4
      k++
    }
    puestos.set(x.id, { a, d, alcance: suAlcance })
    const c = { x: base.x + Math.cos(a) * d, y: base.y + Math.sin(a) * d }
    const fijo = { x: quieto.x + Math.cos(a) * d, y: quieto.y + Math.sin(a) * d }
    const notas = x.ideas.map((i) => i.id)
    if (x.hueco) {
      huecos.push({ id: x.id, centro: c, fijo, alcance: suAlcance, ancho: (nombre(x).length * LETRA_PLANO) / 2 })
      // Los nexos que ha absorbido, dentro de él: sus nodos, en su centro.
      for (const n of x.hueco.dentro) {
        const suyas = n.notas.map((id) => galaxia.ideas.find((i) => i.id === id)).filter((i): i is Idea => !!i)
        ideas.push(...suyas.map((idea) => ({ idea, p: c, nexo: n.id })))
        nexos.push({ id: n.id, notas: n.notas, centro: c, fijo, alcance: suAlcance })
      }
    } else if (x.rama) {
      ideas.push(...enAnillos(x.ideas, c, x.r0, 20, fase, abre, x.id).ideas)
      ramas.push({ id: x.id, sub: x.rama.sub, nucleo: x.rama.nucleo, notas, centro: c, fijo, alcance: suAlcance, ancho: (nombre(x).length * LETRA_PLANO) / 2 })
    } else {
      // Sus nodos, en el centro del hexágono: no se pintan, pero sus hilos hacia fuera salen de ahí.
      ideas.push(...x.ideas.map((idea) => ({ idea, p: c, nexo: x.id })))
      nexos.push({ id: x.id, notas, centro: c, fijo, alcance: suAlcance, ancho: (nombre(x).length * LETRA_PLANO) / 2 })
    }
  }
  return { ideas, alcance, ramas, nexos, huecos }
}

/** Lo que brilla una idea hecha, respecto a las demás. */
export const APAGADA = 0.3

export function escena({ galaxia, reloj, foco, camara, llegadas, resaltar, zoomRelativo, sujetas, focoRama, transicion }: Entrada): Escena {
  const { t } = reloj
  const planos = new Map<string, Punto>()
  const pt = transicion ? ease(limitar((t - transicion.t0) / transicion.dura)) : 1
  /** Lo que está respecto a `base` en `p`, a medio camino de donde estaba si hay transición; lo apunta en `planos`. */
  const deCamino = (clave: string, p: Punto, base: Punto, suyas: string[] = []): Punto => {
    const ahora = { x: p.x - base.x, y: p.y - base.y }
    // Un cúmulo que no estaba sale de donde estaban sus nodos (al soltarlos, del hexágono).
    const previas = pt < 1 && !transicion!.desde.has(clave) ? suyas.map((id) => transicion!.desde.get(id)).filter((q) => !!q) : []
    const antes = pt >= 1 ? undefined : (transicion!.desde.get(clave) ?? (previas.length ? { x: previas.reduce((s, q) => s + q!.x, 0) / previas.length, y: previas.reduce((s, q) => s + q!.y, 0) / previas.length } : undefined))
    const o = antes ? { x: antes.x + (ahora.x - antes.x) * pt, y: antes.y + (ahora.y - antes.y) * pt } : ahora
    planos.set(clave, o)
    return { x: base.x + o.x, y: base.y + o.y }
  }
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
  const huecos: HuecoEnEscena[] = []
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
    // Las hermanas de la misma categoría se atenúan menos que lo ajeno: se tienen que poder ver (18/12, él).
    const o = (dentro(temasValidos) ? (fuera ? 0.55 : 1) : 0.12) * (brilla(idea.id) ? 1 : 0.15) * (hecha ? APAGADA : 1)
    ideas.push({ id: idea.id, x, y, color, r: gris ? 3.5 : 4.5, o, gris, hecha, voz: !!idea.audio, fijada: !!idea.fijada, bloqueada: !!idea.bloqueada, alarma: alarmaPendiente(idea), hueco: null, temas: temasValidos, ...(rama ? (rama.nexo ? { nexo: rama.id } : { rama: rama.id }) : {}) })
    const op = (p >= 1 ? (dentro(temasValidos) && brilla(idea.id) ? (fuera ? 0.14 : 0.3) : 0.04) : 0) * (hecha ? APAGADA : 1)
    // Las de un nexo, una sola recta a su hexágono (aunque sean de dos temas).
    for (const id of rama?.nexo ? temasValidos.slice(0, 1) : temasValidos) {
      // Las de una rama, unidas al centro de su rama (que a su vez sale del tema).
      const c = rama ? rama.centro : enPantalla.get(id)!
      lineas.push({ x1: x, y1: y, x2: c.x, y2: c.y, color: galaxia.temas[indice.get(id)!].color, op, idea: idea.id, tema: id })
    }
  }

  // Las ideas de un solo tema, alrededor del tema.
  const ordenadas = [...galaxia.ideas].sort(ordenPorFecha)
  const validosDe = (i: Idea): string[] => i.temas.filter((id) => indice.has(id))
  for (const tema of galaxia.temas) {
    const base = enPlano.get(tema.id)!
    const d = disponer(galaxia, tema.id, base, quietos[indice.get(tema.id)!], reloj, aire * vivos.aprieto[indice.get(tema.id)!], plegados)
    const centros = new Map(d.ramas.map((r) => [r.id, pantalla(deCamino(`rama:${r.id}`, r.centro, base, r.notas))]))
    const centrosNexo = new Map(d.nexos.map((n) => [n.id, pantalla(deCamino(`nexo:${n.id}`, n.centro, base, n.notas))]))
    for (const { idea, p, rama, nexo } of d.ideas)
      colocar(idea, nexo ? validosDe(idea) : [tema.id], pantalla(deCamino(idea.id, p, base)), rama ? { id: rama, centro: centros.get(rama)! } : nexo ? { id: nexo, centro: centrosNexo.get(nexo)!, nexo: true } : undefined)
    radioTema.set(tema.id, d.alcance * aPantalla)
    for (const r of d.ramas) ramasPuestas.push({ id: r.id, tema: tema.id, sub: r.sub, nucleo: r.nucleo, notas: r.notas, centro: centros.get(r.id)!, fijo: pantalla(r.fijo), radio: r.alcance * aPantalla })
    for (const n of d.nexos) nexos.push({ id: n.id, tema: tema.id, notas: n.notas, ...centrosNexo.get(n.id)!, radio: n.alcance * aPantalla, fijo: pantalla(n.fijo) })
    // Con la misma clave que plegado: al plegar o soltar sus nodos, el hexágono no se mueve.
    for (const h of d.huecos) huecos.push({ id: h.id, tema: tema.id, ...pantalla(deCamino(`nexo:${h.id}`, h.centro, base)), fijo: pantalla(h.fijo) })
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
    ideas.push({ id: idea.id, ...p, color: '#5d5d66', r: 3.5, o, gris: true, hecha: !!idea.hecha, voz: !!idea.audio, fijada: !!idea.fijada, bloqueada: !!idea.bloqueada, alarma: alarmaPendiente(idea), hueco: h, temas: [] })
  })
  // Una idea con temas que ya no existen se trata como pendiente; aquí no llega nunca, pero por si acaso.
  for (const idea of ordenadas) {
    if (validosDe(idea).length === 0 && idea.temas.length > 0) {
      const p = huecoFila(pendientes.length, pendientes.length + 1, t)
      ideas.push({ id: idea.id, ...p, color: '#5d5d66', r: 3.5, o: 1, gris: true, hecha: !!idea.hecha, voz: !!idea.audio, fijada: !!idea.fijada, bloqueada: !!idea.bloqueada, alarma: alarmaPendiente(idea), hueco: pendientes.length, temas: [] })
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
    return { id: r.id, tema: r.tema, sub: r.sub || null, notas: r.notas, nombre, color: t.color, o: t.o * (focoRama && focoRama !== r.id ? 0.6 : 1), radio: r.radio, fijo: r.fijo, desde: { x: t.x, y: t.y }, ...r.centro }
  })

  const sol = pantalla({ x: 0, y: 0 })
  // La calavera crece con el zoom, pero menos, para no tapar los temas al acercarse. Y se aleja con la red
  // (22/12): si la red encoge para caber, porque ha abierto otro círculo, la calavera encoge con ella.
  const solEscala = Math.min(1.6, Math.max(0.6, Math.sqrt(camara.z))) * k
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
      tema: x.id,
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
    huecos,
    ideas,
    lineas,
    rayos,
    sol,
    circulos: vivos.radios.map(elipse),
    solEscala,
    giro: { cos: Math.cos(g), sin: Math.sin(g) },
    planos,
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
