/** Iconos pequeños que se repiten: la campana de los avisos y la chincheta de las fijadas. */

export function Campana(): React.JSX.Element {
  return (
    <svg width="11" height="12" viewBox="0 0 11 12" aria-hidden="true">
      <path d="M2.2 8.6V5.4a3.3 3.3 0 0 1 6.6 0v3.2l1 1.1H1.2Z" stroke="currentColor" strokeWidth="1.15" fill="none" strokeLinejoin="round" />
      <path d="M4.3 10.9a1.3 1.3 0 0 0 2.4 0" stroke="currentColor" strokeWidth="1.15" fill="none" strokeLinecap="round" />
    </svg>
  )
}

export function Chincheta({ llena = false, tam = 13 }: { llena?: boolean; tam?: number }): React.JSX.Element {
  return (
    <svg width={tam} height={tam} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 17v5" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
      <path
        d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1Z"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinejoin="round"
        fill={llena ? 'currentColor' : 'none'}
      />
    </svg>
  )
}
