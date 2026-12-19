/**
 * Dónde va el aviso de abajo para no tapar los paneles de un nodo (19/12, nodo «Avisos que tapan menús», él: «los
 * avisos de Claude no deben tapar los menús de notas, Claude propone ni a dónde va unido»). Con la ventana a
 * media pantalla, el aviso centrado caía encima de «Unido a».
 *
 * Por orden: si en su sitio no tapa, se queda; si cabe entero en el hueco libre a la izquierda de los paneles,
 * va ahí centrado; si no, justo encima de ellos; si tampoco hay sitio arriba, en ese hueco, más estrecho.
 * Solo si no hay hueco ni arriba ni a la izquierda se queda donde estaba.
 */
export interface CajaAviso {
  izq: number
  arriba: number
  der: number
  abajo: number
}

export type SitioAviso =
  /** En su sitio de siempre. */
  | { donde: 'igual' }
  /** En el hueco de la izquierda: su centro y, si va más estrecho de lo que mide, su ancho máximo. */
  | { donde: 'hueco'; centro: number; ancho?: number }
  /** Encima de los paneles, centrado sobre ellos: su centro y cuánto se separa del borde de abajo de la ventana. */
  | { donde: 'encima'; centro: number; abajo: number }

/** El aire entre el aviso y lo que tiene al lado. */
export const AIRE_AVISO = 12
/** Lo más estrecho que puede quedar un aviso sin dejar de leerse. */
export const AVISO_MINIMO = 220

export function sitioDelAviso(o: {
  /** El aviso, en su sitio de siempre. */
  aviso: CajaAviso
  /** Los paneles del nodo que hay abiertos. */
  paneles: CajaAviso[]
  /** Hasta dónde llega lo que hay abajo a la izquierda (el atajo); sin nada, 0. */
  desde: number
  /** El ancho y el alto de la ventana, y lo que ocupa la barra de arriba. */
  ancho: number
  alto: number
  barra: number
}): SitioAviso {
  const ancho = o.aviso.der - o.aviso.izq
  if (o.paneles.length === 0 || ancho <= 0) return { donde: 'igual' }
  const izq = Math.min(...o.paneles.map((p) => p.izq))
  const arriba = Math.min(...o.paneles.map((p) => p.arriba))
  if (o.aviso.der + AIRE_AVISO <= izq) return { donde: 'igual' }
  const a = o.desde + AIRE_AVISO
  const b = izq - AIRE_AVISO
  const centro = Math.round((a + b) / 2)
  if (b - a >= ancho) return { donde: 'hueco', centro }
  const altoAviso = o.aviso.abajo - o.aviso.arriba
  if (arriba - AIRE_AVISO - altoAviso >= o.barra + AIRE_AVISO) {
    // Sobre los paneles, sin salirse de la ventana.
    const medio = (izq + Math.max(...o.paneles.map((p) => p.der))) / 2
    const tope = ancho / 2 + AIRE_AVISO
    return { donde: 'encima', centro: Math.round(Math.max(tope, Math.min(o.ancho - tope, medio))), abajo: Math.round(o.alto - arriba + AIRE_AVISO) }
  }
  if (b - a >= AVISO_MINIMO) return { donde: 'hueco', centro, ancho: Math.floor(b - a) }
  return { donde: 'igual' }
}
