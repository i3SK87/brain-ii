/** Qué versión de BRAIN II abrió los datos por última vez (18/12), para que una más vieja no los estropee. */

/** El archivo, en la carpeta de datos. */
export const ARCHIVO_VERSION = 'version.json'

/** «0.62.0» → [0, 62, 0]; lo que no sea una versión, null. */
function partes(v: string): number[] | null {
  const m = /^(\d+)\.(\d+)\.(\d+)/.exec(String(v).trim())
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null
}

/** Si `esta` es anterior a `otra`. Con algo que no sea una versión, no (no se bloquea por un archivo raro). */
export function esMasVieja(esta: string, otra: string): boolean {
  const a = partes(esta)
  const b = partes(otra)
  if (!a || !b) return false
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] < b[i]
  return false
}
