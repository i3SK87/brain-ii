/**
 * Los apartados del texto de un nexo («**Orden.**», «**Por decidir.**», «**Decidido.**»…): leerlos como
 * lista y cambiarlos sin tocar lo demás (17/12). Un apartado va desde su etiqueta en negrita hasta la
 * siguiente.
 */
import type { Sintesis } from './tipos'

const PUNTO = /^\s*(?:[-*•]|\d+[.)])\s+(.*)$/

const etiquetaRe = (etiqueta: string): RegExp => new RegExp(`^\\s*\\*\\*${etiqueta.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\.?\\*\\*`, 'i')

function lineasDe(texto: string): string[] {
  return texto.replace(/\r\n/g, '\n').split('\n')
}

/** Dónde empieza y acaba un apartado (líneas), hasta la siguiente etiqueta en negrita. */
function apartado(lineas: string[], etiqueta: string): { desde: number; hasta: number } | null {
  const re = etiquetaRe(etiqueta)
  const desde = lineas.findIndex((l) => re.test(l))
  if (desde < 0) return null
  let hasta = desde + 1
  while (hasta < lineas.length && !/^\s*\*\*/.test(lineas[hasta])) hasta++
  return { desde, hasta }
}

/** Los puntos de un apartado tal cual (en Markdown), si es una lista; si es un párrafo, ninguno. */
export function puntosDe(texto: string, etiqueta: string): string[] {
  const lineas = lineasDe(texto)
  const a = apartado(lineas, etiqueta)
  if (!a) return []
  return lineas
    .slice(a.desde + 1, a.hasta)
    .map((l) => PUNTO.exec(l.trim())?.[1]?.trim() ?? '')
    .filter((x) => x.length > 0)
}

/**
 * El texto con este apartado: se cambia entero por la lista; sin puntos, se quita. Si no lo había, va
 * delante del primer apartado de `antesDe` que haya o, si no hay ninguno, tras el primer párrafo
 * (`antesDe` vacío) o al final.
 */
export function conApartado(texto: string, etiqueta: string, puntos: string[], antesDe: string[] = []): string {
  const lineas = lineasDe(texto)
  const lista = puntos.map((p) => p.replace(/\s*\n\s*/g, ' ').trim()).filter((p) => p.length > 0)
  const bloque = lista.length > 0 ? [`**${etiqueta}.**`, ...lista.map((p) => `- ${p}`)] : []
  const a = apartado(lineas, etiqueta)
  let fuera: string[]
  if (a) fuera = [...lineas.slice(0, a.desde), ...bloque, '', ...lineas.slice(a.hasta)]
  else if (bloque.length === 0) return texto
  else {
    const siguiente = antesDe.map((e) => apartado(lineas, e)?.desde ?? -1).find((k) => k >= 0)
    const hueco = lineas.findIndex((l) => !l.trim())
    const k = siguiente ?? (antesDe.length === 0 && hueco >= 0 ? hueco : lineas.length)
    fuera = [...lineas.slice(0, k), '', ...bloque, '', ...lineas.slice(k)]
  }
  return fuera.join('\n').replace(/\n{3,}/g, '\n\n').trim()
}

/** Las palabras que cuentan para reconocer un texto en otro: sin tildes y de 4 letras o más. */
export function palabras(texto: string): Set<string> {
  return new Set(
    texto
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .split(/[^a-z0-9ñ]+/)
      .filter((p) => p.length >= 4)
  )
}

/** Si dos preguntas son la misma, dicha con otras palabras: comparten la mayoría de las suyas. */
export function mismaPregunta(a: string, b: string): boolean {
  const pa = palabras(a)
  const pb = palabras(b)
  if (pa.size === 0 || pb.size === 0) return a.trim().toLowerCase() === b.trim().toLowerCase()
  const comunes = [...pa].filter((x) => pb.has(x)).length
  return comunes / Math.min(pa.size, pb.size) >= 0.6
}

/** Una decisión, como se ve en «Decidido»: la pregunta y lo que respondió. */
/** «Sí» a una decisión de Claude: la respuesta con la que se acepta tal cual. */
export const ACEPTADA = 'Sí'

/**
 * Cómo queda en «Decidido»: con un «Sí», la decisión de Claude tal cual; cambiada, lo suyo la sustituye (18/12, él:
 * «se ha quedado la anterior también; mi respuesta debería reemplazarla»). Una pregunta de antes, con su respuesta.
 */
export function lineaDecidida(d: { pregunta: string; respuesta: string }): string {
  if (d.respuesta === ACEPTADA) return d.pregunta
  return /\?\s*$/.test(d.pregunta) ? `${d.pregunta} — ${d.respuesta}` : d.respuesta
}

/**
 * Lo que puso él se queda (17/12) cuando Claude reescribe un nexo: su «Orden», sus respuestas en
 * «Decidido» (antes de «Por decidir»), y fuera de «Por decidir» lo que ya respondió o quitó.
 */
export function conLoSuyo(texto: string, s: Pick<Sintesis, 'orden' | 'decididas' | 'quitadas'>): string {
  let t = texto
  if (s.orden) t = conApartado(t, 'Orden', s.orden)
  const fuera = [...(s.decididas ?? []).map((d) => d.pregunta), ...(s.quitadas ?? [])]
  const preguntas = puntosDe(t, 'Por decidir')
  if (fuera.length > 0 && preguntas.length > 0) t = conApartado(t, 'Por decidir', preguntas.filter((p) => !fuera.some((f) => mismaPregunta(p, f))))
  if (s.decididas?.length) t = conApartado(t, 'Decidido', s.decididas.map(lineaDecidida), ['Por decidir', 'Siguiente paso'])
  // Ya no hay «Siguiente paso» (17/12): si Claude lo pone igualmente, se quita.
  return sinSiguientePaso(t)
}

/** El texto de un nexo sin el apartado «Siguiente paso» (17/12). */
/** Un nexo cerrado no deja nada por decidir (18/12, él: «no debe quedarse con opciones por decidir»). */
export function sinPorDecidir(texto: string): string {
  return conApartado(texto, 'Por decidir', [])
}

export function sinSiguientePaso(texto: string): string {
  return conApartado(texto, 'Siguiente paso', [])
}
