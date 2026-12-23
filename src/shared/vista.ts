/**
 * Lo que se enseña de las notas: la galaxia sin las hechas (si se ocultan) y
 * el texto de una nota partido en trozos de texto y enlaces.
 */
import type { EnlaceUnion, Galaxia, Hilo, Idea, Sintesis } from './tipos'
import { casaDeNexo, nexosPlegados } from './galaxia'

/**
 * La galaxia sin las notas hechas. Un tema o subtema que se queda sin notas
 * tampoco se pinta (vuelve al enseñarlas otra vez, en su sitio de siempre).
 */
/**
 * Un nexo sin proyecto con todos sus nodos hechos ya está hecho (18/12, él: «si todos están completados, ¿por qué me da
 * la opción de desarrollar?»): lo programó otro desarrollo. Se ve como concluido, sin «Desarrollar».
 */
export function nexoHecho(s: { de: string[]; uniones?: string[]; proyecto?: unknown }, ideas: Array<{ id: string; hecha?: boolean }>): boolean {
  if (s.proyecto || s.uniones || s.de.length === 0) return false
  const porId = new Map(ideas.map((i) => [i.id, i]))
  return s.de.every((id) => porId.get(id)?.hecha)
}

/** `quedan`: hechas que aún se ven (la que se lee en la tarjeta, las que se están apagando). */
export function sinHechas(g: Galaxia, quedan?: ReadonlySet<string>): Galaxia {
  // Las de un nexo se quedan, plegado o no (18/12, él: «orbitando solo… y al soltarlos no veo ningún nodo»):
  // sin ellas el nexo no sabe de qué categoría es y flota solo. Para despejar un nexo, se pliega.
  const plegadas = new Set((g.sintesis ?? []).filter((s) => !s.uniones).flatMap((s) => s.de))
  const ideas = g.ideas.filter((i) => !i.hecha || plegadas.has(i.id) || quedan?.has(i.id))
  const temas = g.temas
    .filter((t) => ideas.some((i) => i.temas.includes(t.id)))
    .map((t) => ({ ...t, subtemas: t.subtemas.filter((s) => ideas.some((i) => i.temas.includes(t.id) && i.subtemas[t.id] === s.id)) }))
  return { ...g, ideas, temas }
}

/**
 * La red con categorías ocultas (21/12, él: «si quieres ver solo los elementos de trabajo, ocultas las demás»).
 * Es solo vista: la red sigue entera por debajo y Claude clasifica y une igual.
 * - Un nodo se ve si tiene alguna categoría visible (o ninguna: sin clasificar); de lo oculto pierde la etiqueta.
 * - Un nexo que mezcla visibles y ocultas se ve con sus nodos visibles; sin ninguno, no se ve.
 * - Hilos y líneas doradas, solo entre lo que se ve.
 */
export function sinCategorias(g: Galaxia, ocultas: ReadonlySet<string>): Galaxia {
  if (ocultas.size === 0) return g
  const ideas = g.ideas
    .filter((i) => i.temas.length === 0 || i.temas.some((t) => !ocultas.has(t)))
    .map((i) =>
      i.temas.some((t) => ocultas.has(t))
        ? { ...i, temas: i.temas.filter((t) => !ocultas.has(t)), subtemas: Object.fromEntries(Object.entries(i.subtemas).filter(([t]) => !ocultas.has(t))) }
        : i
    )
  const vistas = new Set(ideas.map((i) => i.id))
  // Primero los nexos normales; luego los supernexos, con las piezas que quedan.
  const normales = (g.sintesis ?? []).filter((s) => !s.uniones).map((s) => ({ ...s, de: s.de.filter((id) => vistas.has(id)) })).filter((s) => s.de.length > 0)
  const quedan = new Set(normales.map((s) => s.id))
  const supers = (g.sintesis ?? [])
    .filter((s) => s.uniones)
    .map((s) => ({ ...s, de: s.de.filter((id) => vistas.has(id)), uniones: s.uniones!.filter((u) => quedan.has(u)), espera: s.espera?.filter((u) => quedan.has(u)) }))
    .filter((s) => s.de.length > 0 && s.uniones.length > 0)
  for (const s of supers) quedan.add(s.id)
  const sintesis = (g.sintesis ?? []).map((s) => (s.uniones ? supers : normales).find((x) => x.id === s.id)).filter((s): s is NonNullable<typeof s> => !!s)
  return {
    ...g,
    molde: g.molde ?? g,
    ideas,
    temas: g.temas.filter((t) => !ocultas.has(t.id)),
    hilos: g.hilos?.filter((h) => vistas.has(h.a) && vistas.has(h.b)),
    sintesis,
    enlaces: g.enlaces?.filter((e) => quedan.has(e.a) && quedan.has(e.b)),
    todos: g.todos?.map((grupo) => grupo.filter((id) => quedan.has(id))).filter((grupo) => grupo.length > 0)
  }
}

export type Trozo = { enlace: false; texto: string } | { enlace: true; texto: string; url: string }

/** Lo que cuenta como enlace: con http(s):// delante, o empezando por «www.». */
const ENLACE = /\b(?:https?:\/\/|www\.)[^\s<>"«»]+/gi

/**
 * El texto en trozos: lo normal y los enlaces. Un punto, coma o paréntesis de
 * cierre al final del enlace se queda fuera de él (es de la frase).
 */
export function trozosConEnlaces(texto: string): Trozo[] {
  const fuera: Trozo[] = []
  let desde = 0
  for (const m of texto.matchAll(ENLACE)) {
    let visto = m[0]
    // Un paréntesis de cierre solo es del enlace si abre otro dentro.
    while (/[.,;:!?)\]]$/.test(visto) && !(visto.endsWith(')') && (visto.match(/\(/g)?.length ?? 0) >= (visto.match(/\)/g)?.length ?? 0))) visto = visto.slice(0, -1)
    if (visto.length < 5) continue
    const i = m.index!
    if (i > desde) fuera.push({ enlace: false, texto: texto.slice(desde, i) })
    fuera.push({ enlace: true, texto: visto, url: /^www\./i.test(visto) ? `https://${visto}` : visto })
    desde = i + visto.length
  }
  if (desde < texto.length) fuera.push({ enlace: false, texto: texto.slice(desde) })
  return fuera
}

/** Solo se abren enlaces web: nada de archivos ni de otros programas. */
export function esEnlaceWeb(url: string): boolean {
  try {
    const u = new URL(url)
    return (u.protocol === 'https:' || u.protocol === 'http:') && !!u.hostname
  } catch {
    return false
  }
}

/**
 * Los nexos en fila, por categorías (18/12, él: «navegar entre nexos de una misma categoría y a la vez
 * poder navegar en los que están fuera»). Cada uno cuenta en la categoría en la que se está, si tiene notas
 * de ella; si no, en la que tiene más (un nexo de nexos, con las de sus nexos). Las categorías van en su
 * orden y, dentro, del más antiguo al más nuevo; los que no tienen ninguna, al final (tema null).
 */
export function nexosEnFila(g: Galaxia, foco: string | null): Array<{ id: string; tema: string | null }> {
  const todos = g.sintesis ?? []
  const porId = new Map(todos.map((s) => [s.id, s]))
  const temasDe = new Map(g.ideas.map((i) => [i.id, i.temas]))
  const notasDe = (id: string, vistos = new Set<string>()): string[] => {
    const s = porId.get(id)
    if (!s || vistos.has(id)) return []
    vistos.add(id)
    // Un supernexo, por todas sus piezas: también sus hijos en espera (19/12).
    return s.uniones ? [...s.uniones, ...(s.espera ?? [])].flatMap((u) => notasDe(u, vistos)) : s.de
  }
  const orden = new Map(g.temas.map((t, k) => [t.id, k]))
  const temaDe = (id: string): string | null => {
    const cuenta = new Map<string, number>()
    for (const n of notasDe(id)) for (const t of temasDe.get(n) ?? []) if (orden.has(t)) cuenta.set(t, (cuenta.get(t) ?? 0) + 1)
    if (foco && cuenta.has(foco)) return foco
    let mejor: string | null = null
    for (const [t, c] of cuenta) {
      const m = mejor === null ? -1 : cuenta.get(mejor)!
      if (c > m || (c === m && orden.get(t)! < orden.get(mejor!)!)) mejor = t
    }
    return mejor
  }
  const rango = (t: string | null): number => (t === null ? Infinity : orden.get(t)!)
  return todos
    .map((s) => ({ s, tema: temaDe(s.id) }))
    // Los fijados, los primeros de su categoría (20/12, él), como los nodos fijados.
    .sort((a, b) => rango(a.tema) - rango(b.tema) || (b.s.fijada ? 1 : 0) - (a.s.fijada ? 1 : 0) || (a.s.fecha < b.s.fecha ? -1 : a.s.fecha > b.s.fecha ? 1 : a.s.id < b.s.id ? -1 : 1))
    .map(({ s, tema }) => ({ id: s.id, tema }))
}

/**
 * La red para colocarla, con el sitio de los nexos que se han ido aún ocupado (22/12, él: «que los elementos de
 * alrededor no pierdan su sitio, como cuando los ocultamos»): huecos vacíos, sin nodos, que no se pintan.
 */
export function conHuecosVacios(g: Galaxia, vacios: ReadonlyMap<string, Sintesis>, nodos: ReadonlyMap<string, NodoQueSeFue> = new Map(), piezas: ReadonlyMap<string, PiezasIdas> = new Map()): Galaxia {
  if (vacios.size === 0 && nodos.size === 0 && piezas.size === 0) return g
  const ya = new Set((g.sintesis ?? []).map((s) => s.id))
  const temas = new Set(g.temas.map((t) => t.id))
  const nuevos = [...vacios.values()].filter((s) => !ya.has(s.id) && !!s.vacio && temas.has(s.vacio))
  // Los nodos borrados (22/12, él: el nexo que se queda sin ellos «sigue cambiando de posición»): siguen en su
  // sitio, sin pintarse, con sus hilos, para que su categoría no se recoloque. Solo en las categorías que quedan.
  const hay = new Set(g.ideas.map((i) => i.id))
  const sueltos = [...nodos.values()]
    .filter(({ idea }) => !hay.has(idea.id) && idea.temas.some((t) => temas.has(t)))
    .map(({ idea, hilos }) => ({ idea: { ...idea, temas: idea.temas.filter((t) => temas.has(t)) }, hilos }))
  if (nuevos.length === 0 && sueltos.length === 0 && piezas.size === 0 && !g.molde) return g
  const nexos = new Set([...ya, ...nuevos.map((s) => s.id)])
  // Cada supernexo, con las piezas que se le han ido: así sigue en su categoría (23/12).
  const conSusPiezas = (s: Sintesis): Sintesis => {
    const idas = s.uniones && piezas.get(s.id)
    if (!idas) return s
    const tiene = new Set([...s.uniones!, ...(s.espera ?? [])])
    const faltan = (ids: string[]): string[] => ids.filter((u) => nexos.has(u) && !tiene.has(u))
    const [uniones, espera] = [faltan(idas.uniones), faltan(idas.espera)]
    if (uniones.length + espera.length === 0) return s
    return { ...s, uniones: [...s.uniones!, ...uniones], espera: [...(s.espera ?? []), ...espera], ...(uniones.length > 0 && idas.plegada ? { plegada: true } : {}) }
  }
  const huecos = nuevos.map((s): Sintesis => ({ ...s, de: [], plegada: false, espera: undefined, ...(s.uniones ? { uniones: s.uniones.filter((u) => nexos.has(u)) } : {}) }))
  const ideas = new Set([...hay, ...sueltos.map(({ idea }) => idea.id)])
  const visto = new Set((g.hilos ?? []).map((h) => `${h.a}|${h.b}`))
  const hilos = sueltos.flatMap(({ hilos }) => hilos).filter((h) => ideas.has(h.a) && ideas.has(h.b) && !visto.has(`${h.a}|${h.b}`) && (visto.add(`${h.a}|${h.b}`), true))
  return {
    ...g,
    ideas: [...g.ideas, ...sueltos.map(({ idea }) => idea)],
    hilos: [...(g.hilos ?? []), ...hilos],
    sintesis: [...(g.sintesis ?? []).map(conSusPiezas), ...huecos],
    ...(g.molde ? { molde: conHuecosVacios(g.molde, vacios, nodos, piezas) } : {})
  }
}

/** Las piezas de un supernexo que ya no están en la red, y si las tenía dentro. */
export interface PiezasIdas {
  uniones: string[]
  espera: string[]
  plegada?: boolean
}

/**
 * De cada supernexo que sigue, las piezas que ha perdido porque ya no están en la red (23/12): vive en la categoría
 * en la que tiene más, y sin contarlas saltaría a otra.
 */
export function piezasQueSeFueron(antes: Galaxia, ahora: Galaxia): Map<string, PiezasIdas> {
  const siguen = new Set((ahora.sintesis ?? []).map((s) => s.id))
  const idas = new Map<string, PiezasIdas>()
  for (const m of antes.sintesis ?? []) {
    if (!m.uniones || !siguen.has(m.id)) continue
    const uniones = m.uniones.filter((u) => !siguen.has(u))
    const espera = (m.espera ?? []).filter((u) => !siguen.has(u))
    if (uniones.length + espera.length > 0) idas.set(m.id, { uniones, espera, plegada: m.plegada })
  }
  return idas
}

/**
 * El hueco de los nexos borrados a mano (23/12): ya se han despedido, y su sitio se queda vacío desde ya. Los que
 * quita la red sola dejan el suyo al reventar. `antes` es la red colocada, con los huecos que ya hubiera.
 */
export function huecosDeBorrados(antes: Galaxia, ahora: Galaxia, aMano: ReadonlySet<string>): Map<string, Sintesis> {
  const siguen = new Set((ahora.sintesis ?? []).map((s) => s.id))
  const huecos = new Map<string, Sintesis>()
  for (const s of antes.sintesis ?? []) {
    if (siguen.has(s.id) || !aMano.has(s.id)) continue
    // Uno que ya iba dentro de su supernexo no tiene sitio propio, pero sigue contando para el de él.
    const casa = casaDeNexo(antes, s.id) ?? nexosPlegados(antes).find((n) => n.id === s.id)?.casa
    if (casa) huecos.set(s.id, { ...s, vacio: casa })
  }
  return huecos
}

/**
 * Lo que acaba de absorber un nexo, o un supernexo con su nexo (22/12, él: al absorber, que lo de alrededor no
 * pierda su sitio, como al borrar): de cada nodo, si estaba hecho antes; y cada supernexo, como estaba.
 */
export interface Absorbidos {
  ideas: Map<string, boolean>
  mayores: Sintesis[]
}

/** Los nodos que estaban en la red y ahora van dentro de un nexo (plegados, o con su nexo en su supernexo). */
export function recienAbsorbidos(antes: Galaxia, ahora: Galaxia): Absorbidos {
  const ya = new Set(nexosPlegados(antes).flatMap((n) => n.notas))
  const deAntes = new Map(antes.ideas.map((i) => [i.id, i]))
  const nexosAntes = new Map((antes.sintesis ?? []).map((s) => [s.id, s]))
  const ideas = new Map<string, boolean>()
  const mayores = new Map<string, Sintesis>()
  for (const n of nexosPlegados(ahora)) {
    const nuevas = n.notas.filter((id) => !ya.has(id) && (deAntes.get(id)?.temas.length ?? 0) > 0)
    if (nuevas.length === 0) continue
    for (const id of nuevas) ideas.set(id, !!deAntes.get(id)!.hecha)
    for (const m of (ahora.sintesis ?? []).filter((x) => x.uniones?.includes(n.id))) {
      const viejo = nexosAntes.get(m.id)
      if (viejo) mayores.set(m.id, viejo)
    }
  }
  return { ideas, mayores: [...mayores.values()] }
}

/**
 * La red para colocarla con lo recién absorbido aún en su sitio (22/12): sus nodos, como estaban (fuera de
 * su nexo) y cada supernexo con las piezas de antes. Solo para colocar: se pinta lo de verdad.
 */
export function conAbsorbidosEnSuSitio(g: Galaxia, ideas: ReadonlyMap<string, boolean>, mayores: ReadonlyMap<string, Sintesis>): Galaxia {
  if (ideas.size === 0) return g
  const dentro = new Set(nexosPlegados(g).flatMap((n) => n.notas))
  if (![...ideas.keys()].some((id) => dentro.has(id)) && !g.molde) return g
  const sintesis = (g.sintesis ?? []).map((s) => {
    const viejo = mayores.get(s.id)
    if (!viejo || !s.uniones) return s
    // Solo las piezas que siguen (con categorías ocultas, las que se ven).
    const piezas = new Set([...s.uniones, ...(s.espera ?? [])])
    return { ...s, plegada: viejo.plegada, uniones: (viejo.uniones ?? []).filter((u) => piezas.has(u)), espera: viejo.espera?.filter((u) => piezas.has(u)) }
  })
  return {
    ...g,
    ideas: g.ideas.map((i) => (dentro.has(i.id) && ideas.has(i.id) ? { ...i, hecha: ideas.get(i.id) } : i)),
    sintesis,
    ...(g.molde ? { molde: conAbsorbidosEnSuSitio(g.molde, ideas, mayores) } : {})
  }
}

/** Un nodo borrado cuyo sitio se queda vacío: él y sus hilos, tal y como estaban. */
export interface NodoQueSeFue {
  idea: Idea
  hilos: Hilo[]
}

/** Los nodos que estaban y ya no están, con sus hilos de entonces. */
export function nodosQueSeFueron(antes: Galaxia, ahora: Galaxia): NodoQueSeFue[] {
  const siguen = new Set(ahora.ideas.map((i) => i.id))
  return antes.ideas
    .filter((i) => !siguen.has(i.id) && i.temas.length > 0)
    .map((idea) => ({ idea, hilos: (antes.hilos ?? []).filter((h) => h.a === idea.id || h.b === idea.id) }))
}

/** Un nexo que la red ha quitado sola, mientras se despide: él y sus líneas doradas tal y como estaban. */
export interface NexoQueSeVa {
  s: Sintesis
  enlaces: EnlaceUnion[]
}

/**
 * Los nexos que estaban y ya no están (22/12, él: «cuando desaparece un nexo por falta de nodos, debe
 * desaparecer con la animación de desconexión y reventón»), salvo los que se despidieron a mano.
 */
export function nexosQueSeFueron(antes: Galaxia, ahora: Galaxia, aMano: ReadonlySet<string>): NexoQueSeVa[] {
  const siguen = new Set((ahora.sintesis ?? []).map((s) => s.id))
  return (antes.sintesis ?? [])
    .filter((s) => !siguen.has(s.id) && !aMano.has(s.id))
    .map((s) => ({ s, enlaces: (antes.enlaces ?? []).filter((e) => e.a === s.id || e.b === s.id) }))
}

/**
 * La red con los nexos que se están despidiendo aún en ella, para que se deshagan donde estaban: con los
 * nodos que les quedan y sus líneas doradas a lo que sigue. Sin ninguno, la red tal cual.
 */
export function conLosQueSeVan(g: Galaxia, seVan: ReadonlyMap<string, NexoQueSeVa>): Galaxia {
  if (seVan.size === 0) return g
  const nodos = new Set(g.ideas.map((i) => i.id))
  const suyas = [...seVan.values()].filter(({ s }) => !(g.sintesis ?? []).some((x) => x.id === s.id))
  if (suyas.length === 0) return g
  const nexos = new Set([...(g.sintesis ?? []).map((s) => s.id), ...suyas.map(({ s }) => s.id)])
  const fantasmas = suyas.map(({ s }) => ({
    ...s,
    de: s.de.filter((id) => nodos.has(id)),
    ...(s.uniones ? { uniones: s.uniones.filter((id) => nexos.has(id)) } : {})
  }))
  const ya = new Set((g.enlaces ?? []).map((e) => `${e.a}|${e.b}`))
  const enlaces = suyas.flatMap(({ enlaces }) => enlaces).filter((e) => nexos.has(e.a) && nexos.has(e.b) && !ya.has(`${e.a}|${e.b}`) && (ya.add(`${e.a}|${e.b}`), true))
  return { ...g, sintesis: [...(g.sintesis ?? []), ...fantasmas], enlaces: [...(g.enlaces ?? []), ...enlaces] }
}
