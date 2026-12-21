/**
 * Los recordatorios: una nota (escrita o de voz) que empieza por
 * «Recordatorio» va a la categoría Recordatorios y, si dice cuándo, avisa sola
 * una hora antes (o a las 9:00 si no dice la hora).
 *
 * En inglés (21/12/2026): «Reminder…» y la categoría «Reminders». Las dos
 * palabras y los dos nombres valen siempre, en cualquier idioma de la app:
 * se guardan en los datos y se puede cambiar de idioma con ellos ya creados.
 */
import { idioma } from './i18n'
import { DIAS_EN, MESES_EN, textoHora } from './avisos'

/** El nombre de la categoría en español, y en inglés. */
export const TEMA_RECORDATORIOS = 'Recordatorios'
export const TEMA_REMINDERS = 'Reminders'

/** El nombre con que se crea la categoría: el del idioma de la app. */
export function temaRecordatorios(): string {
  return idioma() === 'en' ? TEMA_REMINDERS : TEMA_RECORDATORIOS
}

/** Si una categoría es la de los recordatorios, se llame en español o en inglés. */
export function esTemaRecordatorios(nombre: string): boolean {
  const n = nombre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase()
  return n === 'recordatorios' || n === 'reminders'
}

/**
 * A qué categoría van los recordatorios: la que ya haya, con cualquiera de sus dos nombres; si no hay
 * ninguna, la del idioma de la app.
 */
export function nombreTemaRecordatorios(nombres: readonly string[]): string {
  return nombres.find(esTemaRecordatorios) ?? temaRecordatorios()
}

/**
 * Si el texto dice una hora («a las 7», «19:00», «a las 5h»; en inglés, «at 7», «7pm», «7:30 a.m.»). Sin
 * Claude, una nota de voz que dice cuándo y a qué hora se toma por una cita (17/12, él: «dando un día y una
 * hora, se sobreentiende»).
 */
export const DICE_HORA = /\b(?:a\s+las?|at)\s+\d{1,2}\b|\b\d{1,2}[:.]\d{2}\b|\b\d{1,2}\s*(?:h|[ap]\.?\s?m)\b/i

/** La regla de qué es una cita, la misma al resumir una nota de voz y al clasificar (17/12). */
export const REGLA_CITA =
  '«cita»: true si es algo que va a pasar en un día o un momento concreto y conviene recordar (el dentista, un partido, una reunión, un cumpleaños, un vuelo), aunque no diga «recordatorio». false si es una idea, una tarea sin momento o un plan general (como «las compras, el sábado»).'

const HORA = 3_600_000

/**
 * Cuándo avisa un recordatorio (18/12, él: «todos se ajustan a una hora antes, sin darme opciones»): una hora
 * antes de la cita; si el texto no dice la hora, a las 9:00 del día (`evento` ya es ese día a las 9:00). Si
 * ese momento ya ha pasado, no avisa.
 */
export function avisoDeCita(evento: Date | string, conHora: boolean, ahora = new Date()): Date | null {
  const e = typeof evento === 'string' ? Date.parse(evento) : evento.getTime()
  const aviso = new Date(conHora ? e - HORA : e)
  return aviso.getTime() > ahora.getTime() ? aviso : null
}

/**
 * Si el texto empieza por «Recordatorio» o «Reminder» (con lo que le siga:
 * punto, coma, dos puntos…), lo que queda detrás; si no, null. Las dos, en
 * cualquier idioma de la app.
 */
export function leerRecordatorio(texto: string): string | null {
  const m = /^\s*(?:recordatorio|reminder)\b[\s.,;:!¡¿?—–-]*/i.exec(texto)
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

const DIAS_SEMANA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const NUMEROS = 'un|una|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|\\d+'
const L = '(?<![\\p{L}\\d])'
const R = '(?![\\p{L}\\d])'

function inicioDelDia(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
}

/** El día del evento dicho desde hoy: «hoy», «mañana», «el viernes», «el 22 de diciembre»… («today», «on Friday»…). */
export function diaDicho(evento: Date, ahora: Date): string {
  const dias = Math.round((inicioDelDia(evento) - inicioDelDia(ahora)) / 86_400_000)
  if (idioma() === 'en') {
    if (dias === 0) return 'today'
    if (dias === 1) return 'tomorrow'
    if (dias === 2) return 'the day after tomorrow'
    if (dias === -1) return 'yesterday'
    if (dias > 2 && dias < 7) return `on ${DIAS_EN[evento.getDay()]}`
    const año = evento.getFullYear() === ahora.getFullYear() ? '' : `, ${evento.getFullYear()}`
    return `on ${MESES_EN[evento.getMonth()]} ${evento.getDate()}${año}`
  }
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
  if (idioma() === 'en') return textoAlDiaEn(texto, evento, ahora)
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
    new RegExp(`${L}(?:(?:el|este|para\\s+el)\\s+(?:pr[oó]ximo\\s+)?|pr[oó]ximo\\s+)(?:lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo)(?:\\s+que\\s+viene)?${R}(?!,?\\s+(?:d[ií]a\\s+)?\\d{1,2}(?![:.,]?\\d|\\s*h${R}))`, 'iu'),
    new RegExp(`${L}(?:dentro\\s+de|en)\\s+(?:${NUMEROS})\\s+(?:d[ií]as?|semanas?)${R}`, 'iu')
  ]
  for (const p of patrones) if (p.test(texto)) return texto.replace(p, (m) => comoEstaba(m, dia))
  return texto
}

const NUMEROS_EN = 'a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\\d+'
const DIAS_SEMANA_EN = 'monday|tuesday|wednesday|thursday|friday|saturday|sunday'
const MESES_EN_TEXTO = 'january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept|sep|oct|nov|dec'

/** `textoAlDia` en inglés: «Dentist tomorrow at 7:30 PM», apuntado ayer, hoy se lee «Dentist today at 7:30 PM». */
function textoAlDiaEn(texto: string, evento: Date, ahora: Date): string {
  const dia = diaDicho(evento, ahora)
  // «In 2 hours», «in half an hour»: pasa a la hora del evento.
  const enHoras = new RegExp(`${L}in\\s+(?:${NUMEROS_EN}|half\\s+an?|a\\s+half)\\s+(?:minutes?|hours?)${R}`, 'iu')
  if (enHoras.test(texto)) return texto.replace(enHoras, (m) => comoEstaba(m, `${dia === 'today' ? '' : `${dia} `}at ${textoHora(evento)}`))
  // «This afternoon», «tonight»: si ya no es hoy, el día y la parte («tomorrow night», «on Friday evening»).
  const estaParte = new RegExp(`${L}(?:this\\s+(afternoon|evening)|tonight)${R}`, 'iu')
  const parte = estaParte.exec(texto)
  if (parte) {
    if (dia === 'today') return texto
    const cual = parte[1]?.toLowerCase() ?? 'night'
    // Con una fecha entera, «on December 22 in the evening»; con un día, «tomorrow evening».
    const junto =
      dia === 'yesterday' && cual === 'night' ? 'last night' : /\d/.test(dia) ? (cual === 'night' ? `${dia} at night` : `${dia} in the ${cual}`) : `${dia} ${cual}`
    return texto.replace(estaParte, (m) => comoEstaba(m, junto))
  }
  const patrones = [
    new RegExp(`${L}(?:the\\s+)?day\\s+after\\s+tomorrow${R}`, 'iu'),
    new RegExp(`${L}tomorrow${R}`, 'iu'),
    new RegExp(`${L}today${R}`, 'iu'),
    // «On Friday», «this Friday», «next Friday»; no si va seguido de su fecha («Friday the 8th», «Friday, January 8»).
    new RegExp(
      `${L}(?:(?:on|this|for)\\s+(?:next\\s+|this\\s+coming\\s+)?|next\\s+|this\\s+coming\\s+)(?:${DIAS_SEMANA_EN})${R}(?!,?\\s+(?:the\\s+)?\\d{1,2}(?:st|nd|rd|th)?(?![:.]?\\d|\\s*(?:[ap]\\.?m)${R})|,?\\s+(?:${MESES_EN_TEXTO})${R})`,
      'iu'
    ),
    new RegExp(`${L}in\\s+(?:${NUMEROS_EN})\\s+(?:days?|weeks?)${R}`, 'iu')
  ]
  for (const p of patrones) if (p.test(texto)) return texto.replace(p, (m) => comoEstaba(m, dia))
  return texto
}
