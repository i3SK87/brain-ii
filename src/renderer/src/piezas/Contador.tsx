import { MAX_TEXTO } from '@shared/tipos'
import { t } from '@shared/i18n'

/** Cuántos caracteres van de los 140: gris, ámbar al acercarse y en aviso al llegar. */
export function Contador({ largo }: { largo: number }): React.JSX.Element {
  const clase = largo >= MAX_TEXTO ? 'contador lleno' : largo >= MAX_TEXTO - 20 ? 'contador cerca' : 'contador'
  return (
    <span className={clase} aria-live="polite" aria-label={t('{largo} de {max} caracteres', { largo, max: MAX_TEXTO })}>
      {largo}/{MAX_TEXTO}
    </span>
  )
}
