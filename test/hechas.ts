import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Almacen } from '../src/main/almacen'
import { CAMARA_NORMAL, escena, type Reloj } from '../src/shared/galaxia'
import { carpeta, cierto, igual, prueba } from './ayudas'

export async function pruebasHechas(): Promise<void> {
  console.log('Hechas, categorías a mano y temas juntados')
  {
    const otra = join(carpeta, 'cuatro')
    const al = new Almacen(otra)
    const x = al.guardar('Cambiar el grifo de la cocina')
    const y = al.guardar('Pintar el salón')
    const z = al.guardar('Ideas para el juego')
    al.aplicar([
      { id: x.id, temas: [{ tema: 'Obras', subtema: 'Cocina' }] },
      { id: y.id, temas: [{ tema: 'Reformas', subtema: 'Pintura' }] },
      { id: z.id, temas: [{ tema: 'Juegos', subtema: '' }] }
    ])
    await prueba('marcar hecha se guarda en el archivo y se puede quitar', () => {
      al.marcarHecha(x.id, true)
      cierto(readFileSync(join(otra, 'ideas', `${x.id}.md`), 'utf8').includes('hecha: sí'), 'no está en el archivo')
      cierto(new Almacen(otra).galaxia().ideas.find((i) => i.id === x.id)?.hecha === true, 'no se lee al reabrir')
      al.marcarHecha(x.id, false)
      cierto(!al.galaxia().ideas.find((i) => i.id === x.id)?.hecha, 'no se quita')
    })
    await prueba('las hechas se apagan en la galaxia', () => {
      al.marcarHecha(y.id, true)
      const g = al.galaxia()
      const e = escena({ galaxia: g, reloj: { t: 0, giro: 0, fases: {}, abiertos: {} } as Reloj, foco: null, camara: CAMARA_NORMAL, llegadas: {} })
      const hy = e.ideas.find((n) => n.id === y.id)!
      const hx = e.ideas.find((n) => n.id === x.id)!
      cierto(hy.hecha && hy.o < hx.o, `no se apaga: ${hy.o} frente a ${hx.o}`)
      al.marcarHecha(y.id, false)
    })
    await prueba('cambiar la categoría desde el chip: a una que existe, con subtema, o a una nueva', () => {
      const obras = al.galaxia().temas.find((t) => t.nombre === 'Obras')!
      let i = al.cambiarCategoria(z.id, al.galaxia().ideas.find((n) => n.id === z.id)!.temas[0], 'obras', 'Cocina')
      igual(i.temas, [obras.id])
      igual(i.subtemas[obras.id], obras.subtemas.find((s) => s.nombre === 'Cocina')!.id)
      cierto(!al.galaxia().temas.some((t) => t.nombre === 'Juegos'), 'el tema vacío no se ha quitado')
      cierto(al.galaxia().temas.find((t) => t.id === obras.id)!.aMano === true, 'el elegido a mano no queda marcado')
      i = al.cambiarCategoria(z.id, obras.id, 'Videojuegos', '')
      const nuevo = al.galaxia().temas.find((t) => t.nombre === 'Videojuegos')!
      igual(i.temas, [nuevo.id])
      cierto(i.soloSubtema === true, 'sin subtema, Claude Code debería buscarle uno')
      cierto(al.sinClasificar().some((n) => n.id === z.id), 'debería contar como pendiente de subtema')
    })
    await prueba('cambiar la de una sin clasificar', () => {
      const s = al.guardar('Algo suelto')
      const i = al.cambiarCategoria(s.id, null, 'Videojuegos', 'Sueltas')
      igual(i.temas.length, 1)
      cierto(!i.soloSubtema, 'con subtema no le falta nada')
      al.borrar(s.id)
    })
    await prueba('juntar dos temas: el más antiguo se queda, con su color, y recibe ideas y subtemas', () => {
      const antes = al.galaxia().temas
      const obras = antes.find((t) => t.nombre === 'Obras')!
      const reformas = antes.find((t) => t.nombre === 'Reformas')!
      // Obras se puso a mano en la prueba anterior: el grupo se queda con su nombre.
      const hecho = al.juntar([{ temas: ['Reformas', 'obras'], nombre: 'Casa' }])
      const g = al.galaxia()
      igual(hecho, [{ antes: ['Obras', 'Reformas'], final: 'Obras' }])
      cierto(!g.temas.some((t) => t.id === reformas.id), 'Reformas sigue ahí')
      const queda = g.temas.find((t) => t.id === obras.id)!
      igual(queda.color, obras.color)
      const py = g.ideas.find((n) => n.id === y.id)!
      igual(py.temas, [obras.id])
      igual(queda.subtemas.find((s) => s.id === py.subtemas[obras.id])?.nombre, 'Pintura')
      cierto(readFileSync(join(otra, 'ideas', `${y.id}.md`), 'utf8').includes(`temas: ${obras.id}/`), 'el archivo no ha cambiado')
    })
    await prueba('renombrar: sí uno de Claude Code, no uno puesto a mano', () => {
      const w = al.guardar('Hablar con el casero')
      al.aplicar([{ id: w.id, temas: [{ tema: 'Alquier', subtema: 'Casero' }] }])
      igual(al.juntar([{ temas: ['Alquier'], nombre: 'Alquiler' }]), [{ antes: ['Alquier'], final: 'Alquiler' }])
      cierto(al.galaxia().temas.some((t) => t.nombre === 'Alquiler'), 'no se ha renombrado')
      igual(al.juntar([{ temas: ['Obras'], nombre: 'Reformas' }]), [], 'ha renombrado uno puesto a mano:')
    })
    await prueba('una asignación con el nombre viejo de un tema juntado no lo vuelve a crear', () => {
      const v = al.guardar('Cambiar las tejas')
      al.juntar([{ temas: ['Alquiler', 'Obras'], nombre: 'Obras' }])
      al.aplicar([{ id: v.id, temas: [{ tema: 'Alquiler', subtema: '' }] }])
      const g = al.galaxia()
      cierto(!g.temas.some((t) => t.nombre === 'Alquiler'), 'ha vuelto a crear el tema juntado')
      igual(g.ideas.find((n) => n.id === v.id)!.temas, [g.temas.find((t) => t.nombre === 'Obras')!.id])
    })
  }
}
