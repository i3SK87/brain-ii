import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import type { EnPapelera, Esfuerzo, EstadoActualizacion, EstadoCalendario, EstadoClasificar, EstadoTelegram, Galaxia, Idea, Modelo, Propuesta, Sintesis, Tarea, Uso } from '@shared/tipos'
import type { EstadoVoz } from '@shared/voz'
import type { Idioma, IdiomaElegido } from '@shared/i18n'
import { ponerIdioma, t } from '@shared/i18n'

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
  if (!r?.ok) throw new Error(r?.error ?? t('Error desconocido'))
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

/** El idioma de la app, pedido al cargar la ventana (al cambiarlo, la ventana se recarga). */
let idiomaActual: Idioma = 'es'
try {
  const v = ipcRenderer.sendSync('idioma:actual') as unknown
  if (v === 'es' || v === 'en') idiomaActual = v
} catch {
  // Sin respuesta: en español, como siempre.
}
// Para los textos del propio puente («Error desconocido»).
ponerIdioma(idiomaActual)

const api = {
  /** El idioma con el que pintar esta ventana. */
  idioma: idiomaActual,
  /** La red de pensamientos: hilos entre notas, ideas propuestas y uniones. */
  red: {
    expandir: (id: string, ya: string[]) => llamar<Propuesta[]>('red:expandir', id, ya),
    aceptar: (origen: string, texto: string, motivo: string) => llamar<Idea>('red:aceptar', origen, texto, motivo),
    descartar: (id: string, texto: string | null) => llamar<void>('red:descartar', id, texto),
    rehacer: (id: string) => llamar<Sintesis>('red:rehacer', id),
    cambiarSintesis: (id: string, titulo: string, texto: string) => llamar<Sintesis>('red:cambiarSintesis', id, titulo, texto),
    fijarOrden: (id: string, puntos: string[]) => llamar<Sintesis>('red:fijarOrden', id, puntos),
    responder: (id: string, pregunta: string, respuesta: string) => llamar<Sintesis>('red:responder', id, pregunta, respuesta),
    quitarPregunta: (id: string, pregunta: string) => llamar<Sintesis>('red:quitarPregunta', id, pregunta),
    borrarSintesis: (id: string) => llamar<void>('red:borrarSintesis', id),
    pensarOtras: () => llamar<void>('red:pensarOtras'),
    noPensarOtras: () => llamar<void>('red:noPensarOtras'),
    carpetaProyecto: (id: string) => llamar<{ carpeta: string; app: string }>('red:carpetaProyecto', id),
    desarrollar: (id: string, carpeta: string, app: string) => llamar<void>('red:desarrollar', id, carpeta, app),
    abrirProyecto: (id: string) => llamar<void>('red:abrirProyecto', id),
    /** «Ahora no» al aviso de absorber sus nodos. */
    noAbsorber: (id: string) => llamar<void>('red:noAbsorber', id),
    /** Plegar sus nodos en el hexágono (o desplegarlos, con false). */
    plegarNexo: (id: string, plegada: boolean) => llamar<void>('red:plegarNexo', id, plegada),
    /** Fijar o soltar un nexo, y bloquearlo o desbloquearlo (20/12). */
    fijarNexo: (id: string, si: boolean) => llamar<void>('red:fijarNexo', id, si),
    bloquearNexo: (id: string, si: boolean) => llamar<void>('red:bloquearNexo', id, si),
    /** Dar por hecho un nexo sin desarrollo (sus nodos, hechos), o reabrirlo con false (18/12). */
    darPorHecho: (id: string, hecho: boolean) => llamar<void>('red:darPorHecho', id, hecho),
    /** Dar su desarrollo por terminado (o reabrirlo, con false). */
    terminarProyecto: (id: string, terminado: boolean) => llamar<void>('red:terminarProyecto', id, terminado)
  },
  temas: {
    /** Borra la categoría: sus notas van a la papelera (las que están en otra, se quedan). Devuelve cuántas. */
    borrar: (id: string) => llamar<number>('temas:borrar', id),
    /** Desde una rama: sus notas pierden esa subcategoría (null: ninguna) y la rama vuelve a la categoría. */
    borrarSubtema: (temaId: string, subId: string | null, notas: string[]) => llamar<void>('temas:borrarSubtema', temaId, subId, notas),
    /** Desde una rama de subcategoría: solo sus nodos (los que se ven en ella) a la papelera. Devuelve cuántos. */
    borrarNodosDeRama: (temaId: string, subId: string, notas: string[]) => llamar<number>('temas:borrarNodosDeRama', temaId, subId, notas)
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
    /** Con `seguir`, el cuadro se queda abierto para otra: se ordena al cerrarlo (19/12). */
    guardar: (texto: string, seguir = false) => llamar<Idea>('ideas:guardar', texto, seguir),
    editar: (id: string, texto: string) => llamar<Idea>('ideas:editar', id, texto),
    reclasificar: (id: string) => llamar<Idea>('ideas:reclasificar', id),
    marcarHecha: (id: string, hecha: boolean) => llamar<Idea>('ideas:hecha', id, hecha),
    /** El audio de una nota de voz (webm). */
    audio: (id: string) => llamar<Uint8Array>('ideas:audio', id),
    fijar: (id: string, si: boolean) => llamar<Idea>('ideas:fijar', id, si),
    /** Bloquearla (no se borra mientras lo esté) o desbloquearla. */
    bloquear: (id: string, si: boolean) => llamar<Idea>('ideas:bloquear', id, si),
    quitarAviso: (id: string) => llamar<Idea>('ideas:quitarAviso', id),
    quitarParecida: (id: string) => llamar<Idea>('ideas:quitarParecida', id),
    /** Cuándo avisa un recordatorio: 'dia', 'hora', 'ambos' o 'ninguno'. */
    /** Un adjunto de imagen como data: URL, para la tarjeta. */
    imagen: (id: string, archivo: string) => llamar<string>('ideas:imagen', id, archivo),
    /** Abre un adjunto con su programa (los ejecutables, en su carpeta). */
    abrirAdjunto: (id: string, archivo: string) => llamar<void>('ideas:abrirAdjunto', id, archivo),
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
  /** El repaso al arrancar: lo que Claude está repasando, dicho en una frase, o `null`. */
  repaso: {
    estado: () => llamar<string | null>('repaso:estado'),
    alCambiar: (fn: (frase: string | null) => void) => escuchar('repaso:cambio', fn)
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
    /** Parar sin guardar nada (18/12). */
    descartar: () => llamar<void>('voz:descartar'),
    /** Cuándo avisa el recordatorio recién grabado. */
    alEstado: (fn: (e: EstadoVoz) => void) => escuchar('voz:estado', fn),
    alDescarga: (fn: (porcentaje: number | null) => void) => escuchar('voz:descarga', fn),
    alGrabar: (fn: () => void) => escuchar('voz:grabar', fn),
    alParar: (fn: () => void) => escuchar('voz:parar', fn)
  },
  ajustes: {
    /** El elegido («auto» sigue al sistema) y el que sale de él. Cambiarlo recarga las ventanas. */
    idioma: () => llamar<{ elegido: IdiomaElegido; actual: Idioma }>('ajustes:idioma'),
    ponerIdioma: (elegido: IdiomaElegido) => llamar<{ elegido: IdiomaElegido; actual: Idioma }>('ajustes:ponerIdioma', elegido),
    usarClaude: () => llamar<boolean>('ajustes:usarClaude'),
    /** Si ya se vio la bienvenida con el tutorial de Claude Code. */
    bienvenidaVista: () => llamar<boolean>('ajustes:bienvenidaVista'),
    verBienvenida: () => llamar<void>('ajustes:verBienvenida'),
    ponerUsarClaude: (si: boolean) => llamar<boolean>('ajustes:ponerUsarClaude', si),
    alCambiarUsarClaude: (fn: (si: boolean) => void) => escuchar('ajustes:usarClaude', fn),
    avisarRed: () => llamar<boolean>('ajustes:avisarRed'),
    ponerAvisarRed: (si: boolean) => llamar<boolean>('ajustes:ponerAvisarRed', si),
    sonido: () => llamar<boolean>('ajustes:sonido'),
    ponerSonido: (si: boolean) => llamar<boolean>('ajustes:ponerSonido', si),
    ocultarHechas: () => llamar<boolean>('ajustes:ocultarHechas'),
    ponerOcultarHechas: (si: boolean) => llamar<boolean>('ajustes:ponerOcultarHechas', si),
    alCambiarOcultarHechas: (fn: (si: boolean) => void) => escuchar('ajustes:ocultarHechas', fn),
    /** Las categorías ocultas en la red (21/12): solo vista. */
    categoriasOcultas: () => llamar<string[]>('ajustes:categoriasOcultas'),
    ponerCategoriasOcultas: (ids: string[]) => llamar<string[]>('ajustes:ponerCategoriasOcultas', ids),
    alCambiarCategoriasOcultas: (fn: (ids: string[]) => void) => escuchar('ajustes:categoriasOcultas', fn),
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
  /** Nodos desde Telegram, por un bot propio. */
  telegram: {
    estado: () => llamar<EstadoTelegram>('telegram:estado'),
    conectar: (token: string) => llamar<EstadoTelegram>('telegram:conectar', token),
    desconectar: () => llamar<EstadoTelegram>('telegram:desconectar'),
    alCambiar: (fn: (e: EstadoTelegram) => void) => escuchar('telegram:cambio', fn)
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
