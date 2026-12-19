/**
 * Los avisos de las notas: si el texto dice cuándo («mañana», «el viernes a
 * las 10», «el 20 de diciembre», «dentro de 2 horas»), la nota avisa ese día.
 * Todo se lee aquí, en el propio equipo. Sin hora, avisa a las 9:00; sin día
 * pero con hora, hoy (o mañana, si esa hora ya ha pasado). Lo que ya ha
 * pasado no avisa.
 */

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
function leerHora(t: string, porDefecto?: 'manana' | 'tarde' | 'noche'): [number, number] | null {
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
export function diceHora(texto: string): boolean {
  const t = plano(texto)
  return (
    leerHora(t) !== null ||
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
  const t = plano(texto)
  // El nodo de un audio que no se pudo pasar a texto lleva su fecha y su hora en el nombre (19/12: nacía con un
  // aviso para dentro de un año).
  if (/ nota de voz sin pasar a texto /.test(t)) return null
  // Lo que habla del pasado no es un aviso: «ayer», «anoche», «el lunes pasado», «el pasado sábado».
  if (/ ayer | anoche | (?:la semana|el mes|el ano) pasad[oa] /.test(t) || new RegExp(` (?:${DIAS.join('|')}) pasado | pasado (?:${DIAS.join('|')}) `).test(t)) return null

  // «Dentro de 2 horas», «en media hora», «en 3 días».
  const r = / (?:dentro de|en) (\d+|un|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|media) (minutos?|horas?|dias?|semanas?) /.exec(t)
  if (r) {
    const n = r[1] === 'media' ? 0.5 : numero(r[1])
    const unidad = r[2].replace(/s$/, '')
    if (unidad === 'minuto' || unidad === 'hora') return new Date(ahora.getTime() + n * (unidad === 'hora' ? 3_600_000 : 60_000))
    const dia = diaDe(ahora, Math.round(n * (unidad === 'semana' ? 7 : 1)))
    const hora = leerHora(t) ?? [HORA_POR_DEFECTO, 0]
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
    if (s && !s[1] && !conNumero && !s[4] && !leerHora(t) && parte === null) s.length = 0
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
  const hora = leerHora(t, parte === 9 ? 'manana' : parte === 17 ? 'tarde' : parte === 21 ? 'noche' : undefined) ?? (parte !== null ? ([parte, 0] as [number, number]) : null)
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

/** Corto, para el cuadro de apuntar: «hoy, 18:00», «mañana, 9:00» o «vie 18 dic, 9:00». */
export function textoAvisoCorto(cuando: Date | string, ahora = new Date()): string {
  return textoAviso(cuando, ahora).replace(/^el /, '').replace(' a las ', ', ')
}

/** «hoy a las 18:00», «mañana a las 9:00» o «el vie 18 dic a las 9:00». */
export function textoAviso(cuando: Date | string, ahora = new Date()): string {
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
