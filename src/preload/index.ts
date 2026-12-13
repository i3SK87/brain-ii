import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import type { EstadoActualizacion, EstadoClasificar, Galaxia, Idea } from '@shared/tipos'

interface Sobre<T> {
  ok: boolean
  data?: T
  error?: string
}

/** Desempaqueta la respuesta del proceso principal y convierte el fallo en una excepción normal. */
async function llamar<T>(canal: string, ...args: unknown[]): Promise<T> {
  const r = (await ipcRenderer.invoke(canal, ...args)) as Sobre<T>
  if (!r?.ok) throw new Error(r?.error ?? 'Error desconocido')
  return r.data as T
}

/** Escucha un aviso del proceso principal. Devuelve la función que deja de escuchar. */
function escuchar<T>(canal: string, fn: (dato: T) => void): () => void {
  const envoltorio = (_e: IpcRendererEvent, dato: T): void => fn(dato)
  ipcRenderer.on(canal, envoltorio)
  return () => {
    ipcRenderer.removeListener(canal, envoltorio)
  }
}

const api = {
  galaxia: {
    obtener: () => llamar<Galaxia>('galaxia:obtener'),
    alCambiar: (fn: () => void) => escuchar('galaxia:cambio', fn)
  },
  ideas: {
    guardar: (texto: string) => llamar<Idea>('ideas:guardar', texto),
    editar: (id: string, texto: string) => llamar<Idea>('ideas:editar', id, texto),
    desclasificar: (id: string) => llamar<Idea>('ideas:desclasificar', id),
    borrar: (id: string) => llamar<boolean>('ideas:borrar', id)
  },
  clasificar: {
    estado: () => llamar<EstadoClasificar>('clasificar:estado'),
    empezar: () => llamar<boolean>('clasificar:empezar'),
    alCambiar: (fn: (e: EstadoClasificar) => void) => escuchar('clasificar:cambio', fn)
  },
  captura: {
    cerrar: () => llamar<void>('captura:cerrar'),
    abrir: () => llamar<void>('captura:abrir'),
    alMostrar: (fn: () => void) => escuchar('captura:mostrar', fn)
  },
  atajo: {
    estado: () => llamar<{ acelerador: string; activo: boolean }>('atajo:estado'),
    pausar: (pausa: boolean) => llamar<void>('atajo:pausar', pausa),
    cambiar: (acelerador: string) => llamar<{ acelerador: string; activo: boolean }>('atajo:cambiar', acelerador),
    alCambiar: (fn: (e: { acelerador: string; activo: boolean }) => void) => escuchar('atajo:cambio', fn)
  },
  actualizacion: {
    estado: () => llamar<EstadoActualizacion>('actualizacion:estado'),
    descargar: () => llamar<boolean>('actualizacion:descargar'),
    instalar: () => llamar<boolean>('actualizacion:instalar'),
    alCambiar: (fn: (e: EstadoActualizacion) => void) => escuchar('actualizacion:cambio', fn)
  }
}

export type ApiBrain = typeof api

contextBridge.exposeInMainWorld('brain', api)
