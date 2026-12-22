import type { Hito } from './hitos'

/** Una idea apuntada. Sin temas, está «sin clasificar». */
export interface Idea {
  /** El nombre de su archivo, sin «.md». */
  id: string
  /** Líneas de la cabecera que esta versión no conoce (las escribió una más nueva): se reescriben tal cual (18/12). */
  ajenas?: string[]
  texto: string
  /** Cuándo se apuntó, en ISO. */
  fecha: string
  /** Los id de sus temas: uno o dos; vacío mientras no se clasifique. */
  temas: string[]
  /** Su subtema dentro de cada tema, por id: `{ juegos: 'zombis' }`. Puede faltar. */
  subtemas: Record<string, string>
  /** Editada y pendiente de volver a clasificar: sigue en su sitio hasta que Claude Code la reubique. */
  reclasificar?: boolean
  /** Su tema lo puso la persona con «#Tema#» al apuntarla: Claude Code solo le busca el subtema. */
  soloSubtema?: boolean
  /** Marcada como hecha: se apaga en la galaxia, pero se queda. */
  hecha?: boolean
  /** Nota de voz: el archivo de su audio, junto al de la nota. Su texto es el resumen de Claude, o vacío. */
  audio?: string
  /** Lo que dura su audio, en segundos. */
  duracion?: number
  /** Archivos adjuntos (de Telegram), en `ideas/adjuntos/<id>/`: sus nombres. */
  adjuntos?: string[]
  /** Fijada: brilla más en la galaxia y sale la primera de su tema. */
  fijada?: boolean
  /** Bloqueada (19/12): lleva un candado y no se borra mientras lo esté. */
  bloqueada?: boolean
  /** Cuándo avisa (ISO), si su texto dice cuándo. */
  aviso?: string
  /** Ya ha avisado. */
  avisada?: boolean
  /** Si es un recordatorio: cuándo es lo que recuerda (ISO). El aviso puede ser antes. */
  evento?: string
  /** El segundo aviso de un recordatorio (con «Los dos»): pasa a ser el aviso cuando salta el primero. */
  avisoLuego?: string
  /** Otra nota que dice casi lo mismo, según Claude al clasificar. */
  parecida?: string
  /** De dónde llegó, si no se escribió en la app (desde el 17/12): de Telegram o una idea de Claude aceptada. */
  origen?: 'telegram' | 'claude'
}

/** Un grupo de ideas parecidas dentro de un tema. */
export interface Subtema {
  id: string
  nombre: string
}

/** Un cúmulo de la galaxia. El orden de creación decide su sitio. */
export interface Tema {
  id: string
  nombre: string
  color: string
  subtemas: Subtema[]
  /** Lo puso la persona (con «#Tema#» o desde el chip): Claude Code no lo renombra. */
  aMano?: boolean
}

/**
 * Un hilo de la red: dos notas que tienen que ver, con el porqué. Lo pone
 * Claude al clasificar (aunque sean de temas distintos) o nace al aceptar una
 * idea de «Expandir» (`rama`: la nota `b` salió de la `a`).
 */
export interface Hilo {
  a: string
  b: string
  motivo: string
  rama?: boolean
}

/** Varias notas unidas por Claude en algo mayor: un plan, un proyecto o una idea desarrollada. */
export interface Sintesis {
  id: string
  /**
   * Solo vista (22/12): un nexo que la red ha quitado y cuyo sitio se queda vacío en esta categoría, para que lo
   * de alrededor no se mueva. No se pinta: solo ocupa su hueco al colocar la red.
   */
  vacio?: string
  /** Líneas de la cabecera que esta versión no conoce (las escribió una más nueva): se reescriben tal cual (18/12). */
  ajenas?: string[]
  titulo: string
  /** En Markdown sencillo: párrafos, listas con «-» y **negritas**. */
  texto: string
  fecha: string
  /** Las notas de las que sale. */
  de: string[]
  /** La creó Claude sola, al juntarse un grupo de notas por hilos: se rehace cuando el grupo crece. */
  auto?: boolean
  /** Retocada a mano. Ya no la protege (15/12): si sus notas cambian, se rehace igual y el retoque se pierde. */
  editada?: boolean
  /** Si lo que sale es algo que se puede programar (una app, una web, un juego…), según Claude. Sin decir: aún no se sabe. */
  app?: boolean
  /**
   * Su proyecto, si se pulsó «Desarrollar»: la carpeta, desde cuándo y, si se dio por terminado, cuándo (ISO, 16/12).
   * Sus hitos (17/12): las partes del desarrollo, como las marca Claude Code en `brain-ii/hitos.md`.
   */
  proyecto?: { carpeta: string; desde: string; terminado?: string; hitos?: Hito[] }
  /** Plegado (16/12): sus nodos no se dibujan en el lienzo, solo en su menú. Es solo vista; lo elige él. */
  plegada?: boolean
  /** Fijado (20/12, él): brilla más en la red, con su anillo dorado, y sale el primero entre los nexos. */
  fijada?: boolean
  /** Bloqueado (20/12, él): lleva un candado y no se borra mientras lo esté. */
  bloqueada?: boolean
  /** Claude cree que ya es momento de absorber sus nodos (16/12): su porqué, para el aviso. */
  absorber?: string
  /** La huella del grupo que Claude ya miró para eso: no se vuelve a mirar hasta que cambie. */
  absorberVisto?: string
  /**
   * Alguna de sus notas se ha borrado o editado desde que se hizo: se rehace
   * sola con las de ahora (15/12, él: «los hexágonos no son sagrados»). Es
   * cuándo (ISO): si vuelve a cambiar mientras Claude la rehace, sigue marcada.
   */
  desfasada?: string
  /**
   * Nació de una subcategoría (17/12): su clave, «tema/subtema». No sigue a los grupos de hilos:
   * crece cuando Claude ve que un nodo suelto de su subcategoría casa con él.
   */
  rama?: string
  /**
   * El «Orden» fijado a mano (17/12): sus puntos, uno a uno. Se conserva tal cual cuando Claude reescribe
   * el nexo, y es lo que cuenta para sus hitos. Vacío: lo quitó entero.
   */
  orden?: string[]
  /** Las preguntas de «Por decidir» que respondió (17/12): salen de ahí y van a «Decidido». */
  decididas?: Array<{ pregunta: string; respuesta: string; fecha: string }>
  /** Las preguntas de «Por decidir» que quitó: no vuelven. */
  quitadas?: string[]
  /**
   * Tiene respuestas que Claude aún no ha metido en lo demás (19/12, él: «que no lo haga uno a uno, porque
   * tarda bastante»): se reescribe una vez, cuando ya no queda ninguna pregunta por responder o quitar.
   */
  porReescribir?: boolean
  /** Las notas que marcó como hechas «Dar por hecho» (19/12): al reabrirlo solo se desmarcan esas. */
  marcadas?: string[]
  /**
   * Una unión de uniones (15/12): sale de juntar estas uniones, que se
   * relacionan entre sí. Sus notas (`de`) son las de todas ellas.
   */
  uniones?: string[]
  /**
   * Sus hijos en espera (19/12, «Ciclo de vida del nexo»): nexos que son piezas de su todo pero aún no
   * están desarrollados (cerrados). Cuelgan de él sin fusionarse: no están en `uniones`, sus notas no
   * cuentan en `de` y siguen recibiendo nodos hasta que maduren. Solo en un supernexo.
   */
  espera?: string[]
}

/** Dos uniones que tienen que ver (15/12): una línea dorada entre ellas, con su porqué. */
export interface EnlaceUnion {
  a: string
  b: string
  motivo: string
}

/** Una idea que propone Claude al expandir una nota: aún no es una nota. */
export interface Propuesta {
  texto: string
  /** Qué es respecto a la nota: «siguiente paso», «solución», «variante»… */
  motivo: string
}

export interface Galaxia {
  ideas: Idea[]
  temas: Tema[]
  /** La red, por encima de la galaxia (pueden faltar en datos viejos). */
  hilos?: Hilo[]
  sintesis?: Sintesis[]
  /** Las líneas doradas entre uniones que tienen que ver. */
  enlaces?: EnlaceUnion[]
  /**
   * Los «todos» (19/12, él): grupos de al menos tres nexos que son piezas de un mismo todo, según
   * Claude. Cada grupo tiene su nexo mayor por encima; un nexo está como mucho en uno.
   */
  todos?: string[][]
  /** Las ramas devueltas a su categoría a mano: las notas de cada una, separadas por comas y en orden. */
  fundidas?: string[]
  /** El título corto de cada nota larga (por id), resumido por Claude: cabe entero, sin «…». */
  titulos?: Record<string, string>
  /** De qué va cada nodo (por id) y cada nexo («s:» + id), en una frase corta de Claude (20/12): para «Unido a». */
  resumenes?: Record<string, string>
  /** Lo que Claude propone para cada nota (por id), esperando a que se acepte o descarte. */
  propuestas?: Record<string, Propuesta[]>
  /**
   * Solo vista (21/12): con categorías ocultas, la red entera de la que sale. Las que quedan se colocan como en
   * ella, así que no se mueven de su sitio al ocultar las demás.
   */
  molde?: Galaxia
  /** Cuántos grupos de notas tienen su unión borrada y siguen formando grupo: «Pensar otra unión» les busca otra distinta. */
  descartadas?: number
}

/** Lo que dura una nota en la papelera antes de irse del todo. */
export const HORAS_PAPELERA = 24

/** Una nota en la papelera: se recupera tal cual, o se va del todo a las 24 h. */
export interface EnPapelera {
  id: string
  texto: string
  /** Su título corto, si lo tenía (19/12, él): es lo que enseña la papelera; el texto entero, al pasar el ratón. */
  titulo?: string
  /** Cuándo se borró (ISO). */
  borrada: string
  /** Si se fue al borrar su categoría entera: el nombre de esa categoría. */
  categoria?: string
  /** Sus categorías al borrarla, por nombre (los id pueden no existir al recuperarla). */
  temas: { nombre: string; color: string; subtema?: string }[]
  /** Sus hilos, para devolverlos si la otra nota sigue ahí. */
  hilos: Hilo[]
  audio?: string
  /** Si decía cuándo (cita de un recordatorio o aviso de una nota): para leer su texto desde hoy. */
  evento?: string
  /** Si es una unión (un hexágono) y no una nota: sus notas al borrarla. «texto» es su título. */
  union?: { de: string[] }
  /** Una nota: los nexos en los que estaba, para volver a ellos al recuperarla (18/12). */
  nexos?: string[]
}

export type EstadoClasificar =
  /** `aviso`: los temas que Claude Code acaba de juntar o renombrar, para contarlo. */
  | { fase: 'quieto'; aviso?: string }
  | { fase: 'clasificando'; cuantas: number; que?: string }
  | { fase: 'error'; mensaje: string }

export interface EstadoActualizacion {
  fase: 'ociosa' | 'disponible' | 'descargando' | 'lista' | 'error'
  version: string | null
  porcentaje: number
  mensaje: string | null
}

/** Lo que Claude Code devuelve para cada idea: sus temas y subtemas, por nombre. */
export interface Asignacion {
  id: string
  temas: { tema: string; subtema: string }[]
  /** Es una cita (17/12): algo con día y hora que recordar. Con fecha, pasa a ser un recordatorio. */
  cita?: boolean
}

/**
 * Un arreglo de temas que propone Claude Code al clasificar: con un tema,
 * renombrarlo; con varios, juntarlos en uno con ese nombre.
 */
export interface Cambio {
  temas: string[]
  nombre: string
}

/** Lo que devuelve una clasificación: dónde va cada idea y los temas que se juntan o renombran. */
export interface Clasificacion {
  asignaciones: Asignacion[]
  cambios: Cambio[]
}

/** Como mucho, lo que cabía en un tuit del Twitter original. */
export const MAX_TEXTO = 140

/** Cómo va la copia de los recordatorios en Google Calendar. */
export interface EstadoCalendario {
  /** «sin-credenciales»: falta `google-oauth.json` en la carpeta de datos. */
  fase: 'sin-credenciales' | 'desconectado' | 'conectando' | 'sincronizando' | 'al-dia' | 'error'
  /** Cuántos recordatorios hay en el calendario. */
  eventos: number
  mensaje: string | null
  /** Mientras se espera el permiso: el enlace de Google, por si el navegador no se abrió. */
  enlace: string | null
}

/** Los nodos que llegan desde Telegram, por un bot propio. */
export interface EstadoTelegram {
  /** «esperando»: el token vale, falta que alguien le mande al bot el código que vincula su chat. */
  fase: 'desconectado' | 'conectando' | 'esperando' | 'conectado' | 'error'
  /** El nombre del bot, sin @. */
  bot: string | null
  /** Mensajes recibidos que aún no son nodos (Claude no ha podido acortarlos). */
  pendientes: number
  mensaje: string | null
  /** El código que hay que mandarle al bot, mientras no hay chat vinculado. */
  codigo: string | null
  /** El nombre del chat vinculado, si se sabe. */
  chat: string | null
}

/** Los modelos de Claude que se pueden elegir, por su alias en Claude Code. */
export type Modelo = 'haiku' | 'sonnet' | 'opus' | 'fable'
/** Para qué: ordenar (clasificar, títulos, parecidas, hilos, ver si es app) o pensar (ideas nuevas, uniones, notas de voz). */
export type Tarea = 'ordenar' | 'pensar'
export const MODELOS_POR_DEFECTO: Record<Tarea, Modelo> = { ordenar: 'haiku', pensar: 'sonnet' }

/** Cuánto piensa el modelo antes de contestar (el «effort» de Claude Code). */
export type Esfuerzo = 'low' | 'medium' | 'high' | 'xhigh' | 'max'
/** Ordenar es sencillo y se hace con cada nota: poco. Pensar es donde se nota: alto. */
export const ESFUERZOS_POR_DEFECTO: Record<Tarea, Esfuerzo> = { ordenar: 'low', pensar: 'high' }
/** Los niveles, como salen en Ajustes. */
export const ESFUERZOS: { id: Esfuerzo; nombre: string }[] = [
  { id: 'low', nombre: 'Bajo' },
  { id: 'medium', nombre: 'Medio' },
  { id: 'high', nombre: 'Alto' },
  { id: 'xhigh', nombre: 'Muy alto' },
  { id: 'max', nombre: 'Máximo' }
]

/** Los modelos, como salen en Ajustes. */
export const MODELOS: { id: Modelo; nombre: string }[] = [
  { id: 'haiku', nombre: 'Haiku' },
  { id: 'sonnet', nombre: 'Sonnet' },
  { id: 'opus', nombre: 'Opus' },
  { id: 'fable', nombre: 'Fable' }
]

/** Una franja de uso de la cuenta de Claude: cuánto va gastado (0–1) y cuándo se renueva (ms). */
export interface Ventana {
  uso: number
  renueva: number
}
/** Lo que lleva gastado la cuenta, tal como lo cuenta Claude Code en cada llamada (todo lo de la cuenta, no solo BRAIN II). */
export interface Uso {
  cincoHoras?: Ventana
  semanal?: Ventana
  /** Cuándo se supo (ms). */
  visto: number
}
