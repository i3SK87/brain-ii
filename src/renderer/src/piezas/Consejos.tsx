import { useEffect, useState } from 'react'

/** Cada cuánto cambia de consejo. */
const CADA_MS = 14_000

/** Los trucos de la app que no se ven a simple vista. Los de Claude, solo con Claude. */
const TODOS: Array<{ texto: string; claude?: boolean }> = [
  { texto: 'Empieza un nodo con «#Tema#» o «#Tema/Subtema#» para elegir su categoría.' },
  { texto: 'Una cita con su día («dentista el 30 a las 7») va sola a Recordatorios: te avisará.' },
  { texto: 'Un nodo con fecha («el viernes», «en 2 horas») avisa ese día.' },
  { texto: 'Clic derecho en una categoría, un nodo o un nexo para acercarte o borrarlo.' },
  { texto: 'Lo borrado pasa 24 h en la papelera, arriba a la derecha.' },
  { texto: 'El atajo de abajo a la izquierda apunta un nodo desde cualquier programa.' },
  { texto: 'Los nodos de voz tienen su atajo en Ajustes y paran solos tras 3 segundos de silencio.' },
  { texto: 'Ctrl+F busca nodos y categorías.' },
  { texto: 'Con un nodo abierto, ← y → pasan por los demás de su categoría.' },
  { texto: 'Rueda para el zoom, arrastrar para moverte; la calavera o el 0 encuadran la red.' },
  { texto: 'La chincheta fija un nodo: brilla más y sale el primero.' },
  { texto: 'La etiqueta de abajo de un nodo cambia su categoría.' },
  { texto: 'Con Google Calendar, en Ajustes, también te avisa el móvil.' },
  { texto: 'Los recordatorios se marcan como hechos al día siguiente.' },
  { texto: 'Los hexágonos dorados son nexos: nodos que Claude junta en algo mayor.', claude: true },
  { texto: 'Un nexo con «</>» es una app: DESARROLLAR la programa con Claude Code.', claude: true },
  { texto: 'Si un nexo no te convence, bórralo y pulsa «Pensar otro nexo», aquí abajo.', claude: true },
  { texto: 'Los puntitos tenues junto a un nodo son ideas que propone Claude.', claude: true },
  { texto: 'Un nexo puede absorber sus nodos para despejar el lienzo: el botón de las flechas, en su menú.', claude: true }
]

/**
 * La línea de abajo cuando no hay nada que contar: un truco de la app cada
 * rato, en orden aleatorio, sin repetir hasta acabar la vuelta.
 */
export function Consejos({ usarClaude }: { usarClaude: boolean }): React.JSX.Element {
  const [orden, setOrden] = useState<number[]>([])
  const [i, setI] = useState(0)

  useEffect(() => {
    const validos = TODOS.map((_, n) => n).filter((n) => usarClaude || !TODOS[n].claude)
    for (let n = validos.length - 1; n > 0; n--) {
      const m = Math.floor(Math.random() * (n + 1))
      ;[validos[n], validos[m]] = [validos[m], validos[n]]
    }
    setOrden(validos)
    setI(0)
  }, [usarClaude])

  useEffect(() => {
    const reloj = setInterval(() => setI((n) => n + 1), CADA_MS)
    return () => clearInterval(reloj)
  }, [])

  const consejo = orden.length > 0 ? TODOS[orden[i % orden.length]].texto : ''
  return (
    <span key={consejo} className="estado consejo">
      {consejo}
    </span>
  )
}
