import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import type { EnPapelera, Esfuerzo, EstadoActualizacion, EstadoCalendario, EstadoClasificar, Galaxia, Idea, InfoTerminal, Modelo, Propuesta, Sintesis, Tarea, Uso } from '@shared/tipos'
import type { EstadoVoz } from '@shared/voz'

type CualAtajo = 'nota' | 'voz' | 'seguir'
interface EstadoAtajo {
  acelerador: string
  activo: boolean
}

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
  /** La red de pensamientos: hilos entre notas, ideas propuestas y uniones. */
  red: {
    quitarHilo: (a: string, b: string) => llamar<void>('red:quitarHilo', a, b),
    expandir: (id: string, ya: string[]) => llamar<Propuesta[]>('red:expandir', id, ya),
    aceptar: (origen: string, texto: string, motivo: string) => llamar<Idea>('red:aceptar', origen, texto, motivo),
    descartar: (id: string, texto: string | null) => llamar<void>('red:descartar', id, texto),
    rehacer: (id: string) => llamar<Sintesis>('red:rehacer', id),
    cambiarSintesis: (id: string, titulo: string, texto: string) => llamar<Sintesis>('red:cambiarSintesis', id, titulo, texto),
    borrarSintesis: (id: string) => llamar<void>('red:borrarSintesis', id),
    pensarOtras: () => llamar<void>('red:pensarOtras'),
    carpetaProyecto: (id: string) => llamar<string>('red:carpetaProyecto', id),
    desarrollar: (id: string, carpeta: string) => llamar<InfoTerminal>('red:desarrollar', id, carpeta),
    abrirProyecto: (id: string) => llamar<InfoTerminal>('red:abrirProyecto', id)
  },
  terminal: {
    escribir: (id: string, datos: string) => llamar<void>('terminal:escribir', id, datos),
    tamano: (id: string, cols: number, rows: number) => llamar<void>('terminal:tamano', id, cols, rows),
    salida: (id: string) => llamar<string>('terminal:salida', id),
    lista: () => llamar<InfoTerminal[]>('terminal:lista'),
    cerrar: (id: string) => llamar<void>('terminal:cerrar', id),
    fuera: (id: string) => llamar<void>('terminal:fuera', id),
    alDatos: (fn: (d: { id: string; datos: string }) => void) => escuchar('terminal:datos', fn),
    alEstado: (fn: (t: InfoTerminal) => void) => escuchar('terminal:estado', fn),
    alMostrar: (fn: (t: InfoTerminal) => void) => escuchar('terminal:mostrar', fn),
    alCerrada: (fn: (id: string) => void) => escuchar('terminal:cerrada', fn)
  },
  temas: {
    /** Borra la categoría: sus notas van a la papelera (las que están en otra, se quedan). Devuelve cuántas. */
    borrar: (id: string) => llamar<number>('temas:borrar', id),
    /** Desde una rama: sus notas pierden esa subcategoría (null: ninguna) y la rama vuelve a la categoría. */
    borrarSubtema: (temaId: string, subId: string | null, notas: string[]) => llamar<void>('temas:borrarSubtema', temaId, subId, notas)
  },
  papelera: {
    ver: () => llamar<EnPapelera[]>('papelera:ver'),
    recuperar: (ids: string[]) => llamar<number>('papelera:recuperar', ids)
  },
  galaxia: {
    obtener: () => llamar<Galaxia>('galaxia:obtener'),
    alCambiar: (fn: () => void) => escuchar('galaxia:cambio', fn)
  },
  ideas: {
    /** Si es un recordatorio, `antes` dice cuándo avisa ('dia', 'hora', 'ambos' o 'ninguno'). */
    guardar: (texto: string, antes?: string) => llamar<Idea>('ideas:guardar', texto, antes),
    editar: (id: string, texto: string) => llamar<Idea>('ideas:editar', id, texto),
    reclasificar: (id: string) => llamar<Idea>('ideas:reclasificar', id),
    marcarHecha: (id: string, hecha: boolean) => llamar<Idea>('ideas:hecha', id, hecha),
    /** El audio de una nota de voz (webm). */
    audio: (id: string) => llamar<Uint8Array>('ideas:audio', id),
    fijar: (id: string, si: boolean) => llamar<Idea>('ideas:fijar', id, si),
    quitarAviso: (id: string) => llamar<Idea>('ideas:quitarAviso', id),
    quitarParecida: (id: string) => llamar<Idea>('ideas:quitarParecida', id),
    /** La nota de un aviso pulsado antes de que cargara la galaxia. */
    porAbrir: () => llamar<string | null>('ideas:porAbrir'),
    /** Al pulsar el aviso de una nota con la galaxia ya abierta. */
    alAbrir: (fn: (id: string) => void) => escuchar('ideas:abrir', fn),
    /** Cambiar a mano el tema `viejo` (null si estaba sin clasificar) por otro, por nombre. */
    cambiarCategoria: (id: string, viejo: string | null, tema: string, subtema: string) => llamar<Idea>('ideas:categoria', id, viejo, tema, subtema),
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
    estado: (cual: CualAtajo) => llamar<EstadoAtajo>('atajo:estado', cual),
    pausar: (cual: CualAtajo, pausa: boolean) => llamar<void>('atajo:pausar', cual, pausa),
    cambiar: (cual: CualAtajo, acelerador: string) => llamar<EstadoAtajo>('atajo:cambiar', cual, acelerador),
    alCambiar: (fn: (e: EstadoAtajo & { cual: CualAtajo }) => void) => escuchar('atajo:cambio', fn)
  },
  voz: {
    estado: () => llamar<EstadoVoz>('voz:estado'),
    /** Empezar a grabar, o parar si ya se graba. */
    alternar: () => llamar<void>('voz:alternar'),
    /** Lo grabado: el audio tal cual (webm), en WAV para Whisper, y lo que dura en segundos. */
    enviar: (audio: Uint8Array, wav: Uint8Array, duracion: number) => llamar<boolean>('voz:audio', audio, wav, duracion),
    fallo: (mensaje: string) => llamar<void>('voz:fallo', mensaje),
    cerrar: () => llamar<void>('voz:cerrar'),
    /** Cuándo avisa el recordatorio recién grabado. */
    avisar: (antes: string) => llamar<void>('voz:avisar', antes),
    alEstado: (fn: (e: EstadoVoz) => void) => escuchar('voz:estado', fn),
    alDescarga: (fn: (porcentaje: number | null) => void) => escuchar('voz:descarga', fn),
    alGrabar: (fn: () => void) => escuchar('voz:grabar', fn),
    alParar: (fn: () => void) => escuchar('voz:parar', fn)
  },
  ajustes: {
    usarClaude: () => llamar<boolean>('ajustes:usarClaude'),
    /** Si ya se vio la bienvenida con el tutorial de Claude Code. */
    bienvenidaVista: () => llamar<boolean>('ajustes:bienvenidaVista'),
    verBienvenida: () => llamar<void>('ajustes:verBienvenida'),
    ponerUsarClaude: (si: boolean) => llamar<boolean>('ajustes:ponerUsarClaude', si),
    alCambiarUsarClaude: (fn: (si: boolean) => void) => escuchar('ajustes:usarClaude', fn),
    avisarRed: () => llamar<boolean>('ajustes:avisarRed'),
    ponerAvisarRed: (si: boolean) => llamar<boolean>('ajustes:ponerAvisarRed', si),
    ocultarHechas: () => llamar<boolean>('ajustes:ocultarHechas'),
    ponerOcultarHechas: (si: boolean) => llamar<boolean>('ajustes:ponerOcultarHechas', si),
    alCambiarOcultarHechas: (fn: (si: boolean) => void) => escuchar('ajustes:ocultarHechas', fn),
    modelos: () => llamar<Record<Tarea, Modelo>>('ajustes:modelos'),
    ponerModelo: (tarea: Tarea, modelo: Modelo) => llamar<Record<Tarea, Modelo>>('ajustes:ponerModelo', tarea, modelo),
    esfuerzos: () => llamar<Record<Tarea, Esfuerzo>>('ajustes:esfuerzos'),
    ponerEsfuerzo: (tarea: Tarea, esfuerzo: Esfuerzo) => llamar<Record<Tarea, Esfuerzo>>('ajustes:ponerEsfuerzo', tarea, esfuerzo)
  },
  /** Abre un enlace web en el navegador. */
  abrirEnlace: (url: string) => llamar<void>('enlace:abrir', url),
  claude: {
    estado: () => llamar<{ encontrado: boolean; sesion: boolean }>('claude:estado'),
    /** Lo que lleva gastado la cuenta (franja de 5 h y semana), según la última llamada. */
    uso: () => llamar<Uso | null>('claude:uso'),
    alCambiarUso: (fn: (u: Uso) => void) => escuchar('claude:uso', fn)
  },
  notas: {
    abrirCarpeta: () => llamar<void>('notas:abrirCarpeta')
  },
  /** Los recordatorios en Google Calendar. */
  calendario: {
    estado: () => llamar<EstadoCalendario>('calendario:estado'),
    conectar: () => llamar<EstadoCalendario>('calendario:conectar'),
    cancelar: () => llamar<EstadoCalendario>('calendario:cancelar'),
    sincronizar: () => llamar<EstadoCalendario>('calendario:sincronizar'),
    desconectar: () => llamar<EstadoCalendario>('calendario:desconectar'),
    alCambiar: (fn: (e: EstadoCalendario) => void) => escuchar('calendario:cambio', fn)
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
