import { useEffect, useState } from 'react'
import type { EstadoClasificar } from '@shared/tipos'

/**
 * Lo que está haciendo Claude, abajo en el centro (17/12, él: «se acabaron los tips; lo que hace Claude,
 * con más feedback visual, porque son cosas importantes»): el texto más visible y un icono animado según
 * la tarea. Al acabar, lo que ha pasado con una marca; si falla, el error.
 */

type Tarea = 'red' | 'nexo' | 'ideas' | 'titulos' | 'clasificar'

function tareaDe(que: string | undefined): Tarea {
  if (!que) return 'clasificar'
  if (/nexo/i.test(que)) return 'nexo'
  if (/red/i.test(que)) return 'red'
  if (/idea/i.test(que)) return 'ideas'
  if (/t[ií]tulo/i.test(que)) return 'titulos'
  return 'clasificar'
}

/** La red girando: cinco nodos y sus hilos. */
function IconoRed(): React.JSX.Element {
  return (
    <svg className="icono-actividad gira" width="22" height="22" viewBox="-11 -11 22 22" aria-hidden="true">
      <circle r="9.2" fill="none" stroke="currentColor" strokeOpacity=".3" strokeDasharray="1.5 2.5" />
      <path d="M0 0 L0 -7 M0 0 L6.6 -2.2 M0 0 L4.1 5.7 M0 0 L-4.1 5.7 M0 0 L-6.6 -2.2 M0 -7 L6.6 -2.2 L4.1 5.7 L-4.1 5.7 L-6.6 -2.2 Z" fill="none" stroke="currentColor" strokeOpacity=".55" strokeWidth=".8" />
      <circle r="2.2" fill="currentColor" />
      {[
        [0, -7],
        [6.6, -2.2],
        [4.1, 5.7],
        [-4.1, 5.7],
        [-6.6, -2.2]
      ].map(([x, y], i) => (
        <circle key={i} className="late" style={{ animationDelay: `${i * 0.25}s` }} cx={x} cy={y} r="1.5" fill="currentColor" />
      ))}
    </svg>
  )
}

/** Un hexágono al que llegan los nodos. */
function IconoNexo(): React.JSX.Element {
  return (
    <svg className="icono-actividad" width="22" height="22" viewBox="-11 -11 22 22" aria-hidden="true">
      <polygon className="respira" points="0,-5 4.33,-2.5 4.33,2.5 0,5 -4.33,2.5 -4.33,-2.5" fill="currentColor" />
      {[0, 120, 240].map((g, i) => (
        <g key={g} transform={`rotate(${g})`}>
          <circle className="llega" style={{ animationDelay: `${i * 0.4}s` }} cx="0" cy="-9.5" r="1.4" fill="currentColor" />
        </g>
      ))}
    </svg>
  )
}

/** Una idea que da chispas. */
function IconoIdeas(): React.JSX.Element {
  return (
    <svg className="icono-actividad" width="22" height="22" viewBox="-11 -11 22 22" aria-hidden="true">
      <circle r="3" fill="currentColor" />
      {[-60, 0, 60, 120, 180, 240].map((g, i) => (
        <g key={g} transform={`rotate(${g})`}>
          <line className="chispa" style={{ animationDelay: `${(i % 3) * 0.3}s` }} x1="0" y1="-5.5" x2="0" y2="-9" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
        </g>
      ))}
    </svg>
  )
}

/** Un lápiz que escribe. */
function IconoTitulos(): React.JSX.Element {
  return (
    <svg className="icono-actividad" width="22" height="22" viewBox="0 0 22 22" aria-hidden="true">
      <path className="escribe" d="M2 18.5 C5 15, 7 21, 10 17.5 S15 16, 20 18" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
      <g className="lapiz">
        <path d="M12.5 3.5 l3 3 -7 7 -3.6 .9 .9 -3.6 Z" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
      </g>
    </svg>
  )
}

/** Nodos que van a sus categorías: tres puntos dando vueltas al centro. */
function IconoClasificar(): React.JSX.Element {
  return (
    <svg className="icono-actividad gira-rapido" width="22" height="22" viewBox="-11 -11 22 22" aria-hidden="true">
      <circle r="7.5" fill="none" stroke="currentColor" strokeOpacity=".25" />
      <circle r="2" fill="currentColor" />
      {[0, 120, 240].map((g) => (
        <circle key={g} transform={`rotate(${g})`} cx="0" cy="-7.5" r="1.8" fill="currentColor" />
      ))}
    </svg>
  )
}

const ICONO: Record<Tarea, () => React.JSX.Element> = { red: IconoRed, nexo: IconoNexo, ideas: IconoIdeas, titulos: IconoTitulos, clasificar: IconoClasificar }

/** Qué se enseña: si cambia, lo de antes se va con un fundido antes de que entre lo nuevo. */
function clave(clas: EstadoClasificar): string | null {
  if (clas.fase === 'clasificando') return `c:${clas.que ?? clas.cuantas}`
  if (clas.fase === 'error') return `e:${clas.mensaje}`
  return clas.aviso ? `a:${clas.aviso}` : null
}

/** Lo que tarda en irse (con `.sale`, en estilos.css). */
const SALE_MS = 320

export function Actividad({ clas }: { clas: EstadoClasificar }): React.JSX.Element | null {
  // Lo que está a la vista, y si se está yendo (17/12, él: «que se vayan con estilo, con un pequeño fade»).
  const [vista, setVista] = useState(clas)
  const [sale, setSale] = useState(false)
  const ahora = clave(clas)
  const antes = clave(vista)
  useEffect(() => {
    if (ahora === antes || antes === null) {
      setVista(clas)
      setSale(false)
      return
    }
    setSale(true)
    const reloj = setTimeout(() => {
      setVista(clas)
      setSale(false)
    }, SALE_MS)
    return () => clearTimeout(reloj)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ahora])
  return pintar(vista, sale)
}

function pintar(clas: EstadoClasificar, sale: boolean): React.JSX.Element | null {
  const fuera = sale ? ' sale' : ''
  if (clas.fase === 'clasificando') {
    const Icono = ICONO[tareaDe(clas.que)]
    const texto = clas.que ?? (clas.cuantas > 1 ? `Clasificando ${clas.cuantas} nodos…` : 'Clasificando…')
    return (
      <span key={texto} className={`actividad trabajando tarea-${tareaDe(clas.que)}${fuera}`} role="status">
        <Icono />
        <span className="texto-actividad">{texto}</span>
      </span>
    )
  }
  if (clas.fase === 'error')
    return (
      <span className={`actividad fallo${fuera}`} role="alert">
        <svg className="icono-actividad" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 3 2.5 20h19Z" />
          <path d="M12 10v4.5M12 17.4v.1" />
        </svg>
        <span className="texto-actividad">{clas.mensaje}</span>
      </span>
    )
  if (clas.aviso) {
    // De uno en uno: el primero de la cola (vienen uno por línea).
    const aviso = clas.aviso.split('\n')[0]
    return (
      <span key={clas.aviso} className={`actividad hecho${fuera}`} role="status">
        <svg className="icono-actividad" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="9.5" strokeOpacity=".45" />
          <path d="m7.5 12.3 3 3 6-6.3" />
        </svg>
        <span className="texto-actividad">{aviso}</span>
      </span>
    )
  }
  return null
}
