import { useEffect, useState } from 'react'

/** Cada cuánto cambia de consejo. */
const CADA_MS = 14_000

/** Los trucos de la app que no se ven a simple vista. Los de Claude, solo con Claude. */
const TODOS: Array<{ texto: string; claude?: boolean }> = [
  { texto: 'Empieza una nota por «#Tema#» para meterla en esa categoría; con «#Tema/Subtema#», también en el subtema.' },
  { texto: 'Empieza una nota por «Recordatorio» y di cuándo («mañana a las 10») para que te avise.' },
  { texto: 'Si una nota dice cuándo («el viernes», «dentro de 2 horas»), avisa ese día.' },
  { texto: 'Clic derecho en una categoría para borrarla con sus notas.' },
  { texto: 'Borrar es de un clic: lo borrado pasa 24 h en la papelera, arriba a la derecha, por si lo quieres recuperar.' },
  { texto: 'El atajo de abajo a la izquierda apunta una nota desde cualquier programa. Púlsalo para cambiarlo.' },
  { texto: 'Las notas de voz tienen su propio atajo, en Ajustes. Paran solas cuando te callas 3 segundos.' },
  { texto: 'Ctrl+F busca notas y categorías.' },
  { texto: 'Con una nota abierta, ← y → pasan por las demás de su categoría.' },
  { texto: 'La rueda acerca y aleja; arrastrando te mueves. La calavera o la tecla 0 encuadran toda la red.' },
  { texto: 'La chincheta de una nota la fija: brilla más y sale la primera de su categoría.' },
  { texto: 'La etiqueta de abajo de una nota cambia su categoría.' },
  { texto: 'En Ajustes puedes conectar Google Calendar para que el móvil te avise de los recordatorios y las notas con fecha.' },
  { texto: 'Los recordatorios se dan por hechos solos al día siguiente de la cita.' },
  { texto: 'Los hexágonos dorados son notas que Claude ha unido en algo mayor. Púlsalos para leerlo.', claude: true },
  { texto: 'Un hexágono con «</>» es una app: DESARROLLAR, en su panel, abre Claude Code en una carpeta nueva para programarla.', claude: true },
  { texto: 'Si un hexágono no te convence, bórralo: va a la papelera y «Pensar otra unión», aquí abajo, le pide a Claude otra distinta con las notas que quedan.', claude: true },
  { texto: 'Los puntitos tenues alrededor de una nota son ideas que propone Claude. Ábrela para verlas.', claude: true }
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
