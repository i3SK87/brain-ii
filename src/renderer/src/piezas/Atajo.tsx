import { useEffect, useState } from 'react'
import { aAcelerador, aAtajoCuadro, aTexto } from '@shared/atajos'

interface EstadoAtajo {
  acelerador: string
  activo: boolean
}

interface Props {
  /** «nota»: apuntar una nota escrita; «voz»: grabar una de voz. */
  cual: 'nota' | 'voz'
  /** Lo que pone el botón. */
  nombre: string
  /** Para qué es, en el título del botón: «Apuntar una nota». */
  para: string
  /** Lo que hace el botón: lo mismo que el atajo. */
  alPulsar: () => void
}

/**
 * Un atajo y cómo cambiarlo: mientras `grabando`, la siguiente combinación que
 * se pulse pasa a ser el atajo (Esc cancela). Lo usan el botón de abajo a la
 * izquierda y el panel de ajustes.
 */
export function usarAtajo(cual: 'nota' | 'voz' | 'seguir'): {
  estado: EstadoAtajo | null
  texto: string
  grabando: boolean
  aviso: string | null
  alternar: () => void
} {
  const [estado, setEstado] = useState<EstadoAtajo | null>(null)
  const [grabando, setGrabando] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)

  useEffect(() => {
    window.brain.atajo.estado(cual).then(setEstado, () => undefined)
    return window.brain.atajo.alCambiar((e) => e.cual === cual && setEstado({ acelerador: e.acelerador, activo: e.activo }))
  }, [cual])

  useEffect(() => {
    if (!grabando) return
    // El atajo viejo, fuera mientras se graba: si no, Windows se lo queda antes de llegar aquí.
    void window.brain.atajo.pausar(cual, true)
    const terminar = (): void => setGrabando(false)
    const tecla = (e: KeyboardEvent): void => {
      e.preventDefault()
      e.stopPropagation()
      if (e.key === 'Escape' && !e.ctrlKey && !e.altKey && !e.metaKey && !e.shiftKey) {
        setAviso(null)
        return terminar()
      }
      const g = cual === 'seguir' ? aAtajoCuadro(e) : aAcelerador(e)
      if (!g) return
      if ('falta' in g) return setAviso(g.falta)
      window.brain.atajo.cambiar(cual, g.acelerador).then(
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
      void window.brain.atajo.pausar(cual, false)
    }
  }, [grabando, cual])

  const alternar = (): void => {
    setAviso(null)
    setGrabando((g) => !g)
  }
  // «Mayús+↵», como en los botones del cuadro de apuntar: cabe en la fila sin partir el nombre.
  return { estado, texto: estado ? aTexto(estado.acelerador).replace(/Enter$/, '↵') : '…', grabando, aviso, alternar }
}

/** Un botón de abajo a la izquierda y su atajo al lado. Pulsando el atajo se graba uno nuevo. */
export function Atajo({ cual, nombre, para, alPulsar }: Props): React.JSX.Element {
  const { estado, texto, grabando, aviso, alternar } = usarAtajo(cual)
  return (
    <div className="atajo">
      <button type="button" className="boton secundario" title={`${para} (${texto})`} onClick={alPulsar}>
        {nombre}
      </button>
      <button
        type="button"
        className={grabando ? 'grabar grabando' : 'grabar'}
        title="Cambiar el atajo"
        aria-label={grabando ? 'Pulsa el atajo nuevo; Esc cancela' : `Atajo para ${para.toLocaleLowerCase('es-ES')}: ${texto}. Pulsa para cambiarlo`}
        onClick={alternar}
      >
        <kbd>{grabando ? 'Pulsa el atajo nuevo…' : texto}</kbd>
      </button>
      {/* Encima del botón, no al lado: al lado se pisaba con la línea de abajo en el centro. */}
      {(grabando || (estado && !estado.activo) || aviso) && (
        <div className="avisos">
          {grabando ? (
            <span>{aviso ?? 'Esc cancela'}</span>
          ) : estado && !estado.activo ? (
            <span className="aviso">Lo tiene otro programa · pulsa el atajo para cambiarlo</span>
          ) : null}
          {aviso && !grabando && <span className="aviso">{aviso}</span>}
        </div>
      )}
    </div>
  )
}
