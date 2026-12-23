import { ALTO, ANCHO, CAMARA_NORMAL, ZOOM_TEMA, anclaTema, escena } from '../src/shared/galaxia'
import { cierto, igual, muchas, prueba, reloj } from './ayudas'

export async function pruebasGalaxia(): Promise<void> {
  console.log('Galaxia')
  for (const [nt, pt, mx, pd, sb] of [
    [4, 6, 3, 4, 0],
    [4, 12, 3, 4, 4],
    [10, 12, 6, 8, 3],
    [20, 20, 10, 30, 5],
    [40, 8, 10, 0, 2]
  ]) {
    await prueba(`${nt} temas (${sb} subtemas), ${nt * pt + mx} ideas y ${pd} sin clasificar caben en el lienzo`, () => {
      const g = muchas(nt, pt, mx, pd, sb)
      let peor = { x: [Infinity, -Infinity], y: [Infinity, -Infinity] }
      for (let t = 0; t < 300; t += 7) {
        const e = escena({ galaxia: g, reloj: reloj(t), foco: null, camara: CAMARA_NORMAL, llegadas: {} })
        igual(e.ideas.length, g.ideas.length)
        for (const p of [...e.ideas, ...e.temas]) {
          peor = { x: [Math.min(peor.x[0], p.x), Math.max(peor.x[1], p.x)], y: [Math.min(peor.y[0], p.y), Math.max(peor.y[1], p.y)] }
          cierto(p.x > 10 && p.x < ANCHO - 10 && p.y > 70 && p.y < ALTO - 40, `se sale: ${p.x.toFixed(0)},${p.y.toFixed(0)} en t=${t}`)
          cierto(Number.isFinite(p.x) && Number.isFinite(p.y), 'NaN')
        }
      }
      console.log(`      x ${peor.x.map((v) => v.toFixed(0)).join('–')}, y ${peor.y.map((v) => v.toFixed(0)).join('–')}`)
    })
  }
  await prueba('las ideas con subtema giran alrededor de su subcategoría, unidas a ella (23/12)', () => {
    const g = muchas(2, 9, 0, 0, 3)
    const e = escena({ galaxia: g, reloj: reloj(5), foco: null, camara: CAMARA_NORMAL, llegadas: {} })
    cierto(!('subtemas' in e), 'sigue habiendo nodos de subtema')
    const t0 = e.temas.find((x) => x.id === 't0')!
    for (const idea of g.ideas.filter((i) => i.temas[0] === 't0')) {
      const p = e.ideas.find((x) => x.id === idea.id)!
      const suya = e.ramas.find((r) => r.tema === 't0' && r.sub === idea.subtemas.t0)!
      cierto(!!suya, `${idea.id} sin su subcategoría a la vista`)
      cierto(e.lineas.some((l) => Math.hypot(l.x1 - p.x, l.y1 - p.y) < 0.01 && Math.hypot(l.x2 - suya.x, l.y2 - suya.y) < 0.01), `${idea.id} no está unida a su subcategoría`)
      cierto(Math.hypot(p.x - suya.x, p.y - suya.y) < Math.hypot(p.x - t0.x, p.y - t0.y), `${idea.id} más cerca de su tema que de su subcategoría`)
    }
  })
  await prueba('con el ratón encima, un tema se abre y sus ideas se separan', () => {
    const g = muchas(3, 8, 0, 0, 2)
    const medir = (abierto: number): number => {
      const e = escena({ galaxia: g, reloj: reloj(5, { abiertos: { t1: abierto } }), foco: null, camara: CAMARA_NORMAL, llegadas: {} })
      const ps = e.ideas.filter((i) => g.ideas.find((x) => x.id === i.id)!.temas[0] === 't1')
      let minimo = Infinity
      for (const a of ps) for (const b of ps) if (a !== b) minimo = Math.min(minimo, Math.hypot(a.x - b.x, a.y - b.y))
      return minimo
    }
    const cerrado = medir(0)
    const abierto = medir(1)
    console.log(`      separación mínima ${cerrado.toFixed(1)} → ${abierto.toFixed(1)}`)
    cierto(abierto > cerrado * 1.5 && abierto >= 28, 'no se separan lo bastante para pinchar')
  })
  await prueba('una fase quieta deja quietas las ideas de su tema', () => {
    const g = muchas(2, 4, 0, 0)
    const pos = (t: number) => escena({ galaxia: g, reloj: reloj(t, { giro: 3, fases: { t0: 7, t1: t } }), foco: null, camara: CAMARA_NORMAL, llegadas: {} })
    const a = pos(10).ideas.find((i) => i.id === 'i0')!
    const b = pos(10.5).ideas.find((i) => i.id === 'i0')!
    cierto(Math.hypot(a.x - b.x, a.y - b.y) < 1, `se mueve ${Math.hypot(a.x - b.x, a.y - b.y).toFixed(2)}`)
  })
  await prueba('el zoom centra el tema elegido', () => {
    const g = muchas(4, 3, 0, 0)
    const r = reloj(40)
    const ancla = anclaTema(g, 't2', r)!
    const e = escena({ galaxia: g, reloj: r, foco: 't2', camara: { z: ZOOM_TEMA, ...ancla }, llegadas: {} })
    const t2 = e.temas.find((x) => x.id === 't2')!
    cierto(Math.abs(t2.x - ANCHO / 2) < 0.01 && Math.abs(t2.y - ALTO / 2) < 0.01, `no está centrado: ${t2.x},${t2.y}`)
    igual(e.temas.filter((x) => x.o < 1).length, 3, 'los demás, apagados:')
  })
  await prueba('la búsqueda apaga lo que no coincide', () => {
    const g = muchas(2, 3, 0, 2)
    const e = escena({ galaxia: g, reloj: reloj(1), foco: null, camara: CAMARA_NORMAL, llegadas: {}, resaltar: new Set(['i1']) })
    igual(e.ideas.filter((i) => i.o === 1).map((i) => i.id), ['i1'])
  })
  await prueba('una idea recién clasificada sale de la fila y llega a su órbita', () => {
    const g = muchas(2, 1, 0, 0)
    const id = g.ideas[0].id
    const llegadas = { [id]: { t0: 10, x: 300, y: 716 } }
    const al = (t: number) => escena({ galaxia: g, reloj: reloj(t), foco: null, camara: CAMARA_NORMAL, llegadas }).ideas.find((i) => i.id === id)!
    const salida = al(10)
    cierto(Math.abs(salida.x - 300) < 0.01 && salida.gris, 'no sale de la fila en gris')
    const llegada = al(20)
    const sinViaje = escena({ galaxia: g, reloj: reloj(20), foco: null, camara: CAMARA_NORMAL, llegadas: {} }).ideas.find((i) => i.id === id)!
    cierto(!llegada.gris && Math.abs(llegada.x - sinViaje.x) < 0.01, 'no ha llegado')
  })
}
