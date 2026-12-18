import type { Galaxia } from '../src/shared/tipos'
import { esEnlaceWeb, nexoHecho, sinHechas, trozosConEnlaces } from '../src/shared/vista'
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
