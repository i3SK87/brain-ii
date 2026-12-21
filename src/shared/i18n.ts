/**
 * Los idiomas de BRAIN II (21/12/2026): español e inglés.
 *
 * Al estilo de gettext: el texto en español ES la clave. `t('Nueva nota')`
 * da «Nueva nota» en español y lo que diga `i18n/en` en inglés. Lo que falte
 * en el diccionario sale en español (y `npm run textos` lo cuenta).
 *
 * - Huecos con llaves: `t('{n} nodos', { n })`.
 * - Plurales: `tn(n, '{n} nodo', '{n} nodos')` (en los dos idiomas es «uno» u «otros»).
 * - El mismo texto con dos sentidos: `t('Nuevas||propuestas')`; en español sale
 *   lo de antes de `||`, y en el diccionario cada uno tiene su entrada.
 *
 * Nunca se llama a `t` al cargar un módulo (en una constante de fuera de una
 * función): el idioma aún no está puesto y saldría siempre en español.
 */
import en from './i18n/en'

export type Idioma = 'es' | 'en'
/** Lo que se guarda en los ajustes: uno fijo o el del sistema. */
export type IdiomaElegido = Idioma | 'auto'

export const IDIOMAS: readonly Idioma[] = ['es', 'en']

/** Cada idioma, con su propio nombre (así se reconoce en el selector). */
export const NOMBRES_IDIOMA: Record<Idioma, string> = { es: 'Español', en: 'English' }

const DICCIONARIOS: Record<Exclude<Idioma, 'es'>, Record<string, string>> = { en }

let actual: Idioma = 'es'

export function ponerIdioma(i: Idioma): void {
  actual = i
}

export function idioma(): Idioma {
  return actual
}

export function esIdioma(v: unknown): v is Idioma {
  return v === 'es' || v === 'en'
}

export function esIdiomaElegido(v: unknown): v is IdiomaElegido {
  return v === 'auto' || esIdioma(v)
}

/** El del sistema: español si el primero de la lista lo es; si no, inglés (llega a más gente que el español). */
export function idiomaDelSistema(preferidos: readonly string[]): Idioma {
  const primero = (preferidos[0] ?? '').toLowerCase()
  return primero.startsWith('es') ? 'es' : 'en'
}

/** Para fechas, números y orden alfabético. */
export function locale(): string {
  return actual === 'en' ? 'en-US' : 'es-ES'
}

/** Cómo se le pide a Claude que escriba lo que va a leer la persona. Va dentro de instrucciones en español. */
export function enSuIdioma(): string {
  return actual === 'en' ? 'en inglés de Estados Unidos' : 'en español de España'
}

/** El nombre del idioma, en español, para las instrucciones a Claude («una o dos palabras en …»). */
export function nombreDelIdioma(): string {
  return actual === 'en' ? 'inglés' : 'español'
}

function rellenar(texto: string, huecos?: Record<string, string | number>): string {
  if (!huecos) return texto
  return texto.replace(/\{(\w+)\}/g, (m, k: string) => (k in huecos ? String(huecos[k]) : m))
}

/** El español que lleva la clave: sin el sentido de detrás de `||`. */
function sinSentido(clave: string): string {
  const i = clave.indexOf('||')
  return i < 0 ? clave : clave.slice(0, i)
}

export function t(clave: string, huecos?: Record<string, string | number>): string {
  const texto = actual === 'es' ? sinSentido(clave) : (DICCIONARIOS[actual][clave] ?? sinSentido(clave))
  return rellenar(texto, huecos)
}

/** Con número: `uno` si es 1, `varios` si no. `{n}` ya va puesto. */
export function tn(n: number, uno: string, varios: string, huecos?: Record<string, string | number>): string {
  return t(n === 1 ? uno : varios, { n, ...huecos })
}
