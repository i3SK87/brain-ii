import type { Galaxia } from '../src/shared/tipos'
import { esEnlaceWeb, nexoHecho, nexosEnFila, sinHechas, trozosConEnlaces } from '../src/shared/vista'
import { sitioDelAviso } from '../src/shared/hueco'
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
    await prueba('el aviso de abajo no tapa los paneles del nodo: se queda, va al hueco de la izquierda o se pone encima (19/12)', () => {
      // Una ventana de 1264 × 1346, como la suya a media pantalla: el aviso centrado, la tarjeta a la derecha.
      const aviso = { izq: 410, arriba: 1254, der: 854, abajo: 1324 }
      const tarjeta = { izq: 896, arriba: 924, der: 1240, abajo: 1324 }
      const unidos = { izq: 540, arriba: 924, der: 884, abajo: 1324 }
      const propone = { izq: 184, arriba: 924, der: 528, abajo: 1324 }
      const o = { aviso, desde: 245, ancho: 1264, alto: 1346, barra: 64 }
      igual(sitioDelAviso({ ...o, paneles: [] }), { donde: 'igual' })
      igual(sitioDelAviso({ ...o, paneles: [tarjeta] }), { donde: 'igual' }, 'con la tarjeta sola no la toca')
      // Con «Unido a», el hueco de la izquierda (de 257 a 528) no da para sus 444: encima de los paneles.
      // Centrado sobre ellos (de 540 a 1240), y sin salirse de la ventana.
      igual(sitioDelAviso({ ...o, paneles: [tarjeta, unidos] }), { donde: 'encima', centro: 890, abajo: 1346 - 924 + 12 })
      igual(sitioDelAviso({ ...o, paneles: [tarjeta, unidos, propone] }), { donde: 'encima', centro: 712, abajo: 434 })
      igual(sitioDelAviso({ ...o, ancho: 1000, paneles: [tarjeta, unidos] }), { donde: 'encima', centro: 1000 - 222 - 12, abajo: 434 })
      // Un aviso corto sí cabe en el hueco: va ahí, centrado.
      igual(sitioDelAviso({ ...o, aviso: { ...aviso, izq: 532, der: 732 }, paneles: [tarjeta, unidos] }), { donde: 'hueco', centro: 393 })
      // En una ventana ancha, el aviso entero cabe a la izquierda.
      igual(sitioDelAviso({ ...o, aviso: { ...aviso, izq: 738, der: 1182 }, paneles: [{ ...unidos, izq: 840, der: 1184 }] }), { donde: 'hueco', centro: 543 })
      // Un panel que llega casi arriba no deja sitio encima: al hueco, tan estrecho como sea.
      const alto = { ...unidos, arriba: 88 }
      igual(sitioDelAviso({ ...o, paneles: [tarjeta, alto] }), { donde: 'hueco', centro: 393, ancho: 271 })
      // Sin hueco ni arriba ni a la izquierda, se queda donde estaba.
      igual(sitioDelAviso({ ...o, paneles: [tarjeta, alto, { ...propone, arriba: 88 }] }), { donde: 'igual' })
    })
  }
}
