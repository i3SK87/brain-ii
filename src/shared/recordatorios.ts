/**
 * Los recordatorios: una nota (escrita o de voz) que empieza por
 * «Recordatorio» va a la categoría Recordatorios y, si dice cuándo, pregunta
 * cuándo avisar: un día antes, a la hora o una hora antes.
 */

export const TEMA_RECORDATORIOS = 'Recordatorios'

export type Antes = 'dia' | 'hora' | 'en-punto'

export const ANTES: Array<{ clave: Antes; texto: string; ms: number }> = [
  { clave: 'dia', texto: '1 día antes', ms: 86_400_000 },
  { clave: 'en-punto', texto: 'A la hora', ms: 0 },
  { clave: 'hora', texto: '1 hora antes', ms: 3_600_000 }
]

/** Si no se elige nada: a la hora. */
export const ANTES_POR_DEFECTO: Antes = 'en-punto'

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

/** Cuándo avisa, según cuándo es y lo elegido. */
export function avisoPara(evento: Date | string, antes: Antes): Date {
  const e = typeof evento === 'string' ? new Date(evento) : evento
  return new Date(e.getTime() - (ANTES.find((a) => a.clave === antes)?.ms ?? 0))
}

/** Las opciones que aún pueden avisar (una hora antes de algo que es dentro de media hora, no). */
export function opcionesAviso(evento: Date | string, ahora = new Date()): Array<{ clave: Antes; texto: string }> {
  return ANTES.filter((a) => avisoPara(evento, a.clave).getTime() > ahora.getTime()).map(({ clave, texto }) => ({ clave, texto }))
}

/** «1 día antes», «1 hora antes» o nada (a la hora), comparando el aviso con el evento. */
export function textoAntes(evento: string, aviso: string): string {
  const ms = Date.parse(evento) - Date.parse(aviso)
  return ANTES.find((a) => a.ms === ms && a.ms > 0)?.texto ?? ''
}
