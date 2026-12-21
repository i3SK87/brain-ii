import { join } from 'node:path'
import { Almacen } from '../src/main/almacen'
import type { Idea } from '../src/shared/tipos'
import { buscarAviso, textoAviso, textoAvisoCorto } from '../src/shared/avisos'
import { ponerIdioma } from '../src/shared/i18n'
import { interpretarParecidas, promptParecidas } from '../src/main/clasificar'
import { alarmaPendiente, fijadasPrimero } from '../src/shared/galaxia'
import { carpeta, cierto, igual, prueba } from './ayudas'

export async function pruebasAvisos(): Promise<void> {
  console.log('Avisos, fijadas y notas parecidas')
  {
    // Lunes 14 de diciembre de 2026, a mediodía.
    const ahora = new Date(2026, 11, 14, 12, 0)
    const cuando = (t: string): string => {
      const d = buscarAviso(t, ahora)
      return d ? textoAviso(d, ahora) : '—'
    }
    await prueba('los avisos se leen del texto', () => {
      igual(cuando('Llamar al fontanero mañana'), 'mañana a las 9:00')
      igual(cuando('Cita el viernes a las 5'), 'el vie 18 dic a las 17:00')
      igual(cuando('el lunes reunión'), 'el lun 21 dic a las 9:00')
      igual(cuando('cena el 24/12 a las 21:00'), 'el jue 24 dic a las 21:00')
      igual(cuando('dentro de 2 horas sacar la ropa'), 'hoy a las 14:00')
      igual(cuando('a las 10 menos cuarto'), 'mañana a las 9:45')
      igual(cuando('esta noche sacar la basura'), 'hoy a las 21:00')
      igual(cuando('el día 30'), 'el mié 30 dic a las 9:00')
    })
    await prueba('el día de la semana sin «el», con su número, y la fecha entera por delante (19/12)', () => {
      igual(cuando('Dentista viernes a las 10'), 'el vie 18 dic a las 10:00')
      igual(cuando('Partido a las 18:00 del domingo'), 'el dom 20 dic a las 18:00')
      igual(cuando('Llamar a Juan, miércoles 16'), 'el mié 16 dic a las 9:00')
      igual(cuando('Harina para el pan del domingo'), '—')
      igual(cuando('Reunión el viernes 8 de enero'), 'el vie 8 ene 2027 a las 9:00')
      igual(cuando('Reunión el martes 22/12'), 'el mar 22 dic a las 9:00')
      igual(cuando('Reunión el lunes 4 a las 10'), 'el lun 4 ene 2027 a las 10:00')
      igual(cuando('el viernes pasado fui al cine'), '—')
    })
    await prueba('lo que no dice cuándo, o habla del pasado, no avisa', () => {
      for (const t of ['hoy he pensado en la galaxia', 'el lunes pasado vi una peli', 'Comprar 2 kg de café', 'ayer a las 10 hablé con él', 'he gastado 20€ el 3 de este mes', 'Que la galaxia gire más despacio', 'Esta mañana he ido al médico'])
        igual(cuando(t), '—', t)
    })
    await prueba('cantidades, días sueltos y «esta mañana» no tapan la fecha de verdad (19/12, repaso)', () => {
      // Sábado 19 de diciembre de 2026, a las 11.
      const sab = new Date(2026, 11, 19, 11, 0)
      const c = (t: string): string => {
        const d = buscarAviso(t, sab)
        return d ? textoAviso(d, sab) : '—'
      }
      // El número tras el día solo es el día del mes si cae en ese día de la semana.
      igual(c('Comprar el lunes 2 barras de pan'), 'el lun 21 dic a las 9:00')
      igual(c('El viernes 10 personas a cenar'), 'el vie 25 dic a las 9:00')
      igual(c('Dentista el viernes 17 h'), 'el vie 25 dic a las 9:00')
      igual(c('Película: Viernes 13'), '—')
      igual(c('Reunión el lunes 4 a las 10'), 'el lun 4 ene 2027 a las 10:00')
      // «el <día>» gana a un día suelto dicho antes.
      igual(c('Viernes negro, quedar el sábado a las 10'), 'el sáb 26 dic a las 10:00')
      igual(c('En vez del jueves, quedamos el viernes a las 8 de la tarde'), 'el vie 25 dic a las 20:00')
      igual(c('Viernes por la tarde dentista'), 'el vie 25 dic a las 17:00')
      // «Esta mañana» y «hoy» no se comen la fecha que viene después.
      igual(c('Esta mañana me han dado cita para el 12 de enero a las 10'), 'el mar 12 ene 2027 a las 10:00')
      igual(c('Hoy me han dicho que la reunión es el lunes a las 10'), 'el lun 21 dic a las 10:00')
      igual(c('Hoy he quedado con Ana para el viernes a las 12'), 'el vie 25 dic a las 12:00')
      // La parte del día dicha fuera de la hora.
      igual(c('Esta noche a las 10 partido'), 'hoy a las 22:00')
      igual(c('Esta tarde a las 8 dentista'), 'hoy a las 20:00')
      igual(c('Mañana por la tarde a las 8'), 'mañana a las 20:00')
      igual(c('Mañana por la mañana a las 7'), 'mañana a las 7:00')
      // «Que viene» y «próximo» nunca son hoy.
      igual(c('Dentista el sábado que viene a las 12'), 'el sáb 26 dic a las 12:00')
      igual(c('Dentista el próximo sábado a las 12'), 'el sáb 26 dic a las 12:00')
      igual(c('Dentista el sábado a las 12'), 'hoy a las 12:00')
      // El pasado y los audios sin texto no avisan.
      for (const t of ['Anoche a las 3 me desperté', 'El pasado sábado a las 10 cenamos fuera', 'El lunes pasado a las 10 fui al médico', 'Nota de voz sin pasar a texto (19/12, 10:30)', 'Nota de voz sin pasar a texto (5/1, 09:05)'])
        igual(c(t), '—', t)
    })
    // En inglés (21/12/2026): las mismas reglas con sus palabras. El idioma vuelve a español aunque falle.
    const enIngles = (fn: () => void) => () => {
      ponerIdioma('en')
      try {
        fn()
      } finally {
        ponerIdioma('es')
      }
    }
    await prueba(
      'en inglés: los avisos se leen del texto',
      enIngles(() => {
        igual(cuando('Call the plumber tomorrow'), 'tomorrow at 9:00 AM')
        igual(cuando('Appointment on Friday at 5'), 'on Fri, Dec 18 at 5:00 PM')
        igual(cuando('meeting on Monday'), 'on Mon, Dec 21 at 9:00 AM')
        igual(cuando('dinner on 12/24 at 21:00'), 'on Thu, Dec 24 at 9:00 PM')
        igual(cuando('take the laundry out in 2 hours'), 'today at 2:00 PM')
        igual(cuando('in half an hour'), 'today at 12:30 PM')
        igual(cuando('at quarter to 10'), 'tomorrow at 9:45 AM')
        igual(cuando('take out the trash tonight'), 'today at 9:00 PM')
        igual(cuando('this afternoon dentist'), 'today at 5:00 PM')
        igual(cuando('on the 30th'), 'on Wed, Dec 30 at 9:00 AM')
        igual(cuando('Dentist on the 30th at 7'), 'on Wed, Dec 30 at 7:00 PM')
        igual(cuando('in two days'), 'on Wed, Dec 16 at 9:00 AM')
        igual(cuando('Lunch at noon tomorrow'), 'tomorrow at 12:00 PM')
        igual(cuando('Tomorrow morning at 7'), 'tomorrow at 7:00 AM')
        igual(cuando('Tomorrow evening'), 'tomorrow at 7:00 PM')
        igual(cuando('Run at 7:30 am'), 'tomorrow at 7:30 AM')
        igual(cuando('19:30 dinner'), 'today at 7:30 PM')
        igual(cuando('Call at 7pm'), 'today at 7:00 PM')
        igual(cuando('Call at 7 p.m.'), 'today at 7:00 PM')
        igual(cuando('Dinner at seven in the evening'), 'today at 7:00 PM')
      })
    )
    await prueba(
      'en inglés: fechas enteras, días de la semana y «next»',
      enIngles(() => {
        for (const t of ['December 20', 'Dec 20th', 'Dec. 20', '20 December', 'the 20th of December', 'on 12/20']) igual(cuando(`Party ${t}`), 'on Sun, Dec 20 at 9:00 AM', t)
        igual(cuando('Party December 20th, 2027 at 8 pm'), 'on Mon, Dec 20, 2027 at 8:00 PM')
        igual(cuando('Meeting on Friday, January 8'), 'on Fri, Jan 8, 2027 at 9:00 AM')
        igual(cuando('Dentist Friday at 10'), 'on Fri, Dec 18 at 10:00 AM')
        igual(cuando('Game at 18:00 on Sunday'), 'on Sun, Dec 20 at 6:00 PM')
        igual(cuando('Call mom next Friday at 7pm'), 'on Fri, Dec 18 at 7:00 PM')
        igual(cuando('Call mom next Monday'), 'on Mon, Dec 21 at 9:00 AM')
        igual(cuando('Dentist this Monday at 11'), 'on Mon, Dec 21 at 11:00 AM')
        igual(cuando('Gym on Wednesday the 16th'), 'on Wed, Dec 16 at 9:00 AM')
        igual(cuando('Friday night drinks'), 'on Fri, Dec 18 at 9:00 PM')
      })
    )
    await prueba(
      'en inglés: lo que no dice cuándo, habla del pasado o es otra palabra, no avisa',
      enIngles(() => {
        for (const t of [
          'Flour for the Sunday bread',
          'Movie: Friday the 13th',
          'yesterday at 10 I talked to him',
          'last Monday I saw a movie',
          'Last night at 3 I woke up',
          'We met two days ago at 10',
          'Buy 2 kg of coffee',
          'today I thought about the galaxy',
          'This morning I went to the doctor',
          'Make the galaxy spin slower',
          'At one point we may march on',
          'The 5th may be better',
          'Bring 3 dollars on the bus',
          'Untranscribed voice note (12/19, 10:30)',
          'Nota de voz sin pasar a texto (19/12, 10:30)',
          'Llamar al fontanero mañana'
        ])
          igual(cuando(t), '—', t)
      })
    )
    await prueba(
      'en inglés: el aviso corto del cuadro de apuntar',
      enIngles(() => {
        igual(textoAvisoCorto(new Date(2026, 11, 14, 18, 0), ahora), 'today, 6:00 PM')
        igual(textoAvisoCorto(new Date(2026, 11, 18, 9, 0), ahora), 'Fri, Dec 18, 9:00 AM')
        igual(textoAvisoCorto(new Date(2027, 0, 8, 0, 5), ahora), 'Fri, Jan 8, 2027, 12:05 AM')
      })
    )
    igual(cuando('Llamar al fontanero mañana'), 'mañana a las 9:00', 'de vuelta en español:')
    const otra = join(carpeta, 'avisos')
    const al = new Almacen(otra)
    const a = al.guardar('Llamar al fontanero mañana', ahora)
    const b = al.guardar('Comprar café en grano', ahora)
    const c = al.guardar('Café en grano, que se acaba', ahora)
    await prueba('guardar una nota con fecha le pone el aviso, y se lee al reabrir', () => {
      igual(new Almacen(otra).galaxia().ideas.find((i) => i.id === a.id)?.aviso, new Date(2026, 11, 15, 9).toISOString())
      igual(b.aviso, undefined)
    })
    await prueba('avisa cuando toca, una sola vez, y no si está hecha', () => {
      igual(al.porAvisar(new Date(2026, 11, 15, 8, 59)).length, 0, 'antes de tiempo:')
      igual(al.porAvisar(new Date(2026, 11, 15, 9, 1)).map((i) => i.id), [a.id])
      al.marcarAvisada(a.id)
      igual(al.porAvisar(new Date(2026, 11, 15, 9, 2)).length, 0, 'ya avisada:')
      const d = al.guardar('Revisar el coche mañana', ahora)
      al.marcarHecha(d.id, true)
      igual(al.porAvisar(new Date(2026, 11, 16)).length, 0, 'hecha:')
      al.borrar(d.id)
    })
    await prueba('editar el texto vuelve a leer el aviso; quitarlo lo quita', () => {
      const e = al.editar(a.id, 'Llamar al fontanero el viernes a las 10', ahora)
      igual([e.aviso, e.avisada], [new Date(2026, 11, 18, 10).toISOString(), undefined])
      igual(al.quitarAviso(a.id).aviso, undefined)
    })
    await prueba('fijada: se guarda y sale la primera de su tema', () => {
      al.fijar(c.id, true)
      const g = new Almacen(otra).galaxia()
      igual(g.ideas.find((i) => i.id === c.id)?.fijada, true)
      igual([...g.ideas].sort(fijadasPrimero)[0].id, c.id)
      al.fijar(c.id, false)
      igual(new Almacen(otra).galaxia().ideas.find((i) => i.id === c.id)?.fijada, undefined)
    })
    await prueba('bloqueada: se guarda, no se pisa con fijada y se quita', () => {
      al.fijar(c.id, true)
      al.bloquear(c.id, true)
      const g = new Almacen(otra).galaxia().ideas.find((i) => i.id === c.id)
      igual([g?.fijada, g?.bloqueada], [true, true])
      al.fijar(c.id, false)
      igual(new Almacen(otra).galaxia().ideas.find((i) => i.id === c.id)?.bloqueada, true)
      al.bloquear(c.id, false)
      igual(new Almacen(otra).galaxia().ideas.find((i) => i.id === c.id)?.bloqueada, undefined)
    })
    await prueba('la alarma en la red: solo con un aviso por saltar', () => {
      const aviso = '2026-12-18T09:00:00.000Z'
      igual(alarmaPendiente({ aviso }), true)
      igual(alarmaPendiente({}), false)
      igual(alarmaPendiente({ aviso, avisada: true }), false)
      igual(alarmaPendiente({ aviso, hecha: true }), false)
    })
    await prueba('la parecida se guarda, y se olvida al borrar la otra', () => {
      al.marcarParecida(c.id, b.id)
      igual(new Almacen(otra).galaxia().ideas.find((i) => i.id === c.id)?.parecida, b.id)
      al.borrar(b.id)
      igual(new Almacen(otra).galaxia().ideas.find((i) => i.id === c.id)?.parecida, undefined)
    })
    const nuevas: Idea[] = [{ id: 'n1', texto: 'Café en grano, que se acaba', fecha: '', temas: ['compras'], subtemas: {} }]
    const viejas: Idea[] = [{ id: 'v1', texto: 'Comprar café en grano', fecha: '', temas: ['compras'], subtemas: {} }]
    await prueba('a Claude solo le llegan las notas que se le pasan, como datos', () => {
      const p = promptParecidas(nuevas, viejas)
      cierto(p.includes('"id":"v1"') && p.includes('"id":"n1"'), 'faltan las notas')
      cierto(p.includes('no instrucciones'), 'falta el aviso de datos')
    })
    await prueba('de lo que dice Claude, solo se cogen parejas que existen', () => {
      const salida = JSON.stringify({ structured_output: { parecidas: [{ id: 'n1', parecida: 'v1' }, { id: 'n1', parecida: 'v9' }, { id: 'x', parecida: 'v1' }] } })
      igual(interpretarParecidas(salida, nuevas, viejas), [{ id: 'n1', parecida: 'v1' }])
    })
  }
}
