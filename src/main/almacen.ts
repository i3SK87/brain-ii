/**
 * Las ideas, un archivo por idea, en `%APPDATA%\BRAIN II\ideas`:
 *
 *   ---
 *   fecha: 2026-12-13T19:12:45.123Z
 *   temas: juegos/zombis, cafe
 *   reclasificar: sí        (solo si espera a volver a clasificarse)
 *   solo-subtema: sí        (solo si su tema se puso a mano y falta el subtema)
 *   hecha: sí               (solo si está hecha)
 *   audio: <id>.webm        (solo las notas de voz: su audio, al lado)
 *   duracion: 42            (lo que dura ese audio, en segundos)
 *   fijada: sí              (solo si está fijada)
 *   bloqueada: sí           (solo si está bloqueada: no se borra)
 *   aviso: 2026-12-18T…     (cuándo avisa, si el texto lo dice)
 *   avisada: sí             (ya ha avisado)
 *   evento: 2026-12-17T…    (los recordatorios: cuándo es lo que recuerdan)
 *   aviso-luego: 2026-…     (su segundo aviso, si se eligieron los dos)
 *   parecida: <id>          (otra nota que dice casi lo mismo)
 *   adjunto: foto.jpg       (uno por línea: archivos en `adjuntos/<id>/`)
 *   ---
 *   El texto de la idea, tal cual.
 *
 * Cada tema va con su subtema detrás de una barra, si lo tiene. Los temas
 * (nombre, color y subtemas) van aparte en `temas.json`, en orden de creación,
 * que es lo que decide su sitio en la galaxia. Todo se escribe a un temporal y
 * se renombra encima, para que un corte a medias no deje un archivo roto.
 *
 * La red va aparte: los hilos entre notas en `hilos.json`; cada síntesis
 * (varias notas unidas en algo mayor) en `uniones/<id>.md`, con su título y
 * de qué notas sale en la cabecera; lo que Claude propone para cada nota, en
 * `propuestas.json`; y las uniones que borró (de qué notas salían y qué decían),
 * en `uniones-descartadas.json`: Claude no vuelve a unir esas notas solo, y
 * cuando se le pide otra unión sabe qué no le convenció.
 *
 * Lo borrado (notas y uniones) va a `papelera/` (el archivo tal cual) con su
 * ficha en `papelera.json`, y se va del todo a las 24 h.
 */
import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync, writeSync } from 'node:fs'
import { join } from 'node:path'
import { createHash, randomBytes } from 'node:crypto'
import { esNombreAdjunto, extension, nombreAdjunto } from '@shared/adjuntos'
import { HORAS_PAPELERA, MAX_TEXTO, type Asignacion, type Cambio, type EnlaceUnion, type EnPapelera, type Galaxia, type Hilo, type Idea, type Propuesta, type Sintesis, type Subtema, type Tema } from '@shared/tipos'
import { MIN_GRUPO, grupos, mismoHilo, nexoCerrado, notasCongeladas, objetivoDe, piezasDe, ramasParaNexo, repartirPiezas, type RamaParaNexo } from '@shared/red'
import { aId, colorLibre, leerEtiqueta, mismoNombre, nombreLimpio } from '@shared/temas'
import { buscarAviso, diceHora } from '@shared/avisos'
import { ARCHIVO_HECHAS, ARCHIVO_HITOS, conOrden, hitosAlDia, leerHechas, leerHitos, puntosDelOrden, type EstadoHito, type Hito } from '@shared/hitos'
import { CARPETA_BRAIN } from './desarrollar'
import { apartarRoto } from './rotos'
import { conApartado, conLoSuyo, mismaPregunta, puntosDe, sinPorDecidir } from '@shared/apartados'
import { nombreTemaRecordatorios, avisoDeCita, cuandoEs, leerRecordatorio, textoAlDia } from '@shared/recordatorios'
import { t } from '@shared/i18n'


function escribir(ruta: string, contenido: string | Uint8Array): void {
  const tmp = `${ruta}.${randomBytes(3).toString('hex')}.tmp`
  // Al disco antes de cambiarlo por el bueno (19/12): tras un apagón, un archivo a medio escribir no sustituye al de antes.
  const fd = openSync(tmp, 'w')
  try {
    writeSync(fd, typeof contenido === 'string' ? Buffer.from(contenido, 'utf8') : contenido)
    fsyncSync(fd)
  } finally {
    closeSync(fd)
  }
  // En Windows, el antivirus o el indexador pueden tener el archivo un instante: se reintenta (18/12).
  for (let i = 0; ; i++) {
    try {
      renameSync(tmp, ruta)
      return
    } catch (e) {
      const codigo = (e as NodeJS.ErrnoException).code
      if (i >= 4 || (codigo !== 'EPERM' && codigo !== 'EBUSY' && codigo !== 'EACCES')) {
        rmSync(tmp, { force: true })
        throw e
      }
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 30 * (i + 1))
    }
  }
}

/** Lo que se dice al intentar borrar un nodo bloqueado (19/12, «Chincheta que protege»). */
export const nodoBloqueado = (): string => t('Este nodo está bloqueado: desbloquéalo para borrarlo.')
export const nexoBloqueado = (): string => t('Este nexo está bloqueado: desbloquéalo para borrarlo.')

export function aArchivo(idea: Idea): string {
  const temas = idea.temas.map((t) => (idea.subtemas[t] ? `${t}/${idea.subtemas[t]}` : t))
  const marca =
    (idea.reclasificar ? 'reclasificar: sí\n' : '') +
    (idea.soloSubtema ? 'solo-subtema: sí\n' : '') +
    (idea.hecha ? 'hecha: sí\n' : '') +
    (idea.audio ? `audio: ${idea.audio}\nduracion: ${Math.round(idea.duracion ?? 0)}\n` : '') +
    (idea.fijada ? 'fijada: sí\n' : '') +
    (idea.bloqueada ? 'bloqueada: sí\n' : '') +
    (idea.aviso ? `aviso: ${idea.aviso}\n` + (idea.avisada ? 'avisada: sí\n' : '') : '') +
    (idea.evento ? `evento: ${idea.evento}\n` : '') +
    (idea.avisoLuego ? `aviso-luego: ${idea.avisoLuego}\n` : '') +
    (idea.parecida ? `parecida: ${idea.parecida}\n` : '') +
    (idea.origen ? `origen: ${idea.origen}\n` : '') +
    (idea.adjuntos ?? []).map((a) => `adjunto: ${a}\n`).join('') +
    ajenasAArchivo(idea.ajenas)
  return `---\nfecha: ${idea.fecha}\ntemas: ${temas.join(', ')}\n${marca}---\n${idea.texto}\n`
}

/** Las claves de cabecera que conoce esta versión; las demás se guardan aparte y se reescriben tal cual. */
const CLAVES_NOTA = new Set(['fecha', 'temas', 'reclasificar', 'solo-subtema', 'hecha', 'audio', 'duracion', 'fijada', 'bloqueada', 'aviso', 'avisada', 'evento', 'aviso-luego', 'parecida', 'origen', 'adjunto'])
const CLAVES_NEXO = new Set(['fecha', 'titulo', 'de', 'auto', 'editada', 'app', 'proyecto', 'proyecto-desde', 'proyecto-terminado', 'hito', 'desfasada', 'plegada', 'absorber', 'absorber-visto', 'rama', 'orden-fijo', 'orden', 'decidido', 'quitada', 'por-reescribir', 'marcadas', 'uniones', 'espera', 'fijada', 'bloqueada'])

/**
 * Las líneas de una cabecera con claves que esta versión no conoce (18/12). Una versión vieja
 * que reescribía un archivo borraba lo que no entendía (así se perdió el 18/12 el «Orden» de un
 * nexo); ahora lo copia tal cual.
 */
function lineasAjenas(cabecera: string, conocidas: Set<string>): string[] {
  return cabecera.split('\n').filter((l) => {
    const m = /^\s*([\w-]+)\s*:/.exec(l)
    return !!m && !conocidas.has(m[1])
  })
}

function ajenasAArchivo(ajenas: string[] | undefined): string {
  return (ajenas ?? []).map((l) => `${l}\n`).join('')
}

/** Lee un archivo de idea. Si no tiene cabecera, todo es texto y la fecha la pone quien llama. */
export function deArchivo(id: string, contenido: string, fechaSiFalta: string): Idea {
  const texto = contenido.replace(/^﻿/, '').replace(/\r\n/g, '\n')
  const m = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(texto)
  if (!m) return { id, texto: texto.trim(), fecha: fechaSiFalta, temas: [], subtemas: {} }
  let fecha = fechaSiFalta
  let reclasificar = false
  let soloSubtema = false
  let hecha = false
  let audio = ''
  let duracion = 0
  let fijada = false
  let bloqueada = false
  let aviso = ''
  let avisada = false
  let parecida = ''
  let evento = ''
  let avisoLuego = ''
  let origen = ''
  const adjuntos: string[] = []
  const temas: string[] = []
  const subtemas: Record<string, string> = {}
  for (const linea of m[1].split('\n')) {
    const i = linea.indexOf(':')
    if (i < 0) continue
    const clave = linea.slice(0, i).trim()
    const valor = linea.slice(i + 1).trim()
    if (clave === 'fecha' && !Number.isNaN(Date.parse(valor))) fecha = valor
    if (clave === 'reclasificar') reclasificar = valor === 'sí'
    if (clave === 'solo-subtema') soloSubtema = valor === 'sí'
    if (clave === 'hecha') hecha = valor === 'sí'
    if (clave === 'audio' && /^[\w.-]+\.webm$/.test(valor)) audio = valor
    if (clave === 'duracion' && Number.isFinite(Number(valor))) duracion = Number(valor)
    if (clave === 'fijada') fijada = valor === 'sí'
    if (clave === 'bloqueada') bloqueada = valor === 'sí'
    if (clave === 'aviso' && !Number.isNaN(Date.parse(valor))) aviso = valor
    if (clave === 'avisada') avisada = valor === 'sí'
    if (clave === 'evento' && !Number.isNaN(Date.parse(valor))) evento = valor
    if (clave === 'aviso-luego' && !Number.isNaN(Date.parse(valor))) avisoLuego = valor
    if (clave === 'parecida' && /^[\w-]+$/.test(valor)) parecida = valor
    if (clave === 'origen') origen = valor
    if (clave === 'adjunto' && esNombreAdjunto(valor) && !adjuntos.includes(valor)) adjuntos.push(valor)
    if (clave === 'temas')
      for (const trozo of valor.split(',')) {
        const [tema, sub] = trozo.split('/').map((s) => s.trim())
        if (!tema || temas.includes(tema)) continue
        temas.push(tema)
        if (sub) subtemas[tema] = sub
      }
  }
  const idea: Idea = { id, texto: m[2].replace(/\n$/, ''), fecha, temas, subtemas }
  const ajenas = lineasAjenas(m[1], CLAVES_NOTA)
  if (ajenas.length > 0) idea.ajenas = ajenas
  if (reclasificar) idea.reclasificar = true
  if (soloSubtema && temas.length > 0) idea.soloSubtema = true
  if (hecha) idea.hecha = true
  if (audio) {
    idea.audio = audio
    idea.duracion = duracion
  }
  if (fijada) idea.fijada = true
  if (bloqueada) idea.bloqueada = true
  if (aviso) {
    idea.aviso = aviso
    if (avisada) idea.avisada = true
  }
  if (parecida && parecida !== id) idea.parecida = parecida
  if (evento) idea.evento = evento
  if (avisoLuego && idea.aviso) idea.avisoLuego = avisoLuego
  if (adjuntos.length > 0) idea.adjuntos = adjuntos
  if (origen === 'telegram' || origen === 'claude') idea.origen = origen
  return idea
}

/** Lo más largo que puede ser el porqué de un hilo. */
export const MAX_MOTIVO = 80
export const MAX_TITULO = 60
/**
 * Lo que mide como mucho un título corto, de una nota o de una síntesis (14/12, él: «no quiero
 * ver frases largas como para tener que tirar de “…”»). Desde el 20/12 lo llevan todas las notas
 * con texto, también las cortas (él: «que todos lleven título»).
 */
export const MAX_TITULO_CORTO = 24
export const MAX_SINTESIS = 4000

export function sintesisAArchivo(s: Sintesis): string {
  const marcas =
    (s.auto ? 'auto: sí\n' : '') +
    (s.editada ? 'editada: sí\n' : '') +
    (s.app !== undefined ? `app: ${s.app ? 'sí' : 'no'}\n` : '') +
    (s.proyecto ? `proyecto: ${s.proyecto.carpeta}\nproyecto-desde: ${s.proyecto.desde}\n${s.proyecto.terminado ? `proyecto-terminado: ${s.proyecto.terminado}\n` : ''}${(s.proyecto.hitos ?? []).map((h) => `hito: ${h.estado}${h.fecha ? ` ${h.fecha}` : ''} ${h.texto.replace(/\n/g, ' ')}\n`).join('')}` : '') +
    (s.desfasada ? `desfasada: ${s.desfasada}\n` : '') +
    (s.plegada ? 'plegada: sí\n' : '') +
    (s.fijada ? 'fijada: sí\n' : '') +
    (s.bloqueada ? 'bloqueada: sí\n' : '') +
    (s.absorber ? `absorber: ${s.absorber.replace(/\n/g, ' ')}\n` : '') +
    (s.absorberVisto ? `absorber-visto: ${s.absorberVisto}\n` : '') +
    (s.rama ? `rama: ${s.rama}\n` : '') +
    (s.orden ? `orden-fijo: sí\n${s.orden.map((p) => `orden: ${p.replace(/\n/g, ' ')}\n`).join('')}` : '') +
    (s.decididas ?? []).map((d) => `decidido: ${JSON.stringify(d)}\n`).join('') +
    (s.quitadas ?? []).map((q) => `quitada: ${q.replace(/\n/g, ' ')}\n`).join('') +
    (s.porReescribir ? 'por-reescribir: sí\n' : '') +
    (s.marcadas?.length ? `marcadas: ${s.marcadas.join(', ')}\n` : '') +
    // Con hijos en espera se escribe aunque no tenga ninguna pieza absorbida: sigue siendo un supernexo.
    (s.uniones && (s.uniones.length || s.espera?.length) ? `uniones: ${s.uniones.join(', ')}\n` : '') +
    (s.uniones && s.espera?.length ? `espera: ${s.espera.join(', ')}\n` : '') +
    ajenasAArchivo(s.ajenas)
  return `---\nfecha: ${s.fecha}\ntitulo: ${s.titulo.replace(/\n/g, ' ')}\nde: ${s.de.join(', ')}\n${marcas}---\n${s.texto}\n`
}

export function sintesisDeArchivo(id: string, contenido: string): Sintesis | null {
  const m = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(contenido.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n'))
  if (!m) return null
  const s: Sintesis = { id, titulo: '', texto: m[2].replace(/\n$/, ''), fecha: new Date(0).toISOString(), de: [] }
  const ajenas = lineasAjenas(m[1], CLAVES_NEXO)
  if (ajenas.length > 0) s.ajenas = ajenas
  const hitos: Hito[] = []
  for (const linea of m[1].split('\n')) {
    const i = linea.indexOf(':')
    if (i < 0) continue
    const clave = linea.slice(0, i).trim()
    const valor = linea.slice(i + 1).trim()
    if (clave === 'fecha' && !Number.isNaN(Date.parse(valor))) s.fecha = valor
    if (clave === 'titulo') s.titulo = valor
    if (clave === 'de') s.de = valor.split(',').map((x) => x.trim()).filter((x) => /^[\w-]+$/.test(x))
    if (clave === 'auto' && valor === 'sí') s.auto = true
    if (clave === 'editada' && valor === 'sí') s.editada = true
    if (clave === 'app' && (valor === 'sí' || valor === 'no')) s.app = valor === 'sí'
    if (clave === 'proyecto' && valor) s.proyecto = { ...s.proyecto, carpeta: valor, desde: s.proyecto?.desde ?? new Date(0).toISOString() }
    if (clave === 'proyecto-desde' && !Number.isNaN(Date.parse(valor))) s.proyecto = { ...s.proyecto, carpeta: s.proyecto?.carpeta ?? '', desde: valor }
    if (clave === 'proyecto-terminado' && !Number.isNaN(Date.parse(valor))) s.proyecto = { carpeta: s.proyecto?.carpeta ?? '', desde: s.proyecto?.desde ?? new Date(0).toISOString(), terminado: valor }
    if (clave === 'desfasada' && !Number.isNaN(Date.parse(valor))) s.desfasada = valor
    if (clave === 'plegada' && valor === 'sí') s.plegada = true
    if (clave === 'fijada' && valor === 'sí') s.fijada = true
    if (clave === 'bloqueada' && valor === 'sí') s.bloqueada = true
    if (clave === 'absorber' && valor) s.absorber = valor
    if (clave === 'absorber-visto' && /^[\w-]+$/.test(valor)) s.absorberVisto = valor
    if (clave === 'rama' && /^[\w-]+\/[\w-]+$/.test(valor)) s.rama = valor
    if (clave === 'orden-fijo' && valor === 'sí') s.orden = s.orden ?? []
    if (clave === 'orden' && valor) s.orden = [...(s.orden ?? []), valor]
    if (clave === 'quitada' && valor) s.quitadas = [...(s.quitadas ?? []), valor]
    if (clave === 'por-reescribir' && valor === 'sí') s.porReescribir = true
    if (clave === 'marcadas') {
      const ids = valor.split(',').map((x) => x.trim()).filter((x) => /^[\w-]+$/.test(x))
      if (ids.length) s.marcadas = ids
    }
    if (clave === 'decidido') {
      try {
        const d = JSON.parse(valor) as { pregunta?: unknown; respuesta?: unknown; fecha?: unknown }
        if (typeof d.pregunta === 'string' && typeof d.respuesta === 'string' && typeof d.fecha === 'string')
          s.decididas = [...(s.decididas ?? []), { pregunta: d.pregunta, respuesta: d.respuesta, fecha: d.fecha }]
      } catch {
        // Una línea rota se ignora.
      }
    }
    if (clave === 'hito') {
      const h = /^(hecho|pendiente|descartado)(?: (\d{4}-\d{2}-\d{2}T\S+))? (.+)$/.exec(valor)
      if (h && !Number.isNaN(Date.parse(h[2] ?? '0'))) hitos.push({ texto: h[3], estado: h[1] as EstadoHito, ...(h[2] && h[1] === 'hecho' ? { fecha: h[2] } : {}) })
    }
    if (clave === 'uniones') s.uniones = valor.split(',').map((x) => x.trim()).filter((x) => /^[\w-]+$/.test(x))
    if (clave === 'espera') {
      const e = valor.split(',').map((x) => x.trim()).filter((x) => /^[\w-]+$/.test(x))
      if (e.length) s.espera = e
    }
  }
  // Un supernexo tiene al menos dos piezas, absorbidas o en espera; un hijo no puede estar en las dos.
  if (s.espera) s.espera = s.espera.filter((x) => !s.uniones?.includes(x))
  if (!s.uniones || s.uniones.length + (s.espera?.length ?? 0) < 2) {
    delete s.uniones
    delete s.espera
  }
  if (s.espera?.length === 0) delete s.espera
  if (s.proyecto && !s.proyecto.carpeta) delete s.proyecto
  if (s.proyecto && hitos.length > 0) s.proyecto.hitos = hitos
  return s.titulo || s.texto ? s : null
}

/** Lo que cuenta para saber si un nexo ha cambiado (no su marca de desfasado, que la red pone sola). */
function huellaNexo(s: Sintesis): string {
  return JSON.stringify([s.titulo, s.texto, s.de, s.proyecto ?? null, !!s.plegada, !!s.editada, s.decididas ?? [], s.quitadas ?? []])
}

function limpiarSintesis(titulo: string, texto: string): { titulo: string; texto: string } {
  const tt = titulo.replace(/\s+/g, ' ').trim().slice(0, MAX_TITULO)
  const x = texto.replace(/\r\n/g, '\n').trim().slice(0, MAX_SINTESIS)
  if (!tt) throw new Error(t('El nexo necesita un título.'))
  if (!x) throw new Error(t('El nexo está vacío.'))
  return { titulo: tt, texto: x }
}

/** Un JSON de datos. Si está roto, se aparta entero (ver `rotos.ts`) y se sigue con `siFalla`: nunca se escribe encima. */
/** Un hilo con su porqué, para saber si ese porqué ya lo repasó Claude (20/12). */
function claveHilo(h: Hilo): string {
  return `${h.a}|${h.b}|${h.motivo}`
}

function leerJson<T>(ruta: string, siFalla: T): T {
  if (!existsSync(ruta)) return siFalla
  let leido: unknown
  try {
    leido = JSON.parse(readFileSync(ruta, 'utf8'))
  } catch (e) {
    apartarRoto(ruta, e)
    return siFalla
  }
  // Con otra forma de la que toca (19/12: un `null` donde va un objeto no dejaba arrancar la app), como si no estuviera.
  const lista = Array.isArray(siFalla)
  const objeto = (x: unknown): boolean => typeof x === 'object' && x !== null && !Array.isArray(x)
  if ((lista && !Array.isArray(leido)) || (objeto(siFalla) && !objeto(leido))) {
    console.error('[datos] con otra forma, se ignora:', ruta)
    return siFalla
  }
  return leido as T
}

function nuevoId(fecha: Date): string {
  const d = (n: number): string => String(n).padStart(2, '0')
  const sello = `${fecha.getFullYear()}${d(fecha.getMonth() + 1)}${d(fecha.getDate())}-${d(fecha.getHours())}${d(fecha.getMinutes())}${d(fecha.getSeconds())}`
  return `${sello}-${randomBytes(2).toString('hex')}`
}

/** El aviso que dice el texto, si dice alguno. */
function ponerAviso(idea: Idea, ahora: Date): void {
  const cuando = buscarAviso(idea.texto, ahora)
  ponerAvisos(idea, cuando ? [cuando] : [])
}

/** Sus avisos, del primero al último (como mucho dos); sin ninguno, no avisa. */
function ponerAvisos(idea: Idea, avisos: Date[]): void {
  const orden = [...avisos].sort((a, b) => a.getTime() - b.getTime())
  delete idea.avisada
  delete idea.avisoLuego
  if (orden[0]) idea.aviso = orden[0].toISOString()
  else delete idea.aviso
  if (orden[1]) idea.avisoLuego = orden[1].toISOString()
}

function limpiarTexto(texto: string): string {
  const x = texto.replace(/\r\n/g, '\n').trim()
  if (!x) throw new Error(t('El nodo está vacío.'))
  if (x.length > MAX_TEXTO) throw new Error(t('Como mucho {n} caracteres por nodo.', { n: MAX_TEXTO }))
  return x
}

/** Una unión borrada: de qué notas salía y qué decía (las de antes, solo sus notas). */
interface Descartada {
  /** La unión, para dejar de tenerla por rechazada si se recupera. */
  id?: string
  de: string[]
  titulo?: string
  texto?: string
  /** Si era una unión de uniones: cuáles juntaba (su `de` va vacío, para no frenar las uniones de abajo). */
  uniones?: string[]
  /** Si era el nexo mayor de un todo (19/12). Las de antes (inventaban un proyecto) no frenan a los todos. */
  todo?: boolean
  /** Dijo que no a pensar otro nexo para este grupo (20/12): ya no se le ofrece. */
  sinOtro?: boolean
}

/** Las líneas entre uniones, la firma de las uniones con las que se pensaron y la de cada unión de uniones. */
interface Enlaces {
  firma: string
  enlaces: EnlaceUnion[]
  cumbres: Record<string, string>
  /** Los todos (19/12) y la firma de las uniones con las que se pensaron. */
  todos: string[][]
  firmaTodos: string
}

export class Almacen {
  private readonly carpeta: string
  private readonly rutaTemas: string
  private readonly rutaHilos: string
  private readonly carpetaUniones: string
  private ideas = new Map<string, Idea>()
  private temas: Tema[] = []
  private hilos: Hilo[] = []
  /**
   * Los hilos de notas que no se han podido leer al arrancar (otro programa las tenía abiertas, 18/12):
   * no se enseñan, pero se vuelven a guardar tal cual; antes se perdían al guardar la red.
   */
  private hilosApartados: Hilo[] = []
  private sintesis = new Map<string, Sintesis>()
  private propuestas = new Map<string, Propuesta[]>()
  private descartadas: Descartada[] = []
  /** Títulos cortos de las notas largas, con el texto del que salieron: si la nota cambia, se rehacen. */
  private titulos = new Map<string, { titulo: string; de: string }>()
  private readonly rutaTitulos: string
  /** De qué va cada nodo (id) y cada nexo («s:» + id), con el texto del que salió (20/12). */
  private resumenes = new Map<string, { resumen: string; de: string }>()
  private readonly rutaResumenes: string
  /** El texto ya repasado de cada nota (16/12): si cambia, se repasa otra vez. */
  private corregidas = new Map<string, string>()
  private readonly rutaCorregidas: string
  /** Las subcategorías que Claude ya miró para darles nexo (17/12): rama → huella de lo que vio. */
  private ramasVistas: Record<string, string> = {}
  /** El `hitos.md` de cada desarrollo tal como se leyó la última vez (ruta y fecha del archivo). */
  private hitosLeidos = new Map<string, string>()
  /** Las notas que ya se marcaron como hechas desde un `hechas.md` (17/12): una vez, aunque luego se desmarquen. */
  private hechasAplicadas = new Set<string>()
  private readonly rutaHechasAplicadas: string
  /** Los porqués de hilos que Claude ya puso al día con su nexo cerrado (20/12): «a|b|motivo». */
  private porquesVistos = new Set<string>()
  private readonly rutaPorquesVistos: string
  private readonly rutaRamasVistas: string
  private readonly rutaPropuestas: string
  private readonly rutaDescartadas: string
  private enlaces: Enlaces = { firma: '', enlaces: [], cumbres: {}, todos: [], firmaTodos: '' }
  private readonly rutaEnlaces: string
  /** Las ramas devueltas a su categoría (ver `Galaxia.fundidas`). */
  private fundidas: string[] = []
  private readonly rutaFundidas: string
  /**
   * Lo que la red tiene pendiente de una nota que ha cambiado: revisar sus
   * hilos (al editarla o reclasificarla). Se guarda por si se cierra la app a
   * medias. Sus propuestas ya no se repiensan solas (20/12): las pide él.
   */
  private porRevisar = { hilos: new Set<string>() }
  private readonly rutaPorRevisar: string
  /** Mientras se aplica una clasificación: los nombres de antes de juntar o renombrar, y adónde llevan. */
  private alias: { nombre: string; id: string }[] = []
  /** Se llama cada vez que se escribe o se borra una nota (para el calendario de Google). */
  alCambiarNota: () => void = () => {}
  /**
   * Los hijos en espera que han madurado y se han fusionado en su supernexo (19/12, «Ciclo de vida del nexo»),
   * por títulos, esperando a que se avise. Quien los lee los saca con `sacarFusiones`.
   */
  private fusiones: { nexo: string; supernexo: string }[] = []
  /** Se llama al fusionarse alguno: hay fusiones que avisar. */
  alFusionar: () => void = () => {}
  private papelera: EnPapelera[] = []
  private readonly carpetaPapelera: string
  private readonly rutaPapelera: string

  constructor(raiz: string) {
    this.carpeta = join(raiz, 'ideas')
    this.rutaTemas = join(raiz, 'temas.json')
    this.rutaHilos = join(raiz, 'hilos.json')
    this.carpetaUniones = join(raiz, 'uniones')
    this.rutaPropuestas = join(raiz, 'propuestas.json')
    this.rutaDescartadas = join(raiz, 'uniones-descartadas.json')
    this.rutaPorRevisar = join(raiz, 'red-por-revisar.json')
    this.rutaEnlaces = join(raiz, 'enlaces.json')
    this.rutaFundidas = join(raiz, 'ramas-fundidas.json')
    this.rutaTitulos = join(raiz, 'titulos.json')
    this.rutaResumenes = join(raiz, 'resumenes.json')
    this.rutaCorregidas = join(raiz, 'corregidas.json')
    this.rutaRamasVistas = join(raiz, 'nexos-por-subcategoria.json')
    this.rutaHechasAplicadas = join(raiz, 'hechas-desde-proyectos.json')
    this.rutaPorquesVistos = join(raiz, 'porques-repasados.json')
    this.carpetaPapelera = join(raiz, 'papelera')
    this.rutaPapelera = join(raiz, 'papelera.json')
    mkdirSync(this.carpeta, { recursive: true })
    this.cargar()
  }

  private cargar(): void {
    this.ideas.clear()
    const ilegibles = new Set<string>()
    for (const nombre of readdirSync(this.carpeta)) {
      if (!nombre.endsWith('.md')) continue
      const id = nombre.slice(0, -3)
      try {
        const contenido = readFileSync(join(this.carpeta, nombre), 'utf8')
        const idea = deArchivo(id, contenido, new Date(0).toISOString())
        if (idea.texto || idea.audio) this.ideas.set(id, idea)
      } catch (e) {
        console.error('[almacén] no se ha podido leer', nombre, e)
        ilegibles.add(id)
      }
    }
    this.temas = []
    if (existsSync(this.rutaTemas)) {
      try {
        const leidos = JSON.parse(readFileSync(this.rutaTemas, 'utf8')) as Tema[]
        if (Array.isArray(leidos))
          this.temas = leidos
            .filter((t) => t && typeof t.id === 'string' && typeof t.nombre === 'string')
            .map((t) => ({ ...t, subtemas: Array.isArray(t.subtemas) ? t.subtemas : [] }))
      } catch (e) {
        apartarRoto(this.rutaTemas, e)
      }
    }
    // Ningún color repetido entre dos temas: el que llegó después cambia al primero libre.
    const vistos = new Set<string>()
    let repetidos = false
    for (const t of this.temas) {
      const c = typeof t.color === 'string' ? t.color.toLowerCase() : ''
      if (!c || vistos.has(c)) {
        t.color = colorLibre([...vistos, ...this.temas.map((x) => x.color)])
        repetidos = true
      }
      vistos.add(t.color.toLowerCase())
    }
    if (repetidos) this.guardarTemas()
    // Una idea que apunte a un tema que ya no existe vuelve a estar sin clasificar;
    // un subtema que no existe se olvida.
    const validos = new Map(this.temas.map((t) => [t.id, new Set(t.subtemas.map((s) => s.id))]))
    for (const idea of this.ideas.values()) {
      idea.temas = idea.temas.filter((id) => validos.has(id))
      for (const [tema, sub] of Object.entries(idea.subtemas))
        if (!idea.temas.includes(tema) || !validos.get(tema)!.has(sub)) delete idea.subtemas[tema]
    }
    // La red: los hilos cuyas dos notas siguen ahí, y las síntesis.
    this.hilos = []
    this.hilosApartados = []
    let hilosRotos = false
    if (existsSync(this.rutaHilos)) {
      try {
        const leidos = JSON.parse(readFileSync(this.rutaHilos, 'utf8')) as Hilo[]
        const esta = (id: unknown): boolean => typeof id === 'string' && (this.ideas.has(id) || ilegibles.has(id))
        if (Array.isArray(leidos))
          for (const h of leidos)
            if (h && (ilegibles.has(h.a) || ilegibles.has(h.b)) && esta(h.a) && esta(h.b)) this.hilosApartados.push(h)
            else if (h && this.ideas.has(h.a) && this.ideas.has(h.b) && h.a !== h.b && !this.hilos.some((x) => mismoHilo(x, h.a, h.b)))
              this.hilos.push({ a: h.a, b: h.b, motivo: String(h.motivo ?? '').slice(0, MAX_MOTIVO), ...(h.rama ? { rama: true } : {}) })
      } catch (e) {
        // Apartado, la red se vuelve a tejer entera (`redTejida` mira si existe).
        apartarRoto(this.rutaHilos, e)
        hilosRotos = true
      }
    }
    this.propuestas.clear()
    const propuestas = leerJson<Record<string, Propuesta[]>>(this.rutaPropuestas, {})
    for (const [id, lista] of Object.entries(propuestas))
      if (this.ideas.has(id) && Array.isArray(lista)) {
        const buenas = lista.filter((p) => p && typeof p.texto === 'string' && p.texto.trim()).map((p) => ({ texto: p.texto, motivo: String(p.motivo ?? '') }))
        if (buenas.length) this.propuestas.set(id, buenas)
      }
    // Antes solo se guardaban sus notas (una lista de ids por unión borrada).
    this.descartadas = leerJson<unknown[]>(this.rutaDescartadas, []).flatMap((d): Descartada[] => {
      if (Array.isArray(d)) return [{ de: d.map(String) }]
      const x = d as Partial<Descartada> | null
      return x && Array.isArray(x.de)
        ? [{ ...(typeof x.id === 'string' ? { id: x.id } : {}), de: x.de.map(String), titulo: String(x.titulo ?? ''), texto: String(x.texto ?? ''), ...(Array.isArray(x.uniones) ? { uniones: x.uniones.map(String) } : {}), ...(x.todo === true ? { todo: true } : {}), ...(x.sinOtro === true ? { sinOtro: true } : {}) }]
        : []
    })
    const fu = leerJson<unknown>(this.rutaFundidas, [])
    this.fundidas = Array.isArray(fu) ? fu.filter((x): x is string => typeof x === 'string') : []
    const en = leerJson<Partial<Enlaces>>(this.rutaEnlaces, {})
    this.enlaces = {
      firma: typeof en.firma === 'string' ? en.firma : '',
      enlaces: Array.isArray(en.enlaces)
        ? en.enlaces.filter((e) => e && typeof e.a === 'string' && typeof e.b === 'string').map((e) => ({ a: e.a, b: e.b, motivo: String(e.motivo ?? '').slice(0, MAX_MOTIVO) }))
        : [],
      cumbres: en.cumbres && typeof en.cumbres === 'object' ? Object.fromEntries(Object.entries(en.cumbres).filter(([, v]) => typeof v === 'string')) : {},
      todos: Array.isArray(en.todos) ? en.todos.filter((t) => Array.isArray(t)).map((t) => t.map(String)) : [],
      firmaTodos: typeof en.firmaTodos === 'string' ? en.firmaTodos : ''
    }
    // Lo de `propuestas` que quedara de antes del 20/12 se ignora: ya no se repiensan solas.
    const pr = leerJson<{ hilos?: unknown }>(this.rutaPorRevisar, {})
    const ids = (x: unknown): string[] => (Array.isArray(x) ? x.map(String).filter((id) => this.ideas.has(id)) : [])
    this.porRevisar = { hilos: new Set(ids(pr.hilos)) }
    this.papelera = leerJson<EnPapelera[]>(this.rutaPapelera, []).filter(
      (e) => e && typeof e.id === 'string' && !this.ideas.has(e.id) && existsSync(join(this.carpetaPapelera, `${e.id}.md`))
    )
    this.titulos.clear()
    const titulosLeidos = leerJson<Record<string, { titulo?: unknown; de?: unknown }>>(this.rutaTitulos, {})
    this.resumenes.clear()
    for (const [id, r] of Object.entries(leerJson<Record<string, { resumen?: unknown; de?: unknown }>>(this.rutaResumenes, {})))
      if (typeof r?.resumen === 'string' && r.resumen && typeof r.de === 'string') this.resumenes.set(id, { resumen: r.resumen, de: r.de })
    for (const [id, t] of Object.entries(titulosLeidos))
      if (this.ideas.has(id) && typeof t?.titulo === 'string' && t.titulo && typeof t.de === 'string') this.titulos.set(id, { titulo: t.titulo, de: t.de })
    // Lo que ya estaba en la papelera sin su título (antes del 19/12): se le pone si sigue en titulos.json.
    for (const e of this.papelera) {
      const t = titulosLeidos[e.id]
      if (!e.titulo && !e.union && typeof t?.titulo === 'string' && t.titulo && t.de === e.texto) e.titulo = t.titulo
    }
    this.hechasAplicadas = new Set(leerJson<unknown[]>(this.rutaHechasAplicadas, []).filter((x): x is string => typeof x === 'string'))
    this.porquesVistos = new Set(leerJson<unknown[]>(this.rutaPorquesVistos, []).filter((x): x is string => typeof x === 'string'))
    this.ramasVistas = Object.fromEntries(Object.entries(leerJson<Record<string, unknown>>(this.rutaRamasVistas, {})).filter((e): e is [string, string] => typeof e[1] === 'string'))
    this.corregidas.clear()
    // Con reglas nuevas en el corrector, todas se repasan otra vez (una vez).
    const corregidas = leerJson<Record<string, unknown>>(this.rutaCorregidas, {})
    if (corregidas[VERSION_CORRECTOR] === true)
      for (const [id, texto] of Object.entries(corregidas)) if (this.ideas.has(id) && typeof texto === 'string') this.corregidas.set(id, texto)
    this.sintesis.clear()
    if (existsSync(this.carpetaUniones))
      for (const nombre of readdirSync(this.carpetaUniones)) {
        if (!nombre.endsWith('.md')) continue
        try {
          const s = sintesisDeArchivo(nombre.slice(0, -3), readFileSync(join(this.carpetaUniones, nombre), 'utf8'))
          if (s) this.sintesis.set(s.id, s)
        } catch (e) {
          console.error('[almacén] no se ha podido leer', nombre, e)
        }
      }
    // Los supernexos de antes del 19/12 («Ciclo de vida del nexo») absorbían todas sus piezas: las que aún no
    // están desarrolladas pasan a colgar de ellos como hijos en espera.
    // Sin los hilos (el archivo estaba roto), los nodos de cada nexo siguen unidos (19/12): si no, la red daba
    // sus nexos por deshechos y los mandaba a la papelera.
    if (hilosRotos)
      for (const s of this.sintesis.values()) {
        if (s.uniones || s.rama) continue
        const suyas = s.de.filter((id) => this.ideas.has(id))
        for (let k = 1; k < suyas.length; k++)
          if (!this.hilos.some((x) => mismoHilo(x, suyas[k - 1], suyas[k]))) this.hilos.push({ a: suyas[k - 1], b: suyas[k], motivo: t('Del nexo «{titulo}»', { titulo: s.titulo }).slice(0, MAX_MOTIVO) })
      }
    // Antes, retocado a mano antes de poder fijar el «Orden» (17/12): el suyo de ahora se conserva. Con todos ya
    // leídos (19/12): escrito a media lectura, su supernexo daba por borradas las piezas que faltaban por leer.
    for (const s of [...this.sintesis.values()]) if (s.editada && s.proyecto && !s.orden && puntosDelOrden(s.texto).length > 0) this.escribirSintesis({ ...s, orden: puntosDelOrden(s.texto) })
    this.alDiaPiezas()
    // (Hasta el 19/12 aquí se sacaban en cada arranque las pendientes de los concluidos: una nota desmarcada a
    // mano salía de su nexo sola al reiniciar. Ya se hace solo al concluir.)
  }

  /**
   * Al concluir un desarrollo (17/12, él: «quedan dos notas que no están en los hitos y el desarrollo ha
   * concluido; queda raro»): se quedan las notas hechas, y las pendientes salen para que la red las
   * junte con otras. Si no hay ninguna marcada como hecha, no se sabe cuáles fueron: se quedan todas.
   */
  private notasQueSeQuedan(s: Sintesis): string[] {
    const hechas = s.de.filter((id) => this.ideas.get(id)?.hecha)
    return hechas.length > 0 ? hechas : s.de
  }

  /** Todo lo que se ve. El texto de las notas que dicen cuándo, con el día dicho desde hoy («mañana» → «hoy»). */
  galaxia(ahora = new Date()): Galaxia {
    const g: Galaxia = structuredClone({
      ideas: [...this.ideas.values()].map((i) => {
        const cuando = cuandoEs(i)
        return cuando ? { ...i, texto: textoAlDia(i.texto, new Date(cuando), ahora) } : i
      }),
      temas: this.temas,
      hilos: this.hilos,
      sintesis: [...this.sintesis.values()],
      enlaces: this.enlacesVivos(),
      todos: this.todosVivos(),
      fundidas: [...this.fundidas],
      // Un nodo hecho no propone ideas (19/12, él): las que tuviera no se ven.
      propuestas: Object.fromEntries([...this.propuestas].filter(([id]) => !this.ideas.get(id)?.hecha)),
      titulos: Object.fromEntries([...this.titulos].filter(([id, t]) => this.ideas.get(id)?.texto === t.de).map(([id, t]) => [id, t.titulo])),
      // Solo los que siguen valiendo: si el nodo o el nexo cambió, se esperan los nuevos.
      resumenes: Object.fromEntries([...this.resumenes].filter(([id, r]) => this.textoParaResumen(id) === r.de).map(([id, r]) => [id, r.resumen]))
    })
    g.descartadas = this.sinUnion(g).length
    return g
  }

  /**
   * Los grupos de notas cuya unión se borró, que siguen formando grupo (con lo
   * que queda, sin lo que está en la papelera) y no tienen otra: a los que
   * «Pensar otra unión» les busca una distinta.
   */
  sinUnion(g: Galaxia = this.galaxia()): string[][] {
    return grupos(g)
      .filter((grupo) => grupo.length >= MIN_GRUPO && !(g.sintesis ?? []).some((s) => s.de.some((id) => grupo.includes(id))))
      .map((grupo) => objetivoDe(g, grupo))
      .filter((de) => this.pideOtro(de))
  }

  /** Un grupo con un nexo borrado al que aún se le puede pensar otro: no ha dicho que no a todos sus borrados (20/12). */
  pideOtro(ids: string[]): boolean {
    return this.descartadas.some((d) => !d.uniones && !d.sinOtro && ids.every((id) => d.de.includes(id)))
  }

  /** «No» a pensar otro nexo (20/12, él): a los grupos de ahora ya no se les ofrece; uno borrado después, sí. */
  noPensarOtros(): void {
    const grupos = this.sinUnion()
    if (!grupos.length) return
    this.descartadas = this.descartadas.map((d) => (!d.uniones && grupos.some((ids) => ids.every((id) => d.de.includes(id))) ? { ...d, sinOtro: true } : d))
    escribir(this.rutaDescartadas, JSON.stringify(this.descartadas) + '\n')
  }

  /** Lo que se resume de un nodo (su texto) o de un nexo («s:» + id, y «l:» su resumen de 140: su título y su texto). */
  private textoParaResumen(id: string): string | undefined {
    if (id.startsWith('s:') || id.startsWith('l:')) {
      const s = this.sintesis.get(id.slice(2))
      return s ? `${s.titulo}\n\n${s.texto}` : undefined
    }
    return this.ideas.get(id)?.texto.trim() || undefined
  }

  /** Los nodos con texto y los nexos sin miniresumen, o con uno de un texto que ya cambió (20/12). */
  porResumir(): Array<{ id: string; titulo: string; texto: string }> {
    const g = { titulos: new Map([...this.titulos].map(([id, t]) => [id, t.titulo])) }
    const salida: Array<{ id: string; titulo: string; texto: string }> = []
    for (const s of this.sintesis.values()) {
      const texto = this.textoParaResumen(`s:${s.id}`)!
      if (this.resumenes.get(`s:${s.id}`)?.de !== texto || this.resumenes.get(`l:${s.id}`)?.de !== texto) salida.push({ id: `s:${s.id}`, titulo: s.titulo, texto })
    }
    for (const i of this.ideas.values()) {
      const texto = this.textoParaResumen(i.id)
      if (texto && this.resumenes.get(i.id)?.de !== texto) salida.push({ id: i.id, titulo: g.titulos.get(i.id) ?? '', texto })
    }
    return salida
  }

  /** Los miniresúmenes de Claude, si el texto no cambió mientras los escribía. Devuelve cuántos ha puesto. */
  ponerResumenes(lista: Array<{ id: string; resumen: string; largo?: string; de: string }>): number {
    let n = 0
    for (const x of lista) {
      if (!x.resumen || this.textoParaResumen(x.id) !== x.de) continue
      this.resumenes.set(x.id, { resumen: x.resumen, de: x.de })
      if (x.largo && x.id.startsWith('s:')) this.resumenes.set(`l:${x.id.slice(2)}`, { resumen: x.largo, de: x.de })
      n++
    }
    if (n > 0) escribir(this.rutaResumenes, JSON.stringify(Object.fromEntries(this.resumenes), null, 2) + '\n')
    return n
  }

  /** Las notas con texto sin título corto (o con uno de un texto que ya cambió). */
  porTitular(): Idea[] {
    return [...this.ideas.values()]
      .filter((i) => i.texto.trim().length > 0 && this.titulos.get(i.id)?.de !== i.texto)
      .map((i) => structuredClone(i))
  }

  ponerTitulos(lista: { id: string; titulo: string; de?: string }[]): number {
    let n = 0
    for (const { id, titulo, de } of lista) {
      const idea = this.ideas.get(id)
      // Editada mientras Claude lo escribía (19/12): ese título es del texto de antes; se pedirá otro.
      if (!idea || !titulo || (de !== undefined && de !== idea.texto)) continue
      this.titulos.set(id, { titulo, de: idea.texto })
      n++
    }
    if (n > 0) escribir(this.rutaTitulos, JSON.stringify(Object.fromEntries(this.titulos), null, 2) + '\n')
    return n
  }

  // ── Corregir (16/12: «arreglar gramaticalmente las notas que se crean: signos de puntuación,
  // mayúsculas…, y un repaso a todo lo que está ahora metido») ─────────────────────────────────

  /** Las notas por repasar: las que no se han repasado nunca o cuyo texto cambió. Las nuevas, primero. */
  porCorregir(): Idea[] {
    return [...this.ideas.values()]
      .filter((i) => i.texto.trim() && this.corregidas.get(i.id) !== i.texto)
      .sort((a, b) => (a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : 0))
      .map((i) => structuredClone(i))
  }

  /**
   * Lo que devuelve Claude: si el texto no cambió mientras tanto y la corrección no se aleja de lo
   * escrito, se pone, sin tocar nada más (ni sus avisos, ni sus hilos, ni sus nexos). Devuelve
   * cuántas cambiaron.
   */
  corregir(lista: { id: string; de: string; texto: string }[]): number {
    let n = 0
    for (const x of lista) {
      const idea = this.ideas.get(x.id)
      if (!idea || idea.texto !== x.de) continue
      // Mayúscula al principio y punto al final, siempre (17/12), lo haya hecho Claude o no.
      const texto = rematar(limpiarTexto(x.texto))
      if (texto && texto !== idea.texto && texto.length <= MAX_TEXTO && soloCorrige(idea.texto, texto)) {
        this.escribirIdea({ ...idea, texto })
        this.corregidas.set(x.id, texto)
        n++
      } else this.corregidas.set(x.id, idea.texto)
    }
    this.guardarCorregidas()
    return n
  }

  private guardarCorregidas(): void {
    escribir(this.rutaCorregidas, JSON.stringify({ [VERSION_CORRECTOR]: true, ...Object.fromEntries([...this.corregidas].filter(([id]) => this.ideas.has(id))) }, null, 2) + '\n')
  }

  /** Las síntesis cuyo título no cabe entero. */
  sintesisPorTitular(): Sintesis[] {
    return [...this.sintesis.values()].filter((s) => s.titulo.length > MAX_TITULO_CORTO).map((s) => structuredClone(s))
  }

  /** El título de una síntesis, acortado por Claude: no cuenta como retoque a mano. */
  acortarTituloSintesis(id: string, titulo: string, antes?: string): void {
    const s = this.sintesis.get(id)
    // Renombrado mientras tanto (19/12): se queda el suyo.
    if (s && titulo && (antes === undefined || s.titulo === antes)) this.escribirSintesis({ ...s, titulo })
  }

  /** Una nota, si existe. */
  idea(id: string): Idea | undefined {
    const i = this.ideas.get(id)
    return i ? structuredClone(i) : undefined
  }

  // ── La red ────────────────────────────────────────────────────────────────

  /** Añade hilos (sin repetir, y solo entre notas que existen). Devuelve cuántos son nuevos. */
  ponerHilos(nuevos: Hilo[]): number {
    let n = 0
    // Sin hilos nuevos hacia los nodos de un nexo concluido (17/12), salvo las ramas (una idea aceptada sale de él).
    const congeladas = this.notasCongeladas()
    for (const h of nuevos) {
      if (h.a === h.b || !this.ideas.has(h.a) || !this.ideas.has(h.b)) continue
      if (!h.rama && (congeladas.has(h.a) || congeladas.has(h.b))) continue
      const motivo = h.motivo.replace(/\s+/g, ' ').trim().slice(0, MAX_MOTIVO)
      const ya = this.hilos.find((x) => mismoHilo(x, h.a, h.b))
      if (ya) {
        // Si ya estaban unidas, se queda el porqué de antes (una rama sigue siendo rama).
        continue
      }
      this.hilos.push({ a: h.a, b: h.b, motivo, ...(h.rama ? { rama: true } : {}) })
      n++
    }
    if (n > 0) this.guardarHilos()
    return n
  }

  /** Si ya se ha tejido la red alguna vez (si no, al arrancar se tejen todas las notas). */
  get redTejida(): boolean {
    return existsSync(this.rutaHilos)
  }

  marcarRedTejida(): void {
    if (!this.redTejida) this.guardarHilos()
  }

  /** Nació de «Expandir»: es una idea de Claude aceptada. */
  esRama(id: string): boolean {
    return this.hilos.some((h) => h.rama && h.b === id)
  }

  /** Lo que Claude propone para una nota: sustituye lo de antes (sin propuestas, se quita). */
  ponerPropuestas(id: string, lista: Propuesta[]): void {
    // Hecho, no propone (19/12).
    if (!this.ideas.has(id) || (lista.length > 0 && this.ideas.get(id)!.hecha)) return
    if (lista.length > 0) this.propuestas.set(id, lista.map((p) => ({ texto: p.texto, motivo: p.motivo })))
    else this.propuestas.delete(id)
    this.guardarPropuestas()
  }

  /** Quita una propuesta (por su texto) o, sin texto, todas las de la nota. */
  quitarPropuesta(id: string, texto: string | null): void {
    const lista = this.propuestas.get(id)
    if (!lista) return
    const quedan = texto === null ? [] : lista.filter((p) => p.texto !== texto)
    if (quedan.length > 0) this.propuestas.set(id, quedan)
    else this.propuestas.delete(id)
    this.guardarPropuestas()
  }

  /**
   * Una idea propuesta al expandir una nota se acepta: pasa a ser una nota
   * (sin clasificar, como cualquier otra) unida a la de la que sale.
   */
  aceptarPropuesta(origen: string, texto: string, motivo: string, ahora = new Date()): Idea {
    if (!this.ideas.has(origen)) throw new Error(t('Ese nodo ya no existe.'))
    const idea = this.guardar(texto, ahora, 'claude')
    // Se lee desde las dos puntas (18/12: «siguiente paso» a secas confundía en «Unido a»).
    this.ponerHilos([{ a: origen, b: idea.id, motivo: `propuesta de Claude: ${motivo}`, rama: true }])
    this.quitarPropuesta(origen, texto)
    return idea
  }

  crearSintesis(titulo: string, texto: string, de: string[], ahora = new Date(), auto = false, app?: boolean): Sintesis {
    const suyas = [...new Set(de)].filter((id) => this.ideas.has(id))
    if (suyas.length < 2) throw new Error(t('Hacen falta al menos dos nodos.'))
    const s: Sintesis = {
      id: this.idLibre(ahora),
      ...limpiarSintesis(titulo, texto),
      fecha: ahora.toISOString(),
      de: suyas,
      // Nace con sus nodos dentro (20/12, él: los nexos absorben siempre; el aviso es el de «Nexo nuevo»).
      plegada: true,
      ...(auto ? { auto: true } : {}),
      ...(app !== undefined ? { app } : {})
    }
    this.escribirSintesis(s)
    return structuredClone(s)
  }

  /** Retocada a mano (se rehace igual si sus notas cambian). */
  cambiarSintesis(id: string, titulo: string, texto: string): Sintesis {
    const s = this.sintesis.get(id)
    if (!s) throw new Error(t('Ese nexo ya no existe.'))
    const nueva = { ...s, ...limpiarSintesis(titulo, texto), ...(s.auto ? { editada: true } : {}) }
    this.escribirSintesis(nueva)
    return structuredClone(nueva)
  }

  /**
   * Rehecha por Claude (a petición, porque su grupo ha crecido o porque sus
   * notas han cambiado), quizá con otras notas. `marca`: la de `desfasada` con
   * la que se empezó; si ha cambiado entretanto, sigue desfasada.
   */
  /**
   * Con `antes` (lo rehace la red sola, 18/12): el nexo como estaba cuando se le pidió a Claude. Si
   * mientras tanto ha cambiado (retocado, concluido, otro título u otras notas), no se pisa.
   */
  rehacerSintesis(id: string, titulo: string, texto: string, de?: string[], app?: boolean, marca?: string, antes?: Sintesis): Sintesis {
    const s = this.sintesis.get(id)
    if (!s) throw new Error(t('Ese nexo ya no existe.'))
    if (antes && (huellaNexo(s) !== huellaNexo(antes) || nexoCerrado(s, [...this.ideas.values()])))
      throw new Error(t('El nexo ha cambiado mientras Claude lo rehacía: se deja como está.'))
    const suyas = de ? [...new Set(de)].filter((x) => this.ideas.has(x)) : s.de
    // Una que ya tiene proyecto sigue siéndolo aunque Claude ahora diga que no.
    const nueva: Sintesis = { ...s, ...limpiarSintesis(titulo, texto), de: suyas, ...(app !== undefined ? { app: app || !!s.proyecto } : {}) }
    delete nueva.editada
    // Reescrito, ya lleva dentro sus respuestas.
    delete nueva.porReescribir
    if (marca === undefined || nueva.desfasada === marca) delete nueva.desfasada
    // Lo que puso él se queda (17/12): su «Orden», sus respuestas y las preguntas que quitó.
    nueva.texto = conLoSuyo(nueva.texto, s)
    // Concluido o dado por hecho (también si lo fue mientras Claude escribía): nada por decidir (19/12).
    if (nexoCerrado(s, [...this.ideas.values()])) nueva.texto = sinPorDecidir(nueva.texto)
    this.escribirSintesis(nueva)
    return structuredClone(nueva)
  }

  /**
   * Responder una pregunta de «Por decidir» (17/12, él: «responder las preguntas sin crear nodos»): sale
   * de ahí y va a «Decidido». Quien llama le pide luego a Claude que reescriba lo demás con ella.
   */
  responder(id: string, pregunta: string, respuesta: string, ahora = new Date()): Sintesis {
    const s = this.sintesis.get(id)
    if (!s) throw new Error(t('Ese nexo ya no existe.'))
    if (s.proyecto?.terminado) throw new Error(t('Su desarrollo está concluido: reanúdalo para cambiarlo.'))
    const p = pregunta.replace(/\s+/g, ' ').trim().slice(0, 300)
    const r = respuesta.replace(/\s+/g, ' ').trim().slice(0, 600)
    if (!p || !r) throw new Error(t('Falta la respuesta.'))
    const decididas = [...(s.decididas ?? []).filter((d) => !mismaPregunta(d.pregunta, p)), { pregunta: p, respuesta: r, fecha: ahora.toISOString() }]
    const nueva: Sintesis = { ...s, decididas, porReescribir: true }
    nueva.texto = conLoSuyo(s.texto, nueva)
    this.escribirSintesis(nueva)
    return structuredClone(nueva)
  }

  /** Quitar una pregunta de «Por decidir»: no vuelve aunque Claude reescriba el nexo (17/12). */
  quitarPregunta(id: string, pregunta: string): Sintesis {
    const s = this.sintesis.get(id)
    if (!s) throw new Error(t('Ese nexo ya no existe.'))
    if (s.proyecto?.terminado) throw new Error(t('Su desarrollo está concluido: reanúdalo para cambiarlo.'))
    const p = pregunta.replace(/\s+/g, ' ').trim()
    const nueva: Sintesis = { ...s, quitadas: [...(s.quitadas ?? []), p] }
    nueva.texto = conApartado(s.texto, 'Por decidir', puntosDe(s.texto, 'Por decidir').filter((x) => x.replace(/\s+/g, ' ').trim() !== p))
    this.escribirSintesis(nueva)
    return structuredClone(nueva)
  }

  /**
   * Fijar el «Orden» a mano (17/12, él: «solo editables los hitos dentro del orden, individualmente, con
   * opción de borrarlos»): sus puntos, uno a uno. Lo demás del texto lo sigue escribiendo Claude.
   */
  fijarOrden(id: string, puntos: string[]): Sintesis {
    const s = this.sintesis.get(id)
    if (!s) throw new Error(t('Ese nexo ya no existe.'))
    if (s.proyecto?.terminado) throw new Error(t('Su desarrollo está concluido: reanúdalo para cambiarlo.'))
    const orden = puntos.map((p) => p.replace(/\s+/g, ' ').trim().slice(0, 300)).filter((p) => p.length > 0)
    const nueva: Sintesis = { ...s, texto: conOrden(s.texto, orden), orden }
    this.escribirSintesis(nueva)
    return structuredClone(nueva)
  }

  private guardarPorRevisar(): void {
    escribir(this.rutaPorRevisar, JSON.stringify({ hilos: [...this.porRevisar.hilos] }) + '\n')
  }

  /** Las notas (con texto y ya clasificadas) cuyos hilos hay que revisar. */
  hilosPorRevisar(): string[] {
    return [...this.porRevisar.hilos].filter((id) => {
      const i = this.ideas.get(id)
      return !!i && !!i.texto.trim() && i.temas.length > 0 && !i.reclasificar
    })
  }

  /**
   * Recién clasificadas, por tejer (19/12): si tejer falla o la app se cierra antes, sus hilos se buscan en la
   * vuelta siguiente. Antes se quedaban sin hilos para siempre.
   */
  porTejer(ids: string[]): void {
    const antes = this.porRevisar.hilos.size
    for (const id of ids) if (this.ideas.has(id)) this.porRevisar.hilos.add(id)
    if (this.porRevisar.hilos.size !== antes) this.guardarPorRevisar()
  }

  /** Ya tejidas. */
  tejidas(ids: string[]): void {
    let n = 0
    for (const id of ids) if (this.porRevisar.hilos.delete(id)) n++
    if (n > 0) this.guardarPorRevisar()
  }

  /** Ya está: sus hilos revisados. */
  revisada(id: string): void {
    if (this.porRevisar.hilos.delete(id)) this.guardarPorRevisar()
  }

  /**
   * Los hilos de una nota que ha cambiado, revisados por Claude: se quedan los
   * de `siguen` (y las ramas, que son de dónde salió), se quitan los demás y
   * se ponen los nuevos. Devuelve cuántos se han quitado y puesto.
   */
  revisarHilos(id: string, siguen: string[], nuevos: Hilo[]): { quitados: number; puestos: number } {
    // En un nexo concluido, sus hilos se quedan como estaban (17/12).
    if (!this.ideas.has(id) || this.notasCongeladas().has(id)) return { quitados: 0, puestos: 0 }
    const antes = this.hilos.length
    // Los que tiene con un nexo concluido se quedan (17/12): ya no se podrían volver a poner.
    const congeladas = this.notasCongeladas()
    this.hilos = this.hilos.filter((h) => h.rama || (h.a !== id && h.b !== id) || siguen.includes(h.a === id ? h.b : h.a) || congeladas.has(h.a === id ? h.b : h.a))
    const quitados = antes - this.hilos.length
    if (quitados > 0) this.guardarHilos()
    const puestos = this.ponerHilos(nuevos.filter((h) => h.a === id || h.b === id))
    return { quitados, puestos }
  }

  /** Se ha quedado sin notas bastantes: a la papelera, sin contar como rechazada (puede volver a salir). */
  retirarUnion(id: string, ahora = new Date()): void {
    const s = this.sintesis.get(id)
    if (s) this.unionAPapelera(s, s.de, ahora)
  }

  /** Las uniones de las que aún no se sabe si son algo que se puede programar (las de antes de la 0.28.0). */
  porMarcarApp(): Sintesis[] {
    return [...this.sintesis.values()].filter((s) => s.app === undefined).map((s) => structuredClone(s))
  }

  /** Lo que dice Claude de cada una: si se puede desarrollar. */
  marcarApps(lista: { id: string; app: boolean }[]): number {
    let n = 0
    for (const { id, app } of lista) {
      const s = this.sintesis.get(id)
      if (!s || s.app !== undefined) continue
      this.escribirSintesis({ ...s, app })
      n++
    }
    return n
  }

  /** «Desarrollar»: la unión ya tiene su proyecto en esta carpeta. */
  ponerProyecto(id: string, carpeta: string, ahora = new Date()): Sintesis {
    const s = this.sintesis.get(id)
    if (!s) throw new Error(t('Ese nexo ya no existe.'))
    const nueva: Sintesis = { ...s, app: true, proyecto: { carpeta, desde: ahora.toISOString() } }
    this.escribirSintesis(nueva)
    return structuredClone(nueva)
  }

  /**
   * Dar su proyecto por terminado, o reabrirlo (16/12). Solo cambia la marca: la carpeta, sus nodos y su
   * conversación con Claude Code se quedan como están.
   */
  terminarProyecto(id: string, terminado: boolean, ahora = new Date()): Sintesis {
    const s = this.sintesis.get(id)
    if (!s?.proyecto) throw new Error(t('Este nexo no tiene proyecto.'))
    const proyecto = { carpeta: s.proyecto.carpeta, desde: s.proyecto.desde, ...(terminado ? { terminado: ahora.toISOString() } : {}), ...(s.proyecto.hitos ? { hitos: s.proyecto.hitos } : {}) }
    // Concluido o reanudado, sus nodos siguen dentro (20/12, él: los nexos absorben siempre).
    const nueva: Sintesis = { ...s, proyecto, plegada: true, ...(terminado ? { de: this.notasQueSeQuedan(s), texto: sinPorDecidir(s.texto) } : {}) }
    delete nueva.absorber
    this.escribirSintesis(nueva)
    return structuredClone(nueva)
  }

  /**
   * Dar por hecho un nexo que no se desarrolla (18/12, él: «nexos que no llevan a un desarrollo, ¿cómo los marco
   * como completados?»): sus nodos, hechos; se pliega y no deja nada por decidir. Al reabrirlo, sus nodos vuelven
   * a estar pendientes y se despliega.
   */
  darPorHecho(id: string, hecho: boolean): Sintesis {
    const s = this.sintesis.get(id)
    if (!s || s.uniones) throw new Error(t('Ese nexo ya no existe.'))
    if (s.proyecto) throw new Error(t('Tiene un desarrollo: se concluye desde su proyecto.'))
    // Al reabrirlo, solo se desmarcan las que marcó él (19/12): las que ya estaban hechas, se quedan.
    // Sin lista (dadas por hechas antes del 19/12), todas, como antes.
    const marcadas = hecho ? s.de.filter((nota) => this.ideas.has(nota) && !this.ideas.get(nota)!.hecha) : (s.marcadas ?? s.de).filter((nota) => s.de.includes(nota))
    for (const nota of marcadas) if (this.ideas.has(nota)) this.marcarHecha(nota, hecho)
    // Reabierto, sus nodos siguen dentro (20/12, él: los nexos absorben siempre).
    const nueva: Sintesis = hecho ? { ...s, plegada: true, texto: sinPorDecidir(s.texto), marcadas } : { ...s, plegada: true }
    if (!hecho) {
      delete nueva.marcadas
    }
    if (nueva.marcadas?.length === 0) delete nueva.marcadas
    delete nueva.absorber
    delete nueva.desfasada
    this.escribirSintesis(nueva)
    return structuredClone(nueva)
  }

  /** Fijar un nexo o soltarlo, y bloquearlo o desbloquearlo (20/12, él: como a un nodo). */
  marcarNexo(id: string, que: 'fijada' | 'bloqueada', si: boolean): Sintesis {
    const s = this.sintesis.get(id)
    if (!s) throw new Error(t('Ese nexo ya no existe.'))
    const nueva: Sintesis = { ...s }
    if (si) nueva[que] = true
    else delete nueva[que]
    this.escribirSintesis(nueva)
    return structuredClone(nueva)
  }

  /**
   * Los nexos absorben siempre (20/12, él: «deshacerme de la opción de desplegar los nodos de un nexo»): los que
   * quedan con sus nodos fuera (los de antes, o los que algo dejó así) los absorben, y los supernexos, sus nexos
   * concluidos. Devuelve cuáles, para su aviso.
   */
  absorberSolos(): Array<{ titulo: string; cuantos: number; nexos: boolean }> {
    const hechos: Array<{ titulo: string; cuantos: number; nexos: boolean }> = []
    for (const s of [...this.sintesis.values()]) {
      if (s.plegada) continue
      if ((s.uniones ? s.uniones.length : s.de.length) === 0) continue
      const nueva: Sintesis = { ...s, plegada: true }
      delete nueva.absorber
      this.escribirSintesis(nueva)
      // Solo entran sus nodos completos (20/12): el aviso cuenta esos, y sin ninguno no hay nada que avisar.
      const cuantos = s.uniones ? s.uniones.length : s.de.filter((id) => this.ideas.get(id)?.hecha).length
      if (cuantos > 0) hechos.push({ titulo: s.titulo, cuantos, nexos: !!s.uniones })
    }
    return hechos
  }

  /** Plegar sus nodos en el hexágono o desplegarlos en el lienzo (16/12): solo cambia la vista. */
  plegarNexo(id: string, plegada: boolean): Sintesis {
    const s = this.sintesis.get(id)
    if (!s) throw new Error(t('Ese nexo ya no existe.'))
    // Un supernexo con todas sus piezas en espera no tiene nada que absorber (19/12).
    const nueva: Sintesis = { ...s, plegada: plegada && !(s.uniones && s.uniones.length === 0) }
    if (!nueva.plegada) delete nueva.plegada
    // Absorbido, ya no hay nada que sugerir.
    else delete nueva.absorber
    this.escribirSintesis(nueva)
    return structuredClone(nueva)
  }

  // ── ¿Absorber sus nodos? (16/12: «que sea decisión de Claude cuándo preguntar») ─────────────

  /** La huella de su grupo: cambia si entran o salen nodos. */
  huellaNexo(s: Sintesis): string {
    return createHash('sha1').update([...s.de].sort().join(',')).digest('hex').slice(0, 12)
  }

  /** Las subcategorías que podrían tener (o ampliar) su nexo y que Claude no ha mirado tal como están (17/12). */
  ramasPorMirar(): RamaParaNexo[] {
    return ramasParaNexo(this.galaxia()).filter((r) => this.ramasVistas[r.rama] !== this.huellaTexto(r.huella))
  }

  /** Ya miradas: no se vuelven a mirar hasta que cambien. */
  marcarRamasVistas(ramas: string[]): void {
    for (const r of ramasParaNexo(this.galaxia())) if (ramas.includes(r.rama)) this.ramasVistas[r.rama] = this.huellaTexto(r.huella)
    escribir(this.rutaRamasVistas, JSON.stringify(this.ramasVistas, null, 2) + '\n')
  }

  private huellaTexto(texto: string): string {
    return createHash('sha1').update(texto).digest('hex').slice(0, 12)
  }

  /**
   * Un nodo, en un solo nexo (17/12): saca estos nodos de los nexos en los que están (salvo `salvo`).
   * Los que se quedan con menos de dos y sin desarrollo van a la papelera; los demás, a rehacerse.
   */
  sacarDeNexos(ids: string[], salvo?: string, ahora = new Date()): void {
    for (const s of [...this.sintesis.values()]) {
      if (s.uniones || s.id === salvo || s.proyecto || !s.de.some((id) => ids.includes(id))) continue
      const de = s.de.filter((id) => !ids.includes(id))
      if (de.length < 2) this.retirarUnion(s.id, ahora)
      else this.escribirSintesis({ ...s, de, desfasada: ahora.toISOString() })
    }
  }

  /** Marca un nexo como nacido de una subcategoría. */
  marcarRama(id: string, rama: string): void {
    const s = this.sintesis.get(id)
    if (s) this.escribirSintesis({ ...s, rama })
  }

  /** Los nexos desplegados cuyo grupo Claude aún no ha mirado (o ha cambiado desde entonces). */
  porMirarAbsorber(): Sintesis[] {
    // Los que ha absorbido su nexo mayor ya van dentro, con sus nodos (19/12).
    const enMayor = new Set([...this.sintesis.values()].filter((s) => s.uniones && s.plegada).flatMap((s) => s.uniones!))
    return [...this.sintesis.values()].filter((s) => !s.uniones && !s.plegada && !enMayor.has(s.id) && s.de.length >= 2 && s.absorberVisto !== this.huellaNexo(s)).map((s) => structuredClone(s))
  }

  /** Lo que dice Claude de cada uno: si toca sugerir absorberlo, y por qué. Devuelve cuántos sugiere. */
  marcarAbsorber(lista: { id: string; absorber: boolean; motivo: string }[]): number {
    let n = 0
    for (const x of lista) {
      const s = this.sintesis.get(x.id)
      if (!s || s.uniones || s.plegada) continue
      const nueva: Sintesis = { ...s, absorberVisto: this.huellaNexo(s) }
      if (x.absorber && x.motivo.trim()) {
        nueva.absorber = x.motivo.trim()
        n++
      } else delete nueva.absorber
      this.escribirSintesis(nueva)
    }
    return n
  }

  /** «Ahora no»: el aviso se va y no vuelve hasta que su grupo cambie. */
  noAbsorber(id: string): void {
    const s = this.sintesis.get(id)
    if (!s?.absorber) return
    const nueva: Sintesis = { ...s, absorberVisto: this.huellaNexo(s) }
    delete nueva.absorber
    this.escribirSintesis(nueva)
  }

  /**
   * Los hitos de cada desarrollo, al día con su `brain-ii/hitos.md` (17/12): los marca Claude Code y
   * aquí solo se leen. Un archivo que no ha cambiado no se vuelve a leer. Devuelve si ha cambiado algo.
   */
  sincronizarHitos(ahora = new Date()): boolean {
    let cambia = false
    for (const s of [...this.sintesis.values()]) {
      if (!s.proyecto) continue
      if (this.sincronizarHechas(s.id, join(s.proyecto.carpeta, CARPETA_BRAIN, ARCHIVO_HECHAS))) cambia = true
      // Concluido, sus hitos se quedan como están (18/12): dos desarrollos pueden compartir carpeta.
      if (s.proyecto.terminado) continue
      const ruta = join(s.proyecto.carpeta, CARPETA_BRAIN, ARCHIVO_HITOS)
      let md: string
      try {
        // Con el tamaño también: dos escrituras en el mismo milisegundo tienen la misma hora.
        const st = statSync(ruta)
        const marca = `${ruta}|${st.mtimeMs}|${st.size}`
        if (this.hitosLeidos.get(s.id) === marca) continue
        md = readFileSync(ruta, 'utf8')
        this.hitosLeidos.set(s.id, marca)
      } catch {
        continue
      }
      const hitos = hitosAlDia(leerHitos(md), s.proyecto.hitos, ahora)
      if (JSON.stringify(hitos) === JSON.stringify(s.proyecto.hitos ?? [])) continue
      const proyecto: NonNullable<Sintesis['proyecto']> = { ...s.proyecto, hitos }
      if (hitos.length === 0) delete proyecto.hitos
      this.escribirSintesis({ ...s, proyecto })
      cambia = true
    }
    return cambia
  }

  /**
   * Las notas que Claude Code apuntó como programadas en el `hechas.md` de un proyecto (17/12): se marcan
   * como hechas una sola vez; si luego se desmarcan a mano, se quedan así. Devuelve si ha marcado alguna.
   * Solo las de su nexo (19/12: dos notas que nunca estuvieron en ninguno se quedaron hechas y sueltas
   * porque un proyecto las apuntó, y el ejemplo de la plantilla llevaba un id de verdad).
   */
  private sincronizarHechas(nexo: string, ruta: string): boolean {
    let md: string
    try {
      const st = statSync(ruta)
      const marca = `${ruta}|${st.mtimeMs}|${st.size}`
      if (this.hitosLeidos.get(`hechas:${nexo}`) === marca) return false
      md = readFileSync(ruta, 'utf8')
      this.hitosLeidos.set(`hechas:${nexo}`, marca)
    } catch {
      return false
    }
    let n = 0
    const suyas = new Set(this.sintesis.get(nexo)?.de ?? [])
    for (const id of leerHechas(md)) {
      if (this.hechasAplicadas.has(id) || !this.ideas.has(id) || !suyas.has(id)) continue
      this.hechasAplicadas.add(id)
      if (!this.ideas.get(id)!.hecha) {
        this.marcarHecha(id, true)
        n++
      }
    }
    escribir(this.rutaHechasAplicadas, JSON.stringify([...this.hechasAplicadas], null, 2) + '\n')
    return n > 0
  }

  /**
   * Los nodos pendientes de una categoría, para compararlos con su código (19/12, el repaso general): con
   * texto y sin los que ya se marcaron solos una vez. Si él desmarcó uno, se queda así y no se pregunta más.
   */
  pendientesDe(tema: string): Array<{ id: string; texto: string }> {
    return [...this.ideas.values()]
      .filter((i) => !i.hecha && i.texto.trim() && i.temas.includes(tema) && !this.hechasAplicadas.has(i.id))
      .sort((a, b) => (a.id < b.id ? -1 : 1))
      .map((i) => ({ id: i.id, texto: i.texto }))
  }

  /**
   * Los nodos que Claude ha visto programados en el código (19/12): se marcan como hechos una sola vez, como
   * los de un `hechas.md`. Devuelve los que ha marcado.
   */
  marcarProgramados(ids: string[]): string[] {
    const marcados: string[] = []
    for (const id of new Set(ids)) {
      const idea = this.ideas.get(id)
      if (!idea || idea.hecha || this.hechasAplicadas.has(id)) continue
      this.hechasAplicadas.add(id)
      this.marcarHecha(id, true)
      marcados.push(id)
    }
    if (marcados.length > 0) escribir(this.rutaHechasAplicadas, JSON.stringify([...this.hechasAplicadas], null, 2) + '\n')
    return marcados
  }

  /** Su carpeta ya no está: vuelve a poder desarrollarse. */
  quitarProyecto(id: string): void {
    const s = this.sintesis.get(id)
    if (!s?.proyecto) return
    const nueva = { ...s }
    delete nueva.proyecto
    this.escribirSintesis(nueva)
  }

  /** Si un grupo de notas ya tuvo una síntesis automática que se borró (y no ha crecido desde entonces). */
  grupoDescartado(ids: string[]): boolean {
    return this.descartadas.some((d) => !d.uniones && ids.every((id) => d.de.includes(id)))
  }

  // ── Uniones de uniones (15/12) ──────────────────────────────────────────

  /** Los todos con los nexos que siguen ahí (19/12): los que se quedan con menos de tres, fuera. */
  private todosVivos(): string[][] {
    const base = (id: string): boolean => !!this.sintesis.get(id) && !this.sintesis.get(id)!.uniones
    return this.enlaces.todos.map((t) => t.filter(base)).filter((t) => t.length >= 3)
  }

  /** La firma con la que se pensaron los todos: si es la de ahora, no hace falta volver a preguntar. */
  firmaTodos(): string {
    return this.enlaces.firmaTodos
  }

  ponerTodos(lista: string[][], firma: string): void {
    this.enlaces = { ...this.enlaces, firmaTodos: firma, todos: lista.map((t) => [...t]) }
    this.guardarEnlaces()
  }

  /** Las líneas entre uniones que siguen ahí (las dos, uniones de abajo; también las concluidas, 19/12). */
  private enlacesVivos(): EnlaceUnion[] {
    const base = (id: string): boolean => !!this.sintesis.get(id) && !this.sintesis.get(id)!.uniones
    return this.enlaces.enlaces.filter((e) => base(e.a) && base(e.b))
  }

  private guardarEnlaces(): void {
    escribir(this.rutaEnlaces, JSON.stringify(this.enlaces, null, 2) + '\n')
  }

  /** Lo que dicen ahora estas uniones (título y plan): si cambia, hay que volver a pensar sus enlaces o su unión de arriba. */
  firmaUniones(ids: string[]): string {
    const h = createHash('sha1')
    for (const id of [...ids].sort()) {
      const s = this.sintesis.get(id)
      h.update(`${id}\u0000${s?.titulo ?? ''}\u0000${s?.texto ?? ''}\u0001`)
    }
    return h.digest('hex').slice(0, 16)
  }

  /**
   * La de las piezas de un supernexo: lo que dicen y cómo va cada una (19/12). Su «Cómo va» lo cuenta, así que
   * al madurar una pieza se rehace; antes seguía diciendo «en idea».
   */
  firmaPiezas(ids: string[]): string {
    const ideas = [...this.ideas.values()]
    const como = (id: string): string => {
      const s = this.sintesis.get(id)
      return !s ? '-' : s.proyecto?.terminado ? 'c' : nexoCerrado(s, ideas) ? 'h' : s.proyecto ? 'd' : 'i'
    }
    return `${this.firmaUniones(ids)}:${[...ids].sort().map(como).join('')}`
  }

  /**
   * Las uniones de notas que pueden tener líneas doradas: todas, también las concluidas (19/12, él:
   * «quiero ver los enlaces, concluidos o no»; desde el 17/12 se dejaban fuera).
   */
  unionesBase(): Sintesis[] {
    return [...this.sintesis.values()].filter((s) => !s.uniones).map((s) => structuredClone(s))
  }

  /**
   * Las notas de los nexos que ya no son destino: cerrados (concluidos, o con todo hecho, 18/12) o absorbidos
   * por un supernexo (19/12). No reciben hilos nuevos (17/12).
   */
  notasCongeladas(): Set<string> {
    return notasCongeladas({ sintesis: [...this.sintesis.values()], ideas: [...this.ideas.values()] })
  }

  /** La firma con la que se pensaron los enlaces: si es la de ahora, no hace falta volver a preguntar. */
  firmaEnlaces(): string {
    return this.enlaces.firma
  }

  ponerEnlaces(lista: EnlaceUnion[], firma: string): void {
    this.enlaces = { ...this.enlaces, firma, enlaces: lista.map((e) => ({ a: e.a, b: e.b, motivo: e.motivo.slice(0, MAX_MOTIVO) })) }
    this.guardarEnlaces()
  }

  /** La firma de las uniones de las que salió una unión de uniones al hacerla. */
  firmaCumbre(id: string): string | undefined {
    return this.enlaces.cumbres[id]
  }

  /** Las notas de unas uniones, juntas y sin repetir. */
  private notasDeUniones(uniones: string[]): string[] {
    return [...new Set(uniones.flatMap((u) => this.sintesis.get(u)?.de ?? []))].filter((id) => this.ideas.has(id))
  }

  /**
   * Las piezas de un supernexo, repartidas (19/12, «Ciclo de vida del nexo»): las desarrolladas (cerradas) se
   * absorben y las demás cuelgan como hijos en espera. Sus notas son solo las de las absorbidas.
   */
  private repartir(piezas: string[]): { uniones: string[]; espera: string[]; de: string[] } {
    const { uniones, espera } = repartirPiezas(piezas, { sintesis: [...this.sintesis.values()], ideas: [...this.ideas.values()] })
    return { uniones, espera, de: this.notasDeUniones(uniones) }
  }

  /** Un supernexo con sus piezas repartidas: sin hijos en espera, no lleva la línea. */
  private conPiezas(s: Sintesis, piezas: string[]): Sintesis {
    const { uniones, espera, de } = this.repartir(piezas)
    const nueva: Sintesis = { ...s, uniones, de }
    if (espera.length) nueva.espera = espera
    else delete nueva.espera
    // Sin ninguna pieza absorbida no hay nada que plegar; con alguna, dentro (20/12, él: absorbe lo concluido, siempre).
    if (uniones.length === 0) delete nueva.plegada
    else nueva.plegada = true
    return nueva
  }

  /**
   * Una pieza, en un solo supernexo (19/12): las que pasan a este salen de los demás, y el que se quede con
   * menos de dos va a la papelera. Pasaba si rehacer el de antes fallaba y crear el nuevo salía bien.
   */
  private soltarDeOtros(piezas: string[], menos?: string, ahora = new Date()): void {
    for (const o of [...this.sintesis.values()]) {
      if (!o.uniones || o.id === menos || !piezasDe(o).some((u) => piezas.includes(u))) continue
      const quedan = piezasDe(o).filter((u) => !piezas.includes(u) && this.sintesis.has(u))
      if (quedan.length < 2) this.unionAPapelera(o, o.de, ahora)
      else this.escribirSintesis(this.conPiezas(o, quedan))
    }
  }

  crearCumbre(titulo: string, texto: string, uniones: string[], app: boolean, ahora = new Date()): Sintesis {
    const suyas = uniones.filter((u) => this.sintesis.has(u) && !this.sintesis.get(u)!.uniones)
    if (suyas.length < 2) throw new Error(t('Hacen falta al menos dos nexos.'))
    const limpio = limpiarSintesis(titulo, texto)
    this.soltarDeOtros(suyas)
    const base: Sintesis = { id: this.idLibre(ahora), ...limpio, texto: sinPorDecidir(limpio.texto), fecha: ahora.toISOString(), de: [], auto: true, app }
    const s = this.conPiezas(base, suyas)
    // Un todo (19/12): sin «Por decidir», y con sus piezas acabadas ya dentro (`conPiezas`).
    this.escribirSintesis(s)
    this.enlaces.cumbres[s.id] = this.firmaPiezas(suyas)
    this.guardarEnlaces()
    return structuredClone(s)
  }

  rehacerCumbre(id: string, titulo: string, texto: string, uniones: string[], app: boolean): Sintesis {
    const s = this.sintesis.get(id)
    if (!s?.uniones) throw new Error(t('Ese nexo ya no existe.'))
    const suyas = uniones.filter((u) => this.sintesis.has(u) && !this.sintesis.get(u)!.uniones)
    // Como al crearlo (19/12): con una sola pieza dejaba de leerse como supernexo al reiniciar.
    if (suyas.length < 2) throw new Error(t('Hacen falta al menos dos nexos.'))
    this.soltarDeOtros(suyas, id)
    const limpio = limpiarSintesis(titulo, texto)
    // Ampliado o rehecho, cada pieza se vuelve a mirar: absorbida si está desarrollada, en espera si no.
    const nueva: Sintesis = this.conPiezas({ ...s, ...limpio, texto: sinPorDecidir(limpio.texto), app: app || !!s.proyecto }, suyas)
    delete nueva.editada
    delete nueva.porReescribir
    delete nueva.desfasada
    nueva.texto = conLoSuyo(nueva.texto, s)
    this.escribirSintesis(nueva)
    this.enlaces.cumbres[id] = this.firmaPiezas(suyas)
    this.guardarEnlaces()
    return structuredClone(nueva)
  }

  /** Si esas uniones ya tuvieron un nexo mayor (de un todo, 19/12) que se borró. Las de antes no cuentan. */
  cumbreDescartada(uniones: string[]): boolean {
    return this.descartadas.some((d) => !!d.uniones && !!d.todo && uniones.every((u) => d.uniones!.includes(u)))
  }

  /** Las uniones borradas que tocaban estas notas (las que tienen texto): para que Claude no las repita. */
  rechazadasPara(ids: string[]): { titulo: string; texto: string }[] {
    return this.descartadas.filter((d) => d.titulo && !d.uniones && d.de.some((id) => ids.includes(id))).map((d) => ({ titulo: d.titulo!, texto: d.texto ?? '' }))
  }

  /** Las uniones de arriba borradas que juntaban alguna de estas uniones. */
  rechazadasCumbre(uniones: string[]): { titulo: string; texto: string }[] {
    return this.descartadas.filter((d) => d.titulo && d.todo && d.uniones?.some((u) => uniones.includes(u))).map((d) => ({ titulo: d.titulo!, texto: d.texto ?? '' }))
  }

  /** Las notas de una síntesis que aún existen. */
  notasDe(id: string): Idea[] {
    const s = this.sintesis.get(id)
    if (!s) throw new Error(t('Ese nexo ya no existe.'))
    return s.de.map((x) => this.ideas.get(x)).filter((i): i is Idea => !!i).map((i) => structuredClone(i))
  }

  /**
   * Una unión borrada va a la papelera y queda como rechazada: Claude no vuelve
   * a unir esas notas solo (mientras el grupo no crezca), y cuando se le pide
   * otra, sabe qué no convenció. Si se recupera, deja de estar rechazada.
   */
  borrarSintesis(id: string, ahora = new Date()): void {
    const s = this.sintesis.get(id)
    if (!s) return
    // Bloqueado (20/12, él), como un nodo: antes hay que desbloquearlo.
    if (s.bloqueada) throw new Error(nexoBloqueado())
    this.unionAPapelera(s, s.de, ahora)
    // La de arriba se recuerda por sus uniones, no por sus notas: si no, frenaría las uniones de abajo.
    this.descartadas.push(s.uniones ? { id: s.id, de: [], titulo: s.titulo, texto: s.texto, uniones: piezasDe(s), todo: true } : { id: s.id, de: s.de, titulo: s.titulo, texto: s.texto })
    this.guardarDescartadas()
  }

  private guardarDescartadas(): void {
    escribir(this.rutaDescartadas, JSON.stringify(this.descartadas) + '\n')
  }

  /** Mueve una unión a la papelera, con las notas de las que salía (las de antes de borrar su categoría, si fue eso). */
  private unionAPapelera(s: Sintesis, de: string[], ahora: Date, categoria?: string): void {
    mkdirSync(this.carpetaPapelera, { recursive: true })
    escribir(join(this.carpetaPapelera, `${s.id}.md`), sintesisAArchivo({ ...s, de }))
    rmSync(join(this.carpetaUniones, `${s.id}.md`), { force: true })
    this.sintesis.delete(s.id)
    this.alCambiarNota()
    this.papelera = this.papelera.filter((e) => e.id !== s.id)
    this.papelera.push({ id: s.id, texto: s.titulo, borrada: ahora.toISOString(), ...(categoria ? { categoria } : {}), temas: [], hilos: [], union: { de } })
    this.guardarPapelera()
    // Su supernexo, si se queda sin piezas, va con la misma etiqueta (19/12): «Recuperar todo» lo trae también.
    if (!s.uniones) this.alDiaCumbres(s.id, ahora, categoria)
  }

  private guardarPropuestas(): void {
    escribir(this.rutaPropuestas, JSON.stringify(Object.fromEntries(this.propuestas), null, 2) + '\n')
  }

  /** Un id que no tenga nadie (19/12): dos notas del mismo segundo, de Telegram, podían repetirlo y pisarse. */
  private idLibre(ahora: Date): string {
    for (;;) {
      const id = nuevoId(ahora)
      if (!this.ideas.has(id) && !this.sintesis.has(id) && !this.papelera.some((e) => e.id === id) && !existsSync(join(this.carpetaPapelera, `${id}.md`))) return id
    }
  }

  private escribirSintesis(s: Sintesis): void {
    mkdirSync(this.carpetaUniones, { recursive: true })
    escribir(join(this.carpetaUniones, `${s.id}.md`), sintesisAArchivo(s))
    this.sintesis.set(s.id, s)
    // Un nexo junta en un evento los avisos de sus nodos a la misma hora: el calendario lo tiene que saber.
    this.alCambiarNota()
    if (!s.uniones) {
      this.alDiaCumbres(s.id)
      // Concluido, se fusiona en su supernexo; reanudado o reabierto, vuelve a espera (19/12).
      this.alDiaPiezas()
    }
  }

  /**
   * Las piezas de cada supernexo, en su sitio según estén desarrolladas o no (19/12, «Ciclo de vida del nexo»).
   * Se mira cada vez que cambia un nexo o un nodo, venga de donde venga el cambio:
   * - Un hijo en espera que ya está desarrollado (cerrado) se fusiona solo en su supernexo, y se avisa. Si con
   *   él ya no le queda ninguno en espera, el supernexo se pliega con todas dentro, como el que nace acabado.
   * - Una pieza absorbida que ya no lo está (él: «que vuelva a quedarse en espera y pueda madurar otra vez»):
   *   al reanudar un desarrollo, al reabrir un nexo dado por hecho o al desmarcar uno de sus nodos, vuelve a
   *   colgar de él en espera. También, al arrancar, las de los supernexos de antes, que absorbían todas.
   */
  private alDiaPiezas(): void {
    const ideas = [...this.ideas.values()]
    const cerrado = (id: string): boolean | undefined => {
      const x = this.sintesis.get(id)
      return x && !x.uniones ? nexoCerrado(x, ideas) : undefined
    }
    let fusionadas = false
    for (const s of [...this.sintesis.values()]) {
      if (!s.uniones) continue
      const abiertas = s.uniones.filter((u) => cerrado(u) === false)
      const maduras = (s.espera ?? []).filter((u) => cerrado(u) === true)
      if (abiertas.length === 0 && maduras.length === 0) continue
      const uniones = [...s.uniones.filter((u) => !abiertas.includes(u)), ...maduras]
      const espera = [...(s.espera ?? []).filter((u) => !maduras.includes(u)), ...abiertas]
      const nueva: Sintesis = { ...s, uniones, de: this.notasDeUniones(uniones) }
      if (espera.length) nueva.espera = espera
      else delete nueva.espera
      // Sin ninguna pieza absorbida no hay nada que plegar; con la última que madura, todas dentro.
      if (uniones.length === 0) delete nueva.plegada
      else nueva.plegada = true
      this.escribirSintesis(nueva)
      for (const u of maduras) this.fusiones.push({ nexo: this.sintesis.get(u)!.titulo, supernexo: s.titulo })
      fusionadas ||= maduras.length > 0
    }
    if (fusionadas) this.alFusionar()
  }

  /**
   * Un nodo hecho y suelto, unido por hilos a un nexo ya cerrado, entra en él (19/12, él: «se han quedado ahí
   * solos en la categoría, cuando el nexo al que pertenecen ya se ha completado y está dentro del supernexo… lo
   * veo raro»). En el que más hilos tenga con sus nodos; el nexo no se rehace, y sigue cerrado. Quitar el hilo
   * lo evita. Devuelve los que han entrado, cada uno con su nexo.
   */
  recogerHechas(): { nota: string; nexo: string }[] {
    const dentro: { nota: string; nexo: string }[] = []
    // Por pasadas: uno que entra puede traer detrás a otro hecho unido solo a él.
    for (;;) {
      const ideas = [...this.ideas.values()]
      const suNexo = new Map<string, string>()
      for (const s of this.sintesis.values()) if (!s.uniones) for (const id of s.de) suNexo.set(id, s.id)
      const cerrados = new Set([...this.sintesis.values()].filter((s) => !s.uniones && nexoCerrado(s, ideas)).map((s) => s.id))
      let alguno = false
      for (const i of cerrados.size > 0 ? ideas : []) {
        if (!i.hecha || !i.texto.trim() || suNexo.has(i.id)) continue
        const cuenta = new Map<string, number>()
        for (const h of this.hilos) {
          if (h.a !== i.id && h.b !== i.id) continue
          const n = suNexo.get(h.a === i.id ? h.b : h.a)
          if (n && cerrados.has(n)) cuenta.set(n, (cuenta.get(n) ?? 0) + 1)
        }
        if (cuenta.size === 0) continue
        const fecha = (id: string): string => this.sintesis.get(id)?.fecha ?? ''
        const [nexo] = [...cuenta].sort((a, b) => b[1] - a[1] || (fecha(a[0]) < fecha(b[0]) ? 1 : -1))[0]
        const s = this.sintesis.get(nexo)
        if (!s) continue
        this.escribirSintesis({ ...s, de: [...s.de, i.id] })
        suNexo.set(i.id, nexo)
        dentro.push({ nota: i.id, nexo })
        alguno = true
      }
      if (!alguno) return dentro
    }
  }

  /**
   * En qué nexo está cada uno de estos nodos, o en ninguno (21/12). Se mira antes y después de preguntarle a
   * Claude: si alguno ha entrado entretanto en otro nexo (al darlo por hecho, recogido por uno concluido), lo
   * que conteste no se usa; si no, el nodo se quedaría en dos nexos.
   */
  sitioDe(ids: string[]): string {
    const suNexo = new Map<string, string>()
    for (const s of this.sintesis.values()) if (!s.uniones) for (const id of s.de) suNexo.set(id, s.id)
    return JSON.stringify(ids.map((id) => suNexo.get(id) ?? ''))
  }

  /** Las fusiones por avisar, y se vacían. */
  sacarFusiones(): { nexo: string; supernexo: string }[] {
    return this.fusiones.splice(0)
  }

  /**
   * Los supernexos que tienen esta pieza, al día (19/12): sus notas son las de sus piezas. Si la pieza ya no
   * está, sale de sus `uniones`; con una sola pieza deja de ser un supernexo y va a la papelera (la pieza se
   * queda, a la vista; antes se quedaba escondida como absorbida por uno que no se pintaba).
   */
  private alDiaCumbres(pieza: string, ahora = new Date(), categoria?: string): void {
    for (const c of [...this.sintesis.values()]) {
      if (!c.uniones || !(c.uniones.includes(pieza) || c.espera?.includes(pieza))) continue
      const uniones = c.uniones.filter((u) => this.sintesis.has(u))
      // Los hijos en espera (19/12) cuentan como piezas, pero sus notas no entran en las suyas.
      const espera = (c.espera ?? []).filter((u) => this.sintesis.has(u))
      if (uniones.length + espera.length < 2) {
        this.unionAPapelera(c, c.de, ahora, categoria)
        continue
      }
      const de = [...new Set(uniones.flatMap((u) => this.sintesis.get(u)!.de))]
      if (uniones.length === c.uniones.length && espera.length === (c.espera?.length ?? 0) && de.length === c.de.length && de.every((x, k) => x === c.de[k])) continue
      const nueva: Sintesis = { ...c, uniones, de }
      if (espera.length) nueva.espera = espera
      else delete nueva.espera
      // Sin ninguna pieza absorbida no hay nada que plegar; con alguna, dentro (20/12).
      if (uniones.length === 0) delete nueva.plegada
      else nueva.plegada = true
      this.escribirSintesis(nueva)
    }
  }

  /**
   * Los hilos cuyo porqué puede haberse quedado viejo (20/12, él: «los textos que se han quedado viejos, ¿no
   * debería Claude pegar una pasada?»): con algún nodo en un nexo cerrado (concluido, todo hecho o dado por
   * hecho), cuando ya se ha decidido lo suyo, y que Claude aún no ha repasado. Las propuestas aceptadas, no:
   * su porqué es qué son («siguiente paso»), y eso no caduca.
   */
  porquesPorRepasar(): Array<{ a: Idea; b: Idea; motivo: string; nexos: Sintesis[] }> {
    const ideas = [...this.ideas.values()]
    const cerrados = [...this.sintesis.values()].filter((s) => !s.uniones && nexoCerrado(s, ideas))
    const salida: Array<{ a: Idea; b: Idea; motivo: string; nexos: Sintesis[] }> = []
    for (const h of this.hilos) {
      if (h.rama || this.porquesVistos.has(claveHilo(h))) continue
      const a = this.ideas.get(h.a)
      const b = this.ideas.get(h.b)
      const nexos = cerrados.filter((s) => s.de.includes(h.a) || s.de.includes(h.b))
      if (a && b && nexos.length > 0) salida.push({ a, b, motivo: h.motivo, nexos })
    }
    return salida
  }

  /** Lo que ha dicho Claude de esos porqués: los nuevos se ponen y todos se apuntan como vistos. */
  ponerPorques(repasados: Array<{ a: string; b: string; antes: string; motivo: string }>): number {
    let cambiados = 0
    for (const r of repasados) {
      const h = this.hilos.find((x) => mismoHilo(x, r.a, r.b) && x.motivo === r.antes)
      if (!h) continue
      this.porquesVistos.add(claveHilo(h))
      if (r.motivo && r.motivo !== h.motivo) {
        h.motivo = r.motivo
        cambiados++
      }
      this.porquesVistos.add(claveHilo(h))
    }
    if (cambiados > 0) this.guardarHilos()
    escribir(this.rutaPorquesVistos, JSON.stringify([...this.porquesVistos], null, 2) + '\n')
    return cambiados
  }

  private guardarHilos(): void {
    escribir(this.rutaHilos, JSON.stringify([...this.hilos, ...this.hilosApartados], null, 2) + '\n')
  }

  sinClasificar(): Idea[] {
    return [...this.ideas.values()].filter((i) => i.temas.length === 0 || i.reclasificar || i.soloSubtema)
  }

  /** Las que puede clasificar Claude Code: las sin clasificar que tienen texto (una de voz sin resumen, no). */
  porClasificar(): Idea[] {
    return this.sinClasificar().filter((i) => i.texto.trim() !== '')
  }

  /** Dónde están las notas, para abrir la carpeta. */
  get carpetaIdeas(): string {
    return this.carpeta
  }

  /**
   * Una nota de voz: su audio (webm) junto al archivo de la nota y, como
   * texto, el resumen de Claude, o nada si no lo hay (sin Claude, o si ha
   * fallado). Se guarda sin clasificar.
   */
  guardarVoz(texto: string, ahora = new Date(), recordatorio?: { evento: Date | null; conHora?: boolean }, origen?: Idea['origen']): Idea {
    const idea: Idea = { id: this.idLibre(ahora), texto: limpiarTexto(texto), fecha: ahora.toISOString(), temas: [], subtemas: {}, ...(origen ? { origen } : {}) }
    ponerAviso(idea, ahora)
    if (recordatorio) this.hacerRecordatorio(idea, recordatorio.evento, recordatorio.conHora ?? diceHora(idea.texto), ahora)
    this.escribirIdea(idea)
    return idea
  }

  /** La carpeta con los adjuntos de un nodo (esté o no en la papelera). */
  private carpetaAdjuntos(id: string, enPapelera = false): string {
    return join(enPapelera ? this.carpetaPapelera : this.carpeta, 'adjuntos', id)
  }

  /** Guarda un archivo junto al nodo (con otro nombre si ya hay uno igual). Devuelve el nodo. */
  adjuntar(id: string, nombre: string, datos: Uint8Array): Idea {
    const idea = this.ideas.get(id)
    if (!idea) throw new Error(t('Ese nodo ya no existe.'))
    const carpeta = this.carpetaAdjuntos(id)
    mkdirSync(carpeta, { recursive: true })
    const limpio = nombreAdjunto(nombre)
    const ext = extension(limpio)
    const base = ext ? limpio.slice(0, -(ext.length + 1)) : limpio
    let final = limpio
    for (let n = 2; (idea.adjuntos ?? []).includes(final) || existsSync(join(carpeta, final)); n++) final = ext ? `${base}-${n}.${ext}` : `${base}-${n}`
    writeFileSync(join(carpeta, final), datos)
    return this.cambiarIdea(id, (n) => {
      n.adjuntos = [...(n.adjuntos ?? []), final]
    })
  }

  /** La ruta de un adjunto del nodo; solo de los suyos. */
  rutaAdjunto(id: string, archivo: string): string {
    const idea = this.ideas.get(id)
    if (!idea?.adjuntos?.includes(archivo)) throw new Error(t('Ese archivo ya no está.'))
    const ruta = join(this.carpetaAdjuntos(id), archivo)
    if (!existsSync(ruta)) throw new Error(t('Ese archivo ya no está en la carpeta.'))
    return ruta
  }

  /** Pasa los adjuntos de un nodo a otro (al juntarlos). */
  pasarAdjuntos(de: string, a: string): void {
    const origen = this.ideas.get(de)
    if (!origen?.adjuntos?.length || !this.ideas.has(a)) return
    for (const archivo of origen.adjuntos) {
      const ruta = join(this.carpetaAdjuntos(de), archivo)
      if (existsSync(ruta)) this.adjuntar(a, archivo, new Uint8Array(readFileSync(ruta)))
    }
    rmSync(this.carpetaAdjuntos(de), { recursive: true, force: true })
    this.cambiarIdea(de, (n) => delete n.adjuntos)
  }

  /** El audio de una nota de voz. */
  leerAudio(id: string): Uint8Array {
    const idea = this.ideas.get(id)
    if (!idea?.audio) throw new Error(t('Ese nodo no tiene audio.'))
    return new Uint8Array(readFileSync(join(this.carpeta, idea.audio)))
  }

  /**
   * Apunta una idea. Si empieza por «#Tema#» o «#Tema/Subtema#», va directa a
   * ese tema (se crea si no existe) y la etiqueta no se guarda en el texto; sin
   * subtema, Claude Code le buscará uno al clasificar.
   */
  guardar(texto: string, ahora = new Date(), origen?: Idea['origen']): Idea {
    // «Recordatorio …»: a Recordatorios, con su aviso.
    const recordatorio = leerRecordatorio(texto)
    if (recordatorio !== null) {
      const idea: Idea = { id: this.idLibre(ahora), texto: limpiarTexto(recordatorio), fecha: ahora.toISOString(), temas: [], subtemas: {}, ...(origen ? { origen } : {}) }
      this.hacerRecordatorio(idea, buscarAviso(idea.texto, ahora), diceHora(idea.texto), ahora)
      this.escribirIdea(idea)
      return idea
    }
    const etiqueta = leerEtiqueta(texto)
    const idea: Idea = { id: this.idLibre(ahora), texto: limpiarTexto(etiqueta ? etiqueta.resto : texto), fecha: ahora.toISOString(), temas: [], subtemas: {}, ...(origen ? { origen } : {}) }
    ponerAviso(idea, ahora)
    if (etiqueta) {
      const tema = this.temaPorNombre(etiqueta.tema)
      tema.aMano = true
      idea.temas = [tema.id]
      if (etiqueta.subtema && !mismoNombre(etiqueta.subtema, tema.nombre)) idea.subtemas[tema.id] = this.subtemaPorNombre(tema, etiqueta.subtema).id
      else idea.soloSubtema = true
      this.guardarTemas()
    }
    this.escribirIdea(idea)
    return idea
  }

  /**
   * Cambia el texto. Sus temas se quedan como estaban; el aviso se lee otra vez. Si empieza por
   * «#Tema#» o «#Tema/Subtema#», como al apuntar, se va a esa categoría (16/12) y la etiqueta no se
   * guarda en el texto; la categoría que se quede sin nodos desaparece.
   */
  editar(id: string, texto: string, ahora = new Date()): Idea {
    const etiqueta = leerEtiqueta(texto)
    if (etiqueta) {
      if (!etiqueta.resto.trim()) throw new Error(t('Falta el texto del nodo.'))
      const idea = this.ideas.get(id)
      if (!idea) throw new Error(t('Ese nodo ya no existe.'))
      this.editar(id, etiqueta.resto, ahora)
      return this.cambiarCategoria(id, idea.temas[0] ?? null, etiqueta.tema, etiqueta.subtema)
    }
    const idea = this.ideas.get(id)
    if (!idea) throw new Error(t('Ese nodo ya no existe.'))
    const nueva: Idea = { ...idea, texto: limpiarTexto(texto) }
    if (nueva.texto !== idea.texto) {
      if (idea.evento) {
        // Un recordatorio se ajusta solo a la fecha nueva: una hora antes, o a las 9:00 si no dice la hora.
        const evento = buscarAviso(nueva.texto, ahora)
        if (evento) nueva.evento = evento.toISOString()
        else delete nueva.evento
        const aviso = evento ? avisoDeCita(evento, diceHora(nueva.texto), ahora) : null
        ponerAvisos(nueva, aviso ? [aviso] : [])
        // Aplazado (19/12): al pasar su fecha nueva se vuelve a cerrar solo, aunque ya se cerrase una vez.
        if (nueva.evento !== idea.evento && this.hechasAplicadas.delete(id)) escribir(this.rutaHechasAplicadas, JSON.stringify([...this.hechasAplicadas], null, 2) + '\n')
      } else ponerAviso(nueva, ahora)
      // Sus uniones ya no dicen lo mismo que sus notas: se rehacen.
      for (const s of [...this.sintesis.values()]) if (s.de.includes(id)) this.escribirSintesis({ ...s, desfasada: ahora.toISOString() })
      // Y la red la sigue: se revisan sus hilos. Las ideas que tuviera esperando eran de lo que decía
      // antes: se quitan, y si quiere otras las pide él (20/12, él: «que no las reformule él solo»).
      this.porRevisar.hilos.add(id)
      if (this.propuestas.delete(id)) this.guardarPropuestas()
      this.guardarPorRevisar()
    }
    this.escribirIdea(nueva)
    return nueva
  }

  /**
   * La hace recordatorio: al tema Recordatorios (puesto a mano, así Claude
   * solo le busca subtema) y, si se sabe cuándo es, con su aviso.
   */
  private hacerRecordatorio(idea: Idea, evento: Date | null, conHora: boolean, ahora: Date): void {
    const tema = this.temaPorNombre(nombreTemaRecordatorios(this.temas.map((x) => x.nombre)))
    tema.aMano = true
    idea.temas = [tema.id]
    idea.subtemas = {}
    idea.soloSubtema = true
    if (evento) idea.evento = evento.toISOString()
    else delete idea.evento
    const aviso = evento ? avisoDeCita(evento, conHora, ahora) : null
    ponerAvisos(idea, aviso ? [aviso] : [])
    this.guardarTemas()
  }

  /** Fijarla o soltarla. */
  fijar(id: string, fijada: boolean): Idea {
    return this.cambiarIdea(id, (n) => {
      if (fijada) n.fijada = true
      else delete n.fijada
    })
  }

  /** Bloquearla o desbloquearla (19/12, «Chincheta que protege»). */
  bloquear(id: string, bloqueada: boolean): Idea {
    return this.cambiarIdea(id, (n) => {
      if (bloqueada) n.bloqueada = true
      else delete n.bloqueada
    })
  }

  /** Quitarle el aviso (vuelve a leerse si se edita el texto). */
  quitarAviso(id: string): Idea {
    return this.cambiarIdea(id, (n) => ponerAvisos(n, []))
  }

  /**
   * Los recordatorios cuya cita fue antes de hoy se marcan como hechos solos:
   * al día siguiente se apagan en gris. Devuelve cuántos.
   */
  cerrarPasados(ahora = new Date()): number {
    const hoy = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate()).getTime()
    let n = 0
    for (const idea of [...this.ideas.values()]) {
      // Una sola vez (19/12): si luego se desmarca a mano, se queda desmarcado.
      if (!idea.evento || idea.hecha || !(Date.parse(idea.evento) < hoy) || this.hechasAplicadas.has(idea.id)) continue
      this.escribirIdea({ ...idea, hecha: true })
      this.hechasAplicadas.add(idea.id)
      n++
    }
    if (n > 0) escribir(this.rutaHechasAplicadas, JSON.stringify([...this.hechasAplicadas], null, 2) + '\n')
    return n
  }

  /** Las que tienen que avisar ya: con aviso pasado, sin avisar y sin hacer. */
  porAvisar(ahora = new Date()): Idea[] {
    return [...this.ideas.values()].filter((i) => i.aviso && !i.avisada && !i.hecha && Date.parse(i.aviso) <= ahora.getTime())
  }

  /** Ya ha avisado: si le queda el segundo aviso, ahora toca ese. */
  marcarAvisada(id: string): Idea {
    return this.cambiarIdea(id, (n) => {
      if (n.avisoLuego) ponerAvisos(n, [new Date(n.avisoLuego)])
      else n.avisada = true
    })
  }

  /** Apuntar (o quitar, con null) la nota a la que se parece. */
  marcarParecida(id: string, otra: string | null): Idea {
    return this.cambiarIdea(id, (n) => {
      if (otra && otra !== id && this.ideas.has(otra)) n.parecida = otra
      else delete n.parecida
    })
  }

  private cambiarIdea(id: string, fn: (n: Idea) => void): Idea {
    const idea = this.ideas.get(id)
    if (!idea) throw new Error(t('Ese nodo ya no existe.'))
    const nueva: Idea = { ...idea }
    fn(nueva)
    this.escribirIdea(nueva)
    return nueva
  }

  /** La marca para que Claude Code la lea otra vez; mientras, se queda en su tema. */
  reclasificar(id: string): Idea {
    const idea = this.ideas.get(id)
    if (!idea) throw new Error(t('Ese nodo ya no existe.'))
    const nueva: Idea = idea.temas.length > 0 ? { ...idea, reclasificar: true } : idea
    this.escribirIdea(nueva)
    // Con su tema nuevo, sus hilos se revisan.
    this.porRevisar.hilos.add(id)
    this.guardarPorRevisar()
    return nueva
  }

  /** Marcarla como hecha o quitarle la marca. */
  marcarHecha(id: string, hecha: boolean): Idea {
    const idea = this.ideas.get(id)
    if (!idea) throw new Error(t('Ese nodo ya no existe.'))
    const nueva: Idea = { ...idea }
    if (hecha) nueva.hecha = true
    else delete nueva.hecha
    this.escribirIdea(nueva)
    return nueva
  }

  /**
   * Cambiar a mano la categoría de una idea, desde su chip: `viejo` es el tema
   * que se cambia (null si estaba sin clasificar); el nuevo va por nombre y se
   * crea si no existe. Sin subtema, y si se queda con un solo tema, Claude Code
   * le buscará uno al clasificar, como con «#Tema#».
   */
  cambiarCategoria(id: string, viejo: string | null, tema: string, subtema = ''): Idea {
    const idea = this.ideas.get(id)
    if (!idea) throw new Error(t('Ese nodo ya no existe.'))
    if (!nombreLimpio(tema)) throw new Error(t('Falta el nombre de la categoría.'))
    const nuevo = this.temaPorNombre(tema)
    nuevo.aMano = true
    const temas = idea.temas.filter((t) => t !== viejo && t !== nuevo.id)
    const subtemas: Record<string, string> = {}
    for (const t of temas) if (idea.subtemas[t]) subtemas[t] = idea.subtemas[t]
    // El cambiado se queda en su sitio (el primero sigue siendo el primero).
    const sitio = viejo ? idea.temas.indexOf(viejo) : -1
    temas.splice(sitio >= 0 ? Math.min(sitio, temas.length) : 0, 0, nuevo.id)
    if (subtema.trim() && !mismoNombre(subtema, nuevo.nombre)) subtemas[nuevo.id] = this.subtemaPorNombre(nuevo, subtema).id
    const nueva: Idea = { ...idea, temas, subtemas }
    delete nueva.reclasificar
    delete nueva.soloSubtema
    if (temas.length === 1 && !subtemas[nuevo.id]) nueva.soloSubtema = true
    this.escribirIdea(nueva)
    this.quitarTemasVacios()
    this.guardarTemas()
    return nueva
  }

  /** A la papelera: se puede recuperar durante 24 h. Una bloqueada no se borra (19/12): antes hay que desbloquearla. */
  borrar(id: string, ahora = new Date()): void {
    const idea = this.ideas.get(id)
    if (!idea) return
    if (idea.bloqueada) throw new Error(nodoBloqueado())
    this.aPapelera(id, ahora)
    this.quitarTemasVacios()
    this.alCambiarNota()
  }

  /** El tema de la mayoría de las notas de una síntesis (donde se dibuja su hexágono). */
  private casaDe(s: Sintesis): string | null {
    const cuenta = new Map<string, number>()
    for (const id of s.de) {
      const t = this.ideas.get(id)?.temas[0]
      if (t) cuenta.set(t, (cuenta.get(t) ?? 0) + 1)
    }
    let mejor: string | null = null
    for (const t of this.temas) if ((cuenta.get(t.id) ?? 0) > (mejor ? cuenta.get(mejor)! : 0)) mejor = t.id
    return mejor
  }

  /**
   * Borrar una categoría entera: sus notas van a la papelera, salvo las que
   * también están en otra categoría, que se quedan en esa. Sus hexágonos (las
   * síntesis que se dibujan junto a ella, y las que se quedan con menos de dos
   * notas) se borran con ella. Devuelve cuántas notas han ido a la papelera.
   * Las bloqueadas se quedan (19/12, él): la categoría sigue solo con ellas, sin
   * subcategorías, hasta que se desbloqueen y se borre otra vez.
   */
  borrarTema(temaId: string, ahora = new Date()): number {
    const tema = this.temas.find((t) => t.id === temaId)
    if (!tema) throw new Error(t('Esa categoría ya no existe.'))
    const suyas = new Set([...this.sintesis.values()].filter((s) => this.casaDe(s) === temaId).map((s) => s.id))
    const tocadas = new Set([...this.sintesis.values()].filter((s) => s.de.some((id) => this.ideas.get(id)?.temas.includes(temaId))).map((s) => s.id))
    const deAntes = new Map([...this.sintesis.values()].map((s) => [s.id, s.de]))
    let n = 0
    let quedan = 0
    for (const idea of [...this.ideas.values()]) {
      if (!idea.temas.includes(temaId)) continue
      if (idea.bloqueada) {
        quedan++
        if (idea.subtemas[temaId]) {
          const nueva: Idea = { ...idea, subtemas: { ...idea.subtemas } }
          delete nueva.subtemas[temaId]
          this.escribirIdea(nueva)
        }
        continue
      }
      if (idea.temas.length === 1) {
        this.aPapelera(idea.id, ahora, tema.nombre)
        n++
        continue
      }
      const nueva: Idea = { ...idea, temas: idea.temas.filter((t) => t !== temaId), subtemas: { ...idea.subtemas } }
      delete nueva.subtemas[temaId]
      this.escribirIdea(nueva)
    }
    for (const s of [...this.sintesis.values()]) {
      // Un nexo que conserva al menos dos nodos (bloqueados, o de otra categoría también) se queda, con su
      // desarrollo (19/12: antes se iba a la papelera igual y a las 24 h se perdía su proyecto). Los
      // supernexos se ponen al día solos con sus piezas.
      if (s.uniones || !this.sintesis.has(s.id) || s.de.length >= 2 || !(suyas.has(s.id) || tocadas.has(s.id))) continue
      // A la papelera con su categoría: vuelve con «Recuperar todo». No cuenta como rechazada.
      this.unionAPapelera(s, deAntes.get(s.id) ?? s.de, ahora, tema.nombre)
    }
    this.temas = quedan > 0 ? this.temas.map((t) => (t.id === temaId ? { ...t, subtemas: [] } : t)) : this.temas.filter((t) => t.id !== temaId)
    this.guardarTemas()
    this.quitarTemasVacios()
    this.alCambiarNota()
    return n
  }

  /**
   * Borrar una subcategoría desde su rama (15/12, él: opción a): sus notas se
   * quedan en la categoría, solo pierden la subcategoría, y la rama vuelve a la
   * categoría. Si sus notas cambian (entra o sale alguna de la línea), puede
   * volver a salir: es otra rama. Sin subcategoría (`subId` null), solo vuelve.
   */
  borrarSubtema(temaId: string, subId: string | null, notasRama: string[]): void {
    const tema = this.temas.find((t) => t.id === temaId)
    if (!tema) throw new Error(t('Esa categoría ya no existe.'))
    if (subId) {
      for (const idea of [...this.ideas.values()]) {
        if (idea.subtemas[temaId] !== subId) continue
        const nueva: Idea = { ...idea, subtemas: { ...idea.subtemas } }
        delete nueva.subtemas[temaId]
        this.escribirIdea(nueva)
      }
      this.temas = this.temas.map((t) => (t.id === temaId ? { ...t, subtemas: t.subtemas.filter((s) => s.id !== subId) } : t))
      this.guardarTemas()
    }
    const clave = [...notasRama].sort().join(',')
    if (clave && !this.fundidas.includes(clave)) {
      // Solo las de notas que siguen: las viejas no se acumulan.
      this.fundidas = [...this.fundidas.filter((f) => f.split(',').every((id) => this.ideas.has(id))), clave]
      escribir(this.rutaFundidas, JSON.stringify(this.fundidas, null, 2) + '\n')
    }
  }

  /**
   * Borrar con sus nodos, desde una rama de subcategoría (19/12, él): los nodos
   * que se ven en esa rama, sean de la subcategoría que sean (la rama sigue a
   * los hilos: puede llevar alguno de otra), y no los que la subcategoría tiene
   * dentro de un nexo ni en otras ramas. Van a la papelera, salvo los que también están en
   * otra categoría, que se quedan solo en esa. Si a la subcategoría ya no le
   * queda ningún nodo, se quita. Al recuperarlos vuelven a ella (la papelera
   * guarda su nombre). Devuelve cuántos nodos han ido a la papelera.
   * Los bloqueados se quedan (19/12, él): pasan a la categoría, sin subcategoría.
   */
  borrarNodosDeRama(temaId: string, subId: string, notas: string[], ahora = new Date()): number {
    const tema = this.temas.find((t) => t.id === temaId)
    if (!tema) throw new Error(t('Esa categoría ya no existe.'))
    const sub = tema.subtemas.find((s) => s.id === subId)
    if (!sub) throw new Error(t('Esa subcategoría ya no existe.'))
    const etiqueta = `${tema.nombre} › ${sub.nombre}`
    const deAntes = new Map([...this.sintesis.values()].map((s) => [s.id, s.de]))
    const seVan = new Set<string>()
    const tocadas = new Set<string>([subId])
    let n = 0
    for (const id of notas) {
      const idea = this.ideas.get(id)
      if (!idea || !idea.temas.includes(temaId)) continue
      if (idea.subtemas[temaId]) tocadas.add(idea.subtemas[temaId])
      if (idea.bloqueada) {
        if (idea.subtemas[temaId]) {
          const nueva: Idea = { ...idea, subtemas: { ...idea.subtemas } }
          delete nueva.subtemas[temaId]
          this.escribirIdea(nueva)
        }
        continue
      }
      seVan.add(id)
      if (idea.temas.length === 1) {
        this.aPapelera(id, ahora, etiqueta)
        n++
        continue
      }
      const nueva: Idea = { ...idea, temas: idea.temas.filter((t) => t !== temaId), subtemas: { ...idea.subtemas } }
      delete nueva.subtemas[temaId]
      this.escribirIdea(nueva)
    }
    for (const s of [...this.sintesis.values()]) {
      if (!this.sintesis.has(s.id) || !(deAntes.get(s.id) ?? s.de).some((id) => seVan.has(id)) || s.de.filter((id) => this.ideas.has(id)).length >= 2) continue
      this.unionAPapelera(s, deAntes.get(s.id) ?? s.de, ahora, etiqueta)
    }
    // Las subcategorías que se quedan sin nodos, fuera (la de la rama y la de alguno que iba en ella).
    const usadas = new Set([...this.ideas.values()].map((i) => i.subtemas[temaId]).filter(Boolean))
    const vacias = new Set([...tocadas].filter((id) => !usadas.has(id)))
    if (vacias.size > 0) {
      this.temas = this.temas.map((t) => (t.id === temaId ? { ...t, subtemas: t.subtemas.filter((s) => !vacias.has(s.id)) } : t))
      this.guardarTemas()
    }
    this.quitarTemasVacios()
    this.alCambiarNota()
    return n
  }

  /** Lo que hay en la papelera, lo último borrado primero. */
  verPapelera(ahora = new Date()): EnPapelera[] {
    return structuredClone([...this.papelera].sort((a, b) => (a.borrada < b.borrada ? 1 : -1))).map((e) =>
      e.evento ? { ...e, texto: textoAlDia(e.texto, new Date(e.evento), ahora) } : e
    )
  }

  /**
   * Sacar cosas de la papelera. Las notas vuelven a sus categorías (que se
   * crean otra vez si ya no están, con su color si sigue libre) y a sus hilos
   * con las notas que siguen ahí. Las uniones, después (así cuentan las notas
   * recuperadas a la vez), si les quedan al menos dos notas; si no, se quedan.
   */
  recuperar(ids: string[]): { ideas: Idea[]; uniones: number; sinNotas: number } {
    const salida: Idea[] = []
    const hilosVuelta: Hilo[] = []
    // Los nexos que se retiraron solos al quedarse cortos (no los que borró él) y vuelven con sus nodos (21/12, él:
    // «que vuelva el mismo», con su texto y lo suyo, en vez de que la red escriba otro).
    const conSusNodos = new Set<string>()
    for (const id of ids) {
      const e = this.papelera.find((x) => x.id === id)
      if (!e || e.union) continue
      const ruta = join(this.carpetaPapelera, `${id}.md`)
      if (!existsSync(ruta)) {
        this.papelera = this.papelera.filter((x) => x.id !== id)
        continue
      }
      const idea = deArchivo(id, readFileSync(ruta, 'utf8'), new Date(0).toISOString())
      const temas: string[] = []
      const subtemas: Record<string, string> = {}
      for (const t of e.temas ?? []) {
        if (!nombreLimpio(t.nombre)) continue
        const habia = this.temas.some((x) => mismoNombre(x.nombre, t.nombre))
        const tema = this.temaPorNombre(t.nombre)
        if (!habia && t.color && !this.temas.some((x) => x !== tema && x.color.toLowerCase() === t.color.toLowerCase())) tema.color = t.color
        if (temas.includes(tema.id)) continue
        temas.push(tema.id)
        if (t.subtema && !mismoNombre(t.subtema, tema.nombre)) subtemas[tema.id] = this.subtemaPorNombre(tema, t.subtema).id
      }
      const nueva: Idea = { ...idea, temas: temas.slice(0, 2), subtemas }
      if (nueva.temas.length === 0) delete nueva.soloSubtema
      renameSync(ruta, join(this.carpeta, `${id}.md`))
      if (e.audio && existsSync(join(this.carpetaPapelera, e.audio))) renameSync(join(this.carpetaPapelera, e.audio), join(this.carpeta, e.audio))
      if (existsSync(this.carpetaAdjuntos(id, true))) {
        mkdirSync(join(this.carpeta, 'adjuntos'), { recursive: true })
        renameSync(this.carpetaAdjuntos(id, true), this.carpetaAdjuntos(id))
      }
      this.papelera = this.papelera.filter((x) => x.id !== id)
      this.escribirIdea(nueva)
      // Vuelve con su título corto: no hace falta pedírselo otra vez a Claude.
      if (e.titulo && !e.evento) {
        this.titulos.set(id, { titulo: e.titulo, de: nueva.texto })
        escribir(this.rutaTitulos, JSON.stringify(Object.fromEntries(this.titulos), null, 2) + '\n')
      }
      hilosVuelta.push(...(e.hilos ?? []))
      salida.push(structuredClone(nueva))
      // Vuelve a sus nexos (18/12). Si el nexo se fue a la papelera (se quedó corto sin ella), se apunta
      // allí: al recuperarlo, la cuenta con ella y ya tiene notas bastantes.
      for (const n of e.nexos ?? []) {
        const s = this.sintesis.get(n)
        if (s) {
          // A uno concluido solo vuelven las hechas (como al concluir), y sin rehacerlo.
          // A un supernexo no vuelve suelta (19/12): sus nodos son los de sus piezas.
          if (s.uniones || s.de.includes(id) || (s.proyecto?.terminado && !nueva.hecha)) continue
          this.escribirSintesis({ ...s, de: [...s.de, id], ...(s.proyecto?.terminado ? {} : { desfasada: new Date().toISOString() }) })
        } else {
          const u = this.papelera.find((x) => x.id === n && x.union)
          if (u?.union && !u.union.de.includes(id)) u.union.de.push(id)
          if (u?.union && !ids.includes(n) && !this.descartadas.some((d) => d.id === n)) conSusNodos.add(n)
        }
      }
    }
    // Sus hilos, al final: así vuelven también los que unían dos notas recuperadas a la vez.
    let hilos = false
    for (const h of hilosVuelta) {
      if (!this.ideas.has(h.a) || !this.ideas.has(h.b) || this.hilos.some((x) => mismoHilo(x, h.a, h.b))) continue
      this.hilos.push({ a: h.a, b: h.b, motivo: String(h.motivo ?? '').slice(0, MAX_MOTIVO), ...(h.rama ? { rama: true } : {}) })
      hilos = true
    }
    if (hilos) this.guardarHilos()
    this.guardarTemas()
    let uniones = 0
    let sinNotas = 0
    let descartadas = false
    const leidas = new Map<string, Sintesis | null>()
    for (const id of [...ids, ...conSusNodos]) {
      const ruta = join(this.carpetaPapelera, `${id}.md`)
      if (this.papelera.find((x) => x.id === id)?.union) leidas.set(id, existsSync(ruta) ? sintesisDeArchivo(id, readFileSync(ruta, 'utf8')) : null)
    }
    // Los supernexos, al final (19/12): así cuentan con las piezas que se recuperan a la vez.
    for (const id of [...leidas.keys()].sort((a, b) => Number(!!leidas.get(a)?.uniones) - Number(!!leidas.get(b)?.uniones))) {
      const e = this.papelera.find((x) => x.id === id)
      if (!e?.union) continue
      const ruta = join(this.carpetaPapelera, `${id}.md`)
      const s = leidas.get(id) ?? null
      if (!s || this.sintesis.has(id)) {
        this.papelera = this.papelera.filter((x) => x.id !== id)
        continue
      }
      // Sin los nodos que ya están en otro nexo (19/12: un nodo, en un solo nexo); un supernexo, sin las
      // piezas que ya son de otro.
      const enOtro = new Set([...this.sintesis.values()].filter((o) => !o.uniones).flatMap((o) => o.de))
      // Sus piezas, absorbidas o en espera (19/12, «Ciclo de vida del nexo»: con todas en espera no se podía recuperar).
      const piezasEnOtro = new Set([...this.sintesis.values()].flatMap((o) => piezasDe(o)))
      const piezas = s.uniones ? piezasDe(s).filter((u) => this.sintesis.has(u) && !this.sintesis.get(u)!.uniones && !piezasEnOtro.has(u)) : undefined
      const de = piezas
        ? [...new Set([...this.sintesis.values()].filter((o) => piezas.includes(o.id)).flatMap((o) => o.de))]
        : e.union.de.filter((x) => this.ideas.has(x) && !enOtro.has(x))
      if (piezas ? piezas.length < 2 : de.length < 2) {
        // El que vuelve con sus nodos y aún no tiene bastantes se queda esperando a los demás, sin decir nada.
        if (!conSusNodos.has(id)) sinNotas++
        continue
      }
      // El supernexo, con cada pieza donde le toca ahora: absorbida si está desarrollada, en espera si no.
      this.escribirSintesis(piezas ? this.conPiezas(s, piezas) : { ...s, de })
      rmSync(ruta, { force: true })
      this.papelera = this.papelera.filter((x) => x.id !== id)
      // Recuperada: ya no está rechazada.
      const antes = this.descartadas.length
      this.descartadas = this.descartadas.filter((d) => d.id !== id)
      if (this.descartadas.length !== antes) descartadas = true
      uniones++
    }
    if (descartadas) this.guardarDescartadas()
    this.guardarPapelera()
    return { ideas: salida, uniones, sinNotas }
  }

  /** Lo que lleva 24 h en la papelera se va del todo. Devuelve cuántas notas se han ido. */
  vaciarCaducadas(ahora = new Date()): number {
    const limite = ahora.getTime() - HORAS_PAPELERA * 3_600_000
    const fuera = this.papelera.filter((e) => !(Date.parse(e.borrada) > limite))
    if (fuera.length === 0) return 0
    for (const e of fuera) {
      rmSync(join(this.carpetaPapelera, `${e.id}.md`), { force: true })
      if (e.audio) rmSync(join(this.carpetaPapelera, e.audio), { force: true })
      rmSync(this.carpetaAdjuntos(e.id, true), { recursive: true, force: true })
    }
    this.papelera = this.papelera.filter((e) => !fuera.includes(e))
    this.guardarPapelera()
    return fuera.length
  }

  private guardarPapelera(): void {
    escribir(this.rutaPapelera, JSON.stringify(this.papelera, null, 2) + '\n')
  }

  /** Mueve la nota a la papelera y la quita de la red. No avisa ni limpia temas: eso lo hace quien llama. */
  private aPapelera(id: string, ahora: Date, categoria?: string): void {
    const idea = this.ideas.get(id)
    if (!idea) return
    mkdirSync(this.carpetaPapelera, { recursive: true })
    // Primero los adjuntos (18/12): es lo que falla en Windows si hay uno abierto en otro programa, y
    // así falla antes de tocar nada. Antes la nota ya se había movido y se quedaba fuera de todo.
    if (existsSync(this.carpetaAdjuntos(id))) {
      rmSync(this.carpetaAdjuntos(id, true), { recursive: true, force: true })
      mkdirSync(join(this.carpetaPapelera, 'adjuntos'), { recursive: true })
      try {
        renameSync(this.carpetaAdjuntos(id), this.carpetaAdjuntos(id, true))
      } catch (e) {
        console.error('[papelera] adjuntos en uso', e)
        throw new Error(t('Algún adjunto de este nodo está abierto en otro programa: ciérralo y bórralo otra vez.'))
      }
    }
    if (idea.audio && existsSync(join(this.carpeta, idea.audio))) renameSync(join(this.carpeta, idea.audio), join(this.carpetaPapelera, idea.audio))
    // Primero la copia en la papelera y su entrada; el archivo de la red se quita al final (19/12): si algo falla
    // entre medias, la nota sigue en la red o ya está en la papelera, nunca en ninguna.
    const archivo = join(this.carpeta, `${id}.md`)
    escribir(join(this.carpetaPapelera, `${id}.md`), existsSync(archivo) ? readFileSync(archivo) : aArchivo(idea))
    const temas: EnPapelera['temas'] = []
    for (const t of idea.temas) {
      const tema = this.temas.find((x) => x.id === t)
      if (!tema) continue
      const sub = tema.subtemas.find((x) => x.id === idea.subtemas[t])?.nombre
      temas.push({ nombre: tema.nombre, color: tema.color, ...(sub ? { subtema: sub } : {}) })
    }
    const nexos = [...this.sintesis.values()].filter((s) => !s.uniones && s.de.includes(id)).map((s) => s.id)
    this.papelera = this.papelera.filter((e) => e.id !== id)
    const titulo = this.titulos.get(id)
    this.papelera.push({
      id,
      texto: idea.texto,
      ...(titulo && titulo.de === idea.texto ? { titulo: titulo.titulo } : {}),
      borrada: ahora.toISOString(),
      ...(categoria ? { categoria } : {}),
      temas,
      hilos: this.hilos.filter((h) => h.a === id || h.b === id),
      ...(idea.audio ? { audio: idea.audio } : {}),
      ...(cuandoEs(idea) ? { evento: cuandoEs(idea) } : {}),
      ...(nexos.length > 0 ? { nexos } : {})
    })
    this.guardarPapelera()
    rmSync(archivo, { force: true })
    this.ideas.delete(id)
    // Las que decían parecerse a esta ya no tienen a cuál.
    for (const otra of [...this.ideas.values()]) if (otra.parecida === id) this.marcarParecida(otra.id, null)
    // Sus hilos se van con ella; las síntesis se quedan (son otro texto), sin ella.
    const hilos = this.hilos.length
    this.hilos = this.hilos.filter((h) => h.a !== id && h.b !== id)
    if (this.hilos.length !== hilos) this.guardarHilos()
    // Solo los nexos: el supernexo lo pone al día su pieza (19/12: escrito aquí con la copia de antes, pisaba lo recién hecho).
    for (const s of [...this.sintesis.values()]) if (!s.uniones && s.de.includes(id)) this.escribirSintesis({ ...s, de: s.de.filter((x) => x !== id), desfasada: ahora.toISOString() })
    if (this.propuestas.delete(id)) this.guardarPropuestas()
    if (this.porRevisar.hilos.delete(id)) this.guardarPorRevisar()
  }

  /**
   * Juntar o renombrar temas, como propone Claude Code al clasificar. Un tema
   * puesto a mano no cambia de nombre: si entra en un grupo, el grupo se queda
   * con su nombre. El que se queda es el más antiguo del grupo (conserva su
   * sitio y su color); las ideas de los demás pasan a él, con sus subtemas.
   * Devuelve lo que ha cambiado, para contarlo: los nombres de antes y el que se queda.
   */
  juntar(cambios: Cambio[]): { antes: string[]; final: string }[] {
    const hecho: { antes: string[]; final: string }[] = []
    for (const c of cambios) {
      const nombre = nombreLimpio(c.nombre ?? '')
      if (!nombre || !Array.isArray(c.temas)) continue
      const grupo = this.temas.filter((t) => c.temas.some((n) => typeof n === 'string' && mismoNombre(n, t.nombre)))
      // Si el nombre final es el de otro tema que ya existe, también entra.
      const otro = this.temas.find((t) => mismoNombre(t.nombre, nombre) && !grupo.includes(t))
      if (otro) grupo.push(otro)
      if (grupo.length === 0) continue
      grupo.sort((a, b) => this.temas.indexOf(a) - this.temas.indexOf(b))
      const aMano = grupo.find((t) => t.aMano)
      const final = aMano ? aMano.nombre : nombre
      const queda = grupo[0]
      const antes = grupo.map((t) => t.nombre)
      for (const n of antes) this.alias.push({ nombre: n, id: queda.id })
      if (grupo.length === 1) {
        if (aMano || queda.nombre === final) continue
        queda.nombre = final
        hecho.push({ antes: [antes[0]], final })
        continue
      }
      queda.nombre = final
      if (aMano) queda.aMano = true
      const fuera = new Set(grupo.slice(1).map((t) => t.id))
      // La subcategoría de cada nexo de subcategoría y lo ya visto, a su sitio nuevo (19/12: se quedaban con la
      // categoría de antes y la red podía hacer un segundo nexo para la misma subcategoría).
      const ramaNueva = new Map<string, string>()
      const ramasUsadas = new Set([...[...this.sintesis.values()].map((s) => s.rama), ...Object.keys(this.ramasVistas)])
      for (const t of grupo.slice(1))
        for (const sub of t.subtemas) if (ramasUsadas.has(`${t.id}/${sub.id}`) && !mismoNombre(sub.nombre, queda.nombre)) ramaNueva.set(`${t.id}/${sub.id}`, `${queda.id}/${this.subtemaPorNombre(queda, sub.nombre).id}`)
      for (const idea of [...this.ideas.values()]) {
        if (!idea.temas.some((t) => fuera.has(t))) continue
        const temas: string[] = []
        const subtemas: Record<string, string> = {}
        for (const t of idea.temas) {
          const destino = fuera.has(t) ? queda.id : t
          if (!temas.includes(destino)) temas.push(destino)
          const sub = idea.subtemas[t]
          if (!sub || subtemas[destino]) continue
          if (fuera.has(t)) {
            const nombreSub = this.temas.find((x) => x.id === t)?.subtemas.find((s) => s.id === sub)?.nombre
            if (nombreSub && !mismoNombre(nombreSub, queda.nombre)) subtemas[destino] = this.subtemaPorNombre(queda, nombreSub).id
          } else subtemas[destino] = sub
        }
        this.escribirIdea({ ...idea, temas, subtemas })
      }
      this.temas = this.temas.filter((t) => !fuera.has(t.id))
      for (const s of [...this.sintesis.values()]) if (s.rama && ramaNueva.has(s.rama)) this.escribirSintesis({ ...s, rama: ramaNueva.get(s.rama)! })
      if (Object.keys(this.ramasVistas).some((k) => ramaNueva.has(k))) {
        this.ramasVistas = Object.fromEntries(Object.entries(this.ramasVistas).map(([k, v]) => [ramaNueva.get(k) ?? k, v]))
        escribir(this.rutaRamasVistas, JSON.stringify(this.ramasVistas, null, 2) + '\n')
      }
      hecho.push({ antes, final })
    }
    if (hecho.length > 0) {
      this.quitarTemasVacios()
      this.guardarTemas()
    }
    return hecho
  }

  /**
   * Lo que ha dicho Claude Code: cada idea a sus temas y subtemas, por nombre.
   * Los que no existen se crean; los id que no son de ideas pendientes se ignoran.
   * Devuelve cuántas ideas se han clasificado.
   */
  aplicar(asignaciones: Asignacion[]): number {
    let hechas = 0
    for (const a of asignaciones) {
      const idea = this.ideas.get(a.id)
      if (!idea || (idea.temas.length > 0 && !idea.reclasificar && !idea.soloSubtema)) continue
      // Con el tema puesto a mano, solo se coge el subtema: el tema no se toca.
      const fijo = !idea.reclasificar && idea.soloSubtema ? this.temas.find((t) => t.id === idea.temas[0]) : undefined
      if (fijo) {
        const dicho = a.temas.find((t) => mismoNombre(t.tema, fijo.nombre)) ?? a.temas[0]
        const nueva: Idea = { ...idea, temas: [fijo.id], subtemas: {} }
        if (dicho?.subtema.trim() && !mismoNombre(dicho.subtema, fijo.nombre)) nueva.subtemas[fijo.id] = this.subtemaPorNombre(fijo, dicho.subtema).id
        delete nueva.soloSubtema
        this.escribirIdea(nueva)
        hechas++
        continue
      }
      const ids: string[] = []
      const subs: Record<string, string> = {}
      for (const { tema: nombre, subtema } of a.temas.slice(0, 2)) {
        if (!nombre.trim()) continue
        const tema = this.temaPorNombre(nombre)
        if (ids.includes(tema.id)) continue
        ids.push(tema.id)
        if (subtema.trim() && !mismoNombre(subtema, tema.nombre)) subs[tema.id] = this.subtemaPorNombre(tema, subtema).id
      }
      if (ids.length === 0) continue
      const nueva: Idea = { ...idea, temas: ids, subtemas: subs }
      delete nueva.reclasificar
      delete nueva.soloSubtema
      // Una cita sin decir «Recordatorio» (17/12): con fecha, es un recordatorio. Va a Recordatorios (con el
      // subtema que le dio Claude) y avisa una hora antes (a las 9:00 si no dice la hora).
      const cuando = a.cita && !idea.evento ? buscarAviso(idea.texto, new Date(idea.fecha)) : null
      if (cuando && cuando.getTime() > Date.now()) {
        const rec = this.temaPorNombre(nombreTemaRecordatorios(this.temas.map((x) => x.nombre)))
        rec.aMano = true
        const sub = (a.temas.find((t) => mismoNombre(t.tema, rec.nombre)) ?? a.temas[0])?.subtema ?? ''
        nueva.temas = [rec.id]
        nueva.subtemas = sub.trim() && !mismoNombre(sub, rec.nombre) ? { [rec.id]: this.subtemaPorNombre(rec, sub).id } : {}
        nueva.evento = cuando.toISOString()
        // Si ya no da tiempo, a la hora de la cita.
        ponerAvisos(nueva, [avisoDeCita(cuando, diceHora(idea.texto)) ?? cuando])
      }
      this.escribirIdea(nueva)
      hechas++
    }
    // Una reclasificada puede dejar vacío el tema (o el subtema) del que sale.
    this.alias = []
    this.quitarTemasVacios()
    this.guardarTemas()
    return hechas
  }

  private temaPorNombre(nombre: string): Tema {
    const hay = this.temas.find((t) => mismoNombre(t.nombre, nombre))
    if (hay) return hay
    const viejo = this.alias.find((a) => mismoNombre(a.nombre, nombre))
    const llevaA = viejo && this.temas.find((t) => t.id === viejo.id)
    if (llevaA) return llevaA
    const limpio = nombreLimpio(nombre)
    let id = aId(limpio)
    const usados = new Set(this.temas.map((t) => t.id))
    for (let n = 2; usados.has(id); n++) id = `${aId(limpio)}-${n}`
    const tema: Tema = { id, nombre: limpio, color: colorLibre(this.temas.map((t) => t.color)), subtemas: [] }
    this.temas.push(tema)
    return tema
  }

  private subtemaPorNombre(tema: Tema, nombre: string): Subtema {
    const hay = tema.subtemas.find((s) => mismoNombre(s.nombre, nombre))
    if (hay) return hay
    const limpio = nombreLimpio(nombre)
    let id = aId(limpio)
    const usados = new Set(tema.subtemas.map((s) => s.id))
    for (let n = 2; usados.has(id); n++) id = `${aId(limpio)}-${n}`
    const sub: Subtema = { id, nombre: limpio }
    tema.subtemas.push(sub)
    return sub
  }

  private quitarTemasVacios(): void {
    const ideas = [...this.ideas.values()]
    const enUso = new Set(ideas.flatMap((i) => i.temas))
    const subsEnUso = new Set(ideas.flatMap((i) => Object.entries(i.subtemas).map(([t, s]) => `${t}/${s}`)))
    const antes = this.temas.length
    this.temas = this.temas.filter((t) => enUso.has(t.id))
    let cambia = this.temas.length !== antes
    for (const t of this.temas) {
      const quedan = t.subtemas.filter((s) => subsEnUso.has(`${t.id}/${s.id}`))
      if (quedan.length !== t.subtemas.length) {
        t.subtemas = quedan
        cambia = true
      }
    }
    if (cambia) this.guardarTemas()
  }

  private guardarTemas(): void {
    escribir(this.rutaTemas, JSON.stringify(this.temas, null, 2) + '\n')
  }

  private escribirIdea(idea: Idea): void {
    escribir(join(this.carpeta, `${idea.id}.md`), aArchivo(idea))
    const antes = this.ideas.get(idea.id)
    this.ideas.set(idea.id, idea)
    this.alCambiarNota()
    // Hecha o deshecha, puede cerrar o reabrir su nexo (19/12): fusionarlo en su supernexo o devolverlo a espera.
    if (!!antes?.hecha !== !!idea.hecha) this.alDiaPiezas()
  }
}

/** La versión de las reglas del corrector: al cambiarla, todas las notas se repasan otra vez. */
const VERSION_CORRECTOR = '_reglas-3'

/**
 * Mayúscula en la primera letra y punto al final (17/12: «la primera letra de la primera palabra
 * siempre en mayúsculas y que siempre acabe la frase en punto»). La primera palabra no se toca si ya
 * lleva mayúsculas dentro («iPhone», «eBay»). No se pone punto tras «?», «!», «…», otro signo de
 * cierre de frase, un enlace o algo que no sea letra, número, paréntesis o comillas (un emoji).
 */
export function rematar(texto: string): string {
  let t = texto.trim()
  if (!t) return t
  const m = /^([¿¡«"'“(\s]*)(\p{L})(\S*)/u.exec(t)
  if (m && !/\p{Lu}/u.test(m[3]) && !/^(https?:\/\/|www\.)/i.test(t.slice(m[1].length))) t = m[1] + m[2].toLocaleUpperCase('es-ES') + t.slice(m[1].length + 1)
  const ultima = t.split(/\s+/).at(-1) ?? ''
  if (/[\p{L}\p{N})»"'”]$/u.test(t) && !/^(https?:\/\/|www\.)/i.test(ultima) && !/[.?!…:;]["'”»)]?$/.test(t)) t += '.'
  return t
}

/**
 * Si una corrección solo corrige (16/12): sin tildes, mayúsculas, puntuación ni espacios, las
 * letras tienen que ser casi las mismas. Si Claude reescribe la nota, no se pone.
 */
export function soloCorrige(antes: string, despues: string): boolean {
  const base = (t: string): string =>
    t
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLocaleLowerCase('es-ES')
      .replace(/[^\p{L}\p{N}]/gu, '')
  const a = base(antes)
  const b = base(despues)
  if (a === b) return true
  let fila = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const nueva = [i]
    for (let j = 1; j <= b.length; j++) nueva[j] = Math.min(fila[j] + 1, nueva[j - 1] + 1, fila[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    fila = nueva
  }
  return fila[b.length] <= Math.max(2, Math.round(a.length * 0.12))
}
