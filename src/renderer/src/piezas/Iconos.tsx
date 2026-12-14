/** Iconos pequeños que se repiten: la campana de los avisos y la estrella de las fijadas. */

export function Campana(): React.JSX.Element {
  return (
    <svg width="11" height="12" viewBox="0 0 11 12" aria-hidden="true">
      <path d="M2.2 8.6V5.4a3.3 3.3 0 0 1 6.6 0v3.2l1 1.1H1.2Z" stroke="currentColor" strokeWidth="1.15" fill="none" strokeLinejoin="round" />
      <path d="M4.3 10.9a1.3 1.3 0 0 0 2.4 0" stroke="currentColor" strokeWidth="1.15" fill="none" strokeLinecap="round" />
    </svg>
  )
}

export function Estrella({ llena = false, tam = 13 }: { llena?: boolean; tam?: number }): React.JSX.Element {
  return (
    <svg width={tam} height={tam} viewBox="0 0 13 13" aria-hidden="true">
      <path
        d="M6.5 1.2 8.1 4.6l3.7.4-2.8 2.5.8 3.7-3.3-1.9-3.3 1.9.8-3.7L1.2 5l3.7-.4Z"
        stroke="currentColor"
        strokeWidth="1.15"
        strokeLinejoin="round"
        fill={llena ? 'currentColor' : 'none'}
      />
    </svg>
  )
}
