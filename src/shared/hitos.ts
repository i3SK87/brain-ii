/**
 * Los hitos de un desarrollo (17/12, él: «ver marcado de alguna manera qué partes del desarrollo se
 * han hecho»). Salen del «Orden» del plan y viven en `brain-ii/hitos.md`, dentro del proyecto: los
 * marca Claude Code mientras trabaja, y BRAIN II solo los lee y los enseña.
 */
import { conApartado, palabras, puntosDe } from './apartados'
import { t } from './i18n'

/** Cómo está una parte del desarrollo. Descartada: se decidió no hacerla; cuenta como resuelta. */
export type EstadoHito = 'hecho' | 'pendiente' | 'descartado'

export interface Hito {
  texto: string
  estado: EstadoHito
  /** Cuándo se hizo (ISO), si está hecho. */
  fecha?: string
}

/** El archivo, dentro de la carpeta `brain-ii` del proyecto. BRAIN II lo crea si falta y nunca lo pisa. */
export const ARCHIVO_HITOS = 'hitos.md'

/** «Entrada y salida seguras: sacar un nodo…» → «Entrada y salida seguras»; «1. Revisar…» → «Revisar…». Sin tope de largo (22/12): se quedaban a media frase. */
function nombreDeHito(linea: string): string {
  let t = linea
    .replace(/^\s*(?:[-*]\s*)?(?:\d+[.)]\s*)?/, '')
    .replace(/\*\*/g, '')
    .trim()
  const dos = t.indexOf(':')
  if (dos > 0 && dos <= 60) t = t.slice(0, dos)
  else {
    const punto = t.search(/\.\s/)
    if (punto > 0) t = t.slice(0, punto)
  }
  return t.replace(/[.\s]+$/, '').trim()
}

/** Las partes del «Orden» de un plan: su lista, o sus frases si es un párrafo. Sin «Orden», ninguna. */
export function hitosDelPlan(texto: string): string[] {
  const lineas = texto.replace(/\r\n/g, '\n').split('\n')
  const i = lineas.findIndex((l) => /^\s*\*\*Orden\.?\*\*/i.test(l))
  if (i < 0) return []
  const resto = lineas[i].replace(/^\s*\*\*Orden\.?\*\*\s*/i, '').trim()
  const lista: string[] = []
  for (const l of lineas.slice(i + 1)) {
    if (/^\s*\*\*/.test(l)) break
    if (/^\s*(?:[-*]|\d+[.)])\s+/.test(l)) lista.push(nombreDeHito(l))
  }
  const partes = lista.length > 0 ? lista : resto ? resto.split(/(?<=\.)\s+/).map(nombreDeHito) : []
  return [...new Set(partes.filter((x) => x.length > 0))]
}

/** «17-12-2026» o «2026-12-17» → «2026-12-17». */
function dia(texto: string): string | undefined {
  let m = /^(\d{1,2})-(\d{1,2})-(\d{4})$/.exec(texto)
  const d = m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : (m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto)) ? texto : undefined
  // Una fecha imposible («12-18-2026», al revés) no vale (18/12): `toISOString` lanzaba y los hitos se quedaban sin leer.
  if (!d) return undefined
  const f = new Date(`${d}T12:00:00Z`)
  return !Number.isNaN(f.getTime()) && f.toISOString().slice(0, 10) === d ? d : undefined
}

/** Lo que dice `hitos.md`: cada «- [ ]», «- [x]» o «- [-]», con la fecha del final si la lleva. */
export function leerHitos(md: string): Array<{ texto: string; estado: EstadoHito; dia?: string }> {
  const salida: Array<{ texto: string; estado: EstadoHito; dia?: string }> = []
  for (const l of md.replace(/\r\n/g, '\n').split('\n')) {
    const m = /^\s*[-*]\s*\[([ xX-])\]\s*(.+?)\s*$/.exec(l)
    if (!m) continue
    let texto = m[2]
    let cuando: string | undefined
    const f = /\s+[—–-]\s+(\d{1,2}-\d{1,2}-\d{4}|\d{4}-\d{2}-\d{2})$/.exec(texto)
    if (f) {
      cuando = dia(f[1])
      texto = texto.slice(0, f.index)
    }
    texto = texto.replace(/~~/g, '').replace(/\s*\((?:descartad[oa])\)\s*$/i, '').trim()
    if (!texto || salida.some((x) => x.texto === texto)) continue
    const estado: EstadoHito = m[1] === '-' ? 'descartado' : m[1] === ' ' ? 'pendiente' : 'hecho'
    salida.push({ texto, estado, ...(cuando && estado === 'hecho' ? { dia: cuando } : {}) })
  }
  return salida
}

/** El `hitos.md` de un proyecto nuevo, con las partes de su plan sin marcar. */
export function hitosAMarkdown(titulo: string, partes: string[]): string {
  return [
    `# Hitos de «${titulo}»`,
    '',
    'Las partes del desarrollo. Claude Code: cuando acabes una, márcala con [x] y la fecha al final',
    '(«- [x] Parte — 17-12-2026»); si se decide no hacerla, con [-]. Si el plan cambia, añade o ajusta',
    'las partes aquí. BRAIN II lo lee y lo enseña en el menú del nexo.',
    '',
    ...(partes.length > 0 ? partes.map((p) => `- [ ] ${p}`) : [`- [ ] ${t('Primera parte')}`]),
    ''
  ].join('\n')
}

/**
 * Lo que BRAIN II guarda a partir del archivo: un hito hecho conserva la fecha en que se vio hecho por
 * primera vez. Si no se sabía, la del archivo (hoy, la hora de ahora; otro día, a mediodía) o la de ahora.
 */
export function hitosAlDia(leidos: ReturnType<typeof leerHitos>, antes: Hito[] | undefined, ahora: Date): Hito[] {
  const hoy = `${ahora.getFullYear()}-${String(ahora.getMonth() + 1).padStart(2, '0')}-${String(ahora.getDate()).padStart(2, '0')}`
  return leidos.map((h) => {
    if (h.estado !== 'hecho') return { texto: h.texto, estado: h.estado }
    const previo = antes?.find((x) => x.texto === h.texto && x.estado === 'hecho' && x.fecha)
    const fecha = previo?.fecha ?? (h.dia && h.dia !== hoy ? new Date(`${h.dia}T12:00:00`).toISOString() : ahora.toISOString())
    return { texto: h.texto, estado: 'hecho', fecha }
  })
}

/** Cuántos están resueltos (hechos o descartados) de cuántos. */
export function cuentaHitos(hitos: Hito[] | undefined): { hechos: number; total: number } {
  const lista = hitos ?? []
  return { hechos: lista.filter((h) => h.estado !== 'pendiente').length, total: lista.length }
}

/** Cómo está un punto del «Orden»: según sus hitos; «parcial» si unos están resueltos y otros no. */
export type EstadoPunto = EstadoHito | 'parcial'

/** Cada hito, al punto del «Orden» que más palabras suyas tiene (al menos la mitad); el que no casa con ninguno, suelto. */
function repartir(puntos: string[], hitos: Hito[] | undefined): { suyos: Hito[][]; sueltos: Hito[] } {
  const suyos: Hito[][] = puntos.map(() => [])
  const sueltos: Hito[] = []
  const dePuntos = puntos.map(palabras)
  for (const h of hitos ?? []) {
    const p = palabras(h.texto)
    if (p.size === 0) continue
    let mejor = -1
    let nota = 0.5
    dePuntos.forEach((d, k) => {
      const n = [...p].filter((x) => d.has(x)).length / p.size
      if (n > nota || (n === nota && mejor < 0)) {
        nota = n
        mejor = k
      }
    })
    if (mejor >= 0) suyos[mejor].push(h)
    else sueltos.push(h)
  }
  return { suyos, sueltos }
}

/**
 * Los hitos que no casan con ningún punto del «Orden» (19/12, él: «me ponen que están hechos, pero en el menú
 * del nexo no veo ningún hito que tenga que ver»): cuando Claude reescribe el plan mirando a lo que falta, lo
 * hecho deja de parecerse a los puntos y no se pintaba en ningún sitio. El menú los enseña aparte.
 */
export function hitosSueltos(puntos: string[], hitos: Hito[] | undefined): Hito[] {
  return repartir(puntos, hitos).sueltos
}

/**
 * Los hitos marcados sobre los puntos del «Orden» (17/12, él: «el apartado Orden ya tiene los hitos»).
 * Cada hito va al punto que más palabras suyas tiene (al menos la mitad): así aguanta que Claude
 * Code los acorte o parta un punto en dos. Para cada punto: su estado y sus hitos; sin hitos, null.
 */
export function hitosEnOrden(puntos: string[], hitos: Hito[] | undefined): Array<{ estado: EstadoPunto; hitos: Hito[] } | null> {
  return repartir(puntos, hitos).suyos.map((hs) => {
    if (hs.length === 0) return null
    const resueltos = hs.filter((h) => h.estado !== 'pendiente')
    const estado: EstadoPunto =
      resueltos.length === 0 ? 'pendiente' : resueltos.length < hs.length ? 'parcial' : hs.every((h) => h.estado === 'descartado') ? 'descartado' : 'hecho'
    return { estado, hitos: hs }
  })
}

/** Los puntos del «Orden» tal cual (en Markdown), si es una lista; si es un párrafo, ninguno. */
export function puntosDelOrden(texto: string): string[] {
  return puntosDe(texto, 'Orden')
}

/**
 * El texto con este «Orden» (17/12, él: «que mande el orden y que conserve mi edición»): el apartado se
 * cambia entero por la lista; si no lo había, va tras el primer párrafo; sin puntos, se quita.
 */
export function conOrden(texto: string, puntos: string[]): string {
  return conApartado(texto, 'Orden', puntos)
}

/**
 * Lo hecho de un desarrollo: manda el «Orden» (17/12). Cada punto cuenta una vez; está hecho si sus hitos
 * están resueltos (hechos o descartados). Sin «Orden» en lista, cuentan los hitos de `hitos.md`.
 */
export function avanceDelOrden(texto: string, hitos: Hito[] | undefined): { hechos: number; total: number } {
  const puntos = puntosDelOrden(texto)
  if (puntos.length === 0) return cuentaHitos(hitos)
  const marcas = hitosEnOrden(puntos, hitos)
  return { hechos: marcas.filter((m) => m && (m.estado === 'hecho' || m.estado === 'descartado')).length, total: puntos.length }
}

/**
 * Las notas ya programadas (17/12, él: «lo que se hace en la terminal tiene que volver al mapa»): Claude
 * Code apunta en `brain-ii/hechas.md` el id de cada nota que deja hecha, y BRAIN II la marca como hecha.
 */
export const ARCHIVO_HECHAS = 'hechas.md'

/** Los ids de notas que hay en el archivo, sin repetir (cualquier línea que lleve uno). */
export function leerHechas(md: string): string[] {
  return [...new Set([...md.matchAll(/\b(\d{8}-\d{6}-[0-9a-z]{4})\b/g)].map((m) => m[1]))]
}

/** El `hechas.md` de un proyecto nuevo, vacío y con cómo se usa. */
export function hechasAMarkdown(titulo: string): string {
  return [
    `# Notas hechas de «${titulo}»`,
    '',
    'Claude Code: cuando programes algo que sale de una nota de BRAIN II, apunta aquí su id (el que lleva',
    'en `notas.md`), una por línea: «- AAAAMMDD-HHMMSS-xxxx — Lo que pedía». BRAIN II la marca',
    'como hecha. No borres líneas: si él la desmarca en BRAIN II, se queda desmarcada.',
    ''
  ].join('\n')
}

/**
 * Lo que se decide al desarrollar (22/12): se apuntaba en `plan.md`, que BRAIN II reescribe cada vez que se
 * abre el proyecto, y se perdía. Este archivo es de Claude Code: BRAIN II lo crea si falta y nunca lo pisa.
 */
export const ARCHIVO_DECISIONES = 'decisiones.md'

/** El `decisiones.md` de un proyecto, con cómo se usa y lo rescatado de su plan, si lo hay. */
export function decisionesAMarkdown(titulo: string, decisiones: string[] = []): string {
  return [
    `# Decisiones de «${titulo}»`,
    '',
    'Lo que se decide al desarrollar. Claude Code: apunta aquí cada decisión, una por línea y con la fecha al',
    'final («- El borde es dorado — 17-12-2026»), y no en `plan.md`, que BRAIN II reescribe. Si una cambia,',
    'corrige su línea. Si algo del plan dice otra cosa, manda lo de aquí.',
    '',
    ...decisiones.map((d) => `- ${d}`),
    ...(decisiones.length > 0 ? [''] : [])
  ].join('\n')
}

/** Las decisiones apuntadas en el plan de antes que no están en el nuevo: las que se perderían al reescribirlo. */
export function decisionesPerdidas(planAntes: string, planNuevo: string): string[] {
  const de = (plan: string): string[] => [...new Set(['Decidido', t('Decidido')])].flatMap((e) => puntosDe(plan, e))
  const nuevas = new Set(de(planNuevo))
  return de(planAntes).filter((d) => !nuevas.has(d))
}
