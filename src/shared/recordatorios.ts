/**
 * Los recordatorios: una nota (escrita o de voz) que empieza por
 * «Recordatorio» va a la categoría Recordatorios y, si dice cuándo, pregunta
 * cuándo avisar: un día antes, a la hora o una hora antes.
 */

export const TEMA_RECORDATORIOS = 'Recordatorios'

/** Cuándo avisa un recordatorio: un día antes, una hora antes, los dos o ninguno. */
export type Antes = 'dia' | 'hora' | 'ambos' | 'ninguno'

const DIA = 86_400_000
const HORA = 3_600_000

/** Las opciones de la pregunta, en orden. */
export const ANTES: Array<{ clave: Exclude<Antes, 'ninguno'>; texto: string; ms: number[] }> = [
  { clave: 'dia', texto: '1 día antes', ms: [DIA] },
  { clave: 'hora', texto: '1 hora antes', ms: [HORA] },
  { clave: 'ambos', texto: 'Los dos', ms: [DIA, HORA] }
]

/** Si no se elige nada (se cierra la pregunta o no se toca): sin aviso. */
export const ANTES_POR_DEFECTO: Antes = 'ninguno'

export function esAntes(v: unknown): v is Antes {
  return v === 'dia' || v === 'hora' || v === 'ambos' || v === 'ninguno'
}

/**
 * Si el texto empieza por «Recordatorio» (con lo que le siga: punto, coma,
 * dos puntos…), lo que queda detrás; si no, null.
 */
export function leerRecordatorio(texto: string): string | null {
  const m = /^\s*recordatorio\b[\s.,;:!¡¿?—–-]*/i.exec(texto)
  if (!m) return null
  const resto = texto.slice(m[0].length).trim()
  return resto.charAt(0).toLocaleUpperCase('es-ES') + resto.slice(1)
}

/** Los avisos de lo elegido, del primero al último (solo los que aún no han pasado). */
export function avisosPara(evento: Date | string, antes: Antes, ahora = new Date()): Date[] {
  const e = typeof evento === 'string' ? Date.parse(evento) : evento.getTime()
  const ms = ANTES.find((a) => a.clave === antes)?.ms ?? []
  return ms.map((m) => new Date(e - m)).filter((d) => d.getTime() > ahora.getTime())
}

/** Las opciones que aún pueden avisar: «Los dos» solo si caben los dos. */
export function opcionesAviso(evento: Date | string, ahora = new Date()): Array<{ clave: Antes; texto: string }> {
  return ANTES.filter((a) => avisosPara(evento, a.clave, ahora).length === a.ms.length).map(({ clave, texto }) => ({ clave, texto }))
}

/** «1 día antes», «1 hora antes» o nada, comparando un aviso con su evento. */
export function textoAntes(evento: string, aviso: string): string {
  const ms = Date.parse(evento) - Date.parse(aviso)
  return ms === DIA ? '1 día antes' : ms === HORA ? '1 hora antes' : ''
}
