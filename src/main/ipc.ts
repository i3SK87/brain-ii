import { BrowserWindow, dialog, ipcMain, shell } from 'electron'
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { Almacen } from './almacen'
import { buscarClaude, clasificar } from './clasificar'
import { descargarActualizacion, estadoActualizacion, instalarActualizacion } from './actualizaciones'
import { atajoNota, esconderCaptura, mostrarCaptura } from './captura'
import { alternarVoz, atajoVoz, cerrarAviso, estadoVoz, falloVoz, recibirAudio } from './voz'
import type { AlmacenAjustes } from './ajustes'
import type { AtajoGlobal } from './atajo'
import type { EstadoClasificar, EstadoCopia } from '@shared/tipos'
import { esEnlaceWeb } from '@shared/vista'
import { comprobarCarpeta, hacerCopia, tocaCopia } from './copia'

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

export function registrarIpc(almacen: Almacen, ajustes: AlmacenAjustes, datos: string, carpetaClaude: string, alCambiarAtajo: () => void): TrasGuardar {
  // La copia de seguridad: una al día, al arrancar y luego mirando cada hora.
  let errorCopia: string | null = null
  let copiando = false
  const estadoCopia = (): EstadoCopia => {
    const a = ajustes.get()
    return { carpeta: a.carpetaCopia, ultima: a.ultimaCopia, error: errorCopia, copiando }
  }
  const copiar = (): void => {
    const carpeta = ajustes.get().carpetaCopia
    if (!carpeta || copiando) return
    copiando = true
    avisarTodas('copia:estado', estadoCopia())
    try {
      hacerCopia(datos, carpeta)
      errorCopia = null
      ajustes.poner({ ultimaCopia: new Date().toISOString() })
    } catch (e) {
      errorCopia = e instanceof Error ? e.message : String(e)
      console.error('[copia]', e)
    }
    copiando = false
    avisarTodas('copia:estado', estadoCopia())
  }
  const siToca = (): void => {
    if (ajustes.get().carpetaCopia && tocaCopia(ajustes.get().ultimaCopia)) copiar()
  }
  setTimeout(siToca, 60_000)
  setInterval(siToca, 60 * 60_000)

  let estado: EstadoClasificar = { fase: 'quieto' }
  /** Llegó otra nota mientras se clasificaba: al acabar, otra vuelta. */
  let otraVez = false
  const poner = (e: EstadoClasificar): void => {
    estado = e
    avisarTodas('clasificar:cambio', e)
  }
  const cambio = (): void => avisarTodas('galaxia:cambio')

  /** Clasifica las pendientes, si hay, se usa Claude y no se está clasificando ya. */
  const empezar = (): boolean => {
    if (estado.fase === 'clasificando' || !ajustes.get().usarClaude) return false
    const pendientes = almacen.porClasificar()
    if (pendientes.length === 0) return false
    poner({ fase: 'clasificando', cuantas: pendientes.length })
    // No se espera: el progreso llega por `clasificar:cambio` y `galaxia:cambio`.
    void clasificar(almacen.galaxia().temas, pendientes, carpetaClaude)
      .then(({ asignaciones, cambios }) => {
        // Primero se juntan y renombran los temas: las asignaciones pueden usar ya el nombre nuevo.
        const juntados = almacen.juntar(cambios)
        const hechas = almacen.aplicar(asignaciones)
        cambio()
        if (hechas === 0) return poner({ fase: 'error', mensaje: 'Claude Code no ha clasificado ninguna idea.' })
        poner(juntados.length > 0 ? { fase: 'quieto', aviso: `Temas: ${juntados.join('; ')}.` } : { fase: 'quieto' })
        if (otraVez) {
          otraVez = false
          empezar()
        }
      })
      .catch((e: unknown) => poner({ fase: 'error', mensaje: e instanceof Error ? e.message : String(e) }))
    return true
  }

  /** Cada nota se clasifica nada más guardarla; el botón «Clasificar» queda para reintentar. */
  const trasGuardar: TrasGuardar = () => {
    if (!ajustes.get().usarClaude) return
    if (estado.fase === 'clasificando') otraVez = true
    else empezar()
  }

  manejar('galaxia:obtener', () => almacen.galaxia())

  manejar('ideas:guardar', (texto: string) => {
    const idea = almacen.guardar(String(texto))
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

  manejar('copia:estado', () => estadoCopia())
  manejar('copia:elegir', async () => {
    const ventana = BrowserWindow.getFocusedWindow()
    const opciones: Electron.OpenDialogOptions = { title: 'Carpeta para la copia de seguridad', properties: ['openDirectory', 'createDirectory'] }
    const r = ventana ? await dialog.showOpenDialog(ventana, opciones) : await dialog.showOpenDialog(opciones)
    if (r.canceled || !r.filePaths[0]) return estadoCopia()
    comprobarCarpeta(r.filePaths[0], datos)
    ajustes.poner({ carpetaCopia: r.filePaths[0], ultimaCopia: null })
    errorCopia = null
    copiar()
    return estadoCopia()
  })
  manejar('copia:ahora', () => {
    copiar()
    return estadoCopia()
  })
  manejar('copia:quitar', () => {
    ajustes.poner({ carpetaCopia: null, ultimaCopia: null })
    errorCopia = null
    avisarTodas('copia:estado', estadoCopia())
    return estadoCopia()
  })
  manejar('copia:abrir', async () => {
    const c = ajustes.get().carpetaCopia
    if (!c) return
    const error = await shell.openPath(join(c, 'BRAIN II'))
    if (error) throw new Error(error)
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

  manejar('actualizacion:estado', () => estadoActualizacion())
  manejar('actualizacion:descargar', () => descargarActualizacion())
  manejar('actualizacion:instalar', () => instalarActualizacion())
  return trasGuardar
}
