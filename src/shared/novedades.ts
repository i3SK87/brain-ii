/**
 * Lo que la red hace sola mientras BRAIN II está en la bandeja, contado en un
 * aviso de Windows: solo lo grande, uniones nuevas y uniones que se pueden
 * desarrollar. Las ideas propuestas, los hilos y las uniones rehechas no avisan
 * (15/12: con las ideas salían demasiados avisos).
 */
import { t, tn } from '@shared/i18n'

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

const corto = (texto: string, n = 60): string => {
  const limpio = texto.replace(/\s+/g, ' ').trim()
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
    if (n.tipo === 'app') return { titulo: t('Se puede desarrollar'), cuerpo: t('«{titulo}»', { titulo: corto(n.titulo) }), abrir }
    return { titulo: n.app ? t('Nexo nuevo · se puede desarrollar') : t('Nexo nuevo'), cuerpo: t('«{titulo}»', { titulo: corto(n.titulo) }), abrir }
  }

  const lineas: string[] = []
  if (uniones.length === 1) lineas.push(t('Nexo nuevo: «{titulo}»', { titulo: corto(uniones[0].titulo, 40) }))
  else if (uniones.length > 1) lineas.push(tn(uniones.length, '{n} nexo nuevo', '{n} nexos nuevos'))
  const appsSolas = apps.filter((a) => a.tipo === 'app')
  if (apps.length === 1 && appsSolas.length === 1) lineas.push(t('Se puede desarrollar: «{titulo}»', { titulo: corto(appsSolas[0].titulo, 40) }))
  else if (apps.length === 1) lineas.push(t('Uno se puede desarrollar'))
  else if (apps.length > 1) lineas.push(tn(apps.length, '{n} se puede desarrollar', '{n} se pueden desarrollar'))
  return { titulo: t('La red ha crecido'), cuerpo: lineas.join('\n'), abrir }
}
