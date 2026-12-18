/**
 * Los archivos de datos que no se han podido leer (18/12). Antes se empezaba
 * de cero sin decir nada y, al guardar lo siguiente, se escribía encima: se
 * perdía lo que hubiera (todas las categorías, todos los hilos…). Ahora el
 * archivo roto se aparta con otro nombre, entero, y al abrir se avisa.
 */
import { existsSync, renameSync } from 'node:fs'
import { basename } from 'node:path'

const apartados: { archivo: string; copia: string }[] = []

/** Aparta un archivo que no se ha podido leer: `x.json` pasa a `x.json.roto-20261218-0930`. */
export function apartarRoto(ruta: string, e: unknown): void {
  console.error('[datos] archivo roto, se aparta:', ruta, e)
  if (!existsSync(ruta)) return
  const d = new Date()
  const dos = (n: number): string => String(n).padStart(2, '0')
  const sello = `${d.getFullYear()}${dos(d.getMonth() + 1)}${dos(d.getDate())}-${dos(d.getHours())}${dos(d.getMinutes())}${dos(d.getSeconds())}`
  const copia = `${ruta}.roto-${sello}`
  try {
    renameSync(ruta, copia)
    apartados.push({ archivo: basename(ruta), copia: basename(copia) })
  } catch (err) {
    console.error('[datos] no se ha podido apartar', ruta, err)
  }
}

/** Lo apartado en este arranque, para avisar. */
export function rotosApartados(): { archivo: string; copia: string }[] {
  return [...apartados]
}
