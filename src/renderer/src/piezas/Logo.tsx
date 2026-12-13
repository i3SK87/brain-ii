/** Los tres puntos unidos de la maqueta: el mismo dibujo que el icono de la app. */
export function Logo(): React.JSX.Element {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M4 11 11 4 12 12" stroke="#5d5d66" fill="none" />
      <circle cx="4" cy="11" r="2" fill="#8ea8ff" />
      <circle cx="11" cy="4" r="2" fill="#f2b880" />
      <circle cx="12" cy="12" r="1.5" fill="#c79bf2" />
    </svg>
  )
}
