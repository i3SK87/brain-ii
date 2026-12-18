import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { Almacen } from '../src/main/almacen'
import { carpeta, cierto, igual, lanza, prueba } from './ayudas'

export async function pruebasNotasDeVoz(): Promise<void> {
  console.log('Notas de voz, sin audio')
  {
    const otra = join(carpeta, 'voz')
    const al = new Almacen(otra)
    await prueba('se guarda lo transcrito y ningún audio', () => {
      const v = al.guardarVoz('Que la galaxia gire más despacio')
      igual(readdirSync(join(otra, 'ideas')).filter((f) => !f.endsWith('.md')), [])
      const leida = new Almacen(otra).galaxia().ideas.find((i) => i.id === v.id)!
      igual([leida.texto, leida.audio, leida.duracion], ['Que la galaxia gire más despacio', undefined, undefined])
      cierto(al.porClasificar().some((i) => i.id === v.id), 'debería clasificarse')
    })
    await prueba('sin nada dicho no se guarda', () => lanza(() => al.guardarVoz('  '), /vací[ao]/))
  }
}
