/**
 * Las notas de voz: lo que comparten la ventanita que graba y el proceso
 * principal que transcribe (con Whisper, en el equipo) y resume (con Claude).
 */
import { MAX_TEXTO } from './tipos'

/** Whisper quiere 16 kHz, mono, 16 bits. */
export const MUESTREO = 16000

export type EstadoVoz =
  | { fase: 'quieta' }
  | { fase: 'grabando'; desde: number }
  /** Grabación acabada, esperando a que termine de bajar el modelo (solo la primera vez). */
  | { fase: 'esperando' }
  | { fase: 'transcribiendo' }
  | { fase: 'resumiendo' }
  | { fase: 'hecha'; nota: string }
  | { fase: 'error'; mensaje: string }

/** Junta los trozos grabados en un WAV (PCM de 16 bits, mono). */
export function aWav(trozos: Int16Array[], muestreo = MUESTREO): Uint8Array {
  const muestras = trozos.reduce((n, t) => n + t.length, 0)
  const datos = muestras * 2
  const wav = new Uint8Array(44 + datos)
  const v = new DataView(wav.buffer)
  const texto = (en: number, s: string): void => {
    for (let i = 0; i < s.length; i++) wav[en + i] = s.charCodeAt(i)
  }
  texto(0, 'RIFF')
  v.setUint32(4, 36 + datos, true)
  texto(8, 'WAVE')
  texto(12, 'fmt ')
  v.setUint32(16, 16, true)
  v.setUint16(20, 1, true)
  v.setUint16(22, 1, true)
  v.setUint32(24, muestreo, true)
  v.setUint32(28, muestreo * 2, true)
  v.setUint16(32, 2, true)
  v.setUint16(34, 16, true)
  texto(36, 'data')
  v.setUint32(40, datos, true)
  let en = 44
  for (const t of trozos) {
    for (let i = 0; i < t.length; i++, en += 2) v.setInt16(en, t[i], true)
  }
  return wav
}

/**
 * Si en lo grabado se ha dicho algo: algún tramo de una décima de segundo con
 * algo de volumen. Con silencio, Whisper se inventa frases («Subtítulos
 * realizados por…»), así que ni se le manda.
 */
export function haySonido(trozos: Int16Array[], muestreo = MUESTREO): boolean {
  const tramo = Math.round(muestreo / 10)
  let suma = 0
  let n = 0
  for (const t of trozos) {
    for (let i = 0; i < t.length; i++) {
      suma += t[i] * t[i]
      if (++n === tramo) {
        // Un 1,5 % del volumen máximo: por encima del ruido de fondo de un micro normal.
        if (Math.sqrt(suma / n) > 500) return true
        suma = 0
        n = 0
      }
    }
  }
  return false
}

/** Lo que dice Whisper, limpio: una línea, sin las anotaciones entre corchetes («[Música]»). */
export function limpiarTranscripcion(salida: string): string {
  return salida
    .replace(/\[[^\]\n]*\]/g, ' ')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Por si Claude se pasa: hasta 140 caracteres, cortando por una palabra y con «…». */
export function recortarNota(texto: string, max = MAX_TEXTO): string {
  const t = texto.replace(/\s+/g, ' ').trim().replace(/^["«“]+|["»”]+$/g, '').trim()
  if (t.length <= max) return t
  const corte = t.slice(0, max - 1)
  const espacio = corte.lastIndexOf(' ')
  return (espacio > max * 0.6 ? corte.slice(0, espacio) : corte).replace(/[\s,;:.]+$/, '') + '…'
}

/**
 * Lo dicho entero, en trozos de una nota cada uno (19/12): lo que se guarda si Claude no puede resumirlo, para
 * no perder nada de lo que va después de los primeros 140 caracteres. Corta por frases y, si no, por palabras.
 */
export function partirEnNotas(texto: string, max = MAX_TEXTO): string[] {
  const t = texto.replace(/\s+/g, ' ').trim()
  if (!t) return []
  const trozos: string[] = []
  let resto = t
  while (resto.length > max) {
    const corte = resto.slice(0, max + 1)
    const fin = Math.max(corte.lastIndexOf('. '), corte.lastIndexOf('? '), corte.lastIndexOf('! '))
    const espacio = corte.lastIndexOf(' ')
    const k = fin > max * 0.4 ? fin + 1 : espacio > max * 0.4 ? espacio : max
    trozos.push(resto.slice(0, k).trim())
    resto = resto.slice(k).trim()
  }
  if (resto) trozos.push(resto)
  return trozos
}

/** Callado este tiempo después de hablar, la grabación se para sola. */
export const SILENCIO_PARA_MS = 3000
/** Sin haber dicho nada en este tiempo desde que empieza, también se para (15/12): se abrió sin querer o el micrófono no capta. */
export const SIN_VOZ_PARA_MS = 8000
/** Lo que hay que hablar (en total) para que cuente: un golpe o una tos no. */
const VOZ_MINIMA_MS = 300
/** El mismo umbral que `haySonido`: un 1,5 % del volumen máximo. */
const UMBRAL = 500 / 32768

/**
 * El vigilante del silencio: se le pasa el volumen (RMS, de 0 a 1) cada poco
 * rato con la hora, y dice si hay que parar: tras hablar y callarse `silencio`
 * ms; o, si en `sinVoz` ms desde el principio no se ha dicho nada, también.
 */
export function vigilarSilencio(silencio = SILENCIO_PARA_MS, sinVoz = SIN_VOZ_PARA_MS): (rms: number, ms: number) => boolean {
  let hablado = 0
  let antes: number | null = null
  let desde: number | null = null
  let calladoDesde: number | null = null
  return (rms, ms) => {
    const paso = antes === null ? 0 : Math.min(500, ms - antes)
    antes = ms
    desde ??= ms
    if (rms > UMBRAL) {
      hablado += paso
      calladoDesde = null
      return false
    }
    if (hablado < VOZ_MINIMA_MS) return ms - desde >= sinVoz
    calladoDesde ??= ms
    return ms - calladoDesde >= silencio
  }
}
