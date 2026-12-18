import { vigilarSilencio } from '../src/shared/voz'
import { igual, prueba } from './ayudas'

export async function pruebasSilencio(): Promise<void> {
  console.log('Parar solo al callarse')
  {
    const voz = 0.1
    const nada = 0.002
    /** Pasa una secuencia de [volumen, ms que dura] cada 100 ms y dice en qué ms paró (o null). */
    const cuandoPara = (tramos: Array<[number, number]>): number | null => {
      const v = vigilarSilencio(3000, 8000)
      let t = 0
      for (const [rms, dura] of tramos)
        for (let i = 0; i < dura; i += 100, t += 100) if (v(rms, t)) return t
      return null
    }
    await prueba('tras hablar, tres segundos callado lo para', () => igual(cuandoPara([[nada, 1000], [voz, 2000], [nada, 5000]]), 6000))
    await prueba('las pausas cortas al hablar no lo paran', () => igual(cuandoPara([[voz, 1500], [nada, 2000], [voz, 1500], [nada, 2500]]), null))
    await prueba('sin oír nada, a los ocho segundos para (un golpe suelto no cuenta)', () => {
      igual(cuandoPara([[nada, 4000], [voz, 100], [nada, 6000]]), 8000)
      igual(cuandoPara([[nada, 7900]]), null)
    })
    await prueba('si empieza a hablar antes de los ocho, sigue hasta callarse', () => igual(cuandoPara([[nada, 6000], [voz, 4000], [nada, 5000]]), 13000))
  }
}
