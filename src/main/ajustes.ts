/**
 * Los ajustes de la app, en `%APPDATA%\BRAIN II\ajustes.json`: los atajos
 * para apuntar una nota y para grabar una de voz, y si se clasifica sola al guardar.
 */
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export interface Ajustes {
  /** En formato de Electron: «Control+Shift+N». */
  atajo: string
  /** El de grabar una nota de voz. */
  atajoVoz: string
  /** Clasificar cada nota nada más guardarla, sin pulsar «Clasificar». */
  clasificarSolo: boolean
}

export const POR_DEFECTO: Ajustes = { atajo: 'Control+Shift+N', atajoVoz: 'Control+Shift+G', clasificarSolo: false }

export class AlmacenAjustes {
  private readonly ruta: string
  private ajustes: Ajustes

  constructor(raiz: string) {
    this.ruta = join(raiz, 'ajustes.json')
    this.ajustes = { ...POR_DEFECTO }
    if (existsSync(this.ruta)) {
      try {
        const leidos = JSON.parse(readFileSync(this.ruta, 'utf8')) as Partial<Ajustes>
        if (typeof leidos.atajo === 'string' && leidos.atajo) this.ajustes.atajo = leidos.atajo
        if (typeof leidos.atajoVoz === 'string' && leidos.atajoVoz) this.ajustes.atajoVoz = leidos.atajoVoz
        if (typeof leidos.clasificarSolo === 'boolean') this.ajustes.clasificarSolo = leidos.clasificarSolo
      } catch (e) {
        console.error('[ajustes] ajustes.json roto; se usan los de siempre', e)
      }
    }
  }

  get(): Ajustes {
    return { ...this.ajustes }
  }

  poner(cambios: Partial<Ajustes>): void {
    this.ajustes = { ...this.ajustes, ...cambios }
    const tmp = `${this.ruta}.tmp`
    writeFileSync(tmp, JSON.stringify(this.ajustes, null, 2) + '\n', 'utf8')
    renameSync(tmp, this.ruta)
  }
}
