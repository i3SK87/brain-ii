/**
 * La copia de seguridad, en una carpeta de este equipo o de un disco que elija
 * la persona (nada pasa por internet). Una al día: en
 * `<carpeta>/BRAIN II/AAAA-MM-DD/` van las notas, sus audios y los temas. Se
 * guardan las últimas `GUARDADAS`; las más viejas se borran.
 */
import { cpSync, existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs'
import { join, relative, resolve, isAbsolute } from 'node:path'

export const GUARDADAS = 7
const DIA = /^\d{4}-\d{2}-\d{2}$/

function hoy(ahora: Date): string {
  const d = (n: number): string => String(n).padStart(2, '0')
  return `${ahora.getFullYear()}-${d(ahora.getMonth() + 1)}-${d(ahora.getDate())}`
}

/** Si `ruta` es `dentro` o está dentro de ella. */
function estaDentro(ruta: string, dentro: string): boolean {
  const r = relative(resolve(dentro), resolve(ruta))
  return r === '' || (!r.startsWith('..') && !isAbsolute(r))
}

/** Que la carpeta sirva: que exista y que no esté dentro de los datos de la app (se copiaría a sí misma). */
export function comprobarCarpeta(destino: string, datos: string): void {
  if (!existsSync(destino) || !statSync(destino).isDirectory()) throw new Error('No encuentro esa carpeta. ¿Está conectado el disco?')
  const base = join(destino, 'BRAIN II')
  if (estaDentro(base, datos) || estaDentro(datos, base)) throw new Error('Esa carpeta es la de las propias notas: elige otra.')
}

/**
 * Hace la copia de hoy (si ya había una de hoy, la cambia por la nueva) y
 * borra las que sobran. Devuelve dónde ha quedado.
 */
export function hacerCopia(datos: string, destino: string, ahora = new Date()): string {
  comprobarCarpeta(destino, datos)
  const base = join(destino, 'BRAIN II')
  mkdirSync(base, { recursive: true })
  const dia = join(base, hoy(ahora))
  // Primero entera en una carpeta aparte; solo al final ocupa el sitio de la de hoy.
  const tmp = `${dia}.tmp`
  rmSync(tmp, { recursive: true, force: true })
  mkdirSync(tmp)
  if (existsSync(join(datos, 'ideas'))) cpSync(join(datos, 'ideas'), join(tmp, 'ideas'), { recursive: true, filter: (f) => !f.endsWith('.tmp') })
  if (existsSync(join(datos, 'temas.json'))) cpSync(join(datos, 'temas.json'), join(tmp, 'temas.json'))
  rmSync(dia, { recursive: true, force: true })
  renameSync(tmp, dia)
  const dias = readdirSync(base).filter((n) => DIA.test(n)).sort()
  for (const viejo of dias.slice(0, Math.max(0, dias.length - GUARDADAS))) rmSync(join(base, viejo), { recursive: true, force: true })
  return dia
}

/** Si toca copia: hay carpeta y la última no es de hoy. */
export function tocaCopia(ultima: string | null, ahora = new Date()): boolean {
  return !ultima || hoy(new Date(ultima)) !== hoy(ahora)
}
