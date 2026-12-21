/**
 * Los avisos de las notas: si el texto dice cuándo («mañana», «el viernes a
 * las 10», «el 20 de diciembre», «dentro de 2 horas»), la nota avisa ese día.
 * Todo se lee aquí, en el propio equipo. Sin hora, avisa a las 9:00; sin día
 * pero con hora, hoy (o mañana, si esa hora ya ha pasado). Lo que ya ha
 * pasado no avisa.
 *
 * En inglés (21/12/2026), lo mismo con sus reglas («tomorrow», «on Friday at
 * 10», «Dec 20th», «12/20», «in 2 hours», «at 7pm»…). Se lee en el idioma de
 * la app, sin mezclar: «may», «march» o «sun» son palabras normales en inglés.
 */
import { idioma } from './i18n'

/** La hora de los avisos que dicen el día pero no la hora. */
export const HORA_POR_DEFECTO = 9

const DIAS = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado']
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const NUMEROS: Record<string, number> = { un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12 }

function plano(texto: string): string {
  return (
    ' ' +
    texto
      .toLocaleLowerCase('es-ES')
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9:/ ]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim() +
    ' '
  )
}

function diaDe(d: Date, mas = 0): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + mas)
}

function numero(n: string): number {
  return NUMEROS[n] ?? Number(n)
}

/** La hora que dice el texto, si dice alguna: [horas, minutos]. */
function leerHoraEs(t: string, porDefecto?: 'manana' | 'tarde' | 'noche'): [number, number] | null {
  if (/ (?:a )?mediodia /.test(t)) return [13, 0]
  const m =
    / a (?:las|la) (\d{1,2}|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce)(?::(\d{2})| y (media|cuarto)| menos (cuarto))?(?: ?h)?(?: (?:de la|por la) (manana|tarde|noche)| (am|pm))? /.exec(t) ??
    / (\d{1,2}):(\d{2})()()(?: ?h)?(?: (?:de la|por la) (manana|tarde|noche)| (am|pm))? /.exec(t)
  if (!m) return null
  let h = numero(m[1])
  let min = m[2] ? Number(m[2]) : m[3] === 'media' ? 30 : m[3] === 'cuarto' ? 15 : 0
  if (m[4]) {
    h -= 1
    min = 45
  }
  const parte = m[5] ?? (m[6] === 'pm' ? 'tarde' : m[6] === 'am' ? 'manana' : undefined) ?? porDefecto
  if ((parte === 'tarde' || parte === 'noche') && h < 12) h += 12
  // «A las 5», sin más: casi siempre de la tarde.
  else if (!parte && !m[2] && h >= 1 && h <= 7) h += 12
  if (h > 23 || min > 59) return null
  return [h, min]
}

/**
 * Si el texto dice a qué hora es (una hora, el mediodía, «esta tarde», «dentro de 2 horas»). Sin hora, lo
 * que se avisa es el día, a las 9:00.
 */
function diceHoraEs(texto: string): boolean {
  const t = plano(texto)
  return (
    leerHoraEs(t) !== null ||
    / (?:por la|esta) (?:tarde|noche|manana) /.test(t) ||
    / (?:dentro de|en) (?:\d+|un|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|media) (?:minutos?|horas?) /.test(t)
  )
}

/** El día `d` de este mes o, si ya ha pasado, del que viene; null si ese mes no lo tiene. */
function deEsteMes(d: number, ahora: Date): Date | null {
  if (d < 1 || d > 31) return null
  let dia = new Date(ahora.getFullYear(), ahora.getMonth(), d)
  if (dia.getDate() !== d) return null
  if (dia < diaDe(ahora)) dia = new Date(ahora.getFullYear(), ahora.getMonth() + 1, d)
  return dia.getDate() === d ? dia : null
}

/** Cuándo avisa una nota, según su texto; null si no dice cuándo (o si ya ha pasado). */
export function buscarAviso(texto: string, ahora = new Date()): Date | null {
  // El nodo de un audio que no se pudo pasar a texto lleva su fecha y su hora en el nombre (19/12: nacía con un
  // aviso para dentro de un año). En los dos idiomas: el nombre se queda como se escribió.
  if (/ nota de voz sin pasar a texto | untranscribed voice note /.test(plano(texto))) return null
  return idioma() === 'en' ? buscarAvisoEn(texto, ahora) : buscarAvisoEs(texto, ahora)
}

/** Si el texto dice a qué hora es; sin hora, lo que se avisa es el día, a las 9:00. */
export function diceHora(texto: string): boolean {
  return idioma() === 'en' ? diceHoraEn(texto) : diceHoraEs(texto)
}

function buscarAvisoEs(texto: string, ahora: Date): Date | null {
  const t = plano(texto)
  // Lo que habla del pasado no es un aviso: «ayer», «anoche», «el lunes pasado», «el pasado sábado».
  if (/ ayer | anoche | (?:la semana|el mes|el ano) pasad[oa] /.test(t) || new RegExp(` (?:${DIAS.join('|')}) pasado | pasado (?:${DIAS.join('|')}) `).test(t)) return null

  // «Dentro de 2 horas», «en media hora», «en 3 días».
  const r = / (?:dentro de|en) (\d+|un|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|media) (minutos?|horas?|dias?|semanas?) /.exec(t)
  if (r) {
    const n = r[1] === 'media' ? 0.5 : numero(r[1])
    const unidad = r[2].replace(/s$/, '')
    if (unidad === 'minuto' || unidad === 'hora') return new Date(ahora.getTime() + n * (unidad === 'hora' ? 3_600_000 : 60_000))
    const dia = diaDe(ahora, Math.round(n * (unidad === 'semana' ? 7 : 1)))
    const hora = leerHoraEs(t) ?? [HORA_POR_DEFECTO, 0]
    dia.setHours(hora[0], hora[1])
    return dia
  }

  let dia: Date | null = null
  let siPasa: 'semana' | 'año' | null = null
  let parte: number | null = null
  let soloHoy = false
  if (/ pasado manana /.test(t)) dia = diaDe(ahora, 2)
  else if (/ manana /.test(t.replace(/ (?:la|esta) manana /g, ' '))) dia = diaDe(ahora, 1)
  // «Esta mañana», «esta tarde» y «hoy» son de hoy, pero solo si no se dice otra fecha (19/12: «esta mañana me
  // han dado cita para el 12 de enero» se quedaba sin aviso). Se miran después de las fechas.
  const estaParte = / esta (manana|tarde|noche) /.exec(t)?.[1]
  const dePor = / por la (manana|tarde|noche) /.exec(t)?.[1]
  const HORA_DE = { manana: 9, tarde: 17, noche: 21 } as const
  if (dePor) parte = HORA_DE[dePor as keyof typeof HORA_DE]

  // Una fecha entera («el 8 de enero», «22/12») manda sobre el día de la semana (19/12): «el viernes 8 de enero»
  // es el 8 de enero, no el viernes que viene.
  if (!dia) {
    const f = new RegExp(` (\\d{1,2}) de (${MESES.join('|')})(?: de (\\d{4}))? `).exec(t)
    const b = / (\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))? /.exec(t)
    // El día de la semana, con su número detrás («el lunes 4») y también sin «el» si dice la hora o el número
    // (19/12, «Recordatorios por voz»: «dentista viernes a las 10» se iba a hoy). Sin «el» ni hora, como «el pan
    // del domingo», no es un aviso. «Los viernes» es costumbre, no un día.
    const cola = `(?! pasado)(?: (\\d{1,2})(?= (?!de |euros?|eur |kg|km|minutos?|horas?|dias?)))?( que viene)? `
    const s = f || b ? null : (new RegExp(`(?<! los) (el|este|esta|para el|el proximo|proximo) (${DIAS.join('|')})${cola}`).exec(t) ?? new RegExp(`(?<! los| pasado) ()(?:del )?(${DIAS.join('|')})${cola}`).exec(t))
    // El número solo es el día del mes si cae en ese día de la semana (19/12: «el lunes 2 barras de pan» se iba
    // al día 2; «viernes 13», al 13).
    const delMes = s?.[3] ? deEsteMes(Number(s[3]), ahora) : null
    const conNumero = !!delMes && delMes.getDay() === DIAS.indexOf(s![2])
    if (s && !s[1] && !conNumero && !s[4] && !leerHoraEs(t) && parte === null) s.length = 0
    const n = / el(?: dia)? (\d{1,2}) (?=a la|por la|$| )/.exec(t)
    if (s?.[2] && conNumero) {
      dia = delMes
    } else if (s?.[2]) {
      const hasta = (DIAS.indexOf(s[2]) - ahora.getDay() + 7) % 7 || (s[4] || s[1]?.includes('proximo') ? 7 : 0)
      dia = diaDe(ahora, hasta)
      siPasa = 'semana'
    } else if (f) {
      const año = f[3] ? Number(f[3]) : ahora.getFullYear()
      dia = new Date(año, MESES.indexOf(f[2]), Number(f[1]))
      if (dia.getDate() !== Number(f[1])) return null
      if (!f[3]) siPasa = 'año'
    } else if (b) {
      const año = b[3] ? (b[3].length === 2 ? 2000 + Number(b[3]) : Number(b[3])) : ahora.getFullYear()
      dia = new Date(año, Number(b[2]) - 1, Number(b[1]))
      if (dia.getDate() !== Number(b[1]) || dia.getMonth() !== Number(b[2]) - 1) return null
      if (!b[3]) siPasa = 'año'
    } else if (n && !/ el(?: dia)? \d{1,2} (?:de |euros?|eur |kg|km|minutos?|horas?|dias?|%)/.test(t)) {
      const d = Number(n[1])
      if (d >= 1 && d <= 31) {
        dia = deEsteMes(d, ahora)
        if (!dia) return null
      }
    }
  }

  // «Hoy» y «esta tarde» solo cuentan si no hay una fecha dicha.
  if (!dia && estaParte) {
    dia = diaDe(ahora)
    parte = HORA_DE[estaParte as keyof typeof HORA_DE]
  } else if (!dia && / hoy /.test(t)) {
    dia = diaDe(ahora)
    soloHoy = true
  }
  // La parte del día dicha fuera de la hora cuenta: «esta noche a las 10» son las 22:00; «mañana por la mañana a las 7», las 7:00.
  const hora = leerHoraEs(t, parte === 9 ? 'manana' : parte === 17 ? 'tarde' : parte === 21 ? 'noche' : undefined) ?? (parte !== null ? ([parte, 0] as [number, number]) : null)
  if (!dia && !hora) return null
  // «Hoy», sin hora, no es un aviso: es contar algo.
  if (soloHoy && !hora) return null
  const cuando = dia ? new Date(dia) : diaDe(ahora)
  cuando.setHours(hora ? hora[0] : HORA_POR_DEFECTO, hora ? hora[1] : 0, 0, 0)
  if (cuando <= ahora) {
    if (!dia) cuando.setDate(cuando.getDate() + 1)
    else if (siPasa === 'semana') cuando.setDate(cuando.getDate() + 7)
    else if (siPasa === 'año') cuando.setFullYear(cuando.getFullYear() + 1)
    else return null
  }
  return cuando
}

/** Corto, para el cuadro de apuntar: «hoy, 18:00», «mañana, 9:00» o «vie 18 dic, 9:00» («Fri, Dec 18, 9:00 AM»). */
export function textoAvisoCorto(cuando: Date | string, ahora = new Date()): string {
  if (idioma() === 'en') return textoAvisoEn(cuando, ahora, true)
  return textoAviso(cuando, ahora).replace(/^el /, '').replace(' a las ', ', ')
}

/** «hoy a las 18:00», «mañana a las 9:00» o «el vie 18 dic a las 9:00» («on Fri, Dec 18 at 9:00 AM»). */
export function textoAviso(cuando: Date | string, ahora = new Date()): string {
  if (idioma() === 'en') return textoAvisoEn(cuando, ahora, false)
  const d = typeof cuando === 'string' ? new Date(cuando) : cuando
  const hora = `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`
  const dias = Math.round((diaDe(d).getTime() - diaDe(ahora).getTime()) / 86_400_000)
  if (dias === 0) return `hoy a las ${hora}`
  if (dias === 1) return `mañana a las ${hora}`
  if (dias === -1) return `ayer a las ${hora}`
  const semana = d.toLocaleDateString('es-ES', { weekday: 'short' }).replace('.', '')
  const mes = d.toLocaleDateString('es-ES', { month: 'short' }).replace('.', '')
  const año = d.getFullYear() === ahora.getFullYear() ? '' : ` ${d.getFullYear()}`
  return `el ${semana} ${d.getDate()} ${mes}${año} a las ${hora}`
}

/** La hora para la persona: «19:30» en español; «7:30 PM» en inglés de Estados Unidos. */
export function textoHora(d: Date): string {
  const min = String(d.getMinutes()).padStart(2, '0')
  if (idioma() !== 'en') return `${d.getHours()}:${min}`
  const h = d.getHours() % 12 || 12
  return `${h}:${min} ${d.getHours() < 12 ? 'AM' : 'PM'}`
}

// ── En inglés (21/12/2026) ──────────────────────────────────────────────────

/** Los nombres para escribir fechas en inglés (a mano: sin depender de cómo los dé cada sistema). */
export const DIAS_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
export const MESES_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

function textoAvisoEn(cuando: Date | string, ahora: Date, corto: boolean): string {
  const d = typeof cuando === 'string' ? new Date(cuando) : cuando
  const hora = textoHora(d)
  const dias = Math.round((diaDe(d).getTime() - diaDe(ahora).getTime()) / 86_400_000)
  const junto = corto ? ', ' : ' at '
  if (dias === 0) return `today${junto}${hora}`
  if (dias === 1) return `tomorrow${junto}${hora}`
  if (dias === -1) return `yesterday${junto}${hora}`
  const año = d.getFullYear() === ahora.getFullYear() ? '' : `, ${d.getFullYear()}`
  const fecha = `${DIAS_EN[d.getDay()].slice(0, 3)}, ${MESES_EN[d.getMonth()].slice(0, 3)} ${d.getDate()}${año}`
  return corto ? `${fecha}, ${hora}` : `on ${fecha} at ${hora}`
}

const DAYS = 'sunday|monday|tuesday|wednesday|thursday|friday|saturday'
const DAY_LIST = DAYS.split('|')
/** Los meses, enteros o abreviados; siempre con un número al lado, que «may» o «march» solos son otra cosa. */
const MONTH = '(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept|sep|oct|nov|dec)'
const NUMBERS_EN: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 }
const HOUR_WORD = '\\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve'
const ORD = '(?:st|nd|rd|th)?'
/** Lo que, detrás de un número, dice que no es una hora ni un día: «at 5 dollars», «March 3 miles». */
const UNITS = '(?:euros?|dollars?|bucks|pounds?|lbs?|kg|km|miles?|percent|minutes?|hours?|days?|weeks?|months?|years?|people|times|of us)'
/** Lo que, detrás de «the 5th may», dice que «may» es un verbo. */
const VERBS = '(?:be|have|not|need|want|go|come|take|get|look|seem|also|still)'
/** Las horas de cada parte del día dicha sin hora. */
const PART_HOUR = { morning: 9, afternoon: 17, evening: 19, night: 21 } as const
type Part = keyof typeof PART_HOUR

function numberEn(n: string): number {
  return NUMBERS_EN[n] ?? Number(n)
}

function monthEn(m: string): number {
  const i = MESES_EN.findIndex((x) => x.toLowerCase() === m)
  if (i >= 0) return i
  return m === 'sept' ? 8 : MESES_EN.findIndex((x) => x.slice(0, 3).toLowerCase() === m)
}

/** Lo que sigue a una hora: «o'clock», «am»/«pm», «in the evening», «at night», «tonight». */
const AFTER_HOUR = '(?: (?<oclock>o clock))?(?: ?(?<ap>am|pm|a m|p m))?(?: (?:in the (?<part>morning|afternoon|evening)|at (?<night>night)|(?<tonight>tonight)))?'
const HOUR_PATTERNS = [
  // «at 7», «at 7:30 pm», «at half past 7», «at seven in the evening».
  new RegExp(` at (?:(?<q>half|a quarter|quarter) (?<dir>past|to) )?(?<h>${HOUR_WORD})(?::(?<mm>\\d{2}))?(?! ${UNITS} )${AFTER_HOUR} `),
  // «half past 7», «quarter to 10».
  new RegExp(` (?<q>half|a quarter|quarter) (?<dir>past|to) (?<h>${HOUR_WORD})${AFTER_HOUR} `),
  // «7pm», «7:30 am».
  new RegExp(` (?<h>\\d{1,2})(?::(?<mm>\\d{2}))? ?(?<ap>am|pm|a m|p m)(?: (?:in the (?<part>morning|afternoon|evening)|at (?<night>night)|(?<tonight>tonight)))? `),
  // «19:30».
  new RegExp(` (?<h>\\d{1,2}):(?<mm>\\d{2})${AFTER_HOUR} `)
]

/** La hora que dice el texto en inglés, si dice alguna: [horas, minutos]. */
function leerHoraEn(t: string, porDefecto?: Part): [number, number] | null {
  if (/ (?:at )?(?:noon|midday) /.test(t)) return [12, 0]
  for (const re of HOUR_PATTERNS) {
    const g = re.exec(t)?.groups
    if (!g) continue
    const ap = g.ap?.replace(' ', '')
    const part: Part | undefined = (g.part as Part | undefined) ?? (g.night || g.tonight ? 'night' : undefined)
    // «At one point», «at two»: una palabra sola no es una hora; con «o'clock», «pm» o la parte del día, sí.
    if (Number.isNaN(Number(g.h)) && !g.q && !ap && !part && !g.oclock) continue
    let h = numberEn(g.h)
    let min = g.mm ? Number(g.mm) : 0
    if (g.q) {
      const cuarto = g.q === 'half' ? 30 : 15
      if (g.dir === 'past') min = cuarto
      else {
        h -= 1
        min = 60 - cuarto
      }
    }
    const parte = part ?? (ap === 'pm' ? 'afternoon' : ap === 'am' ? 'morning' : undefined) ?? porDefecto
    if (ap === 'am' && h === 12) h = 0
    else if (parte && parte !== 'morning' && h < 12) h += 12
    // «At 5», sin más: casi siempre de la tarde (como «a las 5»).
    else if (!parte && !g.mm && h >= 1 && h <= 7) h += 12
    if (h > 23 || min > 59) return null
    return [h, min]
  }
  return null
}

function diceHoraEn(texto: string): boolean {
  const t = plano(texto)
  return (
    leerHoraEn(t) !== null ||
    new RegExp(` (?:(?:this|in the) (?:morning|afternoon|evening)|tonight|at night|(?:tomorrow|today|${DAYS}) (?:morning|afternoon|evening|night)) `).test(t) ||
    / in (?:\d+|half an?|a half|a|an|one|two|three|four|five|six|seven|eight|nine|ten) (?:minutes?|hours?) /.test(t)
  )
}

function buscarAvisoEn(texto: string, ahora: Date): Date | null {
  const t = plano(texto)
  // Lo que habla del pasado no es un aviso: «yesterday», «last night», «last Friday», «two days ago».
  if (new RegExp(` yesterday | last (?:night|week|month|year|${DAYS}) | (?:\\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten|few|couple of) (?:minutes?|hours?|days?|weeks?|months?|years?) ago `).test(t)) return null

  // «In 2 hours», «in half an hour», «in two days», «in a week».
  const r = / in (\d+|half an?|a half|a|an|one|two|three|four|five|six|seven|eight|nine|ten) (minutes?|hours?|days?|weeks?) /.exec(t)
  if (r) {
    const n = r[1].includes('half') ? 0.5 : numberEn(r[1])
    const unidad = r[2].replace(/s$/, '')
    if (unidad === 'minute' || unidad === 'hour') return new Date(ahora.getTime() + n * (unidad === 'hour' ? 3_600_000 : 60_000))
    const dia = diaDe(ahora, Math.round(n * (unidad === 'week' ? 7 : 1)))
    const hora = leerHoraEn(t) ?? [HORA_POR_DEFECTO, 0]
    dia.setHours(hora[0], hora[1])
    return dia
  }

  let dia: Date | null = null
  let siPasa: 'semana' | 'año' | null = null
  let parte: Part | null = null
  let soloHoy = false
  if (/ day after tomorrow /.test(t)) dia = diaDe(ahora, 2)
  else if (/ tomorrow /.test(t)) dia = diaDe(ahora, 1)
  // «This morning», «tonight» y «today» son de hoy, pero solo si no se dice otra fecha: se miran después.
  const esta = / (?:this (morning|afternoon|evening)|(tonight)) /.exec(t)
  const estaParte: Part | undefined = esta ? ((esta[1] as Part | undefined) ?? 'night') : undefined
  // «In the morning», «at night», «tomorrow evening», «Friday afternoon».
  const por = new RegExp(` (?:in the (morning|afternoon|evening)|at (night)|(?:tomorrow|today|${DAYS}) (morning|afternoon|evening|night)) `).exec(t)
  if (por) parte = (por[1] ?? por[2] ?? por[3]) as Part

  // Una fecha entera («December 20», «the 8th of January», «12/20») manda sobre el día de la semana.
  if (!dia) {
    const f1 = new RegExp(` ${MONTH} (?:the )?(\\d{1,2})${ORD}(?! ${UNITS} )(?: (\\d{4}))? `).exec(t)
    const f2 = f1 ? null : new RegExp(` (?:the )?(\\d{1,2})${ORD} (?:of )?${MONTH}(?! ${VERBS} )(?: (\\d{4}))? `).exec(t)
    // [día, mes, año]
    const f = f1 ? [f1[2], f1[1], f1[3]] : f2 ? [f2[1], f2[2], f2[3]] : null
    // Mes/día, como se escribe en Estados Unidos.
    const b = / (\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))? /.exec(t)
    // El día de la semana: con «on», «this», «next»… delante, o sin nada si dice la hora o el número
    // («Dentist Friday at 10»). Sin nada de eso, como «bread for Sunday's lunch», no es un aviso. «Every
    // Friday» es costumbre, no un día.
    const cola = `(?:(?: the)? (\\d{1,2})${ORD}(?= (?!${UNITS} )))?`
    const s =
      f || b
        ? null
        : (new RegExp(`(?<! every| last) (on|this|this coming|next|on next|for|by|until) (${DAYS})${cola} `).exec(t) ??
          new RegExp(`(?<! every| last| on| this| coming| next| for| by| until) ()(${DAYS})${cola} `).exec(t))
    // El número solo es el día del mes si cae en ese día de la semana («Friday the 13th»).
    const delMes = s?.[3] ? deEsteMes(Number(s[3]), ahora) : null
    const conNumero = !!delMes && delMes.getDay() === DAY_LIST.indexOf(s![2])
    if (s && !s[1] && !conNumero && !leerHoraEn(t) && parte === null) s.length = 0
    // «On the 30th», «by the 5th», «the 30th at 7»: el día de este mes (o del que viene). No «Friday the 13th».
    const n = new RegExp(` (?:on|by|for|until|before) the (\\d{1,2})${ORD}(?! ${UNITS} ) `).exec(t) ?? new RegExp(`(?<!${DAYS}) the (\\d{1,2})(?:st|nd|rd|th) (?=at |in the |$)`).exec(t)
    if (s?.[2] && conNumero) {
      dia = delMes
    } else if (s?.[2]) {
      // «Next Friday», como «el próximo viernes»: el que viene, nunca hoy.
      const hasta = (DAY_LIST.indexOf(s[2]) - ahora.getDay() + 7) % 7 || (s[1]?.includes('next') ? 7 : 0)
      dia = diaDe(ahora, hasta)
      siPasa = 'semana'
    } else if (f) {
      const año = f[2] ? Number(f[2]) : ahora.getFullYear()
      dia = new Date(año, monthEn(f[1]), Number(f[0]))
      if (dia.getDate() !== Number(f[0])) return null
      if (!f[2]) siPasa = 'año'
    } else if (b) {
      const año = b[3] ? (b[3].length === 2 ? 2000 + Number(b[3]) : Number(b[3])) : ahora.getFullYear()
      dia = new Date(año, Number(b[1]) - 1, Number(b[2]))
      if (dia.getDate() !== Number(b[2]) || dia.getMonth() !== Number(b[1]) - 1) return null
      if (!b[3]) siPasa = 'año'
    } else if (n) {
      dia = deEsteMes(Number(n[1]), ahora)
      if (!dia) return null
    }
  }

  // «Today» y «this afternoon» solo cuentan si no hay una fecha dicha.
  if (!dia && estaParte) {
    dia = diaDe(ahora)
    parte = estaParte
  } else if (!dia && / today /.test(t)) {
    dia = diaDe(ahora)
    soloHoy = true
  }
  const hora = leerHoraEn(t, parte ?? undefined) ?? (parte !== null ? ([PART_HOUR[parte], 0] as [number, number]) : null)
  if (!dia && !hora) return null
  // «Today», sin hora, no es un aviso: es contar algo.
  if (soloHoy && !hora) return null
  const cuando = dia ? new Date(dia) : diaDe(ahora)
  cuando.setHours(hora ? hora[0] : HORA_POR_DEFECTO, hora ? hora[1] : 0, 0, 0)
  if (cuando <= ahora) {
    if (!dia) cuando.setDate(cuando.getDate() + 1)
    else if (siPasa === 'semana') cuando.setDate(cuando.getDate() + 7)
    else if (siPasa === 'año') cuando.setFullYear(cuando.getFullYear() + 1)
    else return null
  }
  return cuando
}
