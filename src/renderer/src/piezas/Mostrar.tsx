/**
 * Qué categorías se ven en la red (21/12, él: «si quieres ver solo los elementos de trabajo, ocultas las demás»).
 * Es solo vista: la red sigue entera por debajo. Con algo oculto, el botón dice cuántas se ven («2 de 3»)
 * para que no se olvide que se mira solo una parte. Se guarda en los ajustes.
 */
import { useEffect, useRef, useState } from 'react'
import type { Galaxia } from '@shared/tipos'
import { t, tn } from '@shared/i18n'

interface Props {
  /** La red entera, sin filtrar: aquí salen también las ocultas. */
  galaxia: Galaxia
  ocultas: string[]
}

export function Mostrar({ galaxia, ocultas }: Props): React.JSX.Element | null {
  const [abierto, setAbierto] = useState(false)
  // Lo marcado se ve al momento, sin esperar a los ajustes: dos casillas seguidas no se pisan.
  const [marcadas, setMarcadas] = useState(ocultas)
  const ultimas = useRef(ocultas)
  useEffect(() => {
    ultimas.current = ocultas
    setMarcadas(ocultas)
  }, [ocultas])
  const caja = useRef<HTMLDivElement>(null)
  const temas = galaxia.temas
  const oculto = new Set(marcadas.filter((id) => temas.some((x) => x.id === id)))
  const vistas = temas.length - oculto.size

  // Se cierra con un clic fuera o con Esc.
  useEffect(() => {
    if (!abierto) return
    const fuera = (e: PointerEvent): void => {
      if (caja.current && !caja.current.contains(e.target as Node)) setAbierto(false)
    }
    const tecla = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        setAbierto(false)
      }
    }
    document.addEventListener('pointerdown', fuera, true)
    document.addEventListener('keydown', tecla, true)
    return () => {
      document.removeEventListener('pointerdown', fuera, true)
      document.removeEventListener('keydown', tecla, true)
    }
  }, [abierto])

  if (temas.length < 2 && oculto.size === 0) return null

  const poner = (ids: string[]): void => {
    ultimas.current = ids
    setMarcadas(ids)
    window.brain.ajustes.ponerCategoriasOcultas(ids).catch((e: unknown) => console.error(e))
  }
  const cambiar = (id: string): void => {
    const antes = ultimas.current
    poner(antes.includes(id) ? antes.filter((x) => x !== id) : [...antes, id])
  }
  const nodosDe = (id: string): number => galaxia.ideas.filter((i) => i.temas.includes(id)).length

  return (
    <div className="mostrar" ref={caja}>
      <button
        type="button"
        className={`rueda${abierto ? ' abierta' : ''}${oculto.size > 0 ? ' con-ocultas' : ''}`}
        title={t('Categorías que se ven')}
        aria-label={t('Categorías que se ven')}
        aria-expanded={abierto}
        onClick={() => setAbierto((a) => !a)}
      >
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
          <path d="M1.4 8s2.4-4.4 6.6-4.4S14.6 8 14.6 8s-2.4 4.4-6.6 4.4S1.4 8 1.4 8Z" fill="none" stroke="currentColor" strokeWidth="1.15" strokeLinejoin="round" />
          <circle cx="8" cy="8" r="2" fill="none" stroke="currentColor" strokeWidth="1.15" />
          {oculto.size > 0 && <path d="M2.6 2.6l10.8 10.8" stroke="currentColor" strokeWidth="1.15" strokeLinecap="round" />}
        </svg>
        {oculto.size > 0 && <span className="mostrar-cuenta">{t('{n} de {total}', { n: vistas, total: temas.length })}</span>}
      </button>
      {abierto && (
        <div className="menu-tema mostrar-menu" role="menu" aria-label={t('Categorías que se ven')}>
          <div className="menu-titulo">{t('VER EN LA RED')}</div>
          {temas.map((x) => {
            const si = !oculto.has(x.id)
            return (
              <button key={x.id} type="button" role="menuitemcheckbox" aria-checked={si} className={si ? 'mostrar-fila' : 'mostrar-fila apagada'} onClick={() => cambiar(x.id)}>
                <span className="mostrar-casilla" style={{ borderColor: x.color, background: si ? x.color : 'transparent' }} aria-hidden="true">
                  {si && (
                    <svg width="10" height="10" viewBox="0 0 10 10">
                      <path d="M2 5.2 4.1 7.2 8 2.9" fill="none" stroke="#0b0b0d" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  )}
                </span>
                <span className="mostrar-nombre">{x.nombre}</span>
                <span className="mostrar-n">{tn(nodosDe(x.id), '{n} nodo', '{n} nodos')}</span>
              </button>
            )
          })}
          <div className="menu-raya" role="separator" />
          {oculto.size > 0 && (
            <button type="button" onClick={() => poner([])}>
              {t('Ver todas')}
            </button>
          )}
          {vistas > 0 && (
            <button type="button" onClick={() => poner(temas.map((x) => x.id))}>
              {t('Ocultar todas')}
            </button>
          )}
          {oculto.size === 0 && <div className="menu-nota">{t('Desmarca una categoría para ocultarla. Lo oculto sigue vivo: Claude lo ordena y lo une igual.')}</div>}
        </div>
      )}
    </div>
  )
}
