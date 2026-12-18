import { join } from 'node:path'
import { Almacen } from '../src/main/almacen'
import { buscarAviso, textoAviso } from '../src/shared/avisos'
import { leerRecordatorio, opcionesAviso } from '../src/shared/recordatorios'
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
    await prueba('solo se ofrece lo que aún puede avisar', () => {
      igual(opcionesAviso(new Date(2026, 11, 17, 19, 30), ahora).map((o) => o.clave), ['dia', 'hora', 'ambos'])
      igual(opcionesAviso(new Date(2026, 11, 15, 9, 0), ahora).map((o) => o.clave), ['hora'])
      igual(opcionesAviso(new Date(2026, 11, 14, 12, 30), ahora).map((o) => o.clave), [])
    })
    const otra = join(carpeta, 'recordatorios')
    const al = new Almacen(otra)
    const jueves = new Date(2026, 11, 17, 19, 30)
    await prueba('escrito: va a Recordatorios, a mano, con el aviso elegido', () => {
      const r = al.guardar(frase, ahora, 'dia')
      const g = new Almacen(otra).galaxia(ahora)
      const idea = g.ideas.find((i) => i.id === r.id)!
      const tema = g.temas.find((t) => t.id === idea.temas[0])!
      igual([tema.nombre, tema.aMano, idea.soloSubtema], ['Recordatorios', true, true])
      igual(idea.texto, 'Tengo cita con el dentista el jueves a las siete y media de la tarde')
      igual([idea.evento, idea.aviso, idea.avisoLuego], [jueves.toISOString(), new Date(2026, 11, 16, 19, 30).toISOString(), undefined])
      igual(Date.parse(idea.evento!) - Date.parse(idea.aviso!), 86_400_000, '1 día antes')
    })
    await prueba('sin elegir avisa una hora antes (17/12), y los dos avisan uno detrás de otro', () => {
      const r = al.guardar(frase, ahora)
      igual([r.evento, r.aviso], [jueves.toISOString(), new Date(2026, 11, 17, 18, 30).toISOString()])
      igual(al.guardar(frase, ahora, 'ninguno').aviso, undefined, 'quitado a propósito, sin aviso')
      const d = al.elegirAviso(r.id, 'ambos', ahora)
      igual([d.aviso, d.avisoLuego], [new Date(2026, 11, 16, 19, 30).toISOString(), new Date(2026, 11, 17, 18, 30).toISOString()])
      const leida = new Almacen(otra).galaxia().ideas.find((i) => i.id === r.id)!
      igual(leida.avisoLuego, d.avisoLuego, 'tras reabrir:')
      const tras = al.marcarAvisada(r.id)
      igual([tras.aviso, tras.avisoLuego, tras.avisada], [new Date(2026, 11, 17, 18, 30).toISOString(), undefined, undefined])
      igual(al.marcarAvisada(r.id).avisada, true)
    })
    await prueba('de voz: una hora antes mientras no se elija otra cosa; la × lo quita', () => {
      const v = al.guardarVoz('Cita con el dentista el jueves a las 19:30', ahora, { evento: jueves })
      igual(v.aviso, new Date(2026, 11, 17, 18, 30).toISOString())
      igual(al.elegirAviso(v.id, 'dia', ahora).aviso, new Date(2026, 11, 16, 19, 30).toISOString())
      igual(al.elegirAviso(v.id, 'ninguno', ahora).aviso, undefined)
    })
    await prueba('al editar la fecha se mantiene lo elegido', () => {
      const r = al.guardar('Recordatorio: llamar a Carolina el viernes a las 10', ahora, 'hora')
      const e = al.editar(r.id, 'Llamar a Carolina el sábado a las 10', ahora)
      igual([e.evento, e.aviso], [new Date(2026, 11, 19, 10).toISOString(), new Date(2026, 11, 19, 9).toISOString()])
    })
    await prueba('sin fecha: a Recordatorios, sin aviso', () => {
      const r = al.guardar('Recordatorio: comprar sellos', ahora)
      igual([r.aviso, r.evento, r.texto], [undefined, undefined, 'Comprar sellos'])
    })
  }
}
