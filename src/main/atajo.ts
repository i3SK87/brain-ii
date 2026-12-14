/**
 * Un atajo de teclado que funciona desde cualquier programa. Hay dos: el de
 * apuntar una nota y el de grabar una de voz. Se pueden cambiar desde la
 * galaxia; si Windows o otro programa ya tienen el que se pide, se queda el
 * de antes.
 */
import { globalShortcut } from 'electron'

export interface EstadoAtajo {
  acelerador: string
  /** Si Windows lo ha dado por bueno. */
  activo: boolean
}

export class AtajoGlobal {
  private acelerador = ''
  private activo = false

  constructor(private readonly alPulsar: () => void) {}

  private registrar(acelerador: string): boolean {
    try {
      return globalShortcut.register(acelerador, this.alPulsar)
    } catch {
      // Electron lanza si el acelerador no es válido.
      return false
    }
  }

  /** Lo pone al arrancar. Si otro programa ya lo tiene, se queda inactivo. */
  poner(acelerador: string): boolean {
    if (this.acelerador && this.activo) globalShortcut.unregister(this.acelerador)
    this.acelerador = acelerador
    this.activo = this.registrar(acelerador)
    return this.activo
  }

  /** Lo cambia. Si el nuevo no se puede registrar, vuelve el de antes y devuelve false. */
  cambiar(nuevo: string): boolean {
    const anterior = this.acelerador
    if (anterior && this.activo) globalShortcut.unregister(anterior)
    if (this.registrar(nuevo)) {
      this.acelerador = nuevo
      this.activo = true
      return true
    }
    this.activo = anterior ? this.registrar(anterior) : false
    return false
  }

  /** Mientras se graba un atajo nuevo, el viejo no debe saltar. */
  pausar(pausa: boolean): void {
    if (!this.acelerador) return
    if (pausa && this.activo) {
      globalShortcut.unregister(this.acelerador)
      this.activo = false
    } else if (!pausa && !this.activo) {
      this.activo = this.registrar(this.acelerador)
    }
  }

  estado(): EstadoAtajo {
    return { acelerador: this.acelerador, activo: this.activo }
  }
}
