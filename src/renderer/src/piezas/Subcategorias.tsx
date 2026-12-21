import { t } from '@shared/i18n'

/**
 * Las subcategorías de una categoría, debajo de «Nexo / Categoría» (16/12): un chip con el nombre de una y,
 * si hay varias, ‹ › para pasar de una a otra. Pulsar el chip lee sus nodos en el carrusel; pulsarlo otra
 * vez vuelve a los de la categoría.
 */
export function Subcategorias({
  subs,
  i,
  activa,
  color,
  alPulsar,
  alCambiar,
  que = 'Subcategoría'
}: {
  /** Cada una puede llevar su color (las categorías de un nexo, 16/12); si no, el de `color`. */
  subs: Array<{ id: string; nombre: string; n: number; color?: string }>
  /** La que se enseña en el chip. */
  i: number
  /** Si el carrusel está leyendo sus nodos. */
  activa: boolean
  color: string
  alPulsar: (i: number) => void
  alCambiar: (i: number) => void
  /** Qué son, para los avisos: «Subcategoría» o «Categoría». */
  que?: string
}): React.JSX.Element | null {
  if (!subs.length) return null
  const n = subs.length
  const k = ((i % n) + n) % n
  const sub = subs[k]
  const tono = sub.color ?? color
  const esSub = que === 'Subcategoría'
  return (
    <div className="subcategorias" role="group" aria-label={esSub ? t('Subcategorías') : t('Categorías')}>
      {n > 1 && (
        <button type="button" className="flecha" aria-label={esSub ? t('Subcategoría anterior') : t('Categoría anterior')} title={esSub ? t('Subcategoría anterior') : t('Categoría anterior')} onClick={() => alCambiar((k - 1 + n) % n)}>
          ‹
        </button>
      )}
      <button
        type="button"
        className={`chip-sub${activa ? ' activa' : ''}`}
        style={{ '--tema': tono } as React.CSSProperties}
        aria-pressed={activa}
        title={activa ? (esSub ? t('Volver a los nodos de la categoría') : t('Volver')) : t('Ir a {nombre}', { nombre: sub.nombre })}
        onClick={() => alPulsar(k)}
      >
        <i style={{ background: tono, color: tono }} />
        <span className="corta">{sub.nombre}</span>
        <span className="cuenta">{sub.n}</span>
      </button>
      {n > 1 && (
        <button type="button" className="flecha" aria-label={esSub ? t('Subcategoría siguiente') : t('Categoría siguiente')} title={esSub ? t('Subcategoría siguiente') : t('Categoría siguiente')} onClick={() => alCambiar((k + 1) % n)}>
          ›
        </button>
      )}
    </div>
  )
}
