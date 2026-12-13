import { MAX_TEXTO } from '@shared/tipos'

/** Cuántos caracteres van de los 140: gris, ámbar al acercarse y en aviso al llegar. */
export function Contador({ largo }: { largo: number }): React.JSX.Element {
  const clase = largo >= MAX_TEXTO ? 'contador lleno' : largo >= MAX_TEXTO - 20 ? 'contador cerca' : 'contador'
  return (
    <span className={clase} aria-live="polite" aria-label={`${largo} de ${MAX_TEXTO} caracteres`}>
      {largo}/{MAX_TEXTO}
    </span>
  )
}
