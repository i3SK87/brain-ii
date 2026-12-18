import { join } from 'node:path'
import { Almacen } from '../src/main/almacen'
import { buscarAviso, diceHora, textoAviso } from '../src/shared/avisos'
import { avisoDeCita, leerRecordatorio } from '../src/shared/recordatorios'
import { carpeta, igual, prueba } from './ayudas'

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
  }
}
