/**
 * Los hitos de un desarrollo (17/12, él: «ver marcado de alguna manera qué partes del desarrollo se
 * han hecho»). Salen del «Orden» del plan y viven en `brain-ii/hitos.md`, dentro del proyecto: los
 * marca Claude Code mientras trabaja, y BRAIN II solo los lee y los enseña.
 */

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

/** Lo más largo que puede ser un hito. */
const MAX_HITO = 90

/** «Entrada y salida seguras: sacar un nodo…» → «Entrada y salida seguras»; «1. Revisar…» → «Revisar…». */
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
  t = t.replace(/[.\s]+$/, '').trim()
  return t.length > MAX_HITO ? t.slice(0, MAX_HITO).replace(/\s+\S*$/, '') : t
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
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`
  m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto)
  return m ? texto : undefined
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
    ...(partes.length > 0 ? partes.map((p) => `- [ ] ${p}`) : ['- [ ] Primera parte']),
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

/** Las palabras que cuentan para reconocer un hito en un punto del plan: sin tildes y de 4 letras o más. */
function palabras(texto: string): Set<string> {
  return new Set(
    texto
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .split(/[^a-z0-9ñ]+/)
      .filter((p) => p.length >= 4)
  )
}

/**
 * Los hitos marcados sobre los puntos del «Orden» (17/12, él: «el apartado Orden ya tiene los hitos»).
 * Cada hito va al punto que más palabras suyas tiene (al menos la mitad): así aguanta que Claude
 * Code los acorte o parta un punto en dos. Para cada punto: su estado y sus hitos; sin hitos, null.
 */
export function hitosEnOrden(puntos: string[], hitos: Hito[] | undefined): Array<{ estado: EstadoPunto; hitos: Hito[] } | null> {
  const suyos: Hito[][] = puntos.map(() => [])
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
  }
  return suyos.map((hs) => {
    if (hs.length === 0) return null
    const resueltos = hs.filter((h) => h.estado !== 'pendiente')
    const estado: EstadoPunto =
      resueltos.length === 0 ? 'pendiente' : resueltos.length < hs.length ? 'parcial' : hs.every((h) => h.estado === 'descartado') ? 'descartado' : 'hecho'
    return { estado, hitos: hs }
  })
}

const ES_ORDEN = /^\s*\*\*Orden\.?\*\*/i
const PUNTO = /^\s*(?:[-*•]|\d+[.)])\s+(.*)$/

/** Dónde empieza y acaba el apartado «Orden» (líneas), hasta la siguiente etiqueta en negrita. */
function apartadoOrden(lineas: string[]): { desde: number; hasta: number } | null {
  const desde = lineas.findIndex((l) => ES_ORDEN.test(l))
  if (desde < 0) return null
  let hasta = desde + 1
  while (hasta < lineas.length && !/^\s*\*\*/.test(lineas[hasta])) hasta++
  return { desde, hasta }
}

/** Los puntos del «Orden» tal cual (en Markdown), si es una lista; si es un párrafo, ninguno. */
export function puntosDelOrden(texto: string): string[] {
  const lineas = texto.replace(/\r\n/g, '\n').split('\n')
  const a = apartadoOrden(lineas)
  if (!a) return []
  return lineas
    .slice(a.desde + 1, a.hasta)
    .map((l) => PUNTO.exec(l.trim())?.[1]?.trim() ?? '')
    .filter((x) => x.length > 0)
}

/**
 * El texto con este «Orden» (17/12, él: «que mande el orden y que conserve mi edición»): el apartado se
 * cambia entero por la lista; si no lo había, va tras el primer párrafo; sin puntos, se quita.
 */
export function conOrden(texto: string, puntos: string[]): string {
  const lineas = texto.replace(/\r\n/g, '\n').split('\n')
  const lista = puntos.map((p) => p.replace(/\s*\n\s*/g, ' ').trim()).filter((p) => p.length > 0)
  const bloque = lista.length > 0 ? ['**Orden.**', ...lista.map((p) => `- ${p}`)] : []
  const a = apartadoOrden(lineas)
  let fuera: string[]
  if (a) fuera = [...lineas.slice(0, a.desde), ...bloque, '', ...lineas.slice(a.hasta)]
  else if (bloque.length === 0) return texto
  else {
    const hueco = lineas.findIndex((l) => !l.trim())
    const k = hueco < 0 ? lineas.length : hueco
    fuera = [...lineas.slice(0, k), '', ...bloque, '', ...lineas.slice(k)]
  }
  return fuera.join('\n').replace(/\n{3,}/g, '\n\n').trim()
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
