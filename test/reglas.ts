/**
 * Las reglas del núcleo (21/12), comprobadas tras muchas operaciones al azar: cada nodo en un nexo como mucho,
 * cada nexo en un supernexo como mucho, ningún supernexo dentro de otro, los nodos de un supernexo son los de sus
 * piezas absorbidas, ningún hilo ni línea dorada a algo que no está, y lo que hay en memoria es lo que se lee
 * del disco. Se cuidan en muchos sitios sueltos: esto ve si un cambio rompe alguna.
 */
import { join } from 'node:path'
import { Almacen } from '../src/main/almacen'
import { piezasDe } from '../src/shared/red'
import type { Galaxia } from '../src/shared/tipos'
import { carpeta, igual, prueba } from './ayudas'

/** Lo que incumple las reglas, o nada. Un nexo que se queda con un nodo no cuenta: lo retira la red después. */
export function incumple(g: Galaxia): string[] {
  const fallos: string[] = []
  const ideas = new Set(g.ideas.map((i) => i.id))
  const porId = new Map((g.sintesis ?? []).map((s) => [s.id, s]))
  const temas = new Map(g.temas.map((t) => [t.id, new Set(t.subtemas.map((s) => s.id))]))
  for (const i of g.ideas) {
    if (i.temas.length > 2) fallos.push('nodo en más de dos categorías')
    for (const t of i.temas) if (!temas.has(t)) fallos.push('nodo con una categoría que no está')
    for (const [t, s] of Object.entries(i.subtemas)) if (!temas.get(t)?.has(s)) fallos.push('nodo con una subcategoría que no está')
  }
  for (const h of g.hilos ?? []) if (!ideas.has(h.a) || !ideas.has(h.b)) fallos.push('hilo sin una punta')
  const enNexo = new Set<string>()
  for (const s of g.sintesis ?? []) {
    if (s.uniones) continue
    if (s.de.some((id) => !ideas.has(id))) fallos.push('nexo con nodos que no están')
    for (const id of s.de) {
      if (enNexo.has(id)) fallos.push('nodo en dos nexos')
      enNexo.add(id)
    }
  }
  const enSuper = new Set<string>()
  for (const s of g.sintesis ?? []) {
    if (!s.uniones) continue
    if (piezasDe(s).length < 2) fallos.push('supernexo con menos de dos piezas')
    for (const u of piezasDe(s)) {
      const p = porId.get(u)
      if (!p) fallos.push('supernexo con una pieza que no está')
      else if (p.uniones) fallos.push('supernexo dentro de otro')
      if (enSuper.has(u)) fallos.push('nexo en dos supernexos')
      enSuper.add(u)
    }
    const esperado = [...new Set(s.uniones.flatMap((u) => porId.get(u)?.de ?? []))].filter((id) => ideas.has(id)).sort()
    if (esperado.join() !== [...s.de].sort().join()) fallos.push('supernexo con nodos que no son los de sus piezas')
  }
  for (const e of g.enlaces ?? []) if (!porId.has(e.a) || !porId.has(e.b)) fallos.push('línea dorada sin una punta')
  for (const t of g.todos ?? []) for (const u of t) if (!porId.has(u)) fallos.push('todo con un nexo que no está')
  return [...new Set(fallos)]
}

/** La galaxia sin depender del orden de las listas ni de los campos: para comparar memoria y disco. */
function huella(g: Galaxia): string {
  const canon = (v: unknown): unknown =>
    Array.isArray(v) ? v.map(canon) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon((v as Record<string, unknown>)[k])])) : v
  const porId = <T extends { id: string }>(xs: T[]): T[] => [...xs].sort((a, b) => (a.id < b.id ? -1 : 1))
  return JSON.stringify(canon({ ...g, ideas: porId(g.ideas), sintesis: porId(g.sintesis ?? []) }))
}

/** Unas cuantas operaciones al azar (siempre las mismas para una semilla); devuelve el primer fallo, o ''. */
function alAzar(semilla: number, pasos: number): string {
  let x = semilla
  const azar = (): number => (x = (x * 1103515245 + 12345) % 2147483648) / 2147483648
  const uno = <T>(xs: T[]): T | undefined => (xs.length ? xs[Math.floor(azar() * xs.length)] : undefined)
  const varios = <T>(xs: T[], n: number): T[] => [...xs].sort(() => azar() - 0.5).slice(0, n)
  const dir = join(carpeta, `reglas-${semilla}`)
  let a = new Almacen(dir)
  let reloj = Date.UTC(2026, 11, 1, 10)
  const ahora = (): Date => new Date((reloj += 61_000))
  const nexos = (): NonNullable<Galaxia['sintesis']> => (a.galaxia().sintesis ?? []).filter((s) => !s.uniones)
  const ops: Array<[number, () => unknown]> = [
    [6, () => a.guardar(`idea ${Math.floor(azar() * 1e6)}`, ahora())],
    [4, () => {
      const i = uno(a.galaxia().ideas.filter((n) => n.temas.length === 0))
      if (i) a.aplicar([{ id: i.id, temas: [{ tema: uno(['Juegos', 'Casa', 'Trabajo'])!, subtema: uno(['uno', 'dos'])! }] }])
    }],
    [3, () => {
      const [p, q] = varios(a.galaxia().ideas, 2)
      if (p && q) a.ponerHilos([{ a: p.id, b: q.id, motivo: 'porque sí' }])
    }],
    // Como la red: un nexo nuevo, con nodos que no están en ninguno; un supernexo, con nexos que no están en ninguno.
    [4, () => {
      const g = a.galaxia()
      const dentro = new Set((g.sintesis ?? []).flatMap((s) => s.de))
      const libres = g.ideas.filter((i) => !dentro.has(i.id))
      if (libres.length >= 2) a.crearSintesis('Nexo', 'Texto', varios(libres, 2 + Math.floor(azar() * 2)).map((i) => i.id), ahora(), true)
    }],
    [2, () => {
      const usados = new Set((a.galaxia().sintesis ?? []).flatMap((s) => piezasDe(s)))
      const libres = nexos().filter((s) => !usados.has(s.id))
      if (libres.length >= 2) a.crearCumbre('Super', 'Texto', varios(libres, 2 + Math.floor(azar() * 2)).map((s) => s.id), false, ahora())
    }],
    [1, () => {
      const s = uno((a.galaxia().sintesis ?? []).filter((y) => y.uniones))
      const otro = s && uno(nexos().filter((y) => !piezasDe(s).includes(y.id)))
      if (s && otro) a.rehacerCumbre(s.id, 'Super+', 'Texto', [...piezasDe(s), otro.id], false)
    }],
    [1, () => {
      const i = uno(a.galaxia().ideas)
      if (i) a.borrar(i.id, ahora())
    }],
    [1, () => {
      const s = uno(a.galaxia().sintesis ?? [])
      if (s) a.borrarSintesis(s.id, ahora())
    }],
    [1, () => {
      const p = a.verPapelera()
      if (p.length) a.recuperar(varios(p, 1 + Math.floor(azar() * 3)).map((e) => e.id))
    }],
    [1, () => {
      const t = azar() < 0.3 && uno(a.galaxia().temas)
      if (t) a.borrarTema(t.id, ahora())
    }],
    [1, () => {
      const i = uno(a.galaxia().ideas)
      if (i) a.marcarHecha(i.id, !i.hecha)
    }],
    [1, () => {
      const s = uno(nexos())
      if (s && !s.proyecto) a.ponerProyecto(s.id, 'C:/x', ahora())
      else if (s?.proyecto) a.terminarProyecto(s.id, !s.proyecto.terminado, ahora())
    }],
    [1, () => {
      const s = uno(nexos().filter((y) => !y.proyecto))
      if (s) a.darPorHecho(s.id, !s.marcadas)
    }],
    [1, () => {
      const i = uno(a.galaxia().ideas)
      if (i) a.bloquear(i.id, !i.bloqueada)
    }],
    [1, () => {
      const s = uno(a.galaxia().sintesis ?? [])
      if (s) a.marcarNexo(s.id, 'bloqueada', !s.bloqueada)
    }],
    [1, () => a.recogerHechas()],
    [1, () => {
      const i = uno(a.galaxia().ideas)
      if (i) a.editar(i.id, `editada ${Math.floor(azar() * 1e6)}`, ahora())
    }],
    [1, () => {
      const i = uno(a.galaxia().ideas)
      if (i) a.sacarDeNexos([i.id], undefined, ahora())
    }],
    [1, () => azar() < 0.2 && a.vaciarCaducadas(new Date(reloj + 25 * 3_600_000))],
    [1, () => (a = new Almacen(dir))]
  ]
  const bolsa = ops.flatMap(([peso, op]) => Array<() => unknown>(peso).fill(op))
  for (let paso = 1; paso <= pasos; paso++) {
    const op = uno(bolsa)!
    try {
      op()
    } catch (e) {
      // Los «no» de la app (bloqueado, ya no existe…) son normales; un fallo de programación, no.
      if (e instanceof TypeError || e instanceof RangeError) return `paso ${paso}: ${e.message}`
    }
    const g = a.galaxia()
    const fallos = incumple(g)
    if (paso % 10 === 0 && huella(g) !== huella(new Almacen(dir).galaxia())) fallos.push('lo que hay en memoria no es lo que hay en el disco')
    if (fallos.length) return `paso ${paso}: ${fallos.join('; ')}`
  }
  return ''
}

export async function pruebasReglas(): Promise<void> {
  console.log('Reglas del núcleo')
  for (const semilla of [1, 2, 3, 4])
    await prueba(`operaciones al azar (semilla ${semilla}): las reglas se cumplen y el disco es lo de memoria`, () => igual(alAzar(semilla, 300), ''))
  await prueba('un nodo que entra en otro nexo mientras Claude escribe se nota (no se queda en dos)', () => {
    const a = new Almacen(join(carpeta, 'reglas-sitio'))
    const ahora = new Date(Date.UTC(2026, 11, 1, 10))
    const [p, q, r] = ['uno', 'dos', 'tres'].map((texto, k) => a.guardar(texto, new Date(ahora.getTime() + k * 61_000)))
    const s = a.crearSintesis('Nexo', 'Texto', [p.id, q.id], ahora)
    const antes = a.sitioDe([q.id, r.id])
    igual(a.sitioDe([q.id, r.id]), antes, 'sin cambios, igual')
    a.ponerHilos([{ a: q.id, b: r.id, motivo: 'porque sí' }])
    a.ponerProyecto(s.id, 'C:/x', ahora)
    a.marcarHecha(p.id, true)
    a.marcarHecha(q.id, true)
    a.terminarProyecto(s.id, true, ahora)
    a.marcarHecha(r.id, true)
    igual(a.recogerHechas(), [{ nota: r.id, nexo: s.id }], 'el hecho entra en el concluido')
    igual(a.sitioDe([q.id, r.id]) === antes, false, 'y se nota')
  })
}
