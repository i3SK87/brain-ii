/**
 * Los recordatorios: una nota (escrita o de voz) que empieza por
 * «Recordatorio» va a la categoría Recordatorios y, si dice cuándo, pregunta
 * cuándo avisar: un día antes, a la hora o una hora antes.
 */

export const TEMA_RECORDATORIOS = 'Recordatorios'

/**
 * Si el texto dice una hora («a las 7», «19:00», «a las 5h»). Sin Claude, una nota de voz que dice cuándo
 * y a qué hora se toma por una cita (17/12, él: «dando un día y una hora, se sobreentiende»).
 */
export const DICE_HORA = /\ba\s+las?\s+\d{1,2}\b|\b\d{1,2}[:.]\d{2}\b|\b\d{1,2}\s*h\b/i

/** La regla de qué es una cita, la misma al resumir una nota de voz y al clasificar (17/12). */
export const REGLA_CITA =
  '«cita»: true si es algo que va a pasar en un día o un momento concreto y conviene recordar (el dentista, un partido, una reunión, un cumpleaños, un vuelo), aunque no diga «recordatorio». false si es una idea, una tarea sin momento o un plan general (como «las compras, el sábado»).'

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

/** Si no se elige nada (17/12, él: «por defecto, que me avise siempre una hora antes»). La × de la pregunta sí lo quita. */
export const ANTES_POR_DEFECTO: Antes = 'hora'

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

/**
 * Cuándo es lo que dice una nota: la cita de un recordatorio o, en una nota
 * normal que dice cuándo, su aviso. Es lo que se pone al día al leerla y lo
 * que sube a Google Calendar.
 */
export function cuandoEs(idea: { evento?: string; aviso?: string }): string | undefined {
  return idea.evento ?? idea.aviso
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

/** Qué se eligió en un recordatorio, mirando sus avisos frente a la cita: 'ninguno' si no avisa (o avisa a otra hora). */
export function antesElegido(r: { evento?: string; aviso?: string; avisoLuego?: string }): Antes {
  if (!r.evento || !r.aviso) return 'ninguno'
  const antes = [r.aviso, r.avisoLuego]
    .filter((a): a is string => !!a)
    .map((a) => Date.parse(r.evento!) - Date.parse(a))
    .sort((a, b) => b - a)
  return ANTES.find((o) => o.ms.length === antes.length && o.ms.every((ms, i) => ms === antes[i]))?.clave ?? 'ninguno'
}

/** «1 día antes», «1 hora antes» o nada, comparando un aviso con su evento. */
export function textoAntes(evento: string, aviso: string): string {
  const ms = Date.parse(evento) - Date.parse(aviso)
  return ms === DIA ? '1 día antes' : ms === HORA ? '1 hora antes' : ''
}

const DIAS_SEMANA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const NUMEROS = 'un|una|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|\\d+'
const L = '(?<![\\p{L}\\d])'
const R = '(?![\\p{L}\\d])'

function inicioDelDia(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
}

/** El día del evento dicho desde hoy: «hoy», «mañana», «el viernes», «el 22 de diciembre»… */
export function diaDicho(evento: Date, ahora: Date): string {
  const dias = Math.round((inicioDelDia(evento) - inicioDelDia(ahora)) / 86_400_000)
  if (dias === 0) return 'hoy'
  if (dias === 1) return 'mañana'
  if (dias === 2) return 'pasado mañana'
  if (dias === -1) return 'ayer'
  if (dias > 2 && dias < 7) return `el ${DIAS_SEMANA[evento.getDay()]}`
  const mes = evento.toLocaleDateString('es-ES', { month: 'long' })
  const año = evento.getFullYear() === ahora.getFullYear() ? '' : ` de ${evento.getFullYear()}`
  return `el ${evento.getDate()} de ${mes}${año}`
}

/** Lo que pone en lugar de lo encontrado, con la mayúscula del principio si la llevaba. */
function comoEstaba(encontrado: string, nuevo: string): string {
  const primera = encontrado.charAt(0)
  return primera !== primera.toLocaleLowerCase('es-ES') ? nuevo.charAt(0).toLocaleUpperCase('es-ES') + nuevo.slice(1) : nuevo
}

/**
 * El texto de un recordatorio con el día dicho desde hoy: «Dentista mañana a
 * las 19:30», apuntado ayer, hoy se lee «Dentista hoy a las 19:30». Solo se
 * cambian las palabras que cuentan desde el día en que se apuntó (hoy,
 * mañana, pasado mañana, el viernes, dentro de 3 días, esta tarde, dentro de
 * 2 horas…); una fecha escrita entera se queda como está. El archivo guarda lo
 * que se escribió: esto es solo para leerlo.
 */
export function textoAlDia(texto: string, evento: Date, ahora = new Date()): string {
  if (Number.isNaN(evento.getTime())) return texto
  const dia = diaDicho(evento, ahora)
  const hora = `${evento.getHours()}:${String(evento.getMinutes()).padStart(2, '0')}`
  // «Dentro de 2 horas», «en media hora»: pasa a la hora del evento.
  const enHoras = new RegExp(`${L}(?:dentro\\s+de|en)\\s+(?:${NUMEROS}|media)\\s+(?:minutos?|horas?)${R}`, 'iu')
  if (enHoras.test(texto)) return texto.replace(enHoras, (m) => comoEstaba(m, `${dia === 'hoy' ? '' : `${dia} `}a las ${hora}`))
  // «Esta tarde», «esta noche»: si ya no es hoy, el día y la parte.
  const estaParte = new RegExp(`${L}esta\\s+(tarde|noche)${R}`, 'iu')
  const parte = estaParte.exec(texto)
  if (parte) return dia === 'hoy' ? texto : texto.replace(estaParte, (m) => comoEstaba(m, `${dia} por la ${parte[1].toLocaleLowerCase('es-ES')}`))
  const patrones = [
    new RegExp(`${L}pasado\\s+ma[ñn]ana${R}`, 'iu'),
    new RegExp(`${L}(?<!(?:la|esta)\\s+)ma[ñn]ana${R}`, 'iu'),
    new RegExp(`${L}hoy${R}`, 'iu'),
    new RegExp(`${L}(?:(?:el|este|para\\s+el)\\s+(?:pr[oó]ximo\\s+)?|pr[oó]ximo\\s+)(?:lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo)(?:\\s+que\\s+viene)?${R}`, 'iu'),
    new RegExp(`${L}(?:dentro\\s+de|en)\\s+(?:${NUMEROS})\\s+(?:d[ií]as?|semanas?)${R}`, 'iu')
  ]
  for (const p of patrones) if (p.test(texto)) return texto.replace(p, (m) => comoEstaba(m, dia))
  return texto
}
