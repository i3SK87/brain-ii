import { ganador } from '../src/shared/sonido'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { Almacen } from '../src/main/almacen'
import { MAX_GRUPO, notasCongeladas, objetivoDe, planUniones, planVacio, ramasParaNexo } from '../src/shared/red'
import { avisoDeNovedades } from '../src/shared/novedades'
import type { Galaxia, Hilo, Idea, Sintesis } from '../src/shared/tipos'
import { interpretarRamas, interpretarRevision } from '../src/main/red'
import { AlmacenAjustes } from '../src/main/ajustes'
import { argumentosClaude, argumentosPara, ponerEsfuerzos } from '../src/main/modelos'
import { carpeta, cierto, igual, prueba } from './ayudas'

export async function pruebasUniones(): Promise<void> {
  console.log('Uniones y la red')
  await prueba('las uniones siguen a sus notas: al borrar o editar una, se marcan para rehacerse', () => {
    const al = new Almacen(join(carpeta, 'desfasadas'))
    const t0 = new Date('2026-12-15T10:00:00Z')
    const ns = ['Café de Brasil', 'Café de Colombia', 'Moler más fino', 'Agua a 92 grados'].map((t) => al.guardar(t, t0))
    const u = al.crearSintesis('Diario de cafés', 'Plan', ns.map((n) => n.id), t0, true, true)
    const marca = (): string | undefined => al.galaxia().sintesis!.find((s) => s.id === u.id)?.desfasada
    igual(marca(), undefined, 'recién hecha, al día')
    // Editar sin cambiar el texto no la toca; cambiándolo, sí (y la nota queda por revisar en la red).
    al.editar(ns[2].id, 'Moler más fino', new Date('2026-12-15T10:01:00Z'))
    igual(marca(), undefined, 'mismo texto')
    al.editar(ns[2].id, 'Moler más grueso', new Date('2026-12-15T10:02:00Z'))
    igual(marca(), '2026-12-15T10:02:00.000Z')
    // Rehecha con esa marca: al día. Si cambió entretanto (otra marca), sigue desfasada.
    al.rehacerSintesis(u.id, 'Diario de cafés', 'Plan nuevo', ns.map((n) => n.id), true, '2026-12-15T10:00:00.000Z')
    igual(marca(), '2026-12-15T10:02:00.000Z', 'cambió mientras se rehacía')
    al.rehacerSintesis(u.id, 'Diario de cafés', 'Plan nuevo', ns.map((n) => n.id), true, '2026-12-15T10:02:00.000Z')
    igual(marca(), undefined, 'rehecha')
    // Borrar una: sale de la unión, que queda marcada (y se lee igual del disco).
    al.borrar(ns[0].id, new Date('2026-12-15T10:03:00Z'))
    const leida = new Almacen(join(carpeta, 'desfasadas')).galaxia().sintesis!.find((s) => s.id === u.id)!
    igual([leida.de.length, leida.desfasada], [3, '2026-12-15T10:03:00.000Z'])
    // Retirada: a la papelera, pero no rechazada (puede volver a salir).
    al.retirarUnion(u.id)
    cierto(!al.galaxia().sintesis!.some((s) => s.id === u.id), 'fuera de la red')
    cierto(al.verPapelera().some((e) => e.id === u.id && e.union), 'en la papelera')
    cierto(!al.grupoDescartado(ns.slice(1).map((n) => n.id)), 'no cuenta como rechazada')
  })

  await prueba('un nexo retirado por quedarse corto vuelve con sus nodos; el que borró él, no (21/12)', () => {
    const al = new Almacen(join(carpeta, 'vuelve-con-sus-nodos'))
    const t0 = new Date('2026-12-21T10:00:00Z')
    const [a, b, c] = ['Tomates', 'Riego', 'Compost'].map((x) => al.guardar(`#Huerto# ${x}`, t0))
    const u = al.crearSintesis('Huerto', 'Plan', [a.id, b.id, c.id], t0, true)
    // Se borran los tres y la red lo retira (con menos de dos, fuera).
    al.borrar(a.id, t0)
    al.borrar(b.id, t0)
    al.borrar(c.id, t0)
    al.retirarUnion(u.id, t0)
    // Recuperando uno aún no tiene dos: se queda en la papelera esperando, sin quejarse.
    igual(al.recuperar([b.id]), { ideas: al.galaxia().ideas.filter((i) => i.id === b.id), uniones: 0, sinNotas: 0 }, 'uno solo no basta')
    cierto(al.verPapelera().some((e) => e.id === u.id), 'sigue en la papelera')
    // Con el segundo, vuelve el mismo, con su título y su texto.
    igual(al.recuperar([c.id]).uniones, 1, 'con dos, vuelve')
    const vuelto = al.galaxia().sintesis!.find((s) => s.id === u.id)!
    igual([vuelto.titulo, vuelto.texto, [...vuelto.de].sort()], ['Huerto', 'Plan', [b.id, c.id].sort()])
    // El tercero, recuperado luego, entra en él.
    al.recuperar([a.id])
    igual([...al.galaxia().sintesis!.find((s) => s.id === u.id)!.de].sort(), [a.id, b.id, c.id].sort(), 'y el tercero, dentro')
    // Uno que borró él no vuelve al recuperar un nodo suyo: lo dijo que no.
    const v = al.crearSintesis('Otro', 'Plan', [b.id, c.id], t0, true)
    al.sacarDeNexos([b.id, c.id], v.id, t0)
    al.borrarSintesis(v.id, t0)
    al.borrar(b.id, t0)
    igual(al.recuperar([b.id]).uniones, 0, 'el borrado a mano no vuelve solo')
    cierto(al.verPapelera().some((e) => e.id === v.id), 'se queda en la papelera')
  })

  await prueba('la red sigue a una nota que cambia: revisar hilos; sus propuestas no se repiensan solas', () => {
    const al = new Almacen(join(carpeta, 'revisar'))
    const t0 = new Date('2026-12-15T10:00:00Z')
    const [a, b, c, d] = ['Arreglar la bici', 'Comprar cámara de 28', 'Ruta del domingo', 'Hacer pan'].map((t) => al.guardar(t, t0))
    al.aplicar([a, b, c, d].map((n) => ({ id: n.id, temas: [{ tema: 'Cosas', subtema: '' }] })))
    al.ponerHilos([{ a: a.id, b: b.id, motivo: 'la cámara es de la bici' }, { a: a.id, b: c.id, motivo: 'sin bici no hay ruta' }])
    al.ponerPropuestas(a.id, [{ texto: 'Mirar las pastillas de freno', motivo: 'siguiente paso' }])
    igual(al.hilosPorRevisar(), [], 'nada por revisar')
    al.editar(a.id, 'Arreglar la bici y llevarla a la ruta del domingo')
    igual(al.hilosPorRevisar(), [a.id], 'sus hilos, por revisar')
    igual(al.galaxia().propuestas?.[a.id], undefined, 'las viejas, fuera: las pide él otra vez')
    // Lo que diga Claude: sigue el de la ruta, se va el de la cámara, uno nuevo con el pan (las ramas no se tocan).
    al.ponerHilos([{ a: a.id, b: d.id, motivo: 'rama', rama: true }])
    const r = al.revisarHilos(a.id, [c.id], [{ a: a.id, b: d.id, motivo: 'repetido' }])
    igual(r, { quitados: 1, puestos: 0 }, 'ya estaba unida al pan por la rama')
    const suyos = (al.galaxia().hilos ?? []).filter((h) => h.a === a.id || h.b === a.id).map((h) => (h.a === a.id ? h.b : h.a)).sort()
    igual(suyos, [c.id, d.id].sort())
    al.revisada(a.id)
    igual(new Almacen(join(carpeta, 'revisar')).hilosPorRevisar(), [], 'guardado')
    // Reclasificar también la manda revisar (cuando tenga su tema nuevo).
    al.reclasificar(b.id)
    igual(al.hilosPorRevisar(), [], 'aún sin clasificar del todo')
    al.aplicar([{ id: b.id, temas: [{ tema: 'Bici', subtema: '' }] }])
    igual(al.hilosPorRevisar(), [b.id], 'ya clasificada: a revisar')
    // Lo que Claude dice se filtra: solo hilos que tenía, y nuevos con ideas de la lista.
    const nota = { id: 'n', texto: 'x' }
    const salida = JSON.stringify({ type: 'result', is_error: false, structured_output: { siguen: ['p', 'inventada'], nuevos: [{ con: 'q', motivo: 'Algo' }, { con: 'p', motivo: 'ya la tenía' }, { con: 'n', motivo: 'ella misma' }, { con: 'zz', motivo: 'no está' }] } })
    igual(interpretarRevision(salida, nota, [{ con: 'p', texto: 'p', motivo: 'm' }], [{ id: 'q', texto: 'q' }]), { siguen: ['p'], nuevos: [{ a: 'n', b: 'q', motivo: 'Algo' }] })
  })

  await prueba('sonidos: lo que coincide suena una vez, lo más importante', () => {
    igual(ganador(['clic', 'abrir', 'entrar']), 'entrar', 'entrar en un nexo y abrir su panel: entrar')
    igual(ganador(['clic', 'hecho']), 'hecho', 'el clic de «Hecho» no tapa el hecho')
    igual(ganador(['cerrar', 'clic']), 'cerrar')
    igual(ganador([]), undefined)
  })
  await prueba('plan de uniones: crecer, partirse, juntarse, núcleo de los cúmulos grandes', () => {
    const idea = (id: string, f = '2026-12-01T00:00:00Z'): Idea => ({ id, texto: id, fecha: f, temas: ['t'], subtemas: {} })
    const hilo = (a: string, b: string): Hilo => ({ a, b, motivo: 'm' })
    const cadena = (ids: string[]): Hilo[] => ids.slice(1).map((id, k) => hilo(ids[k], id))
    const sin = (): boolean => false
    const union = (id: string, de: string[], extra: Partial<Sintesis> = {}): Sintesis => ({ id, titulo: id, texto: 'x', fecha: '2026-12-01T00:00:00Z', de, auto: true, ...extra })
    const g = (ideas: string[], hilos: Hilo[], sintesis: Sintesis[]): Galaxia => ({ ideas: ideas.map((x) => idea(x)), temas: [], hilos, sintesis })
    // Con todo hecho, no nace ningún nexo (18/12); con una por hacer, sí.
    const hechas = (ids: string[], pendiente?: string): Galaxia => ({ ...g(ids, cadena(ids), []), ideas: ids.map((x) => ({ ...idea(x), ...(x === pendiente ? {} : { hecha: true }) })) })
    igual(planUniones(hechas(['a', 'b', 'c']), sin).crear, [], 'de lo hecho no nace un nexo')
    igual(planUniones(hechas(['a', 'b', 'c'], 'b'), sin).crear.length, 1, 'con algo por hacer, sí')
    // Un nexo con todos sus nodos hechos está cerrado (18/12): no se rehace aunque se le pegue una nota.
    const cerrado: Galaxia = { ...hechas(['a', 'b', 'c']), sintesis: [union('U', ['a', 'b', 'c'], { desfasada: 'x' })] }
    igual(planUniones(cerrado, sin).rehacer, [], 'hecho, no se rehace')
    cierto(notasCongeladas(cerrado).has('a'), 'sus notas, congeladas')
    // Al día: nada.
    cierto(planVacio(planUniones(g(['a', 'b', 'c'], cadena(['a', 'b', 'c']), [union('U', ['a', 'b', 'c'])]), sin)), 'al día')
    // Creció: se rehace con todo el grupo.
    igual(planUniones(g(['a', 'b', 'c', 'd'], cadena(['a', 'b', 'c', 'd']), [union('U', ['a', 'b', 'c'])]), sin).rehacer, [{ id: 'U', de: ['a', 'b', 'c', 'd'] }])
    // Una nota editada (desfasada) con el mismo grupo: se rehace igual. También las retocadas a mano.
    igual(planUniones(g(['a', 'b', 'c'], cadena(['a', 'b', 'c']), [union('U', ['a', 'b', 'c'], { desfasada: 'x', editada: true })]), sin).rehacer, [{ id: 'U', de: ['a', 'b', 'c'] }])
    // Se partió (sin el puente): se queda con una mitad y la otra tiene unión nueva.
    const partida = planUniones(g(['a', 'b', 'c', 'd', 'e', 'f'], [...cadena(['a', 'b', 'c']), ...cadena(['d', 'e', 'f'])], [union('U', ['a', 'b', 'c', 'd', 'e', 'f'])]), sin)
    igual(partida.rehacer.length, 1)
    igual(partida.crear.length, 1)
    igual([...partida.rehacer[0].de, ...partida.crear[0].de].sort(), ['a', 'b', 'c', 'd', 'e', 'f'])
    // Sin grupo (menos de 3): 3 para nacer, 2 para seguir vivo (21/12, él). Con dos de sus nodos se queda, y se
    // reconfigura si alguno se borró o editó; con uno, fuera.
    cierto(planVacio(planUniones(g(['a', 'b'], cadena(['a', 'b']), [union('U', ['a', 'b'])]), sin)), 'con dos, al día, se queda como está')
    igual(planUniones(g(['a', 'b'], cadena(['a', 'b']), [union('U', ['a', 'b', 'c'], { desfasada: 'x' })]), sin), { rehacer: [{ id: 'U', de: ['a', 'b'] }], retirar: [], crear: [] }, 'con uno borrado, se reconfigura con los dos')
    igual(planUniones(g(['a', 'b'], [], [union('U', ['a', 'b', 'c'], { desfasada: 'x' })]), sin).rehacer, [{ id: 'U', de: ['a', 'b'] }], 'aunque el borrado fuera el que los unía')
    igual(planUniones(g(['a'], [], [union('U', ['a', 'b', 'c'], { desfasada: 'x' })]), sin).retirar, ['U'], 'con uno solo, fuera')
    const conProyecto = planUniones(g(['a', 'b'], cadena(['a', 'b']), [union('U', ['a', 'b'], { proyecto: { carpeta: 'C:\\p', desde: 'x' }, desfasada: 'x' })]), sin)
    igual([conProyecto.retirar, conProyecto.rehacer], [[], [{ id: 'U', de: ['a', 'b'] }]])
    // Dos grupos que se juntan: no se funden (16/12); cada una se queda con lo suyo.
    const juntas = planUniones(g(['a', 'b', 'c', 'd', 'e', 'f', 'h'], cadena(['a', 'b', 'c', 'd', 'e', 'f', 'h']), [union('U', ['a', 'b', 'c', 'd']), union('V', ['e', 'f', 'h'])]), sin)
    igual([juntas.rehacer, juntas.retirar, juntas.crear], [[], [], []])
    // Las que llegan van con la que tienen más cerca por sus hilos.
    const conNuevas = planUniones(g(['a', 'b', 'c', 'd', 'x', 'e', 'f', 'h', 'y'], cadena(['a', 'b', 'c', 'd', 'x', 'e', 'f', 'h', 'y']), [union('U', ['a', 'b', 'c', 'd']), union('V', ['e', 'f', 'h'])]), sin)
    igual([conNuevas.rehacer, conNuevas.retirar], [[{ id: 'U', de: ['a', 'b', 'c', 'd', 'x'] }, { id: 'V', de: ['e', 'f', 'h', 'y'] }], []])
    // Una nota que llega por un hilo puente va con el nexo de su categoría, aunque el otro esté más cerca (17/12).
    const dosTemas: Galaxia = {
      ideas: [...['a', 'b', 'c', 'z', 'p'].map((x) => ({ ...idea(x), temas: ['brain'] })), ...['d', 'e', 'f'].map((x) => ({ ...idea(x), temas: ['compras'] }))],
      temas: [],
      hilos: cadena(['a', 'b', 'c', 'z', 'p', 'd', 'e', 'f']),
      sintesis: [union('B', ['a', 'b', 'c']), union('C', ['d', 'e', 'f'])]
    }
    const puente = planUniones(dosTemas, sin)
    igual([puente.rehacer.map((r) => [r.id, [...r.de].sort()]), puente.retirar], [[['B', ['a', 'b', 'c', 'p', 'z']]], []], 'p, de BRAIN, con B aunque C esté más cerca')
    // Un nexo con el desarrollo concluido se congela (17/12): no crece, no se rehace, no se retira, y lo de al lado tiene su propio nexo.
    const concluida: Sintesis = { ...union('K', ['a', 'b', 'c']), proyecto: { carpeta: 'C:/k', desde: '2026-12-01T00:00:00.000Z', terminado: '2026-12-10T00:00:00.000Z' } }
    const alLado: Galaxia = { ideas: ['a', 'b', 'c', 'd', 'e', 'f'].map((x) => idea(x)), temas: [], hilos: cadena(['a', 'b', 'c', 'd', 'e', 'f']), sintesis: [concluida] }
    igual(planUniones(alLado, sin), { rehacer: [], retirar: [], crear: [{ de: ['d', 'e', 'f'], descartado: false }] }, 'K quieto; d, e y f, un nexo nuevo')
    cierto(planVacio(planUniones({ ...alLado, ideas: ['a', 'd'].map((x) => idea(x)), hilos: [] }, sin)), 'sin sus notas, K se queda')
    igual(planUniones({ ...alLado, sintesis: [{ ...concluida, desfasada: 'x' }] }, sin).rehacer, [], 'con una nota editada, K no se rehace')
    igual([...notasCongeladas(alLado)].sort(), ['a', 'b', 'c'])
    // Dos que comparten notas (17/12: un nodo, en un solo nexo): se quedan en la que más comparte; la otra, sin nada, se va.
    const compartidas = planUniones(g(['a', 'b', 'c', 'd'], cadena(['a', 'b', 'c', 'd']), [union('U', ['a', 'b', 'c', 'd']), union('V', ['b', 'c'])]), sin)
    igual([compartidas.rehacer, compartidas.retirar], [[], ['V']], 'compartidas: con U')
    // Un nexo de subcategoría (17/12) no sigue a los hilos: sus notas tienen dueño y no cuentan para los grupos.
    const conRama = planUniones(g(['a', 'b', 'c', 'd', 'e', 'f'], cadena(['a', 'b', 'c', 'd', 'e', 'f']), [union('R', ['a', 'b', 'c'], { rama: 't/s' })]), sin)
    igual(conRama, { rehacer: [], retirar: [], crear: [{ de: ['d', 'e', 'f'], descartado: false }] }, 'R quieto; d, e y f, otro nexo')
    igual(planUniones(g(['a', 'b'], [], [union('R', ['a', 'b', 'x'], { rama: 't/s', desfasada: 'x' })]), sin).rehacer, [{ id: 'R', de: ['a', 'b'] }], 'con una nota borrada, se rehace con las suyas')
    // Las subcategorías que Claude puede mirar: con tres candidatos sin nexo, o algún suelto si ya lo tiene; no se tocan los desarrollos.
    {
      const nodo = (id: string, sub: string): Idea => ({ id, texto: id, fecha: '2026-12-01T00:00:00Z', temas: ['t'], subtemas: { t: sub } })
      const base: Galaxia = {
        ideas: [nodo('a', 's'), nodo('b', 's'), nodo('c', 's'), nodo('d', 'u'), nodo('e', 'u'), nodo('p', 'u'), nodo('q', 'u')],
        temas: [{ id: 't', nombre: 'T', color: '#fff', subtemas: [{ id: 's', nombre: 'S' }, { id: 'u', nombre: 'U' }] } as Galaxia['temas'][number]],
        hilos: [],
        sintesis: [union('H', ['c', 'd']), union('P', ['p', 'q'], { proyecto: { carpeta: 'C:/p', desde: '2026-12-01T00:00:00Z' } })]
      }
      igual(ramasParaNexo(base).map((r) => [r.rama, r.nodos.map((n) => n.id + (n.enNexo ? '@' + n.enNexo : ''))]), [['t/s', ['a', 'b', 'c@H']]], 'S sí (c, en H, también cuenta); U no: e solo y p, q en un desarrollo')
      const ya: Galaxia = { ...base, sintesis: [union('RS', ['a', 'b', 'c'], { rama: 't/s' }), union('RU', ['d', 'e'], { rama: 't/u' }), base.sintesis![1]] }
      igual(ramasParaNexo(ya), [], 'con su nexo y sin sueltos, nada que mirar')
      igual(ramasParaNexo({ ...ya, ideas: [...ya.ideas, nodo('f', 's')] }).map((r) => [r.rama, r.nexo?.id, r.nodos.map((n) => n.id)]), [['t/s', 'RS', ['f']]], 'un suelto nuevo: a mirar si entra')
      const ramas = [{ rama: 't/s', categoria: 'T', subcategoria: 'S', nodos: [{ id: 'a', texto: 'a' }, { id: 'b', texto: 'b' }] }, { rama: 't/u', categoria: 'T', subcategoria: 'U', nodos: [{ id: 'a', texto: 'a' }, { id: 'd', texto: 'd' }] }]
      igual(interpretarRamas(JSON.stringify({ structured_output: { subcategorias: [{ rama: 't/s', nodos: ['a', 'b', 'zz'] }, { rama: 't/u', nodos: ['a', 'd'] }, { rama: 'x/y', nodos: ['a'] }] } }), ramas), [{ rama: 't/s', nodos: ['a', 'b'] }, { rama: 't/u', nodos: ['d'] }], 'ids de su lista; un nodo, en una sola')
    }
    // Un grupo nuevo sin unión: se crea; si se borró la suya, no (salvo «Pensar otra»).
    igual(planUniones(g(['a', 'b', 'c'], cadena(['a', 'b', 'c']), []), sin).crear, [{ de: ['a', 'b', 'c'], descartado: false }])
    igual(planUniones(g(['a', 'b', 'c'], cadena(['a', 'b', 'c']), []), () => true).crear, [])
    igual(planUniones(g(['a', 'b', 'c'], cadena(['a', 'b', 'c']), []), () => true, true).crear, [{ de: ['a', 'b', 'c'], descartado: true }])
    // Las hechas a mano: solo si cambió alguna nota, con las que quedan.
    igual(planUniones(g(['a', 'b', 'c'], [], [union('M', ['a', 'b', 'x'], { auto: false, desfasada: 'x' })]), sin).rehacer, [{ id: 'M', de: ['a', 'b'] }])
    cierto(planVacio(planUniones(g(['a', 'b', 'c'], [], [union('M', ['a', 'b'], { auto: false })]), sin)), 'a mano y al día')
    // Un cúmulo de 14: su unión, con el núcleo (las más enlazadas), y no se mueve por poco.
    const ids = Array.from({ length: 14 }, (_, k) => `n${k}`)
    const estrella = ids.slice(1).map((id) => hilo('n0', id))
    const grande = g(ids, [...estrella, hilo('n1', 'n2'), hilo('n3', 'n4')], [])
    const nucleo = objetivoDe(grande, ids)
    igual(nucleo.length, MAX_GRUPO)
    cierto(['n0', 'n1', 'n2', 'n3', 'n4'].every((x) => nucleo.includes(x)), 'las más enlazadas, dentro')
    igual(planUniones(grande, sin).crear, [{ de: nucleo, descartado: false }])
    const casi = [...nucleo.slice(0, MAX_GRUPO - 2), ...ids.filter((x) => !nucleo.includes(x)).slice(0, 2)]
    cierto(planVacio(planUniones({ ...grande, sintesis: [union('G', casi)] }, sin)), 'dos notas de diferencia: se queda')
  })

  await prueba('esfuerzo: cada tarea con el suyo, en las llamadas y guardado', () => {
    igual(argumentosClaude('haiku', {}).includes('--effort'), false, 'sin decir, no se pasa')
    const args = argumentosClaude('haiku', {}, 'low')
    igual(args.slice(args.indexOf('--effort'), args.indexOf('--effort') + 2), ['--effort', 'low'])
    const dir = join(carpeta, 'ajustes-esfuerzo')
    mkdirSync(dir, { recursive: true })
    igual([new AlmacenAjustes(dir).get().esfuerzoOrdenar, new AlmacenAjustes(dir).get().esfuerzoPensar], ['low', 'high'], 'de serie')
    new AlmacenAjustes(dir).poner({ esfuerzoPensar: 'max' })
    writeFileSync(join(dir, 'ajustes.json'), JSON.stringify({ ...JSON.parse(readFileSync(join(dir, 'ajustes.json'), 'utf8')), esfuerzoOrdenar: 'muchísimo' }))
    igual([new AlmacenAjustes(dir).get().esfuerzoOrdenar, new AlmacenAjustes(dir).get().esfuerzoPensar], ['low', 'max'], 'lo raro se ignora')
    ponerEsfuerzos({ pensar: 'medium' })
    const p = argumentosPara('pensar', {})
    igual(p[p.indexOf('--effort') + 1], 'medium')
    ponerEsfuerzos({ pensar: 'high' })
  })

  await prueba('avisos de la red: uno por tanda, solo uniones nuevas y desarrollos', () => {
    igual(avisoDeNovedades([]), null)
    igual(avisoDeNovedades([{ tipo: 'union', id: 'u', titulo: 'Diario de cafés' }]), { titulo: 'Nexo nuevo', cuerpo: '«Diario de cafés»', abrir: 'union:u' })
    igual(avisoDeNovedades([{ tipo: 'union', id: 'u', titulo: 'Diario de cafés', app: true }])!.titulo, 'Nexo nuevo · se puede desarrollar')
    igual(avisoDeNovedades([{ tipo: 'app', id: 'u', titulo: 'Diario' }]), { titulo: 'Se puede desarrollar', cuerpo: '«Diario»', abrir: 'union:u' })
    // Varias: un aviso, y abre la unión nueva antes que la que ya había. Lo repetido cuenta una vez.
    const varias = avisoDeNovedades([
      { tipo: 'app', id: 'u0', titulo: 'Huerto' },
      { tipo: 'union', id: 'u1', titulo: 'Diario de cafés', app: true },
      { tipo: 'app', id: 'u1', titulo: 'Diario de cafés' }
    ])!
    igual(varias, { titulo: 'La red ha crecido', cuerpo: 'Nexo nuevo: «Diario de cafés»\n2 se pueden desarrollar', abrir: 'union:u1' })
    cierto(avisoDeNovedades([{ tipo: 'union', id: 'n', titulo: 'a'.repeat(100) }])!.cuerpo.length < 80, 'título largo, recortado')
  })
}
