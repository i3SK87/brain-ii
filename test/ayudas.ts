/** Lo común a todas las pruebas: cómo se apunta cada una, las comprobaciones y la carpeta de prueba. */
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { type Reloj } from '../src/shared/galaxia'
import type { Galaxia, Idea } from '../src/shared/tipos'

/** Cuántas pruebas han salido y cuántas han fallado. */
export const cuenta = { pruebas: 0, fallos: 0 }
export function prueba(nombre: string, fn: () => void | Promise<void>): Promise<void> {
  cuenta.pruebas++
  return Promise.resolve()
    .then(fn)
    .then(
      () => console.log(`  ok  ${nombre}`),
      (e: unknown) => {
        cuenta.fallos++
        console.error(`  MAL ${nombre}\n      ${e instanceof Error ? e.message : String(e)}`)
      }
    )
}
export function igual<T>(a: T, b: T, que = ''): void {
  const ja = JSON.stringify(a)
  const jb = JSON.stringify(b)
  if (ja !== jb) throw new Error(`${que} esperaba ${jb}, ha salido ${ja}`)
}
export function cierto(v: unknown, que: string): void {
  if (!v) throw new Error(que)
}
export async function lanza(fn: () => unknown, que: RegExp): Promise<void> {
  try {
    await fn()
  } catch (e) {
    if (que.test(e instanceof Error ? e.message : String(e))) return
    throw new Error(`error distinto: ${String(e)}`)
  }
  throw new Error('no ha lanzado')
}

export const carpeta = mkdtempSync(join(tmpdir(), 'brain-ii-prueba-'))

export const reloj = (t: number, extra: Partial<Reloj> = {}): Reloj => ({ t, giro: t, fases: {}, abiertos: {}, ...extra })
export const muchas = (nTemas: number, porTema: number, mixtas: number, pendientes: number, subs = 0): Galaxia => {
  const temas = Array.from({ length: nTemas }, (_, i) => ({
    id: `t${i}`,
    nombre: `Tema ${i}`,
    color: '#fff',
    subtemas: Array.from({ length: subs }, (_, k) => ({ id: `s${k}`, nombre: `Sub ${k}` }))
  }))
  const lista: Idea[] = []
  let n = 0
  const fecha = (): string => new Date(Date.UTC(2026, 0, 1, 0, 0, n)).toISOString()
  for (const t of temas)
    for (let j = 0; j < porTema; j++) lista.push({ id: `i${n}`, texto: '', fecha: fecha(), temas: [t.id], subtemas: subs ? { [t.id]: `s${j % subs}` } : {} }), n++
  for (let j = 0; j < mixtas; j++) lista.push({ id: `i${n}`, texto: '', fecha: fecha(), temas: [`t${j % nTemas}`, `t${(j * 3 + 1) % nTemas}`], subtemas: {} }), n++
  for (let j = 0; j < pendientes; j++) lista.push({ id: `i${n}`, texto: '', fecha: fecha(), temas: [], subtemas: {} }), n++
  return { ideas: lista, temas }
}
