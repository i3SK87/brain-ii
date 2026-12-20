/**
 * Lo que se enseña de las notas: la galaxia sin las hechas (si se ocultan) y
 * el texto de una nota partido en trozos de texto y enlaces.
 */
import type { Galaxia } from './tipos'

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
/** Lo más largo que se guarda de un enlace: uno más largo se tira. */
export const MAX_ENLACE = 600

/** Un enlace web que se puede guardar en un nodo o una propuesta, o «» si no lo es (20/12). */
export function limpiarEnlace(v: unknown): string {
  const url = typeof v === 'string' ? v.trim() : ''
  if (!url || url.length > MAX_ENLACE || /\s/.test(url) || !esEnlaceWeb(url)) return ''
  return url
}

/** El dominio de un enlace, sin «www.», para la pastilla: «keychron.com». */
export function dominioDe(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./i, '')
  } catch {
    return url
  }
}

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
