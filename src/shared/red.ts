/**
 * La red de pensamientos, por encima de la galaxia: los hilos entre notas,
 * las ideas que brotan al expandir una nota y las síntesis que unen varias.
 * Aquí, solo la geometría y las búsquedas; lo que pinta está en App.
 */
import type { Galaxia, Hilo, Sintesis } from './tipos'
import type { Punto } from './galaxia'
import { nexoHecho } from './vista'
import { aviso } from './avisoCorto'
import { t, tn } from './i18n'

/** Lo más cerca de la calavera que puede quedar una síntesis, en el lienzo. */
export const LEJOS_DEL_SOL = 170
/** Lo que se aleja de su nota una idea propuesta, en el lienzo. */
export const LARGO_RAMA = 95

/** El mismo hilo en cualquier orden. */
export function mismoHilo(h: Hilo, a: string, b: string): boolean {
  return (h.a === a && h.b === b) || (h.a === b && h.b === a)
}

/** Los hilos de una nota, con la otra punta. */
export function hilosDe(g: Galaxia, id: string): Array<{ otra: string; motivo: string; rama: boolean; deAqui: boolean }> {
  return (g.hilos ?? [])
    .filter((h) => h.a === id || h.b === id)
    .map((h) => ({ otra: h.a === id ? h.b : h.a, motivo: h.motivo, rama: !!h.rama, deAqui: h.a === id }))
    .filter((h) => g.ideas.some((i) => i.id === h.otra))
}

/**
 * Un hilo como curva suave entre dos puntos (para no confundirlo con las
 * rectas de los temas), y su punto medio, para el rótulo. Con `lejosDe` (la
 * calavera), se arquea hacia el lado contrario, y más cuanto más cerca pasa.
 */
export function curva(a: Punto, b: Punto, curvatura = 0.18, lejosDe?: Punto): { d: string; medio: Punto } {
  const mx = (a.x + b.x) / 2
  const my = (a.y + b.y) / 2
  let k = curvatura
  if (lejosDe) {
    const largo = Math.hypot(b.x - a.x, b.y - a.y) || 1
    // Hacia qué lado queda la calavera de la recta a–b (y a qué distancia).
    const lado = ((b.x - a.x) * (lejosDe.y - a.y) - (b.y - a.y) * (lejosDe.x - a.x)) / largo
    // Lo que hay que separarse del centro para no pisarla: unos 150 del lienzo.
    const falta = Math.max(0, 150 - Math.abs(lado))
    const fuerza = Math.max(curvatura, Math.min(0.9, (2 * falta) / largo))
    // El punto de control, al lado contrario de la calavera.
    k = lado > 0 ? -fuerza : fuerza
  }
  const cx = mx - (b.y - a.y) * k
  const cy = my + (b.x - a.x) * k
  return {
    d: `M${a.x.toFixed(1)} ${a.y.toFixed(1)} Q${cx.toFixed(1)} ${cy.toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`,
    medio: { x: 0.25 * a.x + 0.5 * cx + 0.25 * b.x, y: 0.25 * a.y + 0.5 * cy + 0.25 * b.y }
  }
}

/** Un número estable a partir de un texto (para que cada hilo se arquee siempre hacia el mismo lado). */
export function semilla(texto: string): number {
  let h = 2166136261
  for (let i = 0; i < texto.length; i++) h = Math.imul(h ^ texto.charCodeAt(i), 16777619)
  return h >>> 0
}

/** El punto de una curva cuadrática a–c–b en `t` (0 en a, 1 en b). */
export function enCurva(a: Punto, c: Punto, b: Punto, t: number): Punto {
  const u = 1 - t
  return { x: u * u * a.x + 2 * u * t * c.x + t * t * b.x, y: u * u * a.y + 2 * u * t * c.y + t * t * b.y }
}

/**
 * Un hilo que no cambia de forma mientras sus notas se mueven (14/12, él: «no
 * paran quietas, ondulan constantemente»). El lado y la fuerza del arco no salen
 * de las notas, que orbitan, sino de `guiaA` y `guiaB`: los centros de sus temas
 * sin vaivén, que solo giran con toda la galaxia, así que la calavera queda
 * siempre al mismo lado. Si las dos guías coinciden (notas del mismo tema), el
 * arco es suave y su lado sale de `clave`. `radio`: lo que ocupa la calavera.
 */
export function curvaFija(
  a: Punto,
  b: Punto,
  guiaA: Punto,
  guiaB: Punto,
  sol: Punto,
  radio: number,
  clave: string,
  curvatura = 0.18
): { d: string; medio: Punto; control: Punto } {
  const gx = guiaB.x - guiaA.x
  const gy = guiaB.y - guiaA.y
  const gl = Math.hypot(gx, gy)
  const alAzar = semilla(clave) % 2 === 0 ? 1 : -1
  let k = curvatura * alAzar
  if (gl > 1) {
    // Hacia qué lado de la recta entre los temas queda la calavera (y a qué distancia).
    const lado = (gx * (sol.y - guiaA.y) - gy * (sol.x - guiaA.x)) / gl
    const fuerza = Math.max(curvatura, Math.min(0.9, (2 * Math.max(0, radio - Math.abs(lado))) / gl))
    k = Math.abs(lado) < 0.5 ? fuerza * alAzar : lado > 0 ? -fuerza : fuerza
  }
  const control = { x: (a.x + b.x) / 2 - (b.y - a.y) * k, y: (a.y + b.y) / 2 + (b.x - a.x) * k }
  return {
    d: `M${a.x.toFixed(1)} ${a.y.toFixed(1)} Q${control.x.toFixed(1)} ${control.y.toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`,
    medio: enCurva(a, control, b, 0.5),
    control
  }
}

/**
 * El sitio fijo de una síntesis: junto a su tema, por fuera de su cúmulo y del
 * lado contrario a la calavera, así que nunca salta ni pisa las notas (antes
 * buscaba hueco entre ellas y daba brincos al moverse). Con varias en el mismo
 * tema (`i` de `n`), se reparten en abanico.
 */
export function sitioJuntoATema(tema: Punto, radio: number, sol: Punto, i: number, n: number, separa = 34): Punto {
  const base = Math.atan2(tema.y - sol.y, tema.x - sol.x)
  const a = base + (i - (n - 1) / 2) * 0.6
  const r = radio + separa
  return { x: tema.x + Math.cos(a) * r, y: tema.y + Math.sin(a) * r }
}

/**
 * Dónde salen las `n` ideas propuestas de una nota: en abanico, hacia fuera
 * de la calavera (para no taparla), a `LARGO_RAMA` de la nota.
 */
export function ramas(origen: Punto, n: number, sol: Punto, largo = LARGO_RAMA): Punto[] {
  if (n <= 0) return []
  const base = Math.atan2(origen.y - sol.y, origen.x - sol.x)
  const abanico = Math.min(Math.PI * 0.9, (n - 1) * 0.5)
  const puntos = Array.from({ length: n }, (_, i) => {
    const a = base + (n === 1 ? 0 : -abanico / 2 + (abanico * i) / (n - 1))
    return { x: origen.x + Math.cos(a) * largo, y: origen.y + Math.sin(a) * largo }
  })
  // En el orden de la tarjeta (20/12, él: «¿por qué el orden es distinto?»): de arriba abajo si el abanico se abre
  // en vertical, de izquierda a derecha si se abre en horizontal. Antes iba en sentido horario y, según hacia
  // dónde caía el nodo, la primera propuesta quedaba abajo.
  const enVertical = Math.abs(Math.cos(base)) >= Math.abs(Math.sin(base))
  return puntos.sort((p, q) => (enVertical ? p.y - q.y : p.x - q.x))
}

/** Algo que ocupa sitio en pantalla: su centro y medio ancho y medio alto (10 si no se dice). */
export type Caja = Punto & { rx?: number; ry?: number }

/** Lo que ocupa el hexágono de una síntesis (medio lado) y a qué distancia va su rótulo, por debajo. */
const MEDIO_HEXAGONO = 14
const BAJA_ROTULO = 26

/** Lo que se pisan dos cajas (0 si nada). */
export function solape(a: Required<Caja>, b: Caja): number {
  const dx = a.rx + (b.rx ?? 10) - Math.abs(a.x - b.x)
  const dy = a.ry + (b.ry ?? 10) - Math.abs(a.y - b.y)
  return dx > 0 && dy > 0 ? dx * dy : 0
}

/** Un nombre por colocar: sus sitios posibles, en orden de preferencia, y si tiene que verse sí o sí. */
export interface RotuloPorColocar {
  id: string
  sitios: Required<Caja>[]
  siempre?: boolean
  /** Donde estaba: se queda ahí mientras quepa, para que no salte de un lado a otro al girar la red. */
  antes?: number
}

/**
 * Dónde va el nombre de cada hexágono para que no pise a otro (19/12, él: «recuerdas lo que dijimos
 * sobre los círculos concéntricos?», que sea legible a cualquier distancia). Uno tras otro, en su orden:
 * el primer sitio que no pisa nada `fijo` ni a los ya puestos, con los `blandos` (nodos) como desempate.
 * Nunca se esconde (19/12, él: «títulos que desaparecen y vuelven a aparecer»): si no cabe en ninguno,
 * se queda donde estaba o, si es nuevo, donde menos pisa.
 */
export function colocarRotulos(rotulos: RotuloPorColocar[], fijos: Required<Caja>[], blandos: Caja[] = [], pantalla?: { ancho: number; alto: number }): Map<string, number> {
  const puestos: Required<Caja>[] = []
  const fuera = new Map<string, number>()
  // Lo que se sale de la pantalla tampoco vale: no se lee.
  const sale = (c: Required<Caja>): boolean => !!pantalla && (c.x - c.rx < 0 || c.x + c.rx > pantalla.ancho || c.y - c.ry < 0 || c.y + c.ry > pantalla.alto)
  const pisa = (c: Required<Caja>): boolean => sale(c) || fijos.some((f) => solape(c, f) > 1) || puestos.some((f) => solape(c, f) > 1)
  const cuanto = (c: Required<Caja>): number => (sale(c) ? 1e9 : 0) + [...fijos, ...puestos].reduce((t, f) => t + solape(c, f), 0)
  for (const r of rotulos) {
    let mejor = -1
    let coste = Infinity
    const previo = r.antes !== undefined && r.antes >= 0 ? r.sitios[r.antes] : undefined
    if (previo && !pisa(previo)) {
      fuera.set(r.id, r.antes!)
      puestos.push(previo)
      continue
    }
    r.sitios.forEach((c, k) => {
      if (pisa(c)) return
      const n = k * 0.6 + blandos.filter((b) => solape(c, b) > 0).length
      if (n < coste) {
        coste = n
        mejor = k
      }
    })
    if (mejor < 0) {
      if (previo) mejor = r.antes!
      else {
        const pisado = r.sitios.map(cuanto)
        mejor = pisado.indexOf(Math.min(...pisado))
      }
    }
    fuera.set(r.id, mejor)
    puestos.push(r.sitios[mejor])
  }
  return fuera
}

/**
 * El sitio de una síntesis: en medio de sus notas, pero sin pisar la calavera
 * y sin que el hexágono ni su rótulo (de `anchoRotulo`) tapen lo que haya
 * (`otras`: notas, nombres de temas). Si en medio no cabe, el sitio libre más
 * cercano, buscado en anillos alrededor.
 */
export function sitioSintesis(puntos: Punto[], sol: Punto, otras: Caja[] = [], anchoRotulo = 0, lejos = LEJOS_DEL_SOL): Punto | null {
  if (puntos.length === 0) return null
  const fuera = (p: Punto): Punto => {
    const dx = p.x - sol.x
    const dy = p.y - sol.y
    const d = Math.hypot(dx, dy)
    if (d >= lejos) return p
    // En el centro justo, hacia arriba a la izquierda (donde menos estorba la tarjeta).
    const ux = d > 1 ? dx / d : -0.8
    const uy = d > 1 ? dy / d : -0.6
    return { x: sol.x + ux * lejos, y: sol.y + uy * lejos }
  }
  const base = fuera({ x: puntos.reduce((s, p) => s + p.x, 0) / puntos.length, y: puntos.reduce((s, p) => s + p.y, 0) / puntos.length })
  const choca = (c: Punto): number => {
    const hexagono = { x: c.x, y: c.y, rx: MEDIO_HEXAGONO, ry: MEDIO_HEXAGONO }
    const rotulo = { x: c.x, y: c.y + BAJA_ROTULO, rx: anchoRotulo / 2, ry: 7 }
    return otras.reduce((s, o) => s + solape(hexagono, o) + (anchoRotulo > 0 ? solape(rotulo, o) : 0), 0)
  }
  if (choca(base) === 0) return base
  let mejor = base
  let nota = Infinity
  for (let r = 0; r <= 150; r += 15)
    for (let k = 0; k < (r === 0 ? 1 : 16); k++) {
      const a = (k / 16) * Math.PI * 2
      const c = fuera({ x: base.x + Math.cos(a) * r, y: base.y + Math.sin(a) * r })
      const solapa = choca(c)
      // Lo libre gana siempre; entre lo libre (o entre lo que choca), lo más cercano.
      const n = (solapa > 0 ? 1e6 + solapa * 10 : 0) + Math.hypot(c.x - base.x, c.y - base.y)
      if (n < nota) {
        nota = n
        mejor = c
      }
    }
  return mejor
}

/** Las notas que se proponen al empezar a unir desde una: ella y las de sus hilos. */
/** Un grupo de notas unidas por hilos se une solo a partir de estas notas… */
export const MIN_GRUPO = 3
/** Los nexos que hacen falta, como mínimo, para un todo (19/12, él). */
export const MIN_TODO = 3
/**
 * …y con hasta estas. Un cúmulo más grande también tiene su unión (15/12, él:
 * «la cúspide de un cúmulo»), hecha con su núcleo: las MAX_GRUPO notas más
 * enlazadas dentro de él.
 */
export const MAX_GRUPO = 10
/** En un cúmulo grande, su unión no se rehace hasta que el núcleo cambia en al menos estas notas: si no, cada nota nueva la movería. */
export const CAMBIO_NUCLEO = 3

/** Las notas con las que se hace la unión de un grupo: todo el grupo o, si es grande, su núcleo. */
export function objetivoDe(g: Galaxia, grupo: string[]): string[] {
  if (grupo.length <= MAX_GRUPO) return grupo
  const dentro = new Set(grupo)
  const grado = new Map(grupo.map((id) => [id, 0]))
  for (const h of g.hilos ?? []) if (dentro.has(h.a) && dentro.has(h.b)) {
    grado.set(h.a, grado.get(h.a)! + 1)
    grado.set(h.b, grado.get(h.b)! + 1)
  }
  const fecha = new Map(g.ideas.map((i) => [i.id, i.fecha]))
  return [...grupo]
    .sort((a, b) => grado.get(b)! - grado.get(a)! || (fecha.get(b) ?? '').localeCompare(fecha.get(a) ?? ''))
    .slice(0, MAX_GRUPO)
}

/** Lo que hay que hacer para que las uniones sigan a la red. */
export interface PlanUniones {
  /** Rehacer con estas notas (su grupo ha cambiado, o alguna nota se borró o editó). */
  rehacer: { id: string; de: string[] }[]
  /** Fuera de la red, a la papelera: su grupo ya no existe o ya tiene otra unión. */
  retirar: string[]
  /** Grupos sin unión: una nueva. `descartado`: ya se borró una de esas notas antes. */
  crear: { de: string[]; descartado: boolean }[]
}

const mismas = (a: string[], b: string[]): boolean => a.length === b.length && a.every((x) => b.includes(x))
/** Cuántas notas de `a` no están en `b`: las que entrarían. */
const distintas = (a: string[], b: string[]): number => a.filter((x) => !b.includes(x)).length

/**
 * Las uniones siguen a la red (15/12, él: «los hexágonos no son sagrados, son
 * la cúspide de un cúmulo de conceptos; todo debe evolucionar según el
 * conjunto»):
 * - Cada unión automática va con el grupo con el que más notas comparte; si
 *   el grupo ha cambiado (creció, se partió, perdió notas) o alguna nota se
 *   editó, se rehace con él. También las retocadas a mano.
 * - Si dos uniones caen en el mismo grupo (se juntaron), no se funden (16/12:
 *   «la fusión automática la quiero fuera»): cada una se queda con lo suyo y
 *   las notas nuevas van con la que tienen más cerca por sus hilos. Sin grupo,
 *   se rehace con las notas que le queden si son al menos dos (21/12, él: 3
 *   para nacer, 2 para seguir vivo); con una, fuera, salvo con proyecto.
 * - Las hechas a mano (no automáticas) solo se rehacen si se borró o editó
 *   alguna de sus notas; con menos de dos, fuera.
 * - Los grupos que se quedan sin unión tienen una nueva, salvo si la que
 *   tuvieron se borró (o con `otras`, «Pensar otra unión»).
 * - Una con el desarrollo concluido se congela (17/12: «no debe absorber más
 *   información; debe nacer otro nexo nuevo»): ni se rehace ni se retira, y sus
 *   notas y sus hilos no cuentan para los grupos, así que lo de alrededor puede
 *   tener su propia unión.
 */
export function planUniones(g0: Galaxia, descartado: (ids: string[]) => boolean, otras = false): PlanUniones {
  const plan: PlanUniones = { rehacer: [], retirar: [], crear: [] }
  // Las uniones de uniones van aparte (planCumbres): no siguen a grupos de notas. Las concluidas, quietas.
  // Ni las que tienen todos sus nodos hechos (18/12): cerradas, como las concluidas. Ni las absorbidas por un
  // supernexo (19/12, «Ciclo de vida del nexo»): ya no son destino. Los hijos en espera, sí.
  const todas = (g0.sintesis ?? []).filter((s) => !s.uniones && !nexoFueraDeDestino(s, g0))
  // Fuera de los grupos: las notas de los concluidos y las de los nexos de subcategoría (17/12), que ya tienen dueño.
  const apartadas = new Set([...notasCongeladas(g0), ...todas.filter((s) => s.rama).flatMap((s) => s.de)])
  const g: Galaxia = apartadas.size === 0 ? g0 : { ...g0, ideas: g0.ideas.filter((i) => !apartadas.has(i.id)), hilos: (g0.hilos ?? []).filter((h) => !apartadas.has(h.a) && !apartadas.has(h.b)) }
  const existe = new Set(g0.ideas.filter((i) => i.texto.trim()).map((i) => i.id))
  const gs = grupos(g).filter((x) => x.length >= MIN_GRUPO)
  const cogidos = new Set<number>()
  const autos = todas
    .filter((s) => s.auto && !s.rama)
    .map((s) => {
      let grupo = -1
      let comun = 0
      gs.forEach((x, i) => {
        const c = x.filter((id) => s.de.includes(id)).length
        if (c > comun) {
          comun = c
          grupo = i
        }
      })
      return { s, grupo, comun }
    })
    .sort((a, b) => b.comun - a.comun)
  const conLoQueLeQueda = (s: Sintesis): void => {
    const vivas = s.de.filter((id) => existe.has(id))
    if (s.desfasada && vivas.length >= 2) plan.rehacer.push({ id: s.id, de: vivas })
  }
  const porGrupo = new Map<number, Sintesis[]>()
  for (const { s, grupo, comun } of autos) {
    if (grupo < 0 || comun === 0) {
      // 3 para nacer, 2 para seguir vivo (21/12, él): sin grupo pero con dos de sus nodos aún, se queda y se
      // reconfigura con ellos (como uno con proyecto o uno hecho a mano); con uno solo, fuera.
      if (s.proyecto || s.de.filter((id) => existe.has(id)).length >= 2) conLoQueLeQueda(s)
      else plan.retirar.push(s.id)
      continue
    }
    porGrupo.set(grupo, [...(porGrupo.get(grupo) ?? []), s])
  }
  for (const [i, suyas] of porGrupo) {
    cogidos.add(i)
    const partes = suyas.length === 1 ? [gs[i]] : repartir(g, gs[i], suyas)
    suyas.forEach((s, k) => {
      const parte = partes[k]
      // Con menos de dos (no debería pasar: cada una conserva las suyas), fuera, salvo con proyecto.
      if (parte.length < 2) {
        if (s.proyecto) conLoQueLeQueda(s)
        else plan.retirar.push(s.id)
        return
      }
      const objetivo = objetivoDe(g, parte)
      // En un cúmulo grande: si alguna de sus notas ya no está en él, o el núcleo ha cambiado bastante.
      const cambio = parte.length > MAX_GRUPO ? s.de.some((id) => !parte.includes(id)) || distintas(objetivo, s.de) >= CAMBIO_NUCLEO : !mismas(objetivo, s.de)
      if (cambio || s.desfasada) plan.rehacer.push({ id: s.id, de: objetivo })
    })
  }
  // Las hechas a mano y las de subcategoría: solo si se borró o editó alguna de sus notas.
  for (const s of todas) {
    if ((s.auto && !s.rama) || !s.desfasada) continue
    const vivas = s.de.filter((id) => existe.has(id))
    if (vivas.length >= 2) plan.rehacer.push({ id: s.id, de: vivas })
    else if (!s.proyecto) plan.retirar.push(s.id)
  }
  // Las notas de cada unión tal y como quedarán (rehecha, retirada o igual): una que se parte deja libre su otra mitad.
  const fuera = new Set(plan.retirar)
  const quedan = todas.filter((s) => !fuera.has(s.id)).map((s) => plan.rehacer.find((r) => r.id === s.id)?.de ?? s.de)
  gs.forEach((grupo, i) => {
    if (cogidos.has(i)) return
    if (quedan.some((de) => de.some((id) => grupo.includes(id)))) return
    const de = objetivoDe(g, grupo)
    // Con todo hecho no hay nada que desarrollar (18/12: nacían nexos de lo ya programado).
    if (nexoHecho({ de }, g0.ideas)) return
    const d = descartado(de)
    if (d && !otras) return
    plan.crear.push({ de, descartado: d })
  })
  return plan
}

/**
 * Un grupo con varias uniones, repartido entre ellas (16/12): cada una se queda con las suyas (las que
 * comparten dos, en la primera: 17/12, un nodo no está en dos nexos); las demás, con la de su misma categoría que
 * tienen más cerca por sus hilos dentro del grupo (17/12: una nota de BRAIN II no se va al nexo de
 * Compras por un hilo puente) y, si no hay ninguna de su categoría, con la más cercana. A igual
 * distancia, la que más comparte, que va antes en `suyas`. Una parte por unión, en el orden de `suyas`.
 */
export function repartir(g: Galaxia, grupo: string[], suyas: { de: string[] }[]): string[][] {
  const dentro = new Set(grupo)
  const vecinos = new Map<string, string[]>()
  for (const h of g.hilos ?? [])
    if (dentro.has(h.a) && dentro.has(h.b)) {
      vecinos.set(h.a, [...(vecinos.get(h.a) ?? []), h.b])
      vecinos.set(h.b, [...(vecinos.get(h.b) ?? []), h.a])
    }
  const temaDe = new Map(g.ideas.map((i) => [i.id, i.temas[0] ?? '']))
  // La categoría de cada unión: la de la mayoría de sus notas.
  const categoria = suyas.map((s) => {
    const cuenta = new Map<string, number>()
    for (const id of s.de) if (dentro.has(id)) cuenta.set(temaDe.get(id) ?? '', (cuenta.get(temaDe.get(id) ?? '') ?? 0) + 1)
    return [...cuenta].sort((a, b) => b[1] - a[1])[0]?.[0] ?? ''
  })
  // Lo lejos que está cada nota de cada unión, por sus hilos.
  const distancias = suyas.map((s) => {
    const d = new Map<string, number>()
    const cola = s.de.filter((id) => dentro.has(id))
    for (const id of cola) d.set(id, 0)
    for (let q = 0; q < cola.length; q++)
      for (const v of vecinos.get(cola[q]) ?? [])
        if (!d.has(v)) {
          d.set(v, d.get(cola[q])! + 1)
          cola.push(v)
        }
    return d
  })
  const dueño = (id: string): number => {
    const llegan = suyas.map((_, k) => k).filter((k) => distancias[k].has(id))
    const suyasCat = llegan.filter((k) => categoria[k] === temaDe.get(id))
    const entre = suyasCat.length ? suyasCat : llegan
    return entre.reduce((m, k) => (distancias[k].get(id)! < distancias[m].get(id)! ? k : m), entre[0] ?? 0)
  }
  // Un nodo, en un solo nexo (17/12): el que comparten dos se queda en el primero que lo tiene (el que más comparte).
  const primera = (id: string): number => suyas.findIndex((o) => o.de.includes(id))
  return suyas.map((_, k) => grupo.filter((id) => (primera(id) >= 0 ? primera(id) : dueño(id)) === k))
}

export const planVacio = (p: PlanUniones): boolean => p.rehacer.length + p.retirar.length + p.crear.length === 0

/** Las uniones que caben como mucho bajo una unión de uniones: más, y ya no se lee de un vistazo. */
export const MAX_CUMBRE = 6

/** Los grupos de uniones unidas por líneas doradas (directa o indirectamente), de al menos dos. */
export function gruposDeUniones(ids: string[], enlaces: { a: string; b: string }[]): string[][] {
  const padre = new Map(ids.map((id) => [id, id]))
  const raiz = (x: string): string => {
    let r = x
    while (padre.get(r) !== r) r = padre.get(r)!
    padre.set(x, r)
    return r
  }
  for (const e of enlaces) if (padre.has(e.a) && padre.has(e.b)) padre.set(raiz(e.a), raiz(e.b))
  const porRaiz = new Map<string, string[]>()
  for (const id of ids) porRaiz.set(raiz(id), [...(porRaiz.get(raiz(id)) ?? []), id])
  return [...porRaiz.values()].filter((x) => x.length >= 2).map((x) => x.slice(0, MAX_CUMBRE))
}

/** Una subcategoría que Claude puede mirar para darle su nexo (17/12). */
export interface RamaParaNexo {
  /** «tema/subtema». */
  rama: string
  categoria: string
  subcategoria: string
  /** Su nexo de subcategoría, si ya lo tiene. */
  nexo?: Sintesis
  /** Sus nodos que podrían ir a él: sueltos, o en otro nexo (`enNexo`, su id) que no es un desarrollo. */
  nodos: { id: string; enNexo?: string }[]
  /** Lo que se le enseñó a Claude: si no cambia, no se vuelve a preguntar. */
  huella: string
}

/**
 * Las subcategorías con nodos que podrían tener (o ampliar) su propio nexo (17/12: «los nexos nacen
 * solos; un nodo no puede estar en dos nexos, Claude decide dónde casa mejor»). Sin nexo, hacen falta
 * al menos MIN_GRUPO candidatos y uno suelto; con él, algún suelto. No cuentan los nodos de un nexo
 * con desarrollo (en marcha o concluido): no se le quitan sin avisar.
 */
export function ramasParaNexo(g: Galaxia): RamaParaNexo[] {
  const nexos = (g.sintesis ?? []).filter((s) => !s.uniones)
  const dueño = new Map<string, Sintesis>()
  for (const s of nexos) for (const id of s.de) if (!dueño.has(id)) dueño.set(id, s)
  const salida: RamaParaNexo[] = []
  for (const t of g.temas)
    for (const sub of t.subtemas ?? []) {
      const rama = `${t.id}/${sub.id}`
      // Ni a uno cerrado ni a uno absorbido por su supernexo (19/12): a uno en espera, sí.
      const nexo = nexos.find((s) => s.rama === rama && !nexoFueraDeDestino(s, g))
      if (nexos.some((s) => s.rama === rama && nexoFueraDeDestino(s, g)) && !nexo) continue
      const nodos: { id: string; enNexo?: string }[] = []
      for (const i of g.ideas) {
        if (i.temas[0] !== t.id || i.subtemas[t.id] !== sub.id || !i.texto.trim()) continue
        const d = dueño.get(i.id)
        if (d && (d === nexo || d.proyecto || nexoFueraDeDestino(d, g))) continue
        nodos.push(d ? { id: i.id, enNexo: d.id } : { id: i.id })
      }
      const sueltos = nodos.filter((n) => !n.enNexo).length
      if (sueltos === 0 || (!nexo && nodos.length < MIN_GRUPO)) continue
      // Un nexo nuevo solo con algo por hacer (18/12).
      if (!nexo && nexoHecho({ de: nodos.map((n) => n.id) }, g.ideas)) continue
      const huella = [rama, nexo?.de.join(',') ?? '', ...nodos.map((n) => `${n.id}:${n.enNexo ?? ''}`).sort()].join('|')
      salida.push({ rama, categoria: t.nombre, subcategoria: sub.nombre, ...(nexo ? { nexo } : {}), nodos, huella })
    }
  return salida
}

/**
 * Las notas de los nexos que ya no son destino (17/12; 19/12, también los absorbidos por un supernexo):
 * congeladas, no cuentan para los grupos ni reciben hilos nuevos.
 */
export function notasCongeladas(g: Pick<Galaxia, 'sintesis' | 'ideas'>): Set<string> {
  return new Set((g.sintesis ?? []).filter((s) => !s.uniones && nexoFueraDeDestino(s, g)).flatMap((s) => s.de))
}

/**
 * Un nexo que ya no es destino de nodos nuevos (19/12, «Ciclo de vida del nexo»): cerrado, o absorbido por un
 * supernexo (aunque se haya reanudado). Un hijo en espera sí lo es: sigue vivo hasta que madure.
 */
export function nexoFueraDeDestino(s: Sintesis, g: Pick<Galaxia, 'sintesis' | 'ideas'>): boolean {
  return nexoCerrado(s, g.ideas) || (g.sintesis ?? []).some((c) => c.uniones?.includes(s.id))
}

/** Un nexo cerrado (18/12): con su desarrollo concluido o con todos sus nodos hechos. Ni se rehace ni se toca. */
export function nexoCerrado(s: Sintesis, ideas: Galaxia['ideas']): boolean {
  return !!s.proyecto?.terminado || nexoHecho(s, ideas)
}

/** Un supernexo acabado: todas sus piezas concluidas o con todo hecho (19/12). */
export function todoAcabado(s: Sintesis, g: Pick<Galaxia, 'sintesis' | 'ideas'>): boolean {
  if (!s.uniones) return false
  // Con un hijo en espera, aún le falta una pieza por madurar.
  if (s.espera?.length) return false
  return s.uniones.every((u) => {
    const x = (g.sintesis ?? []).find((y) => y.id === u)
    return !!x && nexoCerrado(x, g.ideas)
  })
}

/**
 * El ciclo de vida de un nexo (19/12, «Ciclo de vida del nexo»):
 * - `sin-desarrollar`: abierto y sin supernexo; recibe nodos.
 * - `espera`: abierto y colgado de un supernexo como hijo en espera; sigue recibiendo nodos.
 * - `absorbido`: pieza fusionada en un supernexo (`uniones`); ya no es destino.
 * - `concluido`: cerrado (`nexoCerrado`) y sin supernexo; ya no es destino.
 * Es aparte del plegado, que solo es vista.
 */
export type EstadoNexo = 'sin-desarrollar' | 'espera' | 'absorbido' | 'concluido'

/** Las piezas de un supernexo: las absorbidas y, detrás, sus hijos en espera. */
export function piezasDe(s: Pick<Sintesis, 'uniones' | 'espera'>): string[] {
  return [...(s.uniones ?? []), ...(s.espera ?? [])]
}

/**
 * Cómo se reparten las piezas de un supernexo al crearlo o ampliarlo (19/12, «Ciclo de vida del nexo»):
 * las desarrolladas (cerradas) se absorben; las demás cuelgan de él como hijos en espera.
 */
export function repartirPiezas(piezas: string[], g: Pick<Galaxia, 'sintesis' | 'ideas'>): { uniones: string[]; espera: string[] } {
  const porId = new Map((g.sintesis ?? []).map((s) => [s.id, s]))
  const cerrado = (id: string): boolean => {
    const s = porId.get(id)
    return !!s && nexoCerrado(s, g.ideas)
  }
  return { uniones: piezas.filter(cerrado), espera: piezas.filter((id) => !cerrado(id)) }
}

/** El supernexo del que cuelga un nexo, y si está absorbido en él o en espera. Un nexo, en uno como mucho. */
export function supernexoDe(id: string, sintesis: Sintesis[]): { supernexo: Sintesis; absorbido: boolean } | undefined {
  for (const s of sintesis) {
    if (s.uniones?.includes(id)) return { supernexo: s, absorbido: true }
    if (s.espera?.includes(id)) return { supernexo: s, absorbido: false }
  }
  return undefined
}

export function estadoNexo(s: Sintesis, g: Pick<Galaxia, 'sintesis' | 'ideas'>): EstadoNexo {
  const arriba = supernexoDe(s.id, g.sintesis ?? [])
  if (arriba) return arriba.absorbido ? 'absorbido' : 'espera'
  return nexoCerrado(s, g.ideas) ? 'concluido' : 'sin-desarrollar'
}

/** Lo que hay que hacer para que las uniones de uniones sigan a sus líneas doradas. */
export interface PlanCumbres {
  /** Grupos de uniones sin unión de arriba: una nueva. */
  crear: string[][]
  /** Con otras uniones (el grupo ha cambiado). */
  rehacer: { id: string; uniones: string[] }[]
  /** Con las mismas uniones: se rehace solo si alguna ha cambiado (lo mira quien la tiene, por su firma). */
  iguales: { id: string; uniones: string[] }[]
  /** Su grupo ya no existe o ya tiene otra: a la papelera (con proyecto, se queda). */
  retirar: string[]
}

/**
 * Las uniones de uniones (15/12, él: «ramificaciones»): dos uniones que
 * tienen que ver quedan unidas por una línea dorada; cada grupo de uniones
 * así unidas tiene una unión mayor por encima, que sigue a su grupo como las
 * de abajo siguen a sus notas. Si se borró la de un grupo, no sale otra.
 */
export function planCumbres(g: Galaxia, descartada: (uniones: string[]) => boolean): PlanCumbres {
  const plan: PlanCumbres = { crear: [], rehacer: [], iguales: [], retirar: [] }
  const todas = g.sintesis ?? []
  // Todas, también las concluidas y las que tienen todo hecho (19/12, él: «concluidos o no»).
  const bases = new Set(todas.filter((s) => !s.uniones).map((s) => s.id))
  // Los grupos son los todos que dice Claude (19/12, él: «3, 4 o 5 nexos que forman parte de un todo»),
  // no las líneas doradas: esas solo enseñan qué tiene que ver con qué. Un nexo, en un solo todo.
  const usados = new Set<string>()
  const gs: string[][] = []
  for (const t of g.todos ?? []) {
    const suyos = [...new Set(t)].filter((id) => bases.has(id) && !usados.has(id))
    if (suyos.length < MIN_TODO) continue
    suyos.forEach((id) => usados.add(id))
    gs.push(suyos)
  }
  const cogidos = new Set<number>()
  const cumbres = todas
    .filter((s) => s.uniones)
    .map((s) => {
      let grupo = -1
      let comun = 0
      gs.forEach((x, i) => {
        const c = x.filter((id) => piezasDe(s).includes(id)).length
        if (c > comun) {
          comun = c
          grupo = i
        }
      })
      return { s, grupo, comun }
    })
    .sort((a, b) => b.comun - a.comun)
  for (const { s, grupo, comun } of cumbres) {
    if (grupo < 0 || comun === 0 || cogidos.has(grupo)) {
      if (!s.proyecto) plan.retirar.push(s.id)
      continue
    }
    cogidos.add(grupo)
    if (mismas(gs[grupo], piezasDe(s))) plan.iguales.push({ id: s.id, uniones: gs[grupo] })
    else plan.rehacer.push({ id: s.id, uniones: gs[grupo] })
  }
  gs.forEach((grupo, i) => {
    if (!cogidos.has(i) && !descartada(grupo)) plan.crear.push(grupo)
  })
  return plan
}

/**
 * Los grupos de notas unidas entre sí por hilos (directa o indirectamente),
 * de al menos dos. Cada grupo, en el orden de las notas en la galaxia.
 */
export function grupos(g: Galaxia): string[][] {
  const existe = new Set(g.ideas.map((i) => i.id))
  const padre = new Map<string, string>()
  const raiz = (x: string): string => {
    let r = x
    while (padre.get(r) !== r) r = padre.get(r)!
    padre.set(x, r)
    return r
  }
  for (const h of g.hilos ?? []) {
    if (!existe.has(h.a) || !existe.has(h.b)) continue
    for (const x of [h.a, h.b]) if (!padre.has(x)) padre.set(x, x)
    padre.set(raiz(h.a), raiz(h.b))
  }
  const porRaiz = new Map<string, string[]>()
  for (const i of g.ideas) if (padre.has(i.id)) porRaiz.set(raiz(i.id), [...(porRaiz.get(raiz(i.id)) ?? []), i.id])
  return [...porRaiz.values()].filter((x) => x.length >= 2)
}

export function vecinas(g: Galaxia, id: string): string[] {
  return [id, ...hilosDe(g, id).map((h) => h.otra)]
}

/** Un texto largo en una línea corta para la galaxia. */
export function acortar(texto: string, max = 34): string {
  const t = texto.replace(/\s+/g, ' ').trim()
  return t.length <= max ? t : `${t.slice(0, max - 1).trimEnd()}…`
}

/**
 * El aviso de los nodos recién clasificados (17/12, él: «sale un aviso de nexo nuevo; también me gustaría
 * uno de nodo nuevo»): uno, con su título y su sitio; varios, cuántos y en qué categorías. Corto desde el 20/12
 * (ver `avisoCorto`).
 */
export function avisoNodosNuevos(g: Galaxia, ids: string[]): string | null {
  const nuevas = ids.map((id) => g.ideas.find((i) => i.id === id)).filter((i) => !!i && i.temas.length > 0) as Galaxia['ideas']
  if (nuevas.length === 0) return null
  const donde = (i: Galaxia['ideas'][number]): string => {
    const tema = g.temas.find((x) => x.id === i.temas[0])
    const sub = tema?.subtemas.find((s) => s.id === i.subtemas[i.temas[0]])
    return tema ? (sub ? `${tema.nombre} / ${sub.nombre}` : tema.nombre) : ''
  }
  if (nuevas.length === 1) {
    const i = nuevas[0]
    return aviso('red', t('Nodo nuevo'), g.titulos?.[i.id] ?? (i.texto || t('Nodo de voz')), { destino: donde(i) })
  }
  const sitios = [...new Set(nuevas.map((i) => g.temas.find((x) => x.id === i.temas[0])?.nombre).filter((n): n is string => !!n))]
  const lista = sitios.join(', ').replace(/, ([^,]*)$/, (_m, ultima: string) => ` ${t('y {ultima}', { ultima })}`)
  return aviso('red', t('Nodos nuevos'), tn(nuevas.length, '{n} nodo', '{n} nodos'), { destino: lista })
}

/** Un trozo de Markdown sencillo, para pintarlo sin librerías ni HTML crudo. */
export type Bloque = { tipo: 'parrafo'; trozos: Trozo[] } | { tipo: 'lista'; elementos: Trozo[][] }
export type Trozo = { texto: string; negrita: boolean }

/** **negrita** dentro de una línea. */
export function trozos(linea: string): Trozo[] {
  const fuera: Trozo[] = []
  const re = /\*\*([^*]+)\*\*/g
  let desde = 0
  for (let m = re.exec(linea); m; m = re.exec(linea)) {
    if (m.index > desde) fuera.push({ texto: linea.slice(desde, m.index), negrita: false })
    fuera.push({ texto: m[1], negrita: true })
    desde = m.index + m[0].length
  }
  if (desde < linea.length) fuera.push({ texto: linea.slice(desde), negrita: false })
  return fuera
}

/** Párrafos separados por líneas en blanco, y listas de líneas que empiezan por «-», «*» o «1.». */
export function bloques(texto: string): Bloque[] {
  const fuera: Bloque[] = []
  let parrafo: string[] = []
  let lista: string[] = []
  const cerrar = (): void => {
    if (parrafo.length) fuera.push({ tipo: 'parrafo', trozos: trozos(parrafo.join(' ')) })
    if (lista.length) fuera.push({ tipo: 'lista', elementos: lista.map(trozos) })
    parrafo = []
    lista = []
  }
  for (const cruda of texto.replace(/\r\n/g, '\n').split('\n')) {
    const linea = cruda.trim().replace(/^#+\s*(.*)$/, '**$1**')
    const item = /^(?:[-*•]|\d+[.)])\s+(.*)$/.exec(linea)
    if (!linea) cerrar()
    else if (item) {
      if (parrafo.length) {
        fuera.push({ tipo: 'parrafo', trozos: trozos(parrafo.join(' ')) })
        parrafo = []
      }
      lista.push(item[1])
    } else {
      if (lista.length) {
        fuera.push({ tipo: 'lista', elementos: lista.map(trozos) })
        lista = []
      }
      parrafo.push(linea)
    }
  }
  cerrar()
  return fuera
}
