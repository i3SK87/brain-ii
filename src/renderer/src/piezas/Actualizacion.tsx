import { useEffect, useState } from 'react'
import type { EstadoActualizacion } from '@shared/tipos'

/** El aviso de versión nueva en la barra de arriba. Sin versión nueva, no pinta nada. */
export function Actualizacion(): React.JSX.Element | null {
  const [estado, setEstado] = useState<EstadoActualizacion | null>(null)

  useEffect(() => {
    const dejar = window.brain.actualizacion.alCambiar(setEstado)
    window.brain.actualizacion.estado().then(setEstado, () => undefined)
    return dejar
  }, [])

  if (!estado) return null
  switch (estado.fase) {
    case 'disponible':
      return (
        <button type="button" className="boton" onClick={() => void window.brain.actualizacion.descargar()}>
          Actualizar a la {estado.version}
        </button>
      )
    case 'descargando':
      return (
        <span className="estado" role="status">
          Bajando {estado.porcentaje} %
        </span>
      )
    case 'lista':
      return (
        <button type="button" className="boton" onClick={() => void window.brain.actualizacion.instalar()}>
          Reiniciar con la {estado.version}
        </button>
      )
    case 'error':
      return (
        <button type="button" className="enlace" title={estado.mensaje ?? undefined} onClick={() => void window.brain.actualizacion.descargar()}>
          Reintentar la actualización
        </button>
      )
    default:
      return null
  }
}
