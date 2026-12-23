import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Almacen, sintesisAArchivo, sintesisDeArchivo } from '../src/main/almacen'
import { type Lanzador } from '../src/main/clasificar'
import { CAMARA_NORMAL, PX, PY, ZOOM_ENTRAR, aireDe, circulos, escena, nexosPlegados, ramasDe, type Reloj } from '../src/shared/galaxia'
import { colocarRotulos, estadoNexo, gruposDeUniones, notasCongeladas, planCumbres, planUniones, planVacio, ramasParaNexo, supernexoDe, todoAcabado } from '../src/shared/red'
import type { Galaxia, Hilo, Idea, Sintesis } from '../src/shared/tipos'
import { buscarTodos, interpretarEnlaces, interpretarTodos, promptEnlaces, relacionarUniones, unirUniones, type NexoParaTodos } from '../src/main/red'
import { carpeta, cierto, igual, prueba } from './ayudas'

export async function pruebasRamificaciones(): Promise<void> {
  console.log('Ramificaciones')
  {
    const idea = (id: string, sub?: string): Idea => ({ id, texto: id, fecha: '2026-12-01T00:00:00Z', temas: ['t'], subtemas: sub ? { t: sub } : {} })
    const ids = (r: { sub: string; ideas: Idea[] }[]): string[] => r.map((x) => `${x.sub}:${x.ideas.map((i) => i.id).join('+')}`)
    const h = (a: string, b: string): { a: string; b: string } => ({ a, b })
    await prueba('ramas: salen las subcategorías con dos nodos o más y las líneas sin subcategoría; las sueltas se quedan', () => {
      // Dos subcategorías (pan y planificación) y una suelta: salen las dos.
      const lista = [idea('p1', 'pan'), idea('p2', 'pan'), idea('p3', 'pan'), idea('l1', 'plan'), idea('l2', 'plan'), idea('s1')]
      const hilos = [h('p1', 'p2'), h('p2', 'p3'), h('l1', 'l2')]
      igual(ids(ramasDe(lista, 't', hilos)), ['pan:p1+p2+p3', 'plan:l1+l2'])
      // Con hilos, sin ellos o con uno entre las dos, son las mismas (23/12).
      igual(ids(ramasDe(lista, 't')), ['pan:p1+p2+p3', 'plan:l1+l2'])
      igual(ids(ramasDe(lista, 't', [...hilos, h('p3', 'l1')])), ['pan:p1+p2+p3', 'plan:l1+l2'])
      // Sin sueltas, también las dos.
      igual(ids(ramasDe(lista.slice(0, 5), 't', hilos)), ['pan:p1+p2+p3', 'plan:l1+l2'])
      // La devuelta a mano se queda dentro.
      igual(ids(ramasDe(lista, 't', hilos, ['l1,l2'])), ['pan:p1+p2+p3'])
      // Sin subcategoría: una sola línea es la categoría misma, salvo con un nexo plegado en ella (16/12).
      const libres = [idea('c'), idea('d'), idea('e')]
      igual(ids(ramasDe(libres, 't', [h('c', 'd')])), [])
      igual(ids(ramasDe(libres, 't', [h('c', 'd')], [], 1)), [':c+d'])
      igual(ids(ramasDe(libres.slice(0, 2), 't', [h('c', 'd')], [], 1)), [':c+d'])
      // Y con una subcategoría al lado, sale también.
      igual(ids(ramasDe([idea('a', 'pan'), idea('b', 'pan'), ...libres], 't', [h('c', 'd')])), ['pan:a+b', ':c+d'])
      // Nombre: su subcategoría; sin ella, '' (la nombra su nota con más hilos).
      const sin = ramasDe([idea('x1'), idea('x2'), idea('x3'), idea('y1'), idea('y2'), idea('z')], 't', [h('x1', 'x2'), h('x2', 'x3'), h('y1', 'y2')])
      igual(sin.map((r) => [r.sub, r.nucleo]), [['', 'x2'], ['', 'y1']])
    })
    await prueba('subcategorías por de qué van los nodos, no por sus hilos (23/12, él: «el dentista y la rodilla»)', () => {
      // Dos citas médicas sin hilo: su subcategoría sale, aunque no haya nada más en la categoría.
      igual(ids(ramasDe([idea('dentista', 'citas'), idea('rodilla', 'citas')], 't')), ['citas:dentista+rodilla'])
      igual(ids(ramasDe([idea('dentista', 'citas'), idea('rodilla', 'citas'), idea('s1')], 't')), ['citas:dentista+rodilla'])
      // Con uno solo, suelto en la categoría.
      igual(ids(ramasDe([idea('dentista', 'citas'), idea('s1'), idea('b', 'otra')], 't', [], [], 1)), [])
      // Un hilo no saca a un nodo de su subcategoría ni junta dos.
      igual(ids(ramasDe([idea('a1', 'a'), idea('a2', 'a'), idea('b1', 'b'), idea('b2', 'b')], 't', [h('a1', 'b1')])), ['a:a1+a2', 'b:b1+b2'])
      igual(ids(ramasDe([idea('a1', 'a'), idea('b1', 'b')], 't', [h('a1', 'b1')], [], 1)), [])
      // El que no tiene subcategoría va con el que está unido, también a través de otro sin ella.
      igual(ids(ramasDe([idea('boton'), idea('nexo', 'nodos')], 't', [h('boton', 'nexo')], [], 7)), ['nodos:boton+nexo'])
      igual(ids(ramasDe([idea('x1'), idea('x2'), idea('y', 'nodos')], 't', [h('x1', 'x2'), h('x2', 'y')])), ['nodos:x1+x2+y'])
    })
    await prueba('ramas en la escena: sus notas, alrededor de su rama, y la rama fuera del cúmulo', () => {
      const g: Galaxia = {
        ideas: [...['a1', 'a2', 'a3', 'a4'].map((x) => idea(x, 'a')), idea('b1', 'b'), idea('b2', 'b'), idea('s1'), idea('s2')],
        temas: [{ id: 't', nombre: 'Cocina', color: '#f0a070', subtemas: [{ id: 'a', nombre: 'Panadería' }, { id: 'b', nombre: 'Compra' }] }],
        hilos: [{ a: 'a1', b: 'a2', motivo: 'm' }, { a: 'a2', b: 'a3', motivo: 'm' }, { a: 'a3', b: 'a4', motivo: 'm' }, { a: 'b1', b: 'b2', motivo: 'm' }]
      }
      const e = escena({ galaxia: g, reloj: { t: 0, giro: 0, fases: {}, abiertos: {} } as Reloj, foco: null, camara: CAMARA_NORMAL, llegadas: {} })
      igual(e.ramas.map((r) => [r.id, r.nombre, r.sub]), [['t/a1', 'Panadería', 'a'], ['t/b1', 'Compra', 'b']])
      const r = e.ramas[0]
      const t = e.temas[0]
      igual(e.ideas.filter((n) => n.rama === 't/a1').map((n) => n.id).sort(), ['a1', 'a2', 'a3', 'a4'])
      // En el plano: la vista va tumbada (lo vertical, encogido), y un cúmulo es una elipse en pantalla.
      const lejos = (n: { x: number; y: number }, c: { x: number; y: number }): number => Math.hypot(n.x - c.x, ((n.y - c.y) * PX) / PY)
      for (const n of e.ideas.filter((x) => x.rama === 't/a1')) cierto(lejos(n, r) < lejos(n, t), `${n.id} más cerca de su tema que de su rama`)
      cierto(lejos(r, t) > t.radio + r.radio, 'la rama pisa el cúmulo de su tema')
      cierto(lejos(e.ramas[0], e.ramas[1]) > e.ramas[0].radio + e.ramas[1].radio, 'las dos ramas se pisan')
      // La recta de una nota de la rama va al centro de la rama, no al tema.
      const l = e.lineas.find((x) => x.idea === 'a1')!
      igual([Math.round(l.x2), Math.round(l.y2)], [Math.round(r.x), Math.round(r.y)])
    })
    await prueba('grafo más legible: un nexo pliega sus nodos (no se pintan) y ocupa el sitio de su rama (16/12)', () => {
      const t2 = { id: 'u', nombre: 'Compras', color: '#70c0a0', subtemas: [] }
      // Completos: un nexo solo absorbe los nodos completos (20/12).
      const g: Galaxia = {
        ideas: [
          ...['a1', 'a2', 'a3'].map((x) => ({ ...idea(x, 'a'), hecha: true })),
          ...['b1', 'b2'].map((x) => ({ ...idea(x, 'b'), hecha: true })),
          ...['c1', 'c2'].map((x) => idea(x, 'c')),
          idea('s1'),
          { ...idea('h1'), temas: ['u'], hecha: true },
          { ...idea('h2'), temas: ['u'] }
        ],
        temas: [{ id: 't', nombre: 'Cocina', color: '#f0a070', subtemas: [{ id: 'a', nombre: 'Panadería' }, { id: 'b', nombre: 'Compra' }, { id: 'c', nombre: 'Cena' }] }, t2],
        hilos: [h('a1', 'a2'), h('a2', 'a3'), h('a3', 'h1'), h('b1', 'b2'), h('c1', 'c2')].map((x) => ({ ...x, motivo: 'm' })),
        sintesis: [{ id: 'N', titulo: 'Pan', texto: '', fecha: '2026-12-01T00:00:00Z', de: ['a1', 'a2', 'a3', 'h1'], auto: true, plegada: true }]
      }
      // Sin plegar, se ve desplegado: nada plegado y su rama sigue.
      igual(nexosPlegados({ ...g, sintesis: [{ ...g.sintesis![0], plegada: undefined }] }), [])
      // Vive en Cocina (3 de sus 4 nodos), aunque uno sea de Compras.
      igual(nexosPlegados(g), [{ id: 'N', casa: 't', notas: ['a1', 'a2', 'a3', 'h1'] }])
      const e = escena({ galaxia: g, reloj: { t: 0, giro: 0, fases: {}, abiertos: {} } as Reloj, foco: null, camara: CAMARA_NORMAL, llegadas: {} })
      // La rama de Panadería ya no sale: la ocupa el nexo. Las otras dos siguen.
      igual(e.ramas.map((r) => r.id), ['t/b1', 't/c1'])
      igual(e.nexos.map((n) => [n.id, n.tema, n.notas]), [['N', 't', ['a1', 'a2', 'a3', 'h1']]])
      igual(e.ideas.filter((n) => n.nexo === 'N').map((n) => n.id).sort(), ['a1', 'a2', 'a3', 'h1'])
      // La de Compras va con su nexo, no a su categoría; las demás de Compras, en la suya.
      const n = e.nexos[0]
      const tema = e.temas[0]
      const lejos = (p: { x: number; y: number }, c: { x: number; y: number }): number => Math.hypot(p.x - c.x, ((p.y - c.y) * PX) / PY)
      for (const x of e.ideas.filter((i) => i.nexo === 'N')) cierto(lejos(x, n) < 0.5, `${x.id} no está en el centro de su nexo`)
      cierto(lejos(n, tema) > tema.radio + n.radio, 'el nexo pisa el cúmulo de su categoría')
      for (const r of e.ramas) cierto(lejos(n, r) > n.radio + r.radio, `el nexo pisa la rama ${r.id}`)
      igual(e.ideas.find((i) => i.id === 'h2')?.nexo, undefined)
      // Su recta va al centro del nexo: una sola, aunque la nota sea de otra categoría.
      const l = e.lineas.filter((x) => x.idea === 'h1')
      igual(l.map((x) => [Math.round(x.x2), Math.round(x.y2)]), [[Math.round(n.x), Math.round(n.y)]])
      // Una nota cae en un solo nexo: el más antiguo. Los nexos de nexos no pliegan nada.
      const dos: Galaxia = { ...g, sintesis: [...g.sintesis!, { id: 'M', titulo: 'Otro', texto: '', fecha: '2026-12-02T00:00:00Z', de: ['a3', 'b1', 'b2'], plegada: true }, { id: 'C', titulo: 'Arriba', texto: '', fecha: '2026-12-03T00:00:00Z', de: ['c1'], uniones: ['N', 'M'] }] }
      igual(nexosPlegados(dos).map((x) => [x.id, x.notas]), [['N', ['a1', 'a2', 'a3', 'h1']], ['M', ['b1', 'b2']]])
    })
    await prueba('un nexo solo absorbe sus nodos completos: los demás siguen en la red (20/12)', () => {
      const g: Galaxia = {
        ideas: [{ ...idea('a1', 'a'), hecha: true }, idea('a2', 'a'), idea('a3', 'a'), idea('s1')],
        temas: [{ id: 't', nombre: 'Cocina', color: '#f0a070', subtemas: [{ id: 'a', nombre: 'Panadería' }] }],
        hilos: [h('a1', 'a2'), h('a2', 'a3')].map((x) => ({ ...x, motivo: 'm' })),
        sintesis: [{ id: 'N', titulo: 'Pan', texto: '', fecha: '2026-12-01T00:00:00Z', de: ['a1', 'a2', 'a3'], auto: true, plegada: true }]
      }
      igual(nexosPlegados(g), [{ id: 'N', casa: 't', notas: ['a1'] }])
      const e = escena({ galaxia: g, reloj: { t: 0, giro: 0, fases: {}, abiertos: {} } as Reloj, foco: null, camara: CAMARA_NORMAL, llegadas: {} })
      igual(e.ideas.filter((n) => n.nexo === 'N').map((n) => n.id), ['a1'])
      igual(e.ideas.filter((n) => !n.nexo).map((n) => n.id).sort(), ['a2', 'a3', 's1'])
      // Sin ninguno completo, no absorbe nada: se ve como un nexo desplegado.
      igual(nexosPlegados({ ...g, ideas: g.ideas.map((i) => ({ ...i, hecha: undefined })) }), [])
    })
    await prueba('absorber sin saltos: lo de la categoría va de donde estaba a su sitio nuevo (16/12)', () => {
      const g: Galaxia = {
        ideas: [...['a1', 'a2', 'a3'].map((x) => ({ ...idea(x, 'a'), hecha: true })), ...['b1', 'b2'].map((x) => idea(x, 'b')), ...['c1', 'c2'].map((x) => idea(x, 'c')), idea('s1')],
        temas: [{ id: 't', nombre: 'Cocina', color: '#f0a070', subtemas: [{ id: 'a', nombre: 'Panadería' }, { id: 'b', nombre: 'Compra' }, { id: 'c', nombre: 'Cena' }] }],
        hilos: [h('a1', 'a2'), h('a2', 'a3'), h('b1', 'b2'), h('c1', 'c2')].map((x) => ({ ...x, motivo: 'm' })),
        sintesis: [{ id: 'N', titulo: 'Pan', texto: '', fecha: '2026-12-01T00:00:00Z', de: ['a1', 'a2', 'a3'], auto: true }]
      }
      const reloj = (t: number): Reloj => ({ t, giro: 0, fases: { t: 0 }, abiertos: {} }) as Reloj
      const antes = escena({ galaxia: g, reloj: reloj(5), foco: null, camara: CAMARA_NORMAL, llegadas: {} })
      const plegada: Galaxia = { ...g, sintesis: [{ ...g.sintesis![0], plegada: true }] }
      const transicion = { t0: 5, dura: 1, desde: antes.planos }
      const sitio = (e: typeof antes, id: string): [number, number] => {
        const x = e.ideas.find((i) => i.id === id) ?? e.ramas.find((r) => r.id === id)!
        return [Math.round(x.x), Math.round(x.y)]
      }
      const nada = escena({ galaxia: plegada, reloj: reloj(5), foco: null, camara: CAMARA_NORMAL, llegadas: {} })
      const alEmpezar = escena({ galaxia: plegada, reloj: reloj(5), foco: null, camara: CAMARA_NORMAL, llegadas: {}, transicion })
      const alAcabar = escena({ galaxia: plegada, reloj: reloj(6), foco: null, camara: CAMARA_NORMAL, llegadas: {}, transicion })
      const sinTransicion = escena({ galaxia: plegada, reloj: reloj(6), foco: null, camara: CAMARA_NORMAL, llegadas: {} })
      cierto(['b1', 'c1', 's1', 't/b1', 't/c1'].some((id) => sitio(nada, id).join() !== sitio(antes, id).join()), 'sin transición, algo salta (si no, la prueba no prueba nada)')
      for (const id of ['b1', 'b2', 'c1', 'c2', 's1', 't/b1', 't/c1']) {
        igual(sitio(alEmpezar, id), sitio(antes, id), `${id} salta al absorber`)
        igual(sitio(alAcabar, id), sitio(sinTransicion, id), `${id} no llega a su sitio`)
      }
    })
    await prueba('de cerca no se abre nada: solo se acerca (15/12)', () => {
      igual([aireDe(0.5), aireDe(1), aireDe(ZOOM_ENTRAR)], [1, 1, 1])
      const g: Galaxia = { ideas: ['a', 'b', 'c', 'd', 'e'].map((x) => idea(x)), temas: [{ id: 't', nombre: 'Cocina', color: '#f0a070', subtemas: [] }] }
      const radio = (z: number): number => {
        const e = escena({ galaxia: g, reloj: { t: 0, giro: 0, fases: {}, abiertos: {} } as Reloj, foco: null, camara: { ...CAMARA_NORMAL, z }, llegadas: {} })
        const c = e.temas[0]
        return Math.max(...e.ideas.map((n) => Math.hypot(n.x - c.x, n.y - c.y))) / z
      }
      cierto(Math.abs(radio(ZOOM_ENTRAR) - radio(1)) < 0.01, `se abren: ${radio(1)} → ${radio(ZOOM_ENTRAR)}`)
    })
    await prueba('las categorías que ya no caben con aire abren un círculo nuevo por fuera (18/12)', () => {
      const temas = Array.from({ length: 8 }, (_, i) => ({ id: `t${i}`, nombre: `T${i}`, color: '#f0a070', subtemas: [] }))
      const pocas: Galaxia = { ideas: temas.map((t) => ({ ...idea(`${t.id}-0`), temas: [t.id] })), temas }
      const llenas: Galaxia = { ideas: temas.flatMap((t) => Array.from({ length: 120 }, (_, j) => ({ ...idea(`${t.id}-${j}`), temas: [t.id] }))), temas }
      const r = { t: 0, giro: 0, fases: {}, abiertos: {} } as Reloj
      const a = circulos(pocas, r)
      const b = circulos(llenas, r)
      igual(a.radios.map(Math.round), [440], 'sin llenarse, el círculo de siempre:')
      cierto(b.radios.length > 1, `llenas, no se abre otro círculo: ${b.radios.map(Math.round)}`)
      // Siempre a la misma distancia (22/12, él: «del mismo tamaño»): lo grande se aprieta, no empuja.
      igual(b.radios.map(Math.round), b.radios.map((_, k) => 440 * (k + 1)), 'los círculos, a distancia fija:')
      igual(a.aprieto, a.aprieto.map(() => 1), 'las pequeñas, sin apretar:')
      // Ninguna categoría pisa a otra: sus centros, bien separados.
      for (let i = 0; i < b.centros.length; i++)
        for (let j = i + 1; j < b.centros.length; j++) cierto(Math.hypot(b.centros[i].x - b.centros[j].x, b.centros[i].y - b.centros[j].y) > 60, `las categorías ${i} y ${j}, encima`)
      // Muchas pequeñas: también se abren círculos, sin límite.
      const muchas = Array.from({ length: 60 }, (_, i) => ({ id: `m${i}`, nombre: `M${i}`, color: '#f0a070', subtemas: [] }))
      const c = circulos({ ideas: muchas.map((t) => ({ ...idea(`${t.id}-0`), temas: [t.id] })), temas: muchas }, r)
      cierto(c.radios.length >= 3, `60 categorías en ${c.radios.length} círculos`)
      const e = escena({ galaxia: llenas, reloj: r, foco: null, camara: CAMARA_NORMAL, llegadas: {} })
      igual(e.circulos.length, b.radios.length)
    })
    await prueba('borrar una subcategoría desde su rama: las notas se quedan y la rama vuelve', () => {
      const dir = mkdtempSync(join(tmpdir(), 'brain-subtema-'))
      try {
        const al = new Almacen(dir)
        const n = ['#Cocina/Pan# uno', '#Cocina/Pan# dos', '#Cocina/Compra# tres', '#Cocina/Compra# cuatro', '#Cocina# cinco'].map((x) => al.guardar(x))
        al.ponerHilos([{ a: n[0].id, b: n[1].id, motivo: 'm' }, { a: n[2].id, b: n[3].id, motivo: 'm' }])
        const cocina = al.galaxia().temas[0]
        const pan = cocina.subtemas.find((x) => x.nombre === 'Pan')!
        al.borrarSubtema(cocina.id, pan.id, [n[1].id, n[0].id])
        const g = new Almacen(dir).galaxia()
        igual(g.ideas.length, 5, 'ninguna nota se va')
        igual(g.ideas.filter((i) => i.temas[0] === cocina.id).length, 5, 'siguen en Cocina')
        igual(g.ideas.filter((i) => i.subtemas[cocina.id] === pan.id).length, 0, 'sin la subcategoría')
        igual(g.temas[0].subtemas.map((x) => x.nombre), ['Compra'])
        igual(g.fundidas, [[n[0].id, n[1].id].sort().join(',')])
        const suyas = g.ideas.filter((i) => i.temas[0] === cocina.id)
        igual(ramasDe(suyas, cocina.id, g.hilos, g.fundidas).map((r) => g.temas[0].subtemas.find((x) => x.id === r.sub)?.nombre), ['Compra'], 'pan vuelve y compra sigue')
      } finally {
        rmSync(dir, { recursive: true, force: true })
      }
    })
    await prueba('borrar con sus nodos desde la rama: solo los de la rama, y vuelven a ella', () => {
      const dir = mkdtempSync(join(tmpdir(), 'brain-subtema-'))
      try {
        const al = new Almacen(dir)
        const n = ['#Cocina/Pan# uno', '#Cocina/Pan# dos', '#Cocina/Pan# seis', '#Cocina/Pan# siete', '#Cocina/Compra# tres', '#Cocina# cinco', '#Cocina/Horno# ocho', '#Cocina/Horno# nueve'].map((x) => al.guardar(x))
        al.cambiarCategoria(n[1].id, null, 'Casa')
        const cocina = al.galaxia().temas.find((t) => t.nombre === 'Cocina')!
        const pan = cocina.subtemas.find((x) => x.nombre === 'Pan')!
        // La rama que se ve tiene uno, dos, seis y «ocho» (de Horno, colgada por un hilo); «siete» es de Pan
        // pero no está en ella (como los de un nexo).
        igual(al.borrarNodosDeRama(cocina.id, pan.id, [n[0].id, n[1].id, n[2].id, n[6].id]), 3, 'tres a la papelera, también la de Horno')
        const g = new Almacen(dir).galaxia()
        igual(g.ideas.map((i) => i.id).sort(), [n[1].id, n[3].id, n[4].id, n[5].id, n[7].id].sort(), 'se quedan la compartida, la de fuera de la rama y las demás')
        const casa = g.temas.find((t) => t.nombre === 'Casa')!
        igual(g.ideas.find((i) => i.id === n[1].id)!.temas, [casa.id], 'la compartida, solo en Casa')
        igual(g.ideas.find((i) => i.id === n[3].id)!.subtemas[cocina.id], pan.id, 'la de fuera de la rama sigue en Pan')
        igual(g.temas.find((t) => t.id === cocina.id)!.subtemas.map((x) => x.nombre).sort(), ['Compra', 'Horno', 'Pan'], 'Pan y Horno siguen: aún les queda una')
        const al2 = new Almacen(dir)
        al2.recuperar([n[0].id, n[2].id])
        igual(al2.galaxia().ideas.filter((i) => i.subtemas[cocina.id] === pan.id).length, 3, 'recuperadas, vuelven a Pan')
        // Sin nodos que le queden, la subcategoría se quita.
        const compra = cocina.subtemas.find((x) => x.nombre === 'Compra')!
        al2.borrarNodosDeRama(cocina.id, compra.id, [n[4].id])
        igual(al2.galaxia().temas.find((t) => t.id === cocina.id)!.subtemas.map((x) => x.nombre).sort(), ['Horno', 'Pan'], 'Compra, vacía, se quita')
      } finally {
        rmSync(dir, { recursive: true, force: true })
      }
    })
    await prueba('bloqueados (19/12): no se borran sueltos, ni con su rama, ni con su categoría', () => {
      const dir = mkdtempSync(join(tmpdir(), 'brain-bloqueo-'))
      try {
        const al = new Almacen(dir)
        const n = ['#Cocina/Pan# uno', '#Cocina/Pan# dos', '#Cocina/Pan# tres', '#Cocina# cuatro'].map((x) => al.guardar(x))
        al.bloquear(n[1].id, true)
        let error = ''
        try {
          al.borrar(n[1].id)
        } catch (e) {
          error = (e as Error).message
        }
        cierto(/bloqueado/.test(error), 'suelto: no se borra y lo dice')
        cierto(al.galaxia().ideas.some((i) => i.id === n[1].id), 'y sigue en la red')
        const cocina = al.galaxia().temas[0]
        const pan = cocina.subtemas.find((x) => x.nombre === 'Pan')!
        igual(al.borrarNodosDeRama(cocina.id, pan.id, [n[0].id, n[1].id, n[2].id]), 2, 'con su rama: se van los otros dos')
        let g = new Almacen(dir).galaxia()
        const queda = g.ideas.find((i) => i.id === n[1].id)!
        igual([queda.temas, queda.subtemas[cocina.id]], [[cocina.id], undefined], 'el bloqueado pasa a Cocina, sin subcategoría')
        igual(g.temas[0].subtemas.length, 0, 'Pan se va igual')
        igual(al.borrarTema(cocina.id), 1, 'con su categoría: se va «cuatro»')
        g = new Almacen(dir).galaxia()
        igual(g.ideas.map((i) => i.id), [n[1].id], 'el bloqueado se queda')
        igual(g.temas.map((t) => t.id), [cocina.id], 'y Cocina sigue, solo con él')
        al.bloquear(n[1].id, false)
        igual(al.borrarTema(cocina.id), 1, 'desbloqueado, ya se borra')
        igual(new Almacen(dir).galaxia().temas.length, 0, 'y Cocina con él')
      } finally {
        rmSync(dir, { recursive: true, force: true })
      }
    })
    await prueba('la papelera enseña el título corto, y la nota vuelve con él', () => {
      const dir = mkdtempSync(join(tmpdir(), 'brain-titulo-'))
      try {
        const al = new Almacen(dir)
        const larga = al.guardar('#Cocina# Comprar harina de fuerza y levadura fresca para el pan del domingo')
        const corta = al.guardar('#Cocina# Sal')
        ;(al as unknown as { titulos: Map<string, { titulo: string; de: string }> }).titulos.set(larga.id, { titulo: 'Harina y levadura', de: larga.texto })
        al.borrar(larga.id)
        al.borrar(corta.id)
        const p = new Almacen(dir).verPapelera()
        igual(p.find((e) => e.id === larga.id)?.titulo, 'Harina y levadura', 'con su título')
        igual(p.find((e) => e.id === corta.id)?.titulo, undefined, 'la corta no tiene: se enseña su texto')
        const al2 = new Almacen(dir)
        al2.recuperar([larga.id])
        igual(new Almacen(dir).galaxia().titulos?.[larga.id], 'Harina y levadura', 'vuelve con su título')
      } finally {
        rmSync(dir, { recursive: true, force: true })
      }
    })
    const u = (id: string, extra: Partial<Sintesis> = {}): Sintesis => ({ id, titulo: id, texto: 'x', fecha: '2026-12-01T00:00:00Z', de: [`${id}1`, `${id}2`], auto: true, ...extra })
    const gal = (sintesis: Sintesis[], enlaces: { a: string; b: string }[]): Galaxia => ({ ideas: [], temas: [], sintesis, enlaces: enlaces.map((e) => ({ ...e, motivo: 'm' })) })
    const nunca = (): boolean => false
    const conTodos = (sintesis: Sintesis[], todos: string[][], enlaces: { a: string; b: string }[] = []): Galaxia => ({ ...gal(sintesis, enlaces), todos })
    await prueba('nexo mayor (19/12): sale de los todos, no de las líneas doradas', () => {
      igual(gruposDeUniones(['a', 'b', 'c', 'd'], [{ a: 'a', b: 'b' }, { a: 'b', b: 'c' }]), [['a', 'b', 'c']])
      igual(planCumbres(gal([u('A'), u('B'), u('C')], [{ a: 'A', b: 'B' }, { a: 'B', b: 'C' }]), nunca).crear, [], 'las líneas solas no hacen un nexo mayor')
      igual(planCumbres(conTodos([u('A'), u('B'), u('C'), u('D')], [['A', 'B', 'C']]), nunca), { crear: [['A', 'B', 'C']], rehacer: [], iguales: [], retirar: [] })
      igual(planCumbres(conTodos([u('A'), u('B'), u('C')], [['A', 'B']]), nunca).crear, [], 'con dos no es un todo')
      igual(planCumbres(conTodos([u('A'), u('B'), u('C'), u('D'), u('E')], [['A', 'B', 'C'], ['C', 'D', 'E']]), nunca).crear, [['A', 'B', 'C']], 'un nexo, en un solo todo')
      const m = u('M', { uniones: ['A', 'B', 'C'], de: ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] })
      igual(planCumbres(conTodos([u('A'), u('B'), u('C'), m], [['A', 'B', 'C']]), nunca).iguales, [{ id: 'M', uniones: ['A', 'B', 'C'] }])
      igual(planCumbres(conTodos([u('A'), u('B'), u('C'), u('D'), m], [['A', 'B', 'C', 'D']]), nunca).rehacer, [{ id: 'M', uniones: ['A', 'B', 'C', 'D'] }])
      igual(planCumbres(conTodos([u('A'), u('B'), u('C'), m], []), nunca).retirar, ['M'])
      igual(planCumbres(conTodos([u('A'), u('B'), u('C'), { ...m, proyecto: { carpeta: 'c', desde: 'x' } }], []), nunca).retirar, [], 'con proyecto se queda')
      igual(planCumbres(conTodos([u('A'), u('B'), u('C')], [['A', 'B', 'C']]), () => true).crear, [], 'el borrado no vuelve')
      // Los concluidos también son piezas.
      const acabada = (id: string): Sintesis => u(id, { proyecto: { carpeta: 'c', desde: 'x', terminado: 'y' } })
      igual(planCumbres(conTodos([acabada('A'), acabada('B'), u('C')], [['A', 'B', 'C']]), nunca).crear, [['A', 'B', 'C']], 'con concluidos: su nexo mayor')
    })
    await prueba('los nombres de los hexágonos no se pisan (19/12)', () => {
      const c = (x: number, y: number) => ({ x, y, rx: 20, ry: 5 })
      // Dos hexágonos juntos: el segundo no cabe debajo (pisaría al primero) y se va a su derecha.
      const sitios = (x: number) => [c(x, 30), c(x + 45, 0), c(x - 45, 0), c(x, -30)]
      igual([...colocarRotulos([{ id: 'A', sitios: sitios(0) }, { id: 'B', sitios: sitios(10) }], []).entries()], [['A', 0], ['B', 1]])
      // Sin sitio en ninguna parte no se esconde: donde estaba o, si es nuevo, donde menos pisa.
      const lleno = [{ x: 0, y: 0, rx: 500, ry: 500 }]
      igual([...colocarRotulos([{ id: 'A', sitios: sitios(0), antes: 2 }, { id: 'B', sitios: sitios(0) }], lleno).entries()], [['A', 2], ['B', 1]])
      igual(colocarRotulos([{ id: 'A', sitios: sitios(0) }], [{ x: 0, y: 0, rx: 30, ry: 40 }]).get('A'), 1, 'donde menos pisa')
      // Los nodos desempatan: mejor a un lado que encima de ellos.
      igual(colocarRotulos([{ id: 'A', sitios: sitios(0) }], [], [{ x: 0, y: 30 }, { x: 5, y: 32 }]).get('A'), 1)
      // Se queda donde estaba mientras quepa, aunque haya otro sitio mejor; y nunca fuera de la pantalla.
      igual(colocarRotulos([{ id: 'A', sitios: sitios(0), antes: 3 }], []).get('A'), 3)
      igual(colocarRotulos([{ id: 'A', sitios: sitios(30) }], [], [], { ancho: 1280, alto: 800 }).get('A'), 0)
      igual(colocarRotulos([{ id: 'A', sitios: [c(5, 30), c(60, 30)] }], [], [], { ancho: 1280, alto: 800 }).get('A'), 1, 'el primero se sale por la izquierda')
    })
    await prueba('los todos: lo que dice Claude se filtra y lo que se le pide', async () => {
      const salida = JSON.stringify({ type: 'result', is_error: false, structured_output: { todos: [{ nexos: ['A', 'B', 'C', 'Z'] }, { nexos: ['C', 'D', 'E'] }, { nexos: ['D', 'E'] }] } })
      igual(interpretarTodos(salida, ['A', 'B', 'C', 'D', 'E'].map((id) => ({ id }))), [['A', 'B', 'C']], 'ids que existen, un nexo en un solo todo y de tres en adelante')
      let visto = ''
      const falso: Lanzador = async (_exe, _args, e) => {
        visto = e
        return JSON.stringify({ type: 'result', is_error: false, structured_output: { todos: [{ nexos: ['A', 'B', 'C'] }] } })
      }
      const n = (id: string, titulo: string): NexoParaTodos => ({ id, titulo, texto: 'x', categoria: 'BRAIN II' })
      igual(await buscarTodos([n('A', 'Dentro de un Nexo'), n('B', 'Reglas de los nexos'), n('C', 'Pin y candado')], carpeta, [], falso, 'claude.exe'), [['A', 'B', 'C']])
      for (const t of ['Dentro de un Nexo', 'piezas de un mismo todo', 'BRAIN II']) cierto(visto.includes(t), `el encargo no lleva «${t}»`)
      igual(await buscarTodos([n('A', 'a'), n('B', 'b')], carpeta, [], falso, 'claude.exe'), [], 'con dos ni se pregunta')
      await buscarTodos([n('A', 'a'), n('B', 'b'), n('C', 'c')], carpeta, [['A', 'B', 'C', 'Z']], falso, 'claude.exe')
      cierto(visto.includes('Grupos que ya hay: [["A","B","C"]]') && visto.includes('mantenlos'), 'con los grupos que ya hay, para que no cambien cada vez (19/12)')
      // El nexo mayor describe el todo: con el estado de cada pieza y sin inventar un proyecto.
      const plan: Lanzador = async (_exe, _args, e) => {
        visto = e
        return JSON.stringify({ type: 'result', is_error: false, structured_output: { titulo: 'Los nexos de BRAIN II', texto: '**Qué es.** x', app: true } })
      }
      await unirUniones([{ titulo: 'Dentro de un Nexo', texto: 'x', estado: 'concluido' }, { titulo: 'Reglas', texto: 'y', estado: 'en idea' }, { titulo: 'Pin', texto: 'z' }], [], carpeta, {}, plan, 'claude.exe')
      for (const t of ['ese todo', 'concluido', 'No inventes un proyecto nuevo', '**Las piezas.**']) cierto(visto.includes(t), `el encargo del nexo mayor no lleva «${t}»`)
    })
    await prueba('las uniones de abajo no siguen a la de arriba (planUniones la deja aparte)', () => {
      const idea2 = (id: string): Idea => ({ id, texto: id, fecha: '2026-12-01T00:00:00Z', temas: ['t'], subtemas: {} })
      const g: Galaxia = {
        ideas: ['a', 'b', 'c', 'd', 'e', 'f'].map(idea2),
        temas: [],
        hilos: [{ a: 'a', b: 'b', motivo: 'm' }, { a: 'b', b: 'c', motivo: 'm' }, { a: 'd', b: 'e', motivo: 'm' }, { a: 'e', b: 'f', motivo: 'm' }],
        sintesis: [u('A', { de: ['a', 'b', 'c'] }), u('D', { de: ['d', 'e', 'f'] }), u('M', { uniones: ['A', 'D'], de: ['a', 'b', 'c', 'd', 'e', 'f'] })]
      }
      cierto(planVacio(planUniones(g, nunca)), JSON.stringify(planUniones(g, nunca)))
    })
    await prueba('líneas doradas: lo que dice Claude se filtra', () => {
      const salida = JSON.stringify({ type: 'result', is_error: false, structured_output: { enlaces: [{ a: 'A', b: 'B', motivo: '«Cocinar lo que cultivo».' }, { a: 'B', b: 'A', motivo: 'repetida' }, { a: 'A', b: 'A', motivo: 'ella misma' }, { a: 'A', b: 'Z', motivo: 'no existe' }, { a: 'A', b: 'C', motivo: '' }] } })
      igual(interpretarEnlaces(salida, [{ id: 'A' }, { id: 'B' }, { id: 'C' }]), [{ a: 'A', b: 'B', motivo: 'Cocinar lo que cultivo' }])
      cierto(promptEnlaces([{ id: 'A', titulo: 'Huerto', texto: 'x'.repeat(2000) }]).length < 2000, 'el plan va recortado')
    })
    await prueba('unir uniones y relacionarlas: lo que se le pide a Claude y lo que se lee', async () => {
      let visto = ''
      const falso: Lanzador = async (_exe, _args, e) => {
        visto = e
        return JSON.stringify({ type: 'result', is_error: false, structured_output: { titulo: 'Cocina de la huerta', texto: '**Qué es.** Cultivar y cocinar.\n\n**Siguiente paso.** Lista de siembra.', app: true } })
      }
      const hecho = await unirUniones([{ titulo: 'Huerto en la terraza', texto: 'plan huerto' }, { titulo: 'Recetario con compra', texto: 'plan recetas' }], ['cocinar lo que cultivo'], carpeta, { rechazadas: [{ titulo: 'Huerta y fogón', texto: 'otra' }] }, falso, 'claude.exe')
      igual(hecho, { titulo: 'Cocina de la huerta', texto: '**Qué es.** Cultivar y cocinar.\n\n**Siguiente paso.** Lista de siembra.', app: true })
      for (const t of ['Huerto en la terraza', 'Recetario con compra', 'cocinar lo que cultivo', 'Huerta y fogón']) cierto(visto.includes(t), `el encargo no lleva «${t}»`)
      let error = ''
      await unirUniones([{ titulo: 'Sola', texto: 'x' }], [], carpeta, {}, falso, 'claude.exe').catch((e: Error) => (error = e.message))
      cierto(error.includes('dos nexos'), 'con una sola no se une')
      const enlaces: Lanzador = async () => JSON.stringify({ type: 'result', is_error: false, structured_output: { enlaces: [{ a: 'A', b: 'B', motivo: 'cocinar lo que cultivo' }] } })
      igual(await relacionarUniones([{ id: 'A', titulo: 'a', texto: 'x' }, { id: 'B', titulo: 'b', texto: 'y' }], carpeta, enlaces, 'claude.exe'), [{ a: 'A', b: 'B', motivo: 'cocinar lo que cultivo' }])
    })
    await prueba('la unión de uniones en el almacén: se guarda, se borra sin frenar a las de abajo', () => {
      const dir = mkdtempSync(join(tmpdir(), 'brain-cumbre-'))
      try {
        const al = new Almacen(dir)
        const n = ['1', '2', '3', '4'].map((x) => al.guardar(`Nota ${x}`))
        const A = al.crearSintesis('Huerto', 'plan A', [n[0].id, n[1].id], new Date(), true, false)
        const B = al.crearSintesis('Recetario', 'plan B', [n[2].id, n[3].id], new Date(), true, true)
        const f0 = al.firmaUniones([A.id, B.id])
        al.ponerEnlaces([{ a: A.id, b: B.id, motivo: 'cocinar lo que cultivo' }], f0)
        const M = al.crearCumbre('Cocina de la huerta', 'plan M', [A.id, B.id], true)
        const otra = new Almacen(dir)
        const leida = otra.galaxia().sintesis!.find((s) => s.id === M.id)!
        // Sin desarrollar, las dos cuelgan de él en espera (19/12, «Ciclo de vida del nexo»): sus notas no son suyas.
        igual([leida.uniones, leida.espera, leida.de.length, leida.auto], [[], [A.id, B.id], 0, true])
        igual(otra.galaxia().enlaces, [{ a: A.id, b: B.id, motivo: 'cocinar lo que cultivo' }])
        // La del supernexo lleva además cómo va cada pieza (19/12): las dos, en idea.
        igual([otra.firmaEnlaces(), otra.firmaCumbre(M.id)], [f0, `${f0}:ii`])
        otra.cambiarSintesis(A.id, 'Huerto', 'plan A cambiado')
        cierto(otra.firmaUniones([A.id, B.id]) !== f0, 'la firma no cambia con el plan')
        otra.borrarSintesis(M.id)
        igual([otra.cumbreDescartada([A.id, B.id]), otra.grupoDescartado([n[0].id, n[1].id])], [true, false])
        igual(otra.unionesBase().map((s) => s.id).sort(), [A.id, B.id].sort())
        // Concluida, sigue con sus líneas doradas y cuenta para su nexo mayor (19/12, él: «concluidos o no»).
        otra.ponerProyecto(A.id, dir)
        otra.terminarProyecto(A.id, true)
        const f1 = otra.firmaUniones([A.id, B.id])
        otra.ponerEnlaces([{ a: A.id, b: B.id, motivo: 'cocinar lo que cultivo' }], f1)
        const tras = new Almacen(dir)
        igual(tras.unionesBase().map((s) => s.id).sort(), [A.id, B.id].sort(), 'la concluida sigue contando')
        igual(tras.galaxia().enlaces?.length, 1, 'y su línea dorada se ve')
        // Un todo (19/12): sin «Por decidir»; con todas sus piezas acabadas, nace con ellas absorbidas.
        const C = tras.crearSintesis('Despensa', 'plan C', [n[0].id, n[2].id], new Date(), true, false)
        const plan = '**Qué es.** La cocina.\n\n**Por decidir.**\n- Los sonidos, apagados: así no molestan.'
        const T = tras.crearCumbre('Cocina', plan, [A.id, B.id, C.id], false)
        // Lo concluido, dentro aunque haya piezas sin acabar (20/12, él: absorbe siempre lo concluido).
        igual([T.plegada, T.texto.includes('Por decidir')], [true, false], 'con piezas sin acabar, lo concluido dentro y sin «Por decidir»')
        tras.borrarSintesis(T.id)
        tras.darPorHecho(C.id, true)
        tras.ponerProyecto(B.id, dir)
        tras.terminarProyecto(B.id, true)
        igual(tras.crearCumbre('Cocina', plan, [A.id, B.id, C.id], false).plegada, true, 'todas acabadas: nace absorbido')
      } finally {
        rmSync(dir, { recursive: true, force: true })
      }
    })
    await prueba('un supernexo con piezas en espera se recupera de la papelera, y cada pieza donde le toca (19/12)', () => {
      const dir = mkdtempSync(join(tmpdir(), 'brain-recuperar-'))
      try {
        const al = new Almacen(dir)
        const n = ['1', '2', '3', '4', '5', '6'].map((x) => al.guardar(`Nota ${x}`))
        const A = al.crearSintesis('A', 'plan A', [n[0].id, n[1].id], new Date(), true, false)
        const B = al.crearSintesis('B', 'plan B', [n[2].id, n[3].id], new Date(), true, false)
        const C = al.crearSintesis('C', 'plan C', [n[4].id, n[5].id], new Date(), true, false)
        const M = al.crearCumbre('Todo', 'plan M', [A.id, B.id, C.id], false)
        igual([M.uniones, M.espera?.length], [[], 3], 'sin desarrollar, las tres en espera')
        const f0 = al.firmaCumbre(M.id)
        al.borrarSintesis(M.id)
        // Mientras está en la papelera, A madura: al volver entra absorbida.
        al.marcarHecha(n[0].id, true)
        al.marcarHecha(n[1].id, true)
        igual(al.recuperar([M.id]).uniones, 1, 'antes decía que le quedaban menos de dos nodos')
        const vuelta = al.galaxia().sintesis!.find((s) => s.id === M.id)!
        igual([vuelta.uniones, [...(vuelta.espera ?? [])].sort(), [...vuelta.de].sort()], [[A.id], [B.id, C.id].sort(), [n[0].id, n[1].id].sort()])
        cierto(!al.cumbreDescartada([A.id, B.id, C.id]), 'recuperado, ya no está rechazado')
        // Su firma cuenta cómo va cada pieza: al madurar una, cambia y el supernexo se rehace.
        cierto(al.firmaPiezas([A.id, B.id, C.id]) !== f0, 'la firma de las piezas no ha cambiado al madurar una')
        // Una pieza, en un solo supernexo: la que pasa a otro sale del primero.
        const D = al.crearSintesis('D', 'plan D', [al.guardar('Nota 7').id, al.guardar('Nota 8').id], new Date(), true, false)
        const E = al.crearSintesis('E', 'plan E', [al.guardar('Nota 9').id, al.guardar('Nota 10').id], new Date(), true, false)
        const N = al.crearCumbre('Otro', 'plan N', [C.id, D.id, E.id], false)
        const primero = al.galaxia().sintesis!.find((s) => s.id === M.id)!
        igual([primero.uniones, primero.espera, N.espera?.length], [[A.id], [B.id], 3])
        // Plegar a mano uno sin nada dentro no hace nada; rehacerlo con una sola pieza, tampoco.
        igual(al.plegarNexo(N.id, true).plegada, undefined)
        let error = ''
        try {
          al.rehacerCumbre(N.id, 'Otro', 'plan', [C.id], false)
        } catch (e) {
          error = (e as Error).message
        }
        cierto(error.includes('dos nexos'), 'un supernexo no se rehace con una sola pieza')
        // Recién clasificadas, por tejer: quedan apuntadas hasta que se tejen.
        al.porTejer([n[2].id, 'no-existe'])
        const otra = new Almacen(dir)
        cierto(JSON.parse(readFileSync(join(dir, 'red-por-revisar.json'), 'utf8')).hilos.includes(n[2].id), 'por tejer, guardado')
        otra.tejidas([n[2].id])
        cierto(!JSON.parse(readFileSync(join(dir, 'red-por-revisar.json'), 'utf8')).hilos.includes(n[2].id), 'tejida, ya no')
      } finally {
        rmSync(dir, { recursive: true, force: true })
      }
    })
    await prueba('un nodo hecho y suelto, unido por hilos a un nexo cerrado, entra en él (19/12)', () => {
      const dir = mkdtempSync(join(tmpdir(), 'brain-recoger-'))
      try {
        const al = new Almacen(dir)
        const n = ['1', '2', '3', '4', '5', '6', '7', '8'].map((x) => al.guardar(`Nota ${x}`))
        const A = al.crearSintesis('Cerrado', 'plan A', [n[0].id, n[1].id], new Date(), true, false)
        const B = al.crearSintesis('Abierto', 'plan B', [n[5].id, n[6].id], new Date(), true, false)
        // n3, hecho y unido a A; n4, unido a A pero pendiente; n5, hecho y unido solo a n3; n8, hecho y unido al abierto.
        al.ponerHilos([
          { a: n[2].id, b: n[0].id, motivo: 'm' },
          { a: n[3].id, b: n[1].id, motivo: 'm' },
          { a: n[4].id, b: n[2].id, motivo: 'm' },
          { a: n[7].id, b: n[5].id, motivo: 'm' }
        ])
        for (const k of [2, 4, 7]) al.marcarHecha(n[k].id, true)
        igual(al.recogerHechas(), [], 'con el nexo abierto, nadie entra')
        al.marcarHecha(n[0].id, true)
        al.marcarHecha(n[1].id, true)
        igual(al.recogerHechas(), [{ nota: n[2].id, nexo: A.id }, { nota: n[4].id, nexo: A.id }], 'el hecho unido a él, y detrás el unido a ese')
        const g = new Almacen(dir).galaxia()
        igual(g.sintesis!.find((s) => s.id === A.id)!.de, [n[0].id, n[1].id, n[2].id, n[4].id])
        igual(g.sintesis!.find((s) => s.id === B.id)!.de, [n[5].id, n[6].id], 'al abierto no entra nadie así')
        igual(al.recogerHechas(), [], 'una vez dentro, ya está')
      } finally {
        rmSync(dir, { recursive: true, force: true })
      }
    })
    await prueba('hijo en espera (19/12, «Ciclo de vida del nexo»): su estado y su vínculo, aparte de la absorción', () => {
      const ideas = [
        { id: 'h1', texto: 'h1', fecha: '2026-12-01T00:00:00Z', temas: ['t'], subtemas: {}, hecha: true },
        { id: 'h2', texto: 'h2', fecha: '2026-12-01T00:00:00Z', temas: ['t'], subtemas: {}, hecha: true },
        { id: 'a1', texto: 'a1', fecha: '2026-12-01T00:00:00Z', temas: ['t'], subtemas: {} },
        { id: 'a2', texto: 'a2', fecha: '2026-12-01T00:00:00Z', temas: ['t'], subtemas: {} }
      ]
      const n = (id: string, de: string[], mas: Partial<Sintesis> = {}): Sintesis => ({ id, titulo: id, texto: '', fecha: '2026-12-01T00:00:00Z', de, ...mas })
      const A = n('A', ['h1', 'h2'])
      const B = n('B', ['a1', 'a2'])
      const S = n('S', ['h1', 'h2'], { uniones: ['A'], espera: ['B'] })
      const sueltos = { ideas, sintesis: [A, B] }
      igual([estadoNexo(A, sueltos), estadoNexo(B, sueltos)], ['concluido', 'sin-desarrollar'], 'sin supernexo')
      const g = { ideas, sintesis: [A, B, S] }
      igual([estadoNexo(A, g), estadoNexo(B, g)], ['absorbido', 'espera'])
      igual([supernexoDe('A', g.sintesis)?.absorbido, supernexoDe('B', g.sintesis)?.supernexo.id, supernexoDe('S', g.sintesis)], [true, 'S', undefined])
      igual(estadoNexo(n('P', ['a1'], { plegada: true }), g), 'sin-desarrollar', 'plegar es solo vista')
      igual([todoAcabado(S, g), todoAcabado({ ...S, espera: undefined }, g)], [false, true], 'con un hijo en espera no está acabado')
      // En el archivo: la línea «espera», también sin ninguna pieza absorbida; sin dos piezas, no es supernexo.
      const leer = (s: Sintesis): Sintesis | null => sintesisDeArchivo(s.id, sintesisAArchivo(s))
      igual([leer(S)?.uniones, leer(S)?.espera], [['A'], ['B']])
      const todoEnEspera = leer(n('T', [], { uniones: [], espera: ['A', 'B'] }))
      igual([todoEnEspera?.uniones, todoEnEspera?.espera], [[], ['A', 'B']])
      igual(leer(n('U', [], { uniones: ['A'] }))?.uniones, undefined, 'una sola pieza')
      igual(sintesisDeArchivo('V', '---\ntitulo: V\nde: \nespera: A, B\n---\nx\n')?.espera, undefined, 'espera sin supernexo')
      igual(sintesisDeArchivo('W', '---\ntitulo: W\nde: \nuniones: A, B\nespera: B, C\n---\nx\n')?.espera, ['C'], 'no en las dos a la vez')
      // En el almacén: si se borra un hijo en espera, sale de su supernexo; con menos de dos piezas, el supernexo se va.
      const dir = mkdtempSync(join(tmpdir(), 'brain-espera-'))
      try {
        const al = new Almacen(dir)
        const notas = ['1', '2', '3', '4', '5', '6'].map((x) => al.guardar(`Nota ${x}`))
        const X = al.crearSintesis('Huerto', 'plan X', [notas[0].id, notas[1].id], new Date(), true, false)
        const Y = al.crearSintesis('Recetario', 'plan Y', [notas[2].id, notas[3].id], new Date(), true, false)
        const Z = al.crearSintesis('Despensa', 'plan Z', [notas[4].id, notas[5].id], new Date(), true, false)
        // Al crearlo, cada nexo se mira: el desarrollado (cerrado) se absorbe; los demás cuelgan en espera.
        al.darPorHecho(X.id, true)
        const M = al.crearCumbre('Cocina', 'plan M', [X.id, Y.id, Z.id], false)
        igual([M.uniones, M.espera, M.de.length, M.plegada], [[X.id], [Y.id, Z.id], 2, true], 'las notas de los hijos en espera no son suyas')
        // Al ampliarlo o rehacerlo, igual: el que ya está desarrollado entra.
        al.darPorHecho(Y.id, true)
        const M2 = al.rehacerCumbre(M.id, 'Cocina', 'plan M2', [X.id, Y.id, Z.id], false)
        igual([M2.uniones, M2.espera, M2.de.length], [[X.id, Y.id], [Z.id], 4])
        al.darPorHecho(Y.id, false)
        // Los de antes absorbían todas sus piezas: al arrancar, las que no están desarrolladas pasan a espera.
        writeFileSync(join(dir, 'uniones', `${M.id}.md`), sintesisAArchivo({ ...M, uniones: [X.id, Y.id, Z.id], espera: undefined, de: notas.map((x) => x.id), plegada: true }))
        const otra = new Almacen(dir)
        const leido = (): Sintesis | undefined => otra.galaxia().sintesis!.find((s) => s.id === M.id)
        igual([leido()?.uniones, leido()?.espera, leido()?.de.length, leido()?.plegada], [[X.id], [Y.id, Z.id], 2, true], 'al arrancar')
        igual(new Almacen(dir).galaxia().sintesis!.find((s) => s.id === M.id)?.espera, [Y.id, Z.id], 'y se queda así')
        otra.borrarSintesis(Z.id)
        igual([leido()?.uniones, leido()?.espera], [[X.id], [Y.id]])
        otra.borrarSintesis(Y.id)
        igual(leido(), undefined, 'con una sola pieza deja de ser supernexo')
      } finally {
        rmSync(dir, { recursive: true, force: true })
      }
    })
    await prueba('reabierto, un nexo absorbido vuelve a espera (19/12, él: «que pueda madurar otra vez»)', () => {
      const dir = mkdtempSync(join(tmpdir(), 'brain-reabrir-'))
      try {
        const al = new Almacen(dir)
        const notas = ['1', '2', '3', '4', '5', '6', '7', '8'].map((x) => al.guardar(`Nota ${x}`))
        const P = al.crearSintesis('Proyecto', 'plan P', [notas[0].id, notas[1].id], new Date(), true, true)
        const H = al.crearSintesis('Hecho', 'plan H', [notas[2].id, notas[3].id], new Date(), true, false)
        const T = al.crearSintesis('Todo hecho', 'plan T', [notas[4].id, notas[5].id], new Date(), true, false)
        const E = al.crearSintesis('Abierto', 'plan E', [notas[6].id, notas[7].id], new Date(), true, false)
        al.ponerProyecto(P.id, dir)
        al.terminarProyecto(P.id, true)
        al.darPorHecho(H.id, true)
        al.marcarHecha(notas[4].id, true)
        al.marcarHecha(notas[5].id, true)
        const M = al.crearCumbre('Todo', 'plan M', [P.id, H.id, T.id, E.id], false)
        igual([M.uniones, M.espera], [[P.id, H.id, T.id], [E.id]])
        const ahora = (): Sintesis => al.galaxia().sintesis!.find((s) => s.id === M.id)!
        // Reanudar su desarrollo.
        al.terminarProyecto(P.id, false)
        igual([ahora().uniones, ahora().espera, ahora().de.length], [[H.id, T.id], [E.id, P.id], 4], 'reanudado')
        // Reabrir uno dado por hecho.
        al.darPorHecho(H.id, false)
        igual([ahora().uniones, ahora().espera], [[T.id], [E.id, P.id, H.id]], 'reabierto')
        // Desmarcar un nodo de uno que tenía todo hecho.
        al.marcarHecha(notas[4].id, false)
        igual([ahora().uniones, ahora().espera, ahora().de], [[], [E.id, P.id, H.id, T.id], []], 'con un nodo pendiente')
        // Y en espera vuelve a ser destino: sus notas ya no están congeladas.
        igual([...al.notasCongeladas()], [])
        igual(new Almacen(dir).galaxia().sintesis!.find((s) => s.id === M.id)?.espera, [E.id, P.id, H.id, T.id], 'se guarda')
      } finally {
        rmSync(dir, { recursive: true, force: true })
      }
    })
    await prueba('al madurar, un hijo en espera se fusiona solo en su supernexo, con aviso (19/12)', () => {
      const dir = mkdtempSync(join(tmpdir(), 'brain-madurar-'))
      try {
        const al = new Almacen(dir)
        let avisos = 0
        al.alFusionar = () => avisos++
        const notas = ['1', '2', '3', '4', '5', '6', '7', '8'].map((x) => al.guardar(`Nota ${x}`))
        const A = al.crearSintesis('Huerto', 'plan A', [notas[0].id, notas[1].id], new Date(), true, true)
        const B = al.crearSintesis('Recetario', 'plan B', [notas[2].id, notas[3].id], new Date(), true, false)
        const C = al.crearSintesis('Despensa', 'plan C', [notas[4].id, notas[5].id], new Date(), true, false)
        const D = al.crearSintesis('Mercado', 'plan D', [notas[6].id, notas[7].id], new Date(), true, false)
        al.darPorHecho(D.id, true)
        const M = al.crearCumbre('Cocina', 'plan M', [A.id, B.id, C.id, D.id], false)
        igual([M.uniones, M.espera, avisos], [[D.id], [A.id, B.id, C.id], 0])
        const ahora = (): Sintesis => al.galaxia().sintesis!.find((s) => s.id === M.id)!
        // Concluir su desarrollo.
        al.ponerProyecto(A.id, dir)
        al.terminarProyecto(A.id, true)
        igual([ahora().uniones, ahora().espera, avisos], [[D.id, A.id], [B.id, C.id], 1], 'concluido')
        igual(al.sacarFusiones(), [{ nexo: 'Huerto', supernexo: 'Cocina' }])
        igual(al.sacarFusiones(), [], 'se avisa una vez')
        // Darlo por hecho.
        al.darPorHecho(B.id, true)
        igual([ahora().uniones, ahora().espera, ahora().plegada], [[D.id, A.id, B.id], [C.id], true], 'dado por hecho; aún queda uno')
        // Marcar hecho su último nodo pendiente: el último en espera; el supernexo se pliega con todas dentro.
        al.marcarHecha(notas[4].id, true)
        igual(ahora().espera, [C.id], 'con un nodo pendiente, sigue en espera')
        al.marcarHecha(notas[5].id, true)
        igual([ahora().uniones, ahora().espera, ahora().plegada, ahora().de.length], [[D.id, A.id, B.id, C.id], undefined, true, 8])
        igual(al.sacarFusiones().map((f) => f.nexo), ['Recetario', 'Despensa'])
        igual(avisos, 3)
        igual(todoAcabado(ahora(), al.galaxia()), true, 'acabado: con su ✓')
        // Si al arrancar hay uno maduro aún en espera (cerrado fuera de la app), se fusiona y queda por avisar.
        writeFileSync(join(dir, 'uniones', `${M.id}.md`), sintesisAArchivo({ ...ahora(), uniones: [D.id, A.id, B.id], espera: [C.id], plegada: undefined }))
        const otra = new Almacen(dir)
        igual([otra.galaxia().sintesis!.find((s) => s.id === M.id)?.uniones, otra.sacarFusiones()], [[D.id, A.id, B.id, C.id], [{ nexo: 'Despensa', supernexo: 'Cocina' }]])
      } finally {
        rmSync(dir, { recursive: true, force: true })
      }
    })
    await prueba('destinos (19/12, «Ciclo de vida del nexo»): ni a un nexo concluido ni a uno absorbido; a uno en espera, sí', () => {
      const idea = (id: string, sub?: string): Idea => ({ id, texto: id, fecha: '2026-12-01T00:00:00Z', temas: ['t'], subtemas: sub ? { t: sub } : {} })
      const n = (id: string, de: string[], mas: Partial<Sintesis> = {}): Sintesis => ({ id, titulo: id, texto: '', fecha: '2026-12-01T00:00:00Z', de, auto: true, ...mas })
      // A: absorbido por S aunque se reanudó (abierto); B: hijo en espera de S; C: concluido; D: suelto y abierto.
      const A = n('A', ['a1', 'a2'])
      const B = n('B', ['b1', 'b2'])
      const C = n('C', ['c1', 'c2'], { proyecto: { carpeta: 'x', desde: '2026-12-01T00:00:00Z', terminado: '2026-12-02T00:00:00Z' } })
      const D = n('D', ['d1', 'd2'])
      const S = n('S', ['a1', 'a2'], { uniones: ['A'], espera: ['B'] })
      const ideas = ['a1', 'a2', 'b1', 'b2', 'c1', 'c2', 'd1', 'd2', 'x'].map((id) => idea(id))
      const h = (a: string, b: string): Hilo => ({ a, b, motivo: '' })
      const base: Galaxia = { ideas, temas: [{ id: 't', nombre: 'T', color: '#888', subtemas: [] }], sintesis: [A, B, C, D, S], hilos: [h('a1', 'a2'), h('b1', 'b2'), h('c1', 'c2'), h('d1', 'd2')] }
      igual([...notasCongeladas(base)].sort(), ['a1', 'a2', 'c1', 'c2'])
      // Una nota nueva con hilos a uno de ellos: solo entra en el que aún es destino.
      const con = (otra: string): Galaxia => ({ ...base, hilos: [...base.hilos!, h('x', otra)] })
      const entra = (otra: string): string[] => planUniones(con(otra), () => false).rehacer.filter((r) => r.de.includes('x')).map((r) => r.id)
      igual([entra('a1'), entra('b1'), entra('c1'), entra('d1')], [[], ['B'], [], ['D']])
      cierto(!planUniones(con('a1'), () => false).retirar.includes('A'), 'el absorbido no se retira')
      // Nexos de subcategoría: el absorbido no crece; el hijo en espera, sí.
      const rama = (dueño: 'A' | 'B'): Galaxia => {
        const subIdeas = [idea('p1', 's'), idea('p2', 's'), idea('p3', 's')]
        const R = n('R', ['p1', 'p2'], { rama: 't/s', auto: true })
        const T: Sintesis = dueño === 'A' ? n('T', ['p1', 'p2'], { uniones: ['R'], espera: ['B'] }) : n('T', [], { uniones: [], espera: ['R', 'B'] })
        return { ideas: [...ideas, ...subIdeas], temas: [{ id: 't', nombre: 'T', color: '#888', subtemas: [{ id: 's', nombre: 'S' }] }], sintesis: [B, R, T] }
      }
      igual(ramasParaNexo(rama('A')).map((r) => r.rama), [], 'absorbido: no crece ni sale otro')
      igual(ramasParaNexo(rama('B')).map((r) => [r.rama, r.nexo?.id, r.nodos.map((x) => x.id)]), [['t/s', 'R', ['p3']]])
    })
  }
}
