/** El hexágono dorado de las uniones, en pequeño (buscador y lista). */
export function Hexagono({ tam = 10 }: { tam?: number }): React.JSX.Element {
  return (
    <svg className="hexagono" width={tam} height={tam} viewBox="-6 -6 12 12" aria-hidden="true">
      <polygon points="0,-5.6 4.85,-2.8 4.85,2.8 0,5.6 -4.85,2.8 -4.85,-2.8" fill="#f0c674" />
    </svg>
  )
}
