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

export function sinHechas(g: Galaxia): Galaxia {
  // Las de un nexo se quedan, plegado o no (18/12, él: «orbitando solo… y al soltarlos no veo ningún nodo»):
  // sin ellas el nexo no sabe de qué categoría es y flota solo. Para despejar un nexo, se pliega.
  const plegadas = new Set((g.sintesis ?? []).filter((s) => !s.uniones).flatMap((s) => s.de))
  const ideas = g.ideas.filter((i) => !i.hecha || plegadas.has(i.id))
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
export function esEnlaceWeb(url: string): boolean {
  try {
    const u = new URL(url)
    return (u.protocol === 'https:' || u.protocol === 'http:') && !!u.hostname
  } catch {
    return false
  }
}
