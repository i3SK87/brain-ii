import type { Galaxia } from '../src/shared/tipos'
import { conAbsorbidosEnSuSitio, conHuecosVacios, huecosDeBorrados, piezasQueSeFueron, recienAbsorbidos, conLosQueSeVan, nodosQueSeFueron, esEnlaceWeb, nexoHecho, nexosEnFila, nexosQueSeFueron, sinCategorias, sinHechas, trozosConEnlaces } from '../src/shared/vista'
import { casaDeNexo, escena } from '../src/shared/galaxia'
import { cierto, igual, prueba } from './ayudas'

export async function pruebasOcultarYEnlaces(): Promise<void> {
  console.log('Ocultar las hechas y enlaces')
  {
    const g: Galaxia = {
      temas: [
        { id: 'casa', nombre: 'Casa', color: '#fff', subtemas: [{ id: 'luz', nombre: 'Luz' }, { id: 'agua', nombre: 'Agua' }] },
        { id: 'viaje', nombre: 'Viaje', color: '#fff', subtemas: [] }
      ],
      ideas: [
        { id: 'a', texto: 'Bombilla', fecha: '2026-12-01T10:00:00.000Z', temas: ['casa'], subtemas: { casa: 'luz' } },
        { id: 'b', texto: 'Grifo', fecha: '2026-12-01T10:00:00.000Z', temas: ['casa'], subtemas: { casa: 'agua' }, hecha: true },
        { id: 'c', texto: 'Billetes', fecha: '2026-12-01T10:00:00.000Z', temas: ['viaje'], subtemas: {}, hecha: true }
      ]
    }
    await prueba('ocultar categorías: nodos, hilos y nexos solo con lo que se ve (21/12)', () => {
      const f = '2026-12-02T10:00:00.000Z'
      const conRed: Galaxia = {
        ...g,
        ideas: [...g.ideas, { id: 'd', texto: 'Maleta', fecha: f, temas: ['viaje', 'casa'], subtemas: { casa: 'luz' } }, { id: 'e', texto: 'Suelta', fecha: f, temas: [], subtemas: {} }],
        hilos: [{ a: 'a', b: 'c', motivo: 'x' }, { a: 'a', b: 'd', motivo: 'y' }],
        sintesis: [
          { id: 'mixto', titulo: 'Mixto', texto: '', fecha: f, de: ['a', 'c'] },
          { id: 'fuera', titulo: 'Fuera', texto: '', fecha: f, de: ['c'] },
          { id: 'otro', titulo: 'Otro', texto: '', fecha: f, de: ['a', 'b'] },
          { id: 'super', titulo: 'Super', texto: '', fecha: f, de: ['a', 'b', 'c'], uniones: ['otro', 'fuera'] }
        ],
        enlaces: [{ a: 'mixto', b: 'fuera', motivo: 'z' }, { a: 'mixto', b: 'otro', motivo: 'z' }]
      }
      igual(sinCategorias(conRed, new Set()), conRed, 'sin nada oculto, tal cual')
      const v = sinCategorias(conRed, new Set(['viaje']))
      igual(v.temas.map((t) => t.id), ['casa'])
      igual(v.ideas.map((i) => i.id), ['a', 'b', 'd', 'e'], 'la de dos categorías y la sin clasificar se quedan')
      igual(v.ideas.find((i) => i.id === 'd')!.temas, ['casa'])
      igual(v.hilos!.map((h) => h.b), ['d'])
      igual(v.sintesis!.map((s) => [s.id, s.de, s.uniones]), [['mixto', ['a'], undefined], ['otro', ['a', 'b'], undefined], ['super', ['a', 'b'], ['otro']]])
      igual(v.enlaces!.map((e) => e.b), ['otro'])
      igual(conRed.ideas.find((i) => i.id === 'd')!.temas, ['viaje', 'casa'], 'la red de verdad no se toca')
    })
    await prueba('un nexo que la red quita sola sigue a la vista hasta que revienta; el borrado a mano, no (22/12)', () => {
      const f = '2026-12-02T10:00:00.000Z'
      const antes: Galaxia = {
        ...g,
        sintesis: [
          { id: 'corto', titulo: 'Corto', texto: '', fecha: f, de: ['a', 'b'] },
          { id: 'sigue', titulo: 'Sigue', texto: '', fecha: f, de: ['b', 'c'] },
          { id: 'borrado', titulo: 'Borrado', texto: '', fecha: f, de: ['a', 'c'] },
          { id: 'mayor', titulo: 'Mayor', texto: '', fecha: f, de: ['a', 'b', 'c'], uniones: ['corto', 'sigue'] }
        ],
        enlaces: [{ a: 'corto', b: 'sigue', motivo: 'x' }, { a: 'sigue', b: 'borrado', motivo: 'y' }]
      }
      const ahora: Galaxia = { ...antes, ideas: g.ideas.filter((i) => i.id !== 'a'), sintesis: [antes.sintesis![1]], enlaces: [] }
      const idos = nexosQueSeFueron(antes, ahora, new Set(['borrado']))
      igual(idos.map((x) => [x.s.id, x.enlaces.length]), [['corto', 1], ['mayor', 0]], 'el borrado a mano ya se despidió')
      const v = conLosQueSeVan(ahora, new Map(idos.map((x) => [x.s.id, x])))
      igual(v.sintesis!.map((s) => [s.id, s.de, s.uniones]), [['sigue', ['b', 'c'], undefined], ['corto', ['b'], undefined], ['mayor', ['b', 'c'], ['corto', 'sigue']]], 'con los nodos que les quedan')
      igual(v.enlaces!.map((e) => `${e.a}|${e.b}`), ['corto|sigue'], 'y su línea dorada a lo que sigue')
      igual(conLosQueSeVan(ahora, new Map()), ahora, 'sin ninguno, la red tal cual')
      igual(conLosQueSeVan(antes, new Map(idos.map((x) => [x.s.id, x]))).sintesis!.length, 4, 'si vuelve a estar, no se repite')
    })
    await prueba('el sitio de un nexo que se ha ido se queda vacío: lo de alrededor no se mueve (22/12)', () => {
      const f = (d: number): string => `2026-12-0${d}T10:00:00.000Z`
      const n = (id: string, d: number, de: string[]) => ({ id, titulo: id, texto: '', fecha: f(d), de })
      const ideas = ['p', 'q', 'r', 's', 't', 'u'].map((id) => ({ id, texto: id, fecha: f(1), temas: ['casa'], subtemas: {} }))
      const antes: Galaxia = { ...g, ideas, sintesis: [n('uno', 2, ['p', 'q']), n('dos', 3, ['r', 's']), n('tres', 4, ['t', 'u'])] }
      const reloj = { t: 0, giro: 0, fases: {}, abiertos: {} }
      const sitio = (x: Galaxia, id: string) => escena({ galaxia: x, reloj, foco: null, camara: { x: 0, y: 0, z: 1 }, llegadas: {} }).huecos.find((h) => h.id === id)
      igual(casaDeNexo(antes, 'dos'), 'casa')
      const ahora: Galaxia = { ...antes, sintesis: [antes.sintesis![0], antes.sintesis![2]] }
      const vacios = new Map([['dos', { ...antes.sintesis![1], vacio: 'casa' }]])
      const v = conHuecosVacios(ahora, vacios)
      igual(v.sintesis!.map((s) => [s.id, s.de]), [['uno', ['p', 'q']], ['tres', ['t', 'u']], ['dos', []]], 'el vacío, sin nodos')
      const t0 = sitio(antes, 'tres')!
      const t1 = sitio(v, 'tres')!
      igual([Math.round(t1.x), Math.round(t1.y)], [Math.round(t0.x), Math.round(t0.y)], 'el de al lado sigue en su sitio')
      cierto(sitio(ahora, 'tres')!.x !== t0.x || sitio(ahora, 'tres')!.y !== t0.y, 'sin el vacío, se habría movido')
      igual(conHuecosVacios(ahora, new Map()), ahora, 'sin vacíos, tal cual')
      igual(conHuecosVacios({ ...ahora, temas: [] }, vacios).sintesis!.length, 2, 'sin su categoría, no ocupa nada')
    })
    await prueba('al borrar a mano un nexo de un supernexo, ni el supernexo ni los demás nexos se mueven (23/12)', () => {
      const f = (d: number): string => `2026-12-0${d}T10:00:00.000Z`
      const idea = (id: string, tema: string) => ({ id, texto: id, fecha: f(1), temas: [tema], subtemas: {} })
      const ideas = [...['p', 'q', 'r', 's', 'x', 'y'].map((id) => idea(id, 'viaje')), idea('t', 'casa'), idea('u', 'casa')]
      const n = (id: string, d: number, de: string[]) => ({ id, titulo: id, texto: '', fecha: f(d), de })
      // Dos piezas en Viaje y una en Casa: vive en Viaje. Sin una de las dos, empata, y Casa va antes.
      const sup = { ...n('sup', 6, []), uniones: [] as string[], espera: ['v1', 'v2', 'c1'] }
      const antes: Galaxia = { ...g, ideas, sintesis: [n('v1', 2, ['p', 'q']), n('v2', 3, ['r', 's']), n('c1', 4, ['t', 'u']), n('suelto', 5, ['x', 'y']), sup] }
      const ahora: Galaxia = { ...antes, sintesis: [...antes.sintesis!.slice(1, 4), { ...sup, espera: ['v2', 'c1'] }] }
      igual([casaDeNexo(antes, 'sup'), casaDeNexo(ahora, 'sup')], ['viaje', 'casa'], 'sin guardar su sitio, cambiaría de categoría')
      const reloj = { t: 0, giro: 0, fases: {}, abiertos: {} }
      const huecos = (x: Galaxia) => new Map(escena({ galaxia: x, reloj, foco: null, camara: { x: 0, y: 0, z: 1 }, llegadas: {} }).huecos.map((h) => [h.id, [Math.round(h.x), Math.round(h.y)]]))
      const vacios = huecosDeBorrados(antes, ahora, new Set(['v1']))
      igual([...vacios].map(([id, s]) => [id, s.vacio]), [['v1', 'viaje']], 'el borrado deja su hueco')
      igual(huecosDeBorrados(antes, ahora, new Set()).size, 0, 'el que quita la red sola lo deja al reventar')
      const piezas = piezasQueSeFueron(antes, ahora)
      igual([...piezas], [['sup', { uniones: [], espera: ['v1'], plegada: undefined }]])
      const v = conHuecosVacios(ahora, vacios, new Map(), piezas)
      const [a, b] = [huecos(antes), huecos(v)]
      for (const id of ['v2', 'c1', 'suelto', 'sup']) igual(b.get(id), a.get(id), `${id}, donde estaba`)
      igual(ahora.sintesis!.find((s) => s.id === 'sup')!.espera, ['v2', 'c1'], 'la red de verdad no se toca')
      igual(piezasQueSeFueron(ahora, ahora).size, 0, 'sin borrar nada, nada que guardar')
    })
    await prueba('al borrar un nexo ya absorbido, su supernexo no cambia de categoría (23/12)', () => {
      const f = (d: number): string => `2026-12-0${d}T10:00:00.000Z`
      const idea = (id: string, tema: string, hecha = false) => ({ id, texto: id, fecha: f(1), temas: [tema], subtemas: {}, hecha })
      const n = (id: string, d: number, de: string[]) => ({ id, titulo: id, texto: '', fecha: f(d), de })
      const sup = { ...n('sup', 6, ['p', 'q']), uniones: ['v1'], espera: ['v2', 'c1'], plegada: true }
      const antes: Galaxia = {
        ...g,
        ideas: [idea('p', 'viaje', true), idea('q', 'viaje', true), idea('r', 'viaje'), idea('s', 'viaje'), idea('t', 'casa'), idea('u', 'casa')],
        sintesis: [n('v1', 2, ['p', 'q']), n('v2', 3, ['r', 's']), n('c1', 4, ['t', 'u']), sup]
      }
      const ahora: Galaxia = { ...antes, sintesis: [...antes.sintesis!.slice(1, 3), { ...sup, de: [], uniones: [], espera: ['v2', 'c1'], plegada: undefined }] }
      const v = conHuecosVacios(ahora, huecosDeBorrados(antes, ahora, new Set(['v1'])), new Map(), piezasQueSeFueron(antes, ahora))
      igual([casaDeNexo(antes, 'sup'), casaDeNexo(ahora, 'sup'), casaDeNexo(v, 'sup')], ['viaje', 'casa', 'viaje'])
    })
    await prueba('un nodo borrado deja su sitio vacío: el nexo de su categoría no salta (22/12)', () => {
      const f = (d: number): string => `2026-12-0${d}T10:00:00.000Z`
      const ideas = ['p', 'q', 'r', 's', 't', 'u', 'v'].map((id, k) => ({ id, texto: id, fecha: f(1 + (k % 3)), temas: ['casa'], subtemas: {} }))
      const antes: Galaxia = { ...g, ideas, hilos: [{ a: 'p', b: 'q', motivo: 'x' }], sintesis: [{ id: 'nx', titulo: 'Nexo', texto: '', fecha: f(5), de: ['t', 'u'] }] }
      const reloj = { t: 0, giro: 0, fases: {}, abiertos: {} }
      const sitio = (x: Galaxia) => escena({ galaxia: x, reloj, foco: null, camara: { x: 0, y: 0, z: 1 }, llegadas: {} }).huecos.find((h) => h.id === 'nx')!
      const ahora: Galaxia = { ...antes, ideas: ideas.filter((i) => i.id !== 'p' && i.id !== 'q'), hilos: [] }
      const idos = nodosQueSeFueron(antes, ahora)
      igual(idos.map((x) => [x.idea.id, x.hilos.length]), [['p', 1], ['q', 1]])
      const v = conHuecosVacios(ahora, new Map(), new Map(idos.map((x) => [x.idea.id, x])))
      igual(v.ideas.length, 7, 'siguen ocupando su sitio')
      igual(v.hilos!.length, 1, 'con su hilo')
      const [a, b] = [sitio(antes), sitio(v)]
      igual([Math.round(b.x), Math.round(b.y)], [Math.round(a.x), Math.round(a.y)], 'el nexo, donde estaba')
      igual(conHuecosVacios({ ...ahora, temas: [] }, new Map(), new Map(idos.map((x) => [x.idea.id, x]))).ideas.length, 5, 'sin su categoría, no ocupan nada')
    })
    await prueba('al absorber, nada pierde su sitio: ni el nexo ni lo de su categoría (22/12)', () => {
      const f = (d: number): string => `2026-12-0${d}T10:00:00.000Z`
      const ideas = ['p', 'q', 'r', 's', 't', 'u', 'v'].map((id, k) => ({ id, texto: id, fecha: f(1 + (k % 3)), temas: ['casa'], subtemas: {} }))
      const antes: Galaxia = { ...g, ideas, hilos: [{ a: 'p', b: 't', motivo: 'x' }], sintesis: [{ id: 'nx', titulo: 'Nexo', texto: '', fecha: f(5), de: ['t', 'u'], plegada: true }] }
      const reloj = { t: 0, giro: 0, fases: {}, abiertos: {} }
      const esc = (x: Galaxia) => escena({ galaxia: x, reloj, foco: null, camara: { x: 0, y: 0, z: 1 }, llegadas: {} })
      // Concluido: sus nodos, hechos, entran en él.
      const ahora: Galaxia = { ...antes, ideas: ideas.map((i) => (i.id === 't' || i.id === 'u' ? { ...i, hecha: true } : i)) }
      const abs = recienAbsorbidos(antes, ahora)
      igual([...abs.ideas], [['t', false], ['u', false]])
      igual(abs.mayores, [])
      const v = conAbsorbidosEnSuSitio(ahora, abs.ideas, new Map())
      const [a, b] = [esc(antes), esc(v)]
      const nx = (e: ReturnType<typeof esc>) => e.huecos.find((h) => h.id === 'nx')
      igual([Math.round(nx(b)!.x), Math.round(nx(b)!.y)], [Math.round(nx(a)!.x), Math.round(nx(a)!.y)], 'el nexo, en su hueco')
      for (const id of ['p', 'q', 'r', 's', 'v']) {
        const [x, y] = [a.ideas.find((n) => n.id === id)!, b.ideas.find((n) => n.id === id)!]
        igual([Math.round(y.x), Math.round(y.y)], [Math.round(x.x), Math.round(x.y)], `${id}, donde estaba`)
      }
      cierto(!nx(esc(ahora)), 'sin guardar su sitio, el nexo se iría de su hueco')
      igual(ahora.ideas.find((i) => i.id === 't')!.hecha, true, 'la red de verdad no se toca')
      igual(recienAbsorbidos(ahora, ahora).ideas.size, 0, 'lo ya absorbido no cuenta otra vez')
      igual(conAbsorbidosEnSuSitio(ahora, new Map(), new Map()), ahora, 'sin nada absorbido, tal cual')
    })
    await prueba('al absorber un supernexo uno de sus nexos, sus huecos siguen donde estaban (22/12)', () => {
      const f = (d: number): string => `2026-12-0${d}T10:00:00.000Z`
      const ideas = ['p', 'q', 'r', 's', 't', 'u'].map((id, k) => ({ id, texto: id, fecha: f(1 + (k % 3)), temas: ['casa'], subtemas: {} }))
      const nexo = (id: string, de: string[], d: number) => ({ id, titulo: id, texto: '', fecha: f(d), de, plegada: true })
      const antes: Galaxia = { ...g, ideas, sintesis: [nexo('n1', ['p', 'q'], 4), nexo('n2', ['r', 's'], 5), { id: 'sup', titulo: 'Sup', texto: '', fecha: f(6), de: [], uniones: [], espera: ['n1', 'n2'] }] }
      const reloj = { t: 0, giro: 0, fases: {}, abiertos: {} }
      const huecos = (x: Galaxia) => new Map(escena({ galaxia: x, reloj, foco: null, camara: { x: 0, y: 0, z: 1 }, llegadas: {} }).huecos.map((h) => [h.id, [Math.round(h.x), Math.round(h.y)]]))
      const ahora: Galaxia = {
        ...antes,
        ideas: ideas.map((i) => (i.id === 'p' || i.id === 'q' ? { ...i, hecha: true } : i)),
        sintesis: [nexo('n1', ['p', 'q'], 4), nexo('n2', ['r', 's'], 5), { id: 'sup', titulo: 'Sup', texto: '', fecha: f(6), de: ['p', 'q'], uniones: ['n1'], espera: ['n2'], plegada: true }]
      }
      const abs = recienAbsorbidos(antes, ahora)
      igual([...abs.ideas.keys()], ['p', 'q'])
      igual(abs.mayores.map((m) => [m.id, m.uniones]), [['sup', []]])
      const v = conAbsorbidosEnSuSitio(ahora, abs.ideas, new Map(abs.mayores.map((m) => [m.id, m])))
      const [a, b] = [huecos(antes), huecos(v)]
      for (const id of ['n1', 'n2', 'sup']) igual(b.get(id), a.get(id), `${id}, en su hueco`)
      cierto(!huecos(ahora).has('n1'), 'sin guardar su sitio, el absorbido dejaría su hueco y se movería lo demás')
      igual(ahora.sintesis!.find((s) => s.id === 'sup')!.uniones, ['n1'], 'la red de verdad no se toca')
    })
    await prueba('ocultar las hechas quita también los temas y subtemas que se quedan vacíos', () => {
      const v = sinHechas(g)
      igual(v.ideas.map((i) => i.id), ['a'])
      igual(v.temas.map((t) => [t.id, t.subtemas.map((s) => s.id)]), [['casa', ['luz']]])
      // Las de un nexo se quedan, plegado o no, para que el nexo siga en su categoría (18/12).
      const conNexo = sinHechas({ ...g, sintesis: [{ id: 'n', titulo: 'Viaje hecho', texto: '', fecha: '2026-12-02T10:00:00.000Z', de: ['b', 'c'], plegada: true }] })
      igual(conNexo.ideas.map((i) => i.id), ['a', 'b', 'c'])
      igual(nexoHecho({ de: ['b', 'c'] }, g.ideas), true, 'un nexo con todos sus nodos hechos está hecho')
      igual(nexoHecho({ de: ['a', 'b'] }, g.ideas), false, 'con uno pendiente, no')
      igual(nexoHecho({ de: ['b', 'c'], proyecto: {} }, g.ideas), false, 'con proyecto manda el proyecto')
      const desplegado = sinHechas({ ...g, sintesis: [{ id: 'n', titulo: 'Viaje hecho', texto: '', fecha: '2026-12-02T10:00:00.000Z', de: ['b', 'c'] }] })
      igual(desplegado.ideas.map((i) => i.id), ['a', 'b', 'c'])
    })
    await prueba('los nexos van en fila por categorías: la que se mira manda, si no la que tiene más notas', () => {
      const n = (id: string, fecha: string, de: string[], uniones?: string[]) => ({ id, titulo: id, texto: '', fecha: `2026-12-0${fecha}T10:00:00.000Z`, de, uniones })
      const conNexos: Galaxia = {
        ...g,
        ideas: [...g.ideas, { id: 'd', texto: 'Hotel', fecha: '2026-12-01T10:00:00.000Z', temas: ['viaje'], subtemas: {} }],
        sintesis: [n('v2', '5', ['c', 'd']), n('mixto', '3', ['a', 'c', 'd']), n('c1', '4', ['a', 'b']), n('v1', '1', ['c', 'd']), n('cumbre', '6', [], ['c1', 'v1']), n('nada', '2', ['zz'])]
      }
      // Desde la red: cada uno en la que tiene más notas (empate: la primera categoría).
      igual(nexosEnFila(conNexos, null), [
        { id: 'c1', tema: 'casa' },
        { id: 'cumbre', tema: 'casa' },
        { id: 'v1', tema: 'viaje' },
        { id: 'mixto', tema: 'viaje' },
        { id: 'v2', tema: 'viaje' },
        { id: 'nada', tema: null }
      ])
      // Dentro de Casa, el mixto cuenta en Casa.
      igual(nexosEnFila(conNexos, 'casa').filter((x) => x.tema === 'casa').map((x) => x.id), ['mixto', 'c1', 'cumbre'])
    })
    await prueba('los enlaces se separan del texto, sin el punto de la frase', () => {
      igual(trozosConEnlaces('Mira https://ejemplo.com/a?b=1. Y www.otro.es, vale'), [
        { enlace: false, texto: 'Mira ' },
        { enlace: true, texto: 'https://ejemplo.com/a?b=1', url: 'https://ejemplo.com/a?b=1' },
        { enlace: false, texto: '. Y ' },
        { enlace: true, texto: 'www.otro.es', url: 'https://www.otro.es' },
        { enlace: false, texto: ', vale' }
      ])
      igual(trozosConEnlaces('(ver https://es.wikipedia.org/wiki/Café_(bebida))')[1], { enlace: true, texto: 'https://es.wikipedia.org/wiki/Café_(bebida)', url: 'https://es.wikipedia.org/wiki/Café_(bebida)' })
      igual(trozosConEnlaces('sin enlaces'), [{ enlace: false, texto: 'sin enlaces' }])
    })
    await prueba('solo se abren enlaces web', () => {
      cierto(esEnlaceWeb('https://ejemplo.com'), 'https')
      cierto(!esEnlaceWeb('file:///C:/Windows/system32/calc.exe'), 'file')
      cierto(!esEnlaceWeb('javascript:alert(1)'), 'javascript')
    })
  }
}
