import { join } from 'node:path'
import { Almacen } from '../src/main/almacen'
import { buscarAviso, diceHora, textoAviso } from '../src/shared/avisos'
import { avisoDeCita, esTemaRecordatorios, leerRecordatorio, nombreTemaRecordatorios, textoAlDia } from '../src/shared/recordatorios'
import { ponerIdioma } from '../src/shared/i18n'
import { carpeta, cierto, igual, prueba } from './ayudas'

export async function pruebasRecordatorios(): Promise<void> {
  console.log('Recordatorios')
  {
    // Lunes 14 de diciembre de 2026, a mediodía.
    const ahora = new Date(2026, 11, 14, 12, 0)
    const frase = 'Recordatorio. Tengo cita con el dentista el jueves a las siete y media de la tarde'
    await prueba('«Recordatorio» al principio, y se queda con lo de detrás', () => {
      igual(leerRecordatorio(frase), 'Tengo cita con el dentista el jueves a las siete y media de la tarde')
      igual(leerRecordatorio('recordatorio: pagar la luz'), 'Pagar la luz')
      igual(leerRecordatorio('Un recordatorio de algo'), null)
    })
    await prueba('la frase del dentista es el jueves a las 19:30', () => igual(textoAviso(buscarAviso(leerRecordatorio(frase)!, ahora)!, ahora), 'el jue 17 dic a las 19:30'))
    await prueba('avisa una hora antes; sin hora, a las 9:00; si ya pasó, no avisa', () => {
      igual(avisoDeCita(new Date(2026, 11, 17, 19, 30), true, ahora)?.toISOString(), new Date(2026, 11, 17, 18, 30).toISOString())
      igual(avisoDeCita(new Date(2026, 11, 15, 9, 0), false, ahora)?.toISOString(), new Date(2026, 11, 15, 9, 0).toISOString())
      igual(avisoDeCita(new Date(2026, 11, 14, 12, 30), true, ahora), null, 'a menos de una hora, sin aviso')
    })
    await prueba('qué textos dicen la hora', () => {
      for (const t of ['dentista el jueves a las 19:30', 'llamar el viernes a las 10', 'comer mañana a mediodía', 'cena esta noche', 'dentro de 2 horas']) igual(diceHora(t), true, t)
      for (const t of ['dentista el jueves', 'cumpleaños de Carolina el 20 de diciembre', 'pagar la luz mañana']) igual(diceHora(t), false, t)
    })
    const otra = join(carpeta, 'recordatorios')
    const al = new Almacen(otra)
    const jueves = new Date(2026, 11, 17, 19, 30)
    await prueba('escrito: va a Recordatorios, a mano, con el aviso una hora antes', () => {
      const r = al.guardar(frase, ahora)
      const g = new Almacen(otra).galaxia(ahora)
      const idea = g.ideas.find((i) => i.id === r.id)!
      const tema = g.temas.find((t) => t.id === idea.temas[0])!
      igual([tema.nombre, tema.aMano, idea.soloSubtema], ['Recordatorios', true, true])
      igual(idea.texto, 'Tengo cita con el dentista el jueves a las siete y media de la tarde')
      igual([idea.evento, idea.aviso, idea.avisoLuego], [jueves.toISOString(), new Date(2026, 11, 17, 18, 30).toISOString(), undefined])
    })
    await prueba('sin hora: avisa a las 9:00 de ese día', () => {
      const r = al.guardar('Recordatorio: cumpleaños de Carolina el 20 de diciembre', ahora)
      igual([r.evento, r.aviso], [new Date(2026, 11, 20, 9).toISOString(), new Date(2026, 11, 20, 9).toISOString()])
      const m = al.guardar('Recordatorio: llamar al banco mañana', ahora)
      igual(m.aviso, new Date(2026, 11, 15, 9).toISOString())
    })
    await prueba('el aviso salta y se da por avisado', () => {
      const r = al.guardar(frase, ahora)
      igual(al.marcarAvisada(r.id).avisada, true)
    })
    await prueba('de voz: una hora antes, o a las 9:00 si el audio no dice la hora', () => {
      const v = al.guardarVoz('Cita con el dentista el jueves a las 19:30', ahora, { evento: jueves, conHora: true })
      igual(v.aviso, new Date(2026, 11, 17, 18, 30).toISOString())
      const d = al.guardarVoz('Dentista el jueves', ahora, { evento: new Date(2026, 11, 17, 9, 0), conHora: false })
      igual(d.aviso, new Date(2026, 11, 17, 9, 0).toISOString())
    })
    await prueba('al editar la fecha se ajusta sola', () => {
      const r = al.guardar('Recordatorio: llamar a Carolina el viernes a las 10', ahora)
      const e = al.editar(r.id, 'Llamar a Carolina el sábado a las 10', ahora)
      igual([e.evento, e.aviso], [new Date(2026, 11, 19, 10).toISOString(), new Date(2026, 11, 19, 9).toISOString()])
      const f = al.editar(r.id, 'Llamar a Carolina el domingo', ahora)
      igual([f.evento, f.aviso], [new Date(2026, 11, 20, 9).toISOString(), new Date(2026, 11, 20, 9).toISOString()])
    })
    await prueba('sin fecha: a Recordatorios, sin aviso', () => {
      const r = al.guardar('Recordatorio: comprar sellos', ahora)
      igual([r.aviso, r.evento, r.texto], [undefined, undefined, 'Comprar sellos'])
    })
    // En inglés (21/12/2026). El idioma vuelve a español aunque falle.
    const enIngles = (fn: () => void) => () => {
      ponerIdioma('en')
      try {
        fn()
      } finally {
        ponerIdioma('es')
      }
    }
    const phrase = 'Reminder. Dentist appointment on Thursday at half past seven in the evening'
    await prueba(
      'en inglés: «Reminder» al principio; «Recordatorio» también, en cualquier idioma',
      enIngles(() => {
        igual(leerRecordatorio(phrase), 'Dentist appointment on Thursday at half past seven in the evening')
        igual(leerRecordatorio('reminder: pay the electricity bill'), 'Pay the electricity bill')
        igual(leerRecordatorio('A reminder of something'), null)
        igual(leerRecordatorio('Reminders are useful'), null)
        igual(leerRecordatorio('Recordatorio: pagar la luz'), 'Pagar la luz')
        igual(textoAviso(buscarAviso(leerRecordatorio(phrase)!, ahora)!, ahora), 'on Thu, Dec 17 at 7:30 PM')
      })
    )
    await prueba('«Reminder» también se reconoce con la app en español', () => igual(leerRecordatorio('Reminder: call the bank'), 'Call the bank'))
    await prueba(
      'en inglés: qué textos dicen la hora',
      enIngles(() => {
        for (const t of ['dentist on Thursday at 7:30 pm', 'call on Friday at 10', 'lunch tomorrow at noon', 'dinner tonight', 'in 2 hours', 'Friday afternoon', 'at 7']) igual(diceHora(t), true, t)
        for (const t of ['dentist on Thursday', "Carolina's birthday on December 20", 'pay the bill tomorrow', 'at one point']) igual(diceHora(t), false, t)
      })
    )
    await prueba('la categoría: «Recordatorios» o «Reminders», con los dos nombres en cualquier idioma', () => {
      cierto(esTemaRecordatorios('Recordatorios') && esTemaRecordatorios('reminders') && esTemaRecordatorios(' REMINDERS ') && !esTemaRecordatorios('Compras'), 'los dos nombres')
      igual(nombreTemaRecordatorios(['Compras']), 'Recordatorios')
      ponerIdioma('en')
      try {
        igual(nombreTemaRecordatorios(['Compras']), 'Reminders', 'nueva, en inglés:')
        igual(nombreTemaRecordatorios(['Compras', 'Recordatorios']), 'Recordatorios', 'la que ya hay:')
      } finally {
        ponerIdioma('es')
      }
      igual(nombreTemaRecordatorios(['Reminders']), 'Reminders', 'la que ya hay, en español:')
    })
    await prueba(
      'en inglés: escrito, con su cita y el aviso una hora antes',
      enIngles(() => {
        const r = al.guardar(phrase, ahora)
        igual([r.texto, r.evento, r.aviso], ['Dentist appointment on Thursday at half past seven in the evening', jueves.toISOString(), new Date(2026, 11, 17, 18, 30).toISOString()])
        const m = al.guardar('Reminder: call the bank tomorrow', ahora)
        igual([m.evento, m.aviso], [new Date(2026, 11, 15, 9).toISOString(), new Date(2026, 11, 15, 9).toISOString()])
      })
    )
    await prueba(
      'en inglés: el texto con el día dicho desde hoy',
      enIngles(() => {
        const martes = new Date(2026, 11, 15, 8, 0)
        igual(textoAlDia('Dentist tomorrow at 7:30 PM', new Date(2026, 11, 15, 19, 30), martes), 'Dentist today at 7:30 PM')
        igual(textoAlDia('Dentist on Friday at 10', new Date(2026, 11, 18, 10, 0), new Date(2026, 11, 17, 8, 0)), 'Dentist tomorrow at 10')
        igual(textoAlDia('Tomorrow: dentist', new Date(2026, 11, 18, 9, 0), martes), 'On Friday: dentist')
        igual(textoAlDia('Call back in 2 hours', new Date(2026, 11, 15, 14, 0), martes), 'Call back at 2:00 PM')
        igual(textoAlDia('Call back in 2 hours', new Date(2026, 11, 16, 14, 0), martes), 'Call back tomorrow at 2:00 PM')
        igual(textoAlDia('Game tonight', new Date(2026, 11, 14, 21, 0), martes), 'Game last night')
        igual(textoAlDia('Game this afternoon', new Date(2026, 11, 16, 17, 0), martes), 'Game tomorrow afternoon')
        igual(textoAlDia('Lunch next Friday', new Date(2027, 0, 8, 9, 0), martes), 'Lunch on January 8, 2027')
        igual(textoAlDia('Party Friday the 18th', new Date(2026, 11, 18, 9, 0), martes), 'Party Friday the 18th')
      })
    )
  }
}
