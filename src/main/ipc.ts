import { BrowserWindow, ipcMain } from 'electron'
import type { Almacen } from './almacen'
import { clasificar } from './clasificar'
import { descargarActualizacion, estadoActualizacion, instalarActualizacion } from './actualizaciones'
import { cambiarAtajo, esconderCaptura, estadoAtajo, mostrarCaptura, pausarAtajo } from './captura'
import type { AlmacenAjustes } from './ajustes'
import type { EstadoClasificar } from '@shared/tipos'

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

export function registrarIpc(almacen: Almacen, ajustes: AlmacenAjustes, carpetaClaude: string, alCambiarAtajo: () => void): void {
  let estado: EstadoClasificar = { fase: 'quieto' }
  const poner = (e: EstadoClasificar): void => {
    estado = e
    avisarTodas('clasificar:cambio', e)
  }
  const cambio = (): void => avisarTodas('galaxia:cambio')

  manejar('galaxia:obtener', () => almacen.galaxia())

  manejar('ideas:guardar', (texto: string) => {
    const idea = almacen.guardar(String(texto))
    cambio()
    return idea
  })
  manejar('ideas:editar', (id: string, texto: string) => {
    const idea = almacen.editar(String(id), String(texto))
    cambio()
    return idea
  })
  manejar('ideas:desclasificar', (id: string) => {
    const idea = almacen.desclasificar(String(id))
    cambio()
    return idea
  })
  manejar('ideas:borrar', (id: string) => {
    almacen.borrar(String(id))
    cambio()
    return true
  })

  manejar('clasificar:estado', () => estado)
  manejar('clasificar:empezar', () => {
    if (estado.fase === 'clasificando') return false
    const pendientes = almacen.sinClasificar()
    if (pendientes.length === 0) return false
    poner({ fase: 'clasificando', cuantas: pendientes.length })
    // No se espera: el progreso llega por `clasificar:cambio` y `galaxia:cambio`.
    void clasificar(almacen.galaxia().temas, pendientes, carpetaClaude)
      .then((asignaciones) => {
        const hechas = almacen.aplicar(asignaciones)
        cambio()
        poner(hechas > 0 ? { fase: 'quieto' } : { fase: 'error', mensaje: 'Claude Code no ha clasificado ninguna idea.' })
      })
      .catch((e: unknown) => poner({ fase: 'error', mensaje: e instanceof Error ? e.message : String(e) }))
    return true
  })

  manejar('captura:cerrar', () => esconderCaptura())
  manejar('captura:abrir', () => mostrarCaptura())

  manejar('atajo:estado', () => estadoAtajo())
  manejar('atajo:pausar', (pausa: boolean) => pausarAtajo(!!pausa))
  manejar('atajo:cambiar', (acelerador: string) => {
    if (!cambiarAtajo(String(acelerador))) throw new Error('Ese atajo no se puede usar: lo tiene otro programa o Windows')
    ajustes.poner({ atajo: String(acelerador) })
    alCambiarAtajo()
    avisarTodas('atajo:cambio', estadoAtajo())
    return estadoAtajo()
  })

  manejar('actualizacion:estado', () => estadoActualizacion())
  manejar('actualizacion:descargar', () => descargarActualizacion())
  manejar('actualizacion:instalar', () => instalarActualizacion())
}
