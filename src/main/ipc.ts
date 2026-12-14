import { BrowserWindow, ipcMain, shell } from 'electron'
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { Almacen } from './almacen'
import { MAX_POR_TEMA, buscarClaude, buscarParecidas, clasificar } from './clasificar'
import { descargarActualizacion, estadoActualizacion, instalarActualizacion } from './actualizaciones'
import { atajoNota, esconderCaptura, mostrarCaptura } from './captura'
import { alternarVoz, atajoVoz, cerrarAviso, elegirAvisoVoz, estadoVoz, falloVoz, recibirAudio } from './voz'
import { esAntes, type Antes } from '@shared/recordatorios'
import type { AlmacenAjustes } from './ajustes'
import type { AtajoGlobal } from './atajo'
import type { EstadoClasificar } from '@shared/tipos'
import { esEnlaceWeb } from '@shared/vista'

/** Cada respuesta va en un sobre: así los errores llegan con su mensaje y no como «Error invoking remote method». */
function manejar(canal: string, fn: (...args: never[]) => unknown): void {
  ipcMain.handle(canal, async (_e, ...args) => {
    try {
      return { ok: true, data: await (fn as (...a: unknown[]) => unknown)(...args) }
    } catch (e) {
      console.error(`[${canal}]`, e)
      return { ok: false, error: e instanceof Error ? e.message : String(e) }
    }
  })
}

/** A todas las ventanas: la galaxia y el cuadro de apuntar. */
function avisarTodas(canal: string, dato?: unknown): void {
  for (const v of BrowserWindow.getAllWindows()) if (!v.isDestroyed()) v.webContents.send(canal, dato)
}

/** Lo que hay que llamar tras guardar una nota por otro camino (la de voz): la clasifica. */
export type TrasGuardar = () => void

export function registrarIpc(
  almacen: Almacen,
  ajustes: AlmacenAjustes,
  carpetaClaude: string,
  alCambiarAtajo: () => void,
  /** La nota de un aviso pulsado con la galaxia cerrada, si la hay (y se olvida). */
  porAbrir: () => string | null
): TrasGuardar {

  let estado: EstadoClasificar = { fase: 'quieto' }
  /** Llegó otra nota mientras se clasificaba: al acabar, otra vuelta. */
  let otraVez = false
  const poner = (e: EstadoClasificar): void => {
    estado = e
    avisarTodas('clasificar:cambio', e)
  }
  const cambio = (): void => avisarTodas('galaxia:cambio')

  /**
   * Tras clasificar: mira si alguna de las recién clasificadas repite una nota
   * que ya estaba, enseñándole a Claude solo las de sus mismos temas. Devuelve
   * cuántas se repiten.
   */
  const repasarParecidas = async (ids: string[]): Promise<number> => {
    const g = almacen.galaxia()
    const nuevas = g.ideas.filter((i) => ids.includes(i.id) && i.texto.trim() && i.temas.length > 0)
    const temas = new Set(nuevas.flatMap((i) => i.temas))
    const existentes = [...temas].flatMap((t) =>
      g.ideas
        .filter((i) => i.temas.includes(t) && !ids.includes(i.id) && i.texto.trim())
        .sort((a, b) => (a.fecha < b.fecha ? 1 : -1))
        .slice(0, MAX_POR_TEMA)
    )
    const unicas = [...new Map(existentes.map((i) => [i.id, i])).values()]
    const parejas = await buscarParecidas(nuevas, unicas, carpetaClaude)
    for (const p of parejas) almacen.marcarParecida(p.id, p.parecida)
    if (parejas.length > 0) cambio()
    return parejas.length
  }

  /** Clasifica las pendientes, si hay, se usa Claude y no se está clasificando ya. */
  const empezar = (): boolean => {
    if (estado.fase === 'clasificando' || !ajustes.get().usarClaude) return false
    const pendientes = almacen.porClasificar()
    if (pendientes.length === 0) return false
    poner({ fase: 'clasificando', cuantas: pendientes.length })
    // No se espera: el progreso llega por `clasificar:cambio` y `galaxia:cambio`.
    void clasificar(almacen.galaxia().temas, pendientes, carpetaClaude)
      .then(async ({ asignaciones, cambios }) => {
        // Primero se juntan y renombran los temas: las asignaciones pueden usar ya el nombre nuevo.
        const juntados = almacen.juntar(cambios)
        const hechas = almacen.aplicar(asignaciones)
        cambio()
        if (hechas === 0) return poner({ fase: 'error', mensaje: 'Claude Code no ha clasificado ninguna idea.' })
        const avisos = juntados.length > 0 ? [`Temas: ${juntados.join('; ')}.`] : []
        const repetidas = await repasarParecidas(pendientes.map((p) => p.id)).catch((e: unknown) => {
          console.error('[parecidas]', e)
          return 0
        })
        if (repetidas > 0) avisos.push(repetidas === 1 ? 'Una nota nueva se parece a otra que ya tenías.' : `${repetidas} notas nuevas se parecen a otras que ya tenías.`)
        poner(avisos.length > 0 ? { fase: 'quieto', aviso: avisos.join(' ') } : { fase: 'quieto' })
        if (otraVez) {
          otraVez = false
          empezar()
        }
      })
      .catch((e: unknown) => poner({ fase: 'error', mensaje: e instanceof Error ? e.message : String(e) }))
    return true
  }

  /** Cada nota se clasifica nada más guardarla (y lo pendiente, al arrancar). */
  const trasGuardar: TrasGuardar = () => {
    if (!ajustes.get().usarClaude) return
    if (estado.fase === 'clasificando') otraVez = true
    else empezar()
  }

  manejar('galaxia:obtener', () => almacen.galaxia())

  manejar('ideas:guardar', (texto: string, antes?: Antes) => {
    const idea = almacen.guardar(String(texto), new Date(), esAntes(antes) ? antes : 'ninguno')
    cambio()
    trasGuardar()
    return idea
  })
  manejar('ideas:hecha', (id: string, hecha: boolean) => {
    const idea = almacen.marcarHecha(String(id), !!hecha)
    cambio()
    return idea
  })
  manejar('ideas:categoria', (id: string, viejo: string | null, tema: string, subtema: string) => {
    const idea = almacen.cambiarCategoria(String(id), viejo ? String(viejo) : null, String(tema ?? ''), String(subtema ?? ''))
    cambio()
    trasGuardar()
    return idea
  })
  manejar('ideas:editar', (id: string, texto: string) => {
    const idea = almacen.editar(String(id), String(texto))
    cambio()
    return idea
  })
  manejar('ideas:reclasificar', (id: string) => {
    const idea = almacen.reclasificar(String(id))
    cambio()
    return idea
  })
  manejar('ideas:borrar', (id: string) => {
    almacen.borrar(String(id))
    cambio()
    return true
  })

  manejar('ideas:audio', (id: string) => almacen.leerAudio(String(id)))
  manejar('ideas:fijar', (id: string, si: boolean) => {
    const idea = almacen.fijar(String(id), !!si)
    cambio()
    return idea
  })
  manejar('ideas:quitarAviso', (id: string) => {
    const idea = almacen.quitarAviso(String(id))
    cambio()
    return idea
  })
  manejar('ideas:quitarParecida', (id: string) => {
    const idea = almacen.marcarParecida(String(id), null)
    cambio()
    return idea
  })
  manejar('ideas:porAbrir', () => porAbrir())
  manejar('notas:abrirCarpeta', async () => {
    const error = await shell.openPath(almacen.carpetaIdeas)
    if (error) throw new Error(error)
  })

  manejar('enlace:abrir', async (url: string) => {
    if (!esEnlaceWeb(String(url))) throw new Error('Solo se abren enlaces web.')
    await shell.openExternal(String(url))
  })

  manejar('ajustes:ocultarHechas', () => ajustes.get().ocultarHechas)
  manejar('ajustes:ponerOcultarHechas', (si: boolean) => {
    ajustes.poner({ ocultarHechas: !!si })
    avisarTodas('ajustes:ocultarHechas', !!si)
    return !!si
  })

  manejar('ajustes:usarClaude', () => ajustes.get().usarClaude)
  manejar('ajustes:ponerUsarClaude', (si: boolean) => {
    ajustes.poner({ usarClaude: !!si })
    avisarTodas('ajustes:usarClaude', !!si)
    if (si) empezar()
    else if (estado.fase === 'error') poner({ fase: 'quieto' })
    return !!si
  })
  /** Si está Claude Code y tiene sesión: su archivo de credenciales, sin gastar nada en preguntarle. */
  manejar('claude:estado', () => ({
    encontrado: buscarClaude() !== null,
    sesion: existsSync(join(homedir(), '.claude', '.credentials.json'))
  }))

  manejar('clasificar:estado', () => estado)
  manejar('clasificar:empezar', () => empezar())

  manejar('captura:cerrar', () => esconderCaptura())
  manejar('captura:abrir', () => mostrarCaptura())

  // Los dos atajos: «nota» (apuntar) y «voz» (grabar).
  const atajos: Record<'nota' | 'voz', AtajoGlobal> = { nota: atajoNota, voz: atajoVoz }
  const cual = (c: unknown): 'nota' | 'voz' => (c === 'voz' ? 'voz' : 'nota')
  manejar('atajo:estado', (c: string) => atajos[cual(c)].estado())
  manejar('atajo:pausar', (c: string, pausa: boolean) => atajos[cual(c)].pausar(!!pausa))
  manejar('atajo:cambiar', (c: string, acelerador: string) => {
    const este = cual(c)
    const otro = este === 'nota' ? 'voz' : 'nota'
    const nuevo = String(acelerador)
    if (atajos[otro].estado().acelerador === nuevo) throw new Error(`Ese atajo ya es el de ${otro === 'voz' ? 'la nota de voz' : 'apuntar una nota'}`)
    if (!atajos[este].cambiar(nuevo)) throw new Error('Ese atajo no se puede usar: lo tiene otro programa o Windows')
    ajustes.poner(este === 'nota' ? { atajo: nuevo } : { atajoVoz: nuevo })
    alCambiarAtajo()
    avisarTodas('atajo:cambio', { cual: este, ...atajos[este].estado() })
    return atajos[este].estado()
  })

  manejar('voz:estado', () => estadoVoz())
  manejar('voz:alternar', () => alternarVoz())
  manejar('voz:audio', (audio: ArrayBuffer | Uint8Array, wav: ArrayBuffer | Uint8Array, duracion: number) => {
    const bytes = (b: ArrayBuffer | Uint8Array): Uint8Array => (b instanceof Uint8Array ? b : new Uint8Array(b))
    // No se espera: lo que va pasando llega por `voz:estado`.
    void recibirAudio(bytes(audio), bytes(wav), Number(duracion) || 0)
    return true
  })
  manejar('voz:fallo', (mensaje: string) => falloVoz(String(mensaje)))
  manejar('voz:cerrar', () => cerrarAviso())
  manejar('voz:avisar', (antes: Antes) => elegirAvisoVoz(esAntes(antes) ? antes : 'ninguno'))

  manejar('actualizacion:estado', () => estadoActualizacion())
  manejar('actualizacion:descargar', () => descargarActualizacion())
  manejar('actualizacion:instalar', () => instalarActualizacion())
  return trasGuardar
}
