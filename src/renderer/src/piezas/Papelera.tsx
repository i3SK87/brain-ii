import { useEffect, useRef, useState } from 'react'
import { HORAS_PAPELERA, type EnPapelera } from '@shared/tipos'
import { Icono } from './Iconos'
import { t } from '@shared/i18n'

/** «23 h» o «40 min»: lo que le falta para irse del todo (19/12, él: más compacto). */
function queda(borrada: string, ahora: number): string {
  const ms = Date.parse(borrada) + HORAS_PAPELERA * 3_600_000 - ahora
  if (ms <= 60_000) return t('ya')
  const min = Math.floor(ms / 60_000)
  return min >= 60 ? `${Math.floor(min / 60)} h` : `${min} min`
}

/** Lo de una categoría borrada va junto (sus uniones, las últimas); las notas y las uniones borradas sueltas, aparte. */
function agrupar(lista: EnPapelera[]): Array<{ categoria: string | null; uniones?: boolean; notas: EnPapelera[] }> {
  const grupos: Array<{ categoria: string | null; uniones?: boolean; notas: EnPapelera[] }> = []
  const sueltas: EnPapelera[] = []
  const uniones: EnPapelera[] = []
  for (const e of [...lista.filter((x) => !x.union), ...lista.filter((x) => x.union)]) {
    if (!e.categoria) {
      ;(e.union ? uniones : sueltas).push(e)
      continue
    }
    // La misma categoría o subcategoría, un solo grupo, aunque se borrara en dos veces (19/12, él).
    const g = grupos.find((x) => x.categoria === e.categoria)
    if (g) g.notas.push(e)
    else grupos.push({ categoria: e.categoria, notas: [e] })
  }
  if (sueltas.length > 0) grupos.push({ categoria: null, notas: sueltas })
  if (uniones.length > 0) grupos.push({ categoria: null, uniones: true, notas: uniones })
  return grupos
}

interface Props {
  alCerrar: () => void
}

/**
 * La papelera, bajo su botón de arriba a la derecha: lo borrado en las
 * últimas 24 h, con «Recuperar». Lo que cumple las 24 h se va solo.
 */
export function Papelera({ alCerrar }: Props): React.JSX.Element {
  const [lista, setLista] = useState<EnPapelera[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [ahora, setAhora] = useState(() => Date.now())
  const panel = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const leer = (): void => {
      window.brain.papelera.ver().then(setLista, (e: unknown) => setError(e instanceof Error ? e.message : String(e)))
      setAhora(Date.now())
    }
    leer()
    const dejar = window.brain.galaxia.alCambiar(leer)
    const reloj = setInterval(() => setAhora(Date.now()), 60_000)
    return () => {
      dejar()
      clearInterval(reloj)
    }
  }, [])

  // Un clic fuera lo cierra (su botón se cuida solo: abre y cierra).
  useEffect(() => {
    const fuera = (e: MouseEvent): void => {
      const t = e.target as Element | null
      if (panel.current?.contains(t) || t?.closest('.boton-papelera')) return
      alCerrar()
    }
    document.addEventListener('mousedown', fuera)
    return () => document.removeEventListener('mousedown', fuera)
  }, [alCerrar])

  const recuperar = (ids: string[]): void => {
    setError(null)
    window.brain.papelera.recuperar(ids).catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
  }

  return (
    <div className="ajustes papelera" ref={panel} role="dialog" aria-label={t('Papelera')}>
      {/* Compacta (19/12, él): sin la frase de las 24 h (va en el título), y «Recuperar» como icono. */}
      <h2 title={t('Lo borrado se va del todo a las {n} h', { n: HORAS_PAPELERA })}>
        <span>
          {t('PAPELERA')} <span className="horas">· {HORAS_PAPELERA} h</span>
        </span>
        <button type="button" className="cerrar-ajustes" aria-label={t('Cerrar la papelera')} onClick={alCerrar}>
          ×
        </button>
      </h2>
      {lista && lista.length === 0 && <div className="vacia">{t('Vacía.')}</div>}
      {lista &&
        agrupar(lista).map((g) => {
          const color = g.notas.find((n) => n.temas?.[0]?.color)?.temas?.[0]?.color
          return (
            <section key={g.categoria ?? (g.uniones ? 'uniones' : 'sueltas')}>
              <div className="cabeza-grupo">
                <h3 title={g.categoria ?? undefined}>
                  {g.categoria && color && <i style={{ background: color }} />}
                  <span className="corta">{g.categoria ?? (g.uniones ? t('Nexos') : t('Nodos'))}</span>
                </h3>
                {g.notas.length > 1 && (
                  <button type="button" className="recuperar todo" title={t('Recuperar todo ({n})', { n: g.notas.length })} aria-label={t('Recuperar los {n}', { n: g.notas.length })} onClick={() => recuperar(g.notas.map((n) => n.id))}>
                    <span>{g.notas.length}</span>
                    <Icono que="deshacer" tam={12} />
                  </button>
                )}
              </div>
              <ul>
                {g.notas.map((n) => (
                  <li key={n.id}>
                    {n.union && (
                      <svg className="hexagono-borrado" width="9" height="9" viewBox="-5 -5 10 10" role="img" aria-label={t('Nexo')}>
                        <polygon points="0,-4.6 4,-2.3 4,2.3 0,4.6 -4,2.3 -4,-2.3" />
                      </svg>
                    )}
                    {/* Su título corto si lo tiene (19/12, él); el texto entero, al pasar el ratón. */}
                    <span className="texto-borrado" title={n.texto}>
                      {n.titulo || n.texto || t('Nodo de voz')}
                    </span>
                    <span className="queda" title={t('Se va del todo en {tiempo}', { tiempo: queda(n.borrada, ahora) })}>
                      {queda(n.borrada, ahora)}
                    </span>
                    <button type="button" className="recuperar" title={t('Recuperar')} aria-label={t('Recuperar {que}', { que: n.titulo || n.texto || t('el nodo de voz') })} onClick={() => recuperar([n.id])}>
                      <Icono que="deshacer" tam={12} />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )
        })}
      {error && <div className="nota aviso">{error}</div>}
    </div>
  )
}
