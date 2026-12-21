import { Component, type ErrorInfo, type ReactNode } from 'react'
import { t } from '@shared/i18n'

/**
 * Si algo falla al pintar (unos datos raros en disco, un fallo nuestro), un aviso con «Recargar» en vez
 * de la ventana en negro sin decir nada (18/12, auditoría). Los datos no se tocan: recargar los vuelve a leer.
 */
export class SiFalla extends Component<{ children: ReactNode }, { error: string | null }> {
  state = { error: null as string | null }

  static getDerivedStateFromError(e: unknown): { error: string } {
    return { error: e instanceof Error ? e.message : String(e) }
  }

  componentDidCatch(e: unknown, info: ErrorInfo): void {
    console.error('[pantalla]', e, info.componentStack)
  }

  render(): ReactNode {
    if (this.state.error === null) return this.props.children
    return (
      <div className="si-falla" role="alert">
        <h2>{t('Algo ha fallado al enseñar la red')}</h2>
        <p>{t('Tus notas están bien: no se ha tocado nada.')}</p>
        <p className="detalle">{this.state.error}</p>
        <button type="button" onClick={() => location.reload()}>
          {t('Recargar')}
        </button>
      </div>
    )
  }
}
