/**
 * Los ajustes de la app, en `%APPDATA%\BRAIN II\ajustes.json`: los atajos
 * para apuntar una nota y para grabar una de voz, si se usa Claude, si se
 * ocultan las hechas y dónde va la copia de seguridad.
 */
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export interface Ajustes {
  /** En formato de Electron: «Control+Shift+N». */
  atajo: string
  /** El de grabar una nota de voz. */
  atajoVoz: string
  /** Con Claude: clasifica al guardar, junta temas y resume las notas de voz. Sin él, nada sale del equipo. */
  usarClaude: boolean
  /** Las notas hechas, fuera de la galaxia. */
  ocultarHechas: boolean
  /** Dónde va la copia de seguridad diaria; sin carpeta, no se hace. */
  carpetaCopia: string | null
  /** Cuándo se hizo la última (ISO). */
  ultimaCopia: string | null
}

export const POR_DEFECTO: Ajustes = { atajo: 'Control+Shift+N', atajoVoz: 'Control+Shift+G', usarClaude: true, ocultarHechas: false, carpetaCopia: null, ultimaCopia: null }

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
        if (typeof leidos.usarClaude === 'boolean') this.ajustes.usarClaude = leidos.usarClaude
        if (typeof leidos.ocultarHechas === 'boolean') this.ajustes.ocultarHechas = leidos.ocultarHechas
        if (typeof leidos.carpetaCopia === 'string' && leidos.carpetaCopia) this.ajustes.carpetaCopia = leidos.carpetaCopia
        if (typeof leidos.ultimaCopia === 'string' && leidos.ultimaCopia) this.ajustes.ultimaCopia = leidos.ultimaCopia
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
