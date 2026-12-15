/**
 * Lo que la red hace sola mientras BRAIN II está en la bandeja, contado en un
 * aviso de Windows: solo lo grande, uniones nuevas y uniones que se pueden
 * desarrollar. Las ideas propuestas, los hilos y las uniones rehechas no avisan
 * (15/12: con las ideas salían demasiados avisos).
 */
export interface Novedad {
  tipo: 'union' | 'app'
  /** La unión. */
  id: string
  titulo: string
  /** Una unión nueva que ya se sabe que se puede desarrollar. */
  app?: boolean
}

export interface AvisoRed {
  titulo: string
  cuerpo: string
  /** Qué abrir al pulsarlo: `union:<id>`. */
  abrir: string
}

const corto = (t: string, n = 60): string => {
  const limpio = t.replace(/\s+/g, ' ').trim()
  return limpio.length > n ? `${limpio.slice(0, n - 1).trimEnd()}…` : limpio
}

/** Un solo aviso con todo lo de una tanda. Sin novedades, nada. */
export function avisoDeNovedades(lista: Novedad[]): AvisoRed | null {
  // Una unión que sale nueva y ya es app cuenta una vez.
  const vistas = new Set<string>()
  const todas = lista.filter((n) => {
    if (vistas.has(n.id)) return false
    vistas.add(n.id)
    return true
  })
  if (todas.length === 0) return null
  const uniones = todas.filter((n) => n.tipo === 'union')
  const apps = todas.filter((n) => n.tipo === 'app' || n.app)
  const abrir = `union:${(uniones[0] ?? apps[0]).id}`

  if (todas.length === 1) {
    const n = todas[0]
    if (n.tipo === 'app') return { titulo: 'Se puede desarrollar', cuerpo: `«${corto(n.titulo)}»`, abrir }
    return { titulo: n.app ? 'Unión nueva · se puede desarrollar' : 'Unión nueva', cuerpo: `«${corto(n.titulo)}»`, abrir }
  }

  const lineas: string[] = []
  if (uniones.length === 1) lineas.push(`Unión nueva: «${corto(uniones[0].titulo, 40)}»`)
  else if (uniones.length > 1) lineas.push(`${uniones.length} uniones nuevas`)
  const appsSolas = apps.filter((a) => a.tipo === 'app')
  if (apps.length === 1 && appsSolas.length === 1) lineas.push(`Se puede desarrollar: «${corto(appsSolas[0].titulo, 40)}»`)
  else if (apps.length === 1) lineas.push('Una se puede desarrollar')
  else if (apps.length > 1) lineas.push(`${apps.length} se pueden desarrollar`)
  return { titulo: 'La red ha crecido', cuerpo: lineas.join('\n'), abrir }
}
