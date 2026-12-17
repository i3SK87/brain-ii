import type { Galaxia, Idea } from './tipos'

/** Cuánto puede pasar entre dos nodos para que cuenten como añadidos a la vez. */
export const HUECO_TANDA = 3 * 60_000

/** De dónde vino un nodo, para el historial. */
export type DeDonde = 'mano' | 'voz' | 'telegram' | 'claude'

export function deDonde(i: Idea): DeDonde {
  if (i.origen === 'telegram' || i.origen === 'claude') return i.origen
  return i.audio ? 'voz' : 'mano'
}

/** Nodos añadidos juntos: del mismo sitio y con poco tiempo entre uno y el siguiente. */
export interface Tanda {
  /** La fecha del más nuevo (ISO). */
  fecha: string
  origen: DeDonde
  ideas: Idea[]
}

/**
 * El historial (17/12): los nodos que hay, del más nuevo al más antiguo, en tandas. Una tanda se
 * corta cuando entre dos nodos seguidos pasan más de `HUECO_TANDA` o cambia de dónde vienen.
 */
export function tandas(ideas: Idea[]): Tanda[] {
  const orden = [...ideas].sort((a, b) => Date.parse(b.fecha) - Date.parse(a.fecha) || b.id.localeCompare(a.id))
  const salida: Tanda[] = []
  for (const i of orden) {
    const ultima = salida.at(-1)
    const anterior = ultima?.ideas.at(-1)
    if (ultima && anterior && ultima.origen === deDonde(i) && Date.parse(anterior.fecha) - Date.parse(i.fecha) <= HUECO_TANDA) ultima.ideas.push(i)
    else salida.push({ fecha: i.fecha, origen: deDonde(i), ideas: [i] })
  }
  return salida
}

/** Algo que pasó en la red (17/12): un nexo que nace, un desarrollo que empieza o que se concluye, un hito conseguido. */
export interface Suceso {
  fecha: string
  tipo: 'nexo' | 'desarrollo' | 'concluido' | 'hito'
  /** El nexo del que se trata. */
  id: string
  /** El del nexo; en un hito, el del hito. */
  titulo: string
  /** En un hito: el título de su nexo. */
  nexo?: string
}

/** Los sucesos, sacados de las fechas que ya guarda cada nexo: del más nuevo al más antiguo. */
export function sucesos(g: Galaxia): Suceso[] {
  const lista: Suceso[] = []
  for (const s of g.sintesis ?? []) {
    lista.push({ fecha: s.fecha, tipo: 'nexo', id: s.id, titulo: s.titulo })
    if (s.proyecto) lista.push({ fecha: s.proyecto.desde, tipo: 'desarrollo', id: s.id, titulo: s.titulo })
    if (s.proyecto?.terminado) lista.push({ fecha: s.proyecto.terminado, tipo: 'concluido', id: s.id, titulo: s.titulo })
    for (const h of s.proyecto?.hitos ?? []) if (h.estado === 'hecho' && h.fecha) lista.push({ fecha: h.fecha, tipo: 'hito', id: s.id, titulo: h.texto, nexo: s.titulo })
  }
  return lista.filter((x) => !Number.isNaN(Date.parse(x.fecha))).sort((a, b) => Date.parse(b.fecha) - Date.parse(a.fecha))
}
