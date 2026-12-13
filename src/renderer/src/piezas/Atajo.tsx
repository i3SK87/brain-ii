import { useEffect, useState } from 'react'
import { aAcelerador, aTexto } from '@shared/atajos'

interface EstadoAtajo {
  acelerador: string
  activo: boolean
}

/** El atajo para apuntar, abajo a la izquierda. Pulsándolo se graba uno nuevo. */
export function Atajo(): React.JSX.Element {
  const [estado, setEstado] = useState<EstadoAtajo | null>(null)
  const [grabando, setGrabando] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)

  useEffect(() => {
    window.brain.atajo.estado().then(setEstado, () => undefined)
    return window.brain.atajo.alCambiar(setEstado)
  }, [])

  useEffect(() => {
    if (!grabando) return
    // El atajo viejo, fuera mientras se graba: si no, Windows se lo queda antes de llegar aquí.
    void window.brain.atajo.pausar(true)
    const terminar = (): void => setGrabando(false)
    const tecla = (e: KeyboardEvent): void => {
      e.preventDefault()
      e.stopPropagation()
      if (e.key === 'Escape' && !e.ctrlKey && !e.altKey && !e.metaKey) {
        setAviso(null)
        return terminar()
      }
      const g = aAcelerador(e)
      if (!g) return
      if ('falta' in g) return setAviso(g.falta)
      window.brain.atajo.cambiar(g.acelerador).then(
        (nuevo) => {
          setEstado(nuevo)
          setAviso(null)
          terminar()
        },
        (err: unknown) => setAviso(err instanceof Error ? err.message : String(err))
      )
    }
    const fuera = (): void => {
      setAviso(null)
      terminar()
    }
    window.addEventListener('keydown', tecla, true)
    window.addEventListener('blur', fuera)
    return () => {
      window.removeEventListener('keydown', tecla, true)
      window.removeEventListener('blur', fuera)
      // Si se ha cancelado, vuelve el de antes; si se ha cambiado, esto no hace nada.
      void window.brain.atajo.pausar(false)
    }
  }, [grabando])

  const texto = estado ? aTexto(estado.acelerador) : '…'
  return (
    <div className="atajo">
      <button type="button" className="boton secundario" title={`Apuntar una nota (${texto})`} onClick={() => void window.brain.captura.abrir()}>
        Nueva nota
      </button>
      <button
        type="button"
        className={grabando ? 'grabar grabando' : 'grabar'}
        title="Cambiar el atajo"
        aria-label={grabando ? 'Pulsa el atajo nuevo; Esc cancela' : `Atajo para apuntar una idea: ${texto}. Pulsa para cambiarlo`}
        onClick={() => {
          setAviso(null)
          setGrabando((g) => !g)
        }}
      >
        <kbd>{grabando ? 'Pulsa el atajo nuevo…' : texto}</kbd>
      </button>
      {grabando ? (
        <span>{aviso ?? 'Esc cancela'}</span>
      ) : estado && !estado.activo ? (
        <span className="aviso">lo tiene otro programa · pulsa para cambiarlo</span>
      ) : null}
      {aviso && !grabando && <span className="aviso">{aviso}</span>}
    </div>
  )
}
