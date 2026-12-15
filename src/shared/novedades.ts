/**
 * Lo que la red hace sola mientras BRAIN II está en la bandeja, contado en un
 * aviso de Windows: uniones nuevas, uniones que se pueden desarrollar e ideas
 * que propone Claude. Lo pequeño (hilos, uniones rehechas) no avisa.
 */
export interface Novedad {
  tipo: 'union' | 'app' | 'ideas'
  /** La unión o la nota. */
  id: string
  /** El título de la unión o el texto de la nota. */
  titulo: string
  /** Una unión nueva que ya se sabe que se puede desarrollar. */
  app?: boolean
  /** Cuántas ideas propone. */
  cuantas?: number
}

export interface AvisoRed {
  titulo: string
  cuerpo: string
  /** Qué abrir al pulsarlo: `union:<id>` o el id de la nota. */
  abrir: string
}

const corto = (t: string, n = 60): string => {
  const limpio = t.replace(/\s+/g, ' ').trim()
  return limpio.length > n ? `${limpio.slice(0, n - 1).trimEnd()}…` : limpio
}

/** Un solo aviso con todo lo de una tanda. Sin novedades, nada. */
export function avisoDeNovedades(lista: Novedad[]): AvisoRed | null {
  // Una unión que sale nueva y ya es app cuenta una vez; la nota con dos tandas de ideas, también.
  const vistas = new Set<string>()
  const todas = lista.filter((n) => {
    const clave = `${n.tipo === 'ideas' ? 'i' : 'u'}:${n.id}`
    if (vistas.has(clave)) return false
    vistas.add(clave)
    return true
  })
  if (todas.length === 0) return null
  const uniones = todas.filter((n) => n.tipo === 'union')
  const apps = todas.filter((n) => n.tipo === 'app' || (n.tipo === 'union' && n.app))
  const ideas = todas.filter((n) => n.tipo === 'ideas')
  const primera = uniones[0] ?? apps[0] ?? ideas[0]
  const abrir = primera.tipo === 'ideas' ? primera.id : `union:${primera.id}`

  if (todas.length === 1) {
    const n = todas[0]
    if (n.tipo === 'ideas') {
      const cuantas = n.cuantas ?? 0
      return { titulo: 'Ideas nuevas', cuerpo: `${cuantas === 1 ? 'Una idea' : `${cuantas || 'Unas'} ideas`} para «${corto(n.titulo)}»`, abrir }
    }
    if (n.tipo === 'app') return { titulo: 'Se puede desarrollar', cuerpo: `«${corto(n.titulo)}»`, abrir }
    return { titulo: n.app ? 'Unión nueva · se puede desarrollar' : 'Unión nueva', cuerpo: `«${corto(n.titulo)}»`, abrir }
  }

  const lineas: string[] = []
  if (uniones.length === 1) lineas.push(`Unión nueva: «${corto(uniones[0].titulo, 40)}»`)
  else if (uniones.length > 1) lineas.push(`${uniones.length} uniones nuevas`)
  const appsSolas = apps.filter((a) => a.tipo === 'app')
  const appsTodas = apps.length
  if (appsTodas === 1 && appsSolas.length === 1) lineas.push(`Se puede desarrollar: «${corto(appsSolas[0].titulo, 40)}»`)
  else if (appsTodas === 1) lineas.push('Una se puede desarrollar')
  else if (appsTodas > 1) lineas.push(`${appsTodas} se pueden desarrollar`)
  if (ideas.length === 1) lineas.push(`Ideas para «${corto(ideas[0].titulo, 40)}»`)
  else if (ideas.length > 1) lineas.push(`Ideas para ${ideas.length} notas`)
  return { titulo: 'La red ha crecido', cuerpo: lineas.join('\n'), abrir }
}
