import { useEffect, useState } from 'react'
import type { EstadoClasificar } from '@shared/tipos'
import { leerAviso, type TipoAviso } from '@shared/avisoCorto'
import { t } from '@shared/i18n'

/**
 * Lo que está haciendo Claude (17/12, él: «se acabaron los tips; lo que hace Claude, con más feedback visual,
 * porque son cosas importantes»): un icono animado según la tarea. Al acabar, lo que ha pasado; si falla, el error.
 * Desde el 20/12, bajo la barra y como mini tarjeta (elegida sobre maqueta): el icono a la izquierda y, al lado,
 * el rótulo en mayúsculas pequeñas encima del título en negrita.
 */

type Tarea = 'red' | 'nexo' | 'ideas' | 'titulos' | 'clasificar'

function tareaDe(que: string | undefined): Tarea {
  if (!que) return 'clasificar'
  // Lo que hace llega ya en el idioma de la app: se reconoce en español y en inglés.
  if (/nexo|reescrib|nexus|rewrit/i.test(que)) return 'nexo'
  if (/\bred\b|network/i.test(que)) return 'red'
  if (/idea/i.test(que)) return 'ideas'
  if (/t[ií]tulo|title/i.test(que)) return 'titulos'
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

/** Sin puntos suspensivos en ningún aviso (20/12, él): ni en lo que hace Claude ni en un título que los traiga. */
function sinPuntos(t: string): string {
  return t.replace(/\s*(…|\.\.\.)\s*$/u, '').replace(/…/gu, '')
}

/**
 * Los iconos de lo que ha pasado, uno por tipo, en su color (los de la opción A de la maqueta), animados como los de
 * lo que hace Claude (20/12, él: «anima todos los iconos»): el check se dibuja, el hexágono gira, los puntos de la red
 * laten, la tapa de la papelera se levanta y la exclamación parpadea. Ver `aviso-*` en estilos.css.
 */
function IconoAviso({ tipo }: { tipo: TipoAviso | 'error' }): React.JSX.Element {
  const comun = { className: 'icono-aviso', width: 14, height: 14, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true }
  if (tipo === 'hecho')
    return (
      <svg {...comun} strokeWidth="2.2">
        <path className="traza" pathLength={1} d="m5 12.5 4.5 4.5L19 7.5" />
      </svg>
    )
  if (tipo === 'nexo')
    return (
      <svg {...comun} strokeWidth="2">
        <path className="gira-hex" d="M12 3l7.8 4.5v9L12 21l-7.8-4.5v-9Z" />
      </svg>
    )
  if (tipo === 'fuera')
    return (
      <svg {...comun} strokeWidth="2">
        <path className="tapa" d="M4 7h16M10 7V4.5h4V7" />
        <path d="M6.5 7l1 13h9l1-13" />
      </svg>
    )
  if (tipo === 'error')
    return (
      <svg {...comun} strokeWidth="2">
        <path d="M12 3 2.5 20h19Z" />
        <path className="parpadea" d="M12 10v4.5M12 17.4v.1" />
      </svg>
    )
  return (
    <svg {...comun} strokeWidth="2">
      <path d="M6 17 12 6l6 9Z" strokeOpacity=".5" />
      {[
        [6, 17],
        [12, 6],
        [18, 15]
      ].map(([x, y], i) => (
        <circle key={i} className="late" style={{ animationDelay: `${i * 0.3}s` }} cx={x} cy={y} r="2" fill="currentColor" />
      ))}
    </svg>
  )
}

/** Qué se enseña: si cambia, lo de antes se va con un fundido antes de que entre lo nuevo. */
function clave(clas: EstadoClasificar): string | null {
  if (clas.fase === 'clasificando') return `c:${clas.que ?? clas.cuantas}`
  if (clas.fase === 'error') return `e:${clas.mensaje}`
  return clas.aviso ? `a:${clas.aviso}` : null
}

/** Lo que tarda en irse (con `.sale`, en estilos.css). */
const SALE_MS = 150

/** `cuenta`: «1/3» cuando vienen varios seguidos. */
export function Actividad({ clas, cuenta }: { clas: EstadoClasificar; cuenta?: string }): React.JSX.Element | null {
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
  return pintar(vista, sale, cuenta)
}

/** La mini tarjeta: el icono y, al lado, el rótulo encima del título. */
export function MiniAviso(p: { icono: React.ReactNode; tipo: string; rotulo: string; destino?: string; cuenta?: string; titulo: React.ReactNode; extra?: string; pista?: string; sale?: boolean; alerta?: boolean; children?: React.ReactNode }): React.JSX.Element {
  return (
    <div className={`aviso-mini tipo-${p.tipo}${p.sale ? ' sale' : ''}`} role={p.alerta ? 'alert' : 'status'} title={p.pista}>
      <div className="aviso-fila">
        {p.icono}
        <div className="aviso-cuerpo">
          <span className="aviso-cabeza">
            <span className="aviso-rotulo">
              {p.rotulo}
              {p.destino && <span className="aviso-destino"> → {p.destino}</span>}
            </span>
            {p.cuenta && <span className="aviso-cuenta">{p.cuenta}</span>}
          </span>
          <span className="aviso-titulo">
            {p.titulo}
            {p.extra && <span className="aviso-extra"> · {p.extra}</span>}
          </span>
        </div>
      </div>
      {p.children}
    </div>
  )
}

function pintar(clas: EstadoClasificar, sale: boolean, cuenta?: string): React.JSX.Element | null {
  if (clas.fase === 'clasificando') {
    const Icono = ICONO[tareaDe(clas.que)]
    const texto = sinPuntos(clas.que ?? (clas.cuantas > 1 ? t('Clasificando {n} nodos', { n: clas.cuantas }) : t('Clasificando')))
    return <MiniAviso key={texto} tipo={`claude tarea-${tareaDe(clas.que)}`} icono={<Icono />} rotulo="Claude" titulo={texto} sale={sale} />
  }
  if (clas.fase === 'error') return <MiniAviso tipo="error" icono={<IconoAviso tipo="error" />} rotulo={t('Error')} titulo={sinPuntos(clas.mensaje)} sale={sale} alerta />
  if (clas.aviso) {
    // De uno en uno: el primero de la cola (vienen uno por línea).
    const a = leerAviso(clas.aviso.split('\n')[0])
    return <MiniAviso key={clas.aviso} tipo={a.tipo} icono={<IconoAviso tipo={a.tipo} />} rotulo={a.rotulo} destino={a.destino && sinPuntos(a.destino)} cuenta={cuenta} titulo={sinPuntos(a.titulo)} extra={a.extra} sale={sale} />
  }
  return null
}

export { IconoAviso, sinPuntos }
