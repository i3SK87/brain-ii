/**
 * Los temas: cómo se nombran por dentro y de qué color salen.
 * Los colores son apagados y de luz parecida, como en la maqueta; se reparten
 * por orden de creación y vuelven a empezar si hay más temas que colores.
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

/** Sin tildes, minúsculas y con guiones: «Apps propias» → «apps-propias». */
export function aId(nombre: string): string {
  const base = nombre
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return base || 'tema'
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
