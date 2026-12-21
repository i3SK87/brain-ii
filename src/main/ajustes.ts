/**
 * Los ajustes de la app, en `%APPDATA%\BRAIN II\ajustes.json`: los atajos
 * para apuntar una nota y para grabar una de voz, si se usa Claude y si se
 * ocultan las hechas.
 */
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { ESFUERZOS_POR_DEFECTO, MODELOS_POR_DEFECTO, type Esfuerzo, type Modelo, type Uso } from '@shared/tipos'
import { SEGUIR_POR_DEFECTO } from '@shared/atajos'
import { esEsfuerzo, esModelo } from './modelos'
import { apartarRoto } from './rotos'
import { esIdiomaElegido, type IdiomaElegido } from '@shared/i18n'

export interface Ajustes {
  /** En formato de Electron: «Control+Shift+N». */
  atajo: string
  /** El de grabar una nota de voz. */
  atajoVoz: string
  /** Dentro del cuadro de apuntar: guardar y dejarlo abierto para otra («Shift+Enter»). */
  atajoSeguir: string
  /** Con Claude: clasifica al guardar, junta temas y resume las notas de voz. Sin él, nada sale del equipo. */
  usarClaude: boolean
  /** Las notas hechas, fuera de la galaxia. */
  ocultarHechas: boolean
  /** Las categorías ocultas en la red (21/12), por id: solo vista. */
  categoriasOcultas: string[]
  /** Avisos de Windows con lo que hace la red sola: uniones nuevas, desarrollos, ideas. */
  avisarRed: boolean
  /** Los sonidos de los botones y del zoom (18/12). */
  sonido: boolean
  /** Ya se vio la bienvenida (el tutorial para instalar Claude Code): no vuelve a salir sola. */
  bienvenidaVista: boolean
  /** El modelo para ordenar (clasificar, títulos, parecidas, hilos) y el de pensar (ideas, uniones, voz). */
  modeloOrdenar: Modelo
  modeloPensar: Modelo
  /** Cuánto piensa cada uno (el «effort» de Claude Code). */
  esfuerzoOrdenar: Esfuerzo
  esfuerzoPensar: Esfuerzo
  /** El idioma de la app (21/12): «auto» sigue al del sistema. */
  idioma: IdiomaElegido
  /** Lo último que contó Claude Code del uso de la cuenta. */
  uso?: Uso
}

export const POR_DEFECTO: Ajustes = { atajo: 'Control+Shift+N', atajoVoz: 'Control+Shift+G', atajoSeguir: SEGUIR_POR_DEFECTO, usarClaude: true, ocultarHechas: false, categoriasOcultas: [], avisarRed: true, sonido: true, bienvenidaVista: false, modeloOrdenar: MODELOS_POR_DEFECTO.ordenar, modeloPensar: MODELOS_POR_DEFECTO.pensar, esfuerzoOrdenar: ESFUERZOS_POR_DEFECTO.ordenar, esfuerzoPensar: ESFUERZOS_POR_DEFECTO.pensar, idioma: 'auto' }

export class AlmacenAjustes {
  private readonly ruta: string
  private ajustes: Ajustes
  /** Lo leído tal cual: las claves que esta versión no conoce (de una más nueva) se vuelven a escribir (18/12). */
  private leido: Record<string, unknown> = {}

  constructor(raiz: string) {
    this.ruta = join(raiz, 'ajustes.json')
    this.ajustes = { ...POR_DEFECTO }
    if (existsSync(this.ruta)) {
      try {
        const leidos = JSON.parse(readFileSync(this.ruta, 'utf8')) as Partial<Ajustes>
        if (leidos && typeof leidos === 'object' && !Array.isArray(leidos)) this.leido = leidos as Record<string, unknown>
        if (typeof leidos.atajo === 'string' && leidos.atajo) this.ajustes.atajo = leidos.atajo
        if (typeof leidos.atajoVoz === 'string' && leidos.atajoVoz) this.ajustes.atajoVoz = leidos.atajoVoz
        if (typeof leidos.atajoSeguir === 'string' && leidos.atajoSeguir) this.ajustes.atajoSeguir = leidos.atajoSeguir
        if (typeof leidos.usarClaude === 'boolean') this.ajustes.usarClaude = leidos.usarClaude
        if (typeof leidos.ocultarHechas === 'boolean') this.ajustes.ocultarHechas = leidos.ocultarHechas
        if (Array.isArray(leidos.categoriasOcultas)) this.ajustes.categoriasOcultas = leidos.categoriasOcultas.filter((x): x is string => typeof x === 'string')
        if (typeof leidos.avisarRed === 'boolean') this.ajustes.avisarRed = leidos.avisarRed
        if (typeof leidos.sonido === 'boolean') this.ajustes.sonido = leidos.sonido
        if (typeof leidos.bienvenidaVista === 'boolean') this.ajustes.bienvenidaVista = leidos.bienvenidaVista
        if (esModelo(leidos.modeloOrdenar)) this.ajustes.modeloOrdenar = leidos.modeloOrdenar
        if (esModelo(leidos.modeloPensar)) this.ajustes.modeloPensar = leidos.modeloPensar
        if (esEsfuerzo(leidos.esfuerzoOrdenar)) this.ajustes.esfuerzoOrdenar = leidos.esfuerzoOrdenar
        if (esEsfuerzo(leidos.esfuerzoPensar)) this.ajustes.esfuerzoPensar = leidos.esfuerzoPensar
        if (esIdiomaElegido(leidos.idioma)) this.ajustes.idioma = leidos.idioma
        if (leidos.uso && typeof leidos.uso.visto === 'number') this.ajustes.uso = leidos.uso
      } catch (e) {
        apartarRoto(this.ruta, e)
      }
    }
  }

  get(): Ajustes {
    return { ...this.ajustes }
  }

  poner(cambios: Partial<Ajustes>): void {
    this.ajustes = { ...this.ajustes, ...cambios }
    const tmp = `${this.ruta}.tmp`
    writeFileSync(tmp, JSON.stringify({ ...this.leido, ...this.ajustes }, null, 2) + '\n', 'utf8')
    renameSync(tmp, this.ruta)
  }
}
