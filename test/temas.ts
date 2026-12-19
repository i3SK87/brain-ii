import { PALETA, aId, colorLibre, leerEtiqueta, nombreLimpio } from '../src/shared/temas'
import { cierto, igual, prueba } from './ayudas'

export async function pruebasTemas(): Promise<void> {
  console.log('Temas')
  await prueba('nombres e id', () => {
    igual(aId('Apps propias'), 'apps-propias')
    igual(aId('Café'), 'cafe')
    igual(aId('¿¿??'), 'tema')
    cierto(aId('🎮') !== aId('🍕') && aId('🎮') === aId(' 🎮 ') && /^[\w-]+$/.test(aId('日本')), 'sin letras latinas, cada una el suyo (19/12)')
    igual(nombreLimpio('  café   de  especialidad '), 'Café de especialidad')
  })
  await prueba('leer la etiqueta del principio', () => {
    igual(leerEtiqueta('#BRAIN II# Añadir audio'), { tema: 'BRAIN II', subtema: '', resto: 'Añadir audio', largo: 11 })
    igual(leerEtiqueta('#Hogar / Reformas#Pintar')?.subtema, 'Reformas')
    igual(leerEtiqueta('Aprender C# y F#'), null, 'en medio no cuenta:')
    igual(leerEtiqueta('#sin cerrar'), null)
    igual(leerEtiqueta('## nada'), null)
  })
  await prueba('colores libres: primero la paleta, luego otros nuevos que no se repiten', () => {
    igual(colorLibre([]), PALETA[0])
    igual(colorLibre([PALETA[0], PALETA[2]]), PALETA[1])
    const usados = [...PALETA]
    for (let k = 0; k < 30; k++) {
      const c = colorLibre(usados)
      cierto(/^#[0-9a-f]{6}$/.test(c), `color raro: ${c}`)
      cierto(!usados.includes(c), `repetido: ${c}`)
      usados.push(c)
    }
  })
}
