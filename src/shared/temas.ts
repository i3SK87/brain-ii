/**
 * Los temas: cómo se nombran por dentro y de qué color salen.
 * Los colores son apagados y de luz parecida, como en la maqueta. Ningún
 * color se repite entre dos temas: cada tema nuevo coge el primero de la
 * paleta que no use otro, y si se acaban se inventan más del mismo estilo.
 */
export const PALETA = [
  '#8ea8ff', // azul
  '#f2b880', // ámbar
  '#c79bf2', // violeta
  '#7fd1b9', // verde agua
  '#f29bb0', // rosa
  '#b7d47c', // verde lima
  '#86c9ee', // celeste
  '#e3c56f', // oro
  '#a9a3f5', // lavanda
  '#f0a487' // coral
]

/** De matiz (0–360), saturación y luz (0–1) a «#rrggbb». */
function hsl(h: number, s: number, l: number): string {
  const f = (n: number): string => {
    const k = (n + h / 30) % 12
    const c = l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))
    return Math.round(c * 255)
      .toString(16)
      .padStart(2, '0')
  }
  return `#${f(0)}${f(8)}${f(4)}`
}

/** Un color que no usa ningún tema de `usados`: el primero libre de la paleta o, si no queda, uno nuevo parecido. */
export function colorLibre(usados: Iterable<string>): string {
  const ya = new Set([...usados].map((c) => c.toLowerCase()))
  const libre = PALETA.find((c) => !ya.has(c))
  if (libre) return libre
  // Matices repartidos por el ángulo de oro: cada uno cae lejos de los anteriores.
  for (let n = 0; ; n++) {
    const c = hsl((17 + n * 137.508) % 360, 0.72, 0.74)
    if (!ya.has(c)) return c
  }
}

/** La categoría escrita a mano al principio de una nota: «#BRAIN II/Audio# El texto». */
export interface Etiqueta {
  tema: string
  /** Vacío si no lleva. */
  subtema: string
  /** La nota sin la etiqueta. */
  resto: string
  /** Lo que ocupa la etiqueta (con el espacio de detrás). */
  largo: number
}

/** Lee la etiqueta «#Tema#» o «#Tema/Subtema#» del principio de la nota; `null` si no empieza por una. */
export function leerEtiqueta(texto: string): Etiqueta | null {
  const m = /^\s*#([^#\n]*)#[ \t]*/.exec(texto)
  if (!m) return null
  const [tema, ...sub] = m[1].split('/')
  if (!tema.trim()) return null
  return { tema: tema.trim(), subtema: sub.join('/').trim(), resto: texto.slice(m[0].length), largo: m[0].length }
}

/** Sin tildes, minúsculas y con guiones: «Apps propias» → «apps-propias». */
export function aId(nombre: string): string {
  const base = nombre
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  if (base) return base
  // Sin letras latinas ni cifras («🎮», «日本»), su propio id hecho con sus letras (19/12: antes todas eran «tema» y se juntaban).
  const propio = [...nombre.trim()].filter((c) => /[\p{L}\p{N}\p{Extended_Pictographic}]/u.test(c)).map((c) => c.codePointAt(0)!.toString(36)).join('-').slice(0, 40)
  return propio ? `tema-${propio}` : 'tema'
}

/** Para comparar el nombre que da Claude con los que ya hay: sin tildes ni mayúsculas ni espacios de más. */
export function mismoNombre(a: string, b: string): boolean {
  return aId(a) === aId(b)
}

/** Primera letra en mayúscula, el resto como venga: «café» → «Café». */
export function nombreLimpio(nombre: string): string {
  const t = nombre.trim().replace(/\s+/g, ' ').slice(0, 40)
  return t.charAt(0).toLocaleUpperCase('es-ES') + t.slice(1)
}
