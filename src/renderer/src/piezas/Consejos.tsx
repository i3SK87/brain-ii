import { useEffect, useState } from 'react'

/** Cada cuánto cambia de consejo. */
const CADA_MS = 14_000

/** Los trucos de la app que no se ven a simple vista. Los de Claude, solo con Claude. */
const TODOS: Array<{ texto: string; claude?: boolean }> = [
  { texto: 'Empieza un nodo por «#Tema#» para meterlo en esa categoría; con «#Tema/Subtema#», también en el subtema.' },
  { texto: 'Empieza un nodo por «Recordatorio» y di cuándo («mañana a las 10») para que te avise.' },
  { texto: 'Si un nodo dice cuándo («el viernes», «dentro de 2 horas»), avisa ese día.' },
  { texto: 'Clic derecho en una categoría para borrarla con sus nodos.' },
  { texto: 'Borrar es de un clic: lo borrado pasa 24 h en la papelera, arriba a la derecha, por si lo quieres recuperar.' },
  { texto: 'El atajo de abajo a la izquierda apunta un nodo desde cualquier programa. Púlsalo para cambiarlo.' },
  { texto: 'Los nodos de voz tienen su propio atajo, en Ajustes. Paran solas cuando te callas 3 segundos.' },
  { texto: 'Ctrl+F busca nodos y categorías.' },
  { texto: 'Con un nodo abierto, ← y → pasan por los demás de su categoría.' },
  { texto: 'La rueda acerca y aleja; arrastrando te mueves. La calavera o la tecla 0 encuadran toda la red.' },
  { texto: 'La chincheta de un nodo lo fija: brilla más y sale el primero de su categoría.' },
  { texto: 'La etiqueta de abajo de un nodo cambia su categoría.' },
  { texto: 'En Ajustes puedes conectar Google Calendar para que el móvil te avise de los recordatorios y los nodos con fecha.' },
  { texto: 'Los recordatorios se dan por hechos solos al día siguiente de la cita.' },
  { texto: 'Los hexágonos dorados son nodos que Claude ha unido en algo mayor. Púlsalos para leerlo.', claude: true },
  { texto: 'Un hexágono con «</>» es una app: DESARROLLAR, en su panel, abre Claude Code en una carpeta nueva para programarla.', claude: true },
  { texto: 'Si un hexágono no te convence, bórralo: va a la papelera y «Pensar otra unión», aquí abajo, le pide a Claude otra distinta con los nodos que quedan.', claude: true },
  { texto: 'Los puntitos tenues alrededor de un nodo son ideas que propone Claude. Ábrelo para verlas.', claude: true }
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
