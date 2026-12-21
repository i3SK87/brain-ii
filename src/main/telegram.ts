/**
 * Nodos desde Telegram: un bot propio (su token sale de @BotFather) al que se
 * le escribe desde el móvil. La app le pregunta a Telegram cada poco, sin
 * servidor ni dirección pública, y cada mensaje de texto se guarda como un
 * nodo, igual que desde el cuadro de apuntar (también «#Tema#» y
 * «Recordatorio…»). Solo vale el chat que manda el código que enseña la app
 * al conectar (18/12; antes valía el primero que escribiera): los demás se ignoran.
 *
 * Los audios se pasan a texto en el PC con Whisper y Claude los resume en un
 * nodo, como las notas de voz de la app; el audio no se guarda. Las fotos y
 * los archivos se guardan con el nodo; su texto es el pie de foto o, si no hay,
 * lo que Claude ve en la imagen. Un álbum (varias fotos de una vez) es un nodo.
 *
 * Lo que pasa de 140 caracteres lo reescribe Claude en 140; si no puede en ese
 * momento, el mensaje espera en `telegram-pendientes.json` y se reintenta.
 * Sin Claude, se corta por una palabra. Con el PC apagado, Telegram guarda los
 * mensajes unas 24 horas.
 *
 * El token y el chat van cifrados con DPAPI en `telegram.bin`.
 */
import { net, safeStorage } from 'electron'
import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { MAX_TEXTO, type EstadoTelegram } from '@shared/tipos'
import { leerPregunta, nuevoCodigo, partirMensaje, redEnTexto, traeCodigo } from '@shared/telegram'
import { partirEnNotas, recortarNota } from '@shared/voz'
import { buscarAviso, diceHora } from '@shared/avisos'
import { DICE_HORA, leerRecordatorio } from '@shared/recordatorios'
import { acortar, contestar, describirImagen, resumirEnNodos, resumirVoz } from './resumir'
import { tipoImagen } from '@shared/adjuntos'
import { audioAWav, prepararModelo, transcribir } from './voz'
import { avisoCifrado, cifradoDebil } from './cifrado'
import { locale, t } from '@shared/i18n'
import type { Galaxia } from '@shared/tipos'

/** Lo que espera Telegram con la pregunta abierta antes de contestar que no hay nada. */
const ESPERA_S = 50
/** Tras un fallo de red, otra vez al cabo de esto. */
const REINTENTO_RED_MS = 30_000
/** Si Claude no ha podido acortar un mensaje, otra vez al cabo de esto. */
const REINTENTO_CLAUDE_MS = 10 * 60_000
/** Tras tantos intentos fallidos con Claude, el mensaje se guarda sin él (cortado, «Imagen»…) y no atasca la cola. */
const MAX_INTENTOS = 3

interface Guardado {
  token: string
  bot: string
  /** El chat vinculado; null hasta que alguien manda el código. */
  chat: number | null
  /** El código que hay que mandarle al bot para vincular el chat. */
  codigo: string
  /** Quién es el chat vinculado, para enseñarlo en Ajustes. */
  nombre?: string
}

interface Mensaje {
  /** Lo escrito o, en un audio ya pasado a texto, lo dicho. */
  texto: string
  /** Un audio: su `file_id` en Telegram, para bajarlo. */
  voz?: string
  /** El audio ya está pasado a texto (en `texto`): falta resumirlo. */
  dicho?: boolean
  /** Fotos y archivos: su `file_id` y el nombre con el que se guardan. */
  adjuntos?: { fileId: string; nombre: string }[]
  /** El álbum de Telegram al que pertenece: los de un mismo álbum van al mismo nodo. */
  grupo?: string
  /** Cuándo se escribió, en ms: el nodo lleva esa fecha y «mañana» cuenta desde ahí. */
  fecha: number
  /** Las veces que Claude no ha podido con él: a las `MAX_INTENTOS` se guarda sin Claude. */
  intentos?: number
}

interface Cola {
  /** El siguiente update que pedir: así no se repite ninguno al reiniciar. */
  offset: number
  mensajes: Mensaje[]
}

export interface OpcionesTelegram {
  raiz: string
  carpetaClaude: string
  /** Con `recordatorio`, un audio que empezaba por «Recordatorio»: la fecha, de lo dicho. */
  /** Con `ordenar` en false no arranca el ordenado: para los nodos de un audio partido, menos el último (19/12). */
  guardar: (texto: string, fecha: Date, recordatorio?: { evento: Date | null; conHora?: boolean }, ordenar?: boolean) => { id: string }
  /** Guarda un archivo con el nodo. */
  adjuntar: (id: string, nombre: string, datos: Uint8Array) => void
  usarClaude: () => boolean
  avisar: (e: EstadoTelegram) => void
  /** La red tal como está, para contestar las preguntas que empiezan por «?» (21/12/2026). */
  red: () => Galaxia
}

let opciones: OpcionesTelegram | null = null
let guardado: Guardado | null = null
let cola: Cola = { offset: 0, mensajes: [] }
let estado: EstadoTelegram = { fase: 'desconectado', bot: null, pendientes: 0, mensaje: null, codigo: null, chat: null }
/** Por qué espera el primero de la cola, para que se vea en Ajustes (y no solo el contador). */
let motivoEspera: string | null = null
/** Sube al conectar o desconectar: el bucle de antes lo ve y se para. */
let generacion = 0
let peticion: AbortController | null = null
let procesando = false
/** El mensaje que se está pasando a nodo: a ese ya no se le añaden fotos de su álbum. */
let enCurso: Mensaje | null = null
let reintento: NodeJS.Timeout | null = null

const rutaToken = (): string => join(opciones!.raiz, 'telegram.bin')
const rutaCola = (): string => join(opciones!.raiz, 'telegram-pendientes.json')

function poner(cambios: Partial<EstadoTelegram>): void {
  const g = guardado
  estado = {
    ...estado,
    ...cambios,
    pendientes: cola.mensajes.length,
    codigo: g && g.chat === null ? g.codigo : null,
    chat: g && g.chat !== null ? (g.nombre ?? null) : null
  }
  opciones?.avisar(estado)
}

function leerGuardado(): Guardado | null {
  if (!existsSync(rutaToken()) || !safeStorage.isEncryptionAvailable()) return null
  try {
    const g = JSON.parse(safeStorage.decryptString(readFileSync(rutaToken()))) as Partial<Guardado>
    if (typeof g.token !== 'string' || typeof g.bot !== 'string') return null
    return {
      token: g.token,
      bot: g.bot,
      chat: typeof g.chat === 'number' ? g.chat : null,
      codigo: typeof g.codigo === 'string' && /^\d{6}$/.test(g.codigo) ? g.codigo : nuevoCodigo(),
      ...(typeof g.nombre === 'string' ? { nombre: g.nombre } : {})
    }
  } catch (e) {
    console.error('[telegram] telegram.bin ilegible', e)
    return null
  }
}

function escribirGuardado(): void {
  if (guardado) writeFileSync(rutaToken(), safeStorage.encryptString(JSON.stringify(guardado)))
  else rmSync(rutaToken(), { force: true })
}

function leerCola(): Cola {
  try {
    const c = JSON.parse(readFileSync(rutaCola(), 'utf8')) as Partial<Cola>
    const mensajes = Array.isArray(c.mensajes)
      ? c.mensajes
          .filter((m) => m && typeof m.texto === 'string' && typeof m.fecha === 'number')
          .map((m) => ({
            texto: m.texto,
            fecha: m.fecha,
            ...(typeof m.voz === 'string' ? { voz: m.voz } : {}),
            ...(m.dicho === true ? { dicho: true } : {}),
            ...(Array.isArray(m.adjuntos) ? { adjuntos: m.adjuntos.filter((a) => a && typeof a.fileId === 'string' && typeof a.nombre === 'string') } : {}),
            ...(typeof m.grupo === 'string' ? { grupo: m.grupo } : {}),
            ...(typeof m.intentos === 'number' ? { intentos: m.intentos } : {})
          }))
      : []
    return { offset: typeof c.offset === 'number' ? c.offset : 0, mensajes }
  } catch {
    return { offset: 0, mensajes: [] }
  }
}

function escribirCola(): void {
  const tmp = `${rutaCola()}.tmp`
  writeFileSync(tmp, JSON.stringify(cola, null, 2) + '\n', 'utf8')
  renameSync(tmp, rutaCola())
}

/** Un error de Telegram con su código HTTP: 401 es un token que ya no vale. */
class ErrorTelegram extends Error {
  constructor(
    mensaje: string,
    readonly codigo: number
  ) {
    super(mensaje)
  }
}

async function llamar<T>(token: string, metodo: string, cuerpo: object, señal?: AbortSignal): Promise<T> {
  const r = await net.fetch(`https://api.telegram.org/bot${token}/${metodo}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpo),
    signal: señal
  })
  const j = (await r.json().catch(() => null)) as { ok?: boolean; result?: T; description?: string; error_code?: number } | null
  if (!j?.ok) throw new ErrorTelegram(j?.description ?? `Telegram ha contestado ${r.status}`, j?.error_code ?? r.status)
  return j.result as T
}

/** Reintentar dentro de un rato lo que no ha podido hacerse ahora (sin red, sin Claude). */
function esperar(motivo: string, e: unknown): void {
  console.error(`[telegram] ${motivo}`, e)
  motivoEspera = t('Un mensaje espera: {motivo}. Se reintenta en 10 minutos.', { motivo })
  if (!reintento) reintento = setTimeout(() => ((reintento = null), void procesar()), REINTENTO_CLAUDE_MS)
  poner({ mensaje: motivoEspera })
}

/**
 * Claude no ha podido con el primero de la cola. Las primeras veces, espera y se reintenta; a la
 * `MAX_INTENTOS`, devuelve true y el mensaje se guarda sin Claude: uno que falla siempre (una foto
 * que Claude no acepta) no gasta cuota sin fin ni deja atascados a los de detrás.
 */
function rendirse(m: Mensaje, motivo: string, e: unknown): boolean {
  m.intentos = (m.intentos ?? 0) + 1
  escribirCola()
  if (m.intentos >= MAX_INTENTOS) {
    console.error(`[telegram] ${motivo}; se guarda sin Claude`, e)
    return true
  }
  esperar(motivo, e)
  return false
}

/** Un archivo de Telegram, bajado a memoria. Sin conexión, lanza: se reintenta. */
async function bajarArchivo(fileId: string): Promise<Uint8Array> {
  const g = guardado
  if (!g) throw new Error('Telegram desconectado')
  const f = await llamar<{ file_path?: string }>(g.token, 'getFile', { file_id: fileId }, AbortSignal.timeout(20_000))
  if (!f.file_path) throw new Error('Telegram no da el archivo')
  const r = await net.fetch(`https://api.telegram.org/file/bot${g.token}/${f.file_path}`, { signal: AbortSignal.timeout(120_000) })
  if (!r.ok) throw new Error(`Telegram ha contestado ${r.status}`)
  return new Uint8Array(await r.arrayBuffer())
}

/** Quita el primero de la cola: hecho, o perdido sin remedio. */
function siguiente(): void {
  cola.mensajes.shift()
  escribirCola()
  if (motivoEspera) {
    motivoEspera = null
    poner({ mensaje: null })
  } else poner({})
}

/** Guarda el nodo y sus archivos. Lo que el almacén no acepta no se reintenta: se queda en el chat. */
function guardarConAdjuntos(texto: string, fecha: Date, bajados: { nombre: string; datos: Uint8Array }[]): void {
  try {
    const idea = opciones!.guardar(texto, fecha)
    for (const b of bajados) opciones!.adjuntar(idea.id, b.nombre, b.datos)
  } catch (e) {
    console.error('[telegram] mensaje no guardado', e)
  }
}

/** Un audio que no se ha podido pasar a texto: un nodo con él dentro, para escucharlo o volver a dictarlo. */
function guardarAudio(m: Mensaje, audio: Uint8Array): void {
  const fecha = new Date(m.fecha)
  const hora = fecha.toLocaleString(locale(), { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })
  guardarConAdjuntos(t('Nota de voz sin pasar a texto ({hora})', { hora }), fecha, [{ nombre: t('nota-de-voz.ogg'), datos: audio }])
  mandarTelegram(t('No he podido pasar ese audio a texto: lo tienes en un nodo para escucharlo.'))
  siguiente()
}

/** Pasa a nodos los mensajes en cola, en orden. El que no puede hacerse ahora (sin red, sin Claude) se queda, y los de detrás esperan con él. */
async function procesar(): Promise<void> {
  if (procesando || !opciones) return
  procesando = true
  try {
    while (cola.mensajes.length > 0) {
      const m = cola.mensajes[0]
      enCurso = m
      if (m.voz && !m.dicho) {
        let audio: Uint8Array
        try {
          audio = await bajarArchivo(m.voz)
        } catch (e) {
          // Uno que Telegram no deja bajar (19/12: antes atascaba la cola para siempre).
          if (e instanceof ErrorTelegram && e.codigo === 400) {
            console.error('[telegram] audio sin bajar', e)
            mandarTelegram(t('No he podido bajar ese audio: Telegram no deja a los bots bajar archivos de más de 20 MB.'))
            siguiente()
            continue
          }
          return esperar(t('sin conexión para bajar un audio'), e)
        }
        let modelo: string
        try {
          modelo = await prepararModelo()
        } catch (e) {
          // Sin el modelo de voz (sin red la primera vez): se reintenta; si no hay manera, se guarda el audio.
          if (!rendirse(m, t('no se ha podido preparar el modelo de voz'), e)) return
          guardarAudio(m, audio)
          continue
        }
        let dicho = ''
        try {
          dicho = await transcribir(await audioAWav(audio), modelo)
        } catch (e) {
          // El audio no se pierde (19/12): queda en un nodo, como las notas de voz de la app.
          console.error('[telegram] audio sin pasar a texto', e)
          guardarAudio(m, audio)
          continue
        }
        if (!dicho) {
          mandarTelegram(t('En ese audio no se oye nada.'))
          siguiente()
          continue
        }
        m.texto = dicho
        m.dicho = true
        escribirCola()
      }
      if (m.dicho) {
        // Como las notas de voz de la app: «Recordatorio…» delante, y la fecha mejor de lo dicho que del resumen.
        const recordatorio = leerRecordatorio(m.texto)
        const dicho = recordatorio ?? m.texto
        let nota = recortarNota(dicho)
        // Una cita sin decir «Recordatorio» (17/12) también lo es: lo dice Claude al resumir; sin Claude, que diga la hora.
        let cita = !opciones.usarClaude() && DICE_HORA.test(dicho)
        const fecha = new Date(m.fecha)
        if (recordatorio === null) {
          // Si dice varias cosas, un nodo por idea (19/12); solo el último arranca el ordenado. Sin Claude, o si
          // no puede, lo dicho entero en trozos: antes se guardaban los primeros 140 caracteres y lo demás se perdía.
          let nodos = partirEnNotas(dicho).map((n) => ({ nota: n, cita: !opciones!.usarClaude() && DICE_HORA.test(n) }))
          if (opciones.usarClaude()) {
            try {
              nodos = await resumirEnNodos(dicho, opciones.carpetaClaude)
            } catch (e) {
              if (!rendirse(m, t('Claude no ha podido resumir un audio'), e)) return
              nodos = nodos.map((n) => ({ ...n, cita: DICE_HORA.test(n.nota) }))
            }
          }
          if (nodos.length > 1) {
            nodos.forEach((n, k) => {
              const evento = n.cita ? buscarAviso(n.nota, fecha) : null
              try {
                opciones!.guardar(n.nota, fecha, evento ? { evento, conHora: diceHora(n.nota) } : undefined, k === nodos.length - 1)
              } catch (e) {
                console.error('[telegram] audio no guardado', e)
              }
            })
            siguiente()
            continue
          }
          if (nodos[0]) ({ nota, cita } = nodos[0])
        } else if (opciones.usarClaude()) {
          try {
            ;({ nota, cita } = await resumirVoz(dicho, opciones.carpetaClaude))
          } catch (e) {
            if (!rendirse(m, t('Claude no ha podido resumir un audio'), e)) return
          }
        }
        const deDicho = buscarAviso(dicho, fecha)
        const cuando = deDicho ?? buscarAviso(nota, fecha)
        const conHora = diceHora(deDicho ? dicho : nota)
        try {
          opciones.guardar(nota, fecha, recordatorio !== null || (cita && cuando) ? { evento: cuando, conHora } : undefined)
        } catch (e) {
          console.error('[telegram] audio no guardado', e)
        }
        siguiente()
        continue
      }
      // Fotos y archivos: se bajan antes de nada; si no hay red, el mensaje entero espera.
      const bajados: { nombre: string; datos: Uint8Array }[] = []
      for (const a of m.adjuntos ?? []) {
        try {
          bajados.push({ nombre: a.nombre, datos: await bajarArchivo(a.fileId) })
        } catch (e) {
          if (!(e instanceof ErrorTelegram && e.codigo === 400)) return esperar(t('sin conexión para bajar un adjunto'), e)
          console.error('[telegram] adjunto sin bajar', e)
          mandarTelegram(t('No he podido guardar «{nombre}»: Telegram no deja a los bots bajar archivos de más de 20 MB.', { nombre: a.nombre }))
        }
      }
      const { delante, cuerpo } = partirMensaje(m.texto ?? '')
      // Sin pie, o con un pie que solo dice la categoría («#Tema#») o «Recordatorio» (19/12: esas fotos se tiraban).
      if (m.adjuntos?.length && !cuerpo) {
        if (bajados.length === 0) {
          siguiente()
          continue
        }
        // Sin pie de foto: lo que Claude ve en la primera imagen; sin imagen (o sin Claude), los nombres.
        const imagen = bajados.find((b) => tipoImagen(b.nombre))
        let texto = imagen ? t('Imagen') : recortarNota(bajados.map((b) => b.nombre).join(', '))
        if (imagen && opciones.usarClaude()) {
          try {
            texto = await describirImagen(imagen.datos, tipoImagen(imagen.nombre)!, opciones.carpetaClaude)
          } catch (e) {
            if (!rendirse(m, t('Claude no ha podido mirar una imagen'), e)) return
          }
        }
        guardarConAdjuntos(delante && !delante.endsWith(" ") ? `${delante} ${texto}` : delante + texto, new Date(m.fecha), bajados)
        siguiente()
        continue
      }
      let texto = m.texto
      if (cuerpo.length > MAX_TEXTO) {
        if (opciones.usarClaude()) {
          try {
            texto = delante + (await acortar(cuerpo, opciones.carpetaClaude))
          } catch (e) {
            if (!rendirse(m, t('Claude no ha podido acortar un mensaje largo'), e)) return
            texto = delante + recortarNota(cuerpo)
          }
        } else texto = delante + recortarNota(cuerpo)
      }
      if (cuerpo) guardarConAdjuntos(texto, new Date(m.fecha), bajados)
      siguiente()
    }
  } finally {
    procesando = false
    enCurso = null
  }
}

interface Update {
  update_id: number
  message?: {
    message_id: number
    date: number
    text?: string
    caption?: string
    media_group_id?: string
    voice?: { file_id: string }
    photo?: { file_id: string }[]
    document?: Archivo
    audio?: Archivo
    video?: Archivo
    chat: { id: number; type: string; first_name?: string; last_name?: string; username?: string }
  }
}

interface Archivo {
  file_id: string
  file_name?: string
  mime_type?: string
}

/** La extensión de un archivo que llega sin nombre, por su tipo. */
const EXT_DE_TIPO: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/webp': 'webp', 'video/mp4': 'mp4', 'audio/mpeg': 'mp3', 'application/pdf': 'pdf' }

/** El adjunto de un mensaje, si trae foto o archivo. */
function adjuntoDe(m: NonNullable<Update['message']>): { fileId: string; nombre: string } | null {
  if (m.photo?.length) return { fileId: m.photo[m.photo.length - 1].file_id, nombre: t('foto-{n}.jpg', { n: m.message_id }) }
  const a = m.document ?? m.video ?? m.audio
  if (!a) return null
  const ext = a.mime_type ? EXT_DE_TIPO[a.mime_type] : undefined
  return { fileId: a.file_id, nombre: a.file_name || `${t('archivo-{n}', { n: m.message_id })}${ext ? `.${ext}` : ''}` }
}

/**
 * Contesta en el chat una pregunta sobre la red (21/12/2026, él: «preguntar a Telegram y que me
 * devuelva respuesta»). La contesta Claude con la red entera en texto; no se apunta nada.
 */
async function responder(pregunta: string): Promise<void> {
  if (!pregunta) return mandarTelegram(t('Escribe la pregunta después del «?». Por ejemplo: ? qué tengo sobre finanzas'))
  if (!opciones?.usarClaude()) return mandarTelegram(t('Para contestar preguntas hace falta Claude, y está apagado en los ajustes de BRAIN II.'))
  const g = guardado
  if (g?.chat != null) {
    // «Escribiendo…» mientras Claude piensa; si falla, da igual.
    llamar(g.token, 'sendChatAction', { chat_id: g.chat, action: 'typing' }, AbortSignal.timeout(10_000)).catch(() => {})
  }
  try {
    mandarTelegram(await contestar(pregunta, redEnTexto(opciones.red()), opciones.carpetaClaude))
  } catch (e) {
    console.error('[telegram] pregunta sin contestar', e)
    mandarTelegram(t('No he podido contestar: {error}', { error: e instanceof Error ? e.message : String(e) }))
  }
}

/** Pregunta a Telegram sin parar mientras siga conectado con esta generación. */
async function bucle(gen: number): Promise<void> {
  while (gen === generacion && guardado) {
    peticion = new AbortController()
    try {
      const updates = await llamar<Update[]>(
        guardado.token,
        'getUpdates',
        { offset: cola.offset, timeout: ESPERA_S, allowed_updates: ['message'] },
        AbortSignal.any([peticion.signal, AbortSignal.timeout((ESPERA_S + 20) * 1000)])
      )
      if (gen !== generacion || !guardado) return
      for (const u of updates) {
        cola.offset = u.update_id + 1
        const m = u.message
        if (!m || m.chat.type !== 'private') continue
        if (guardado.chat === null) {
          // Solo el chat que manda el código: el bot es público y cualquiera puede escribirle.
          if (!traeCodigo(m.text ?? '', guardado.codigo)) continue
          const nombre = [m.chat.first_name, m.chat.last_name].filter(Boolean).join(' ') || (m.chat.username ? `@${m.chat.username}` : '')
          guardado.chat = m.chat.id
          if (nombre) guardado.nombre = nombre.slice(0, 60)
          escribirGuardado()
          mandarTelegram(t('Vinculado. Cada mensaje que me mandes será un nodo en BRAIN II. Empieza por «?» para preguntarme por tu red.'))
          continue
        }
        if (m.chat.id !== guardado.chat) continue
        const texto = (m.text ?? m.caption ?? '').trim()
        const adjunto = adjuntoDe(m)
        const ultimo = cola.mensajes[cola.mensajes.length - 1]
        if (m.voice) cola.mensajes.push({ texto: '', voz: m.voice.file_id, fecha: m.date * 1000 })
        else if (adjunto && m.media_group_id && ultimo?.grupo === m.media_group_id && ultimo !== enCurso) {
          // Otra foto del mismo álbum (el pie suele ir solo en una).
          ultimo.adjuntos = [...(ultimo.adjuntos ?? []), adjunto]
          if (!ultimo.texto && texto) ultimo.texto = texto
        } else if (adjunto) cola.mensajes.push({ texto, fecha: m.date * 1000, adjuntos: [adjunto], ...(m.media_group_id ? { grupo: m.media_group_id } : {}) })
        // «/start» y demás órdenes del bot no son nodos; lo que empieza por «?» es una pregunta, tampoco.
        else if (texto) {
          const pregunta = leerPregunta(texto)
          if (pregunta !== null) void responder(pregunta)
          else if (!texto.startsWith('/')) cola.mensajes.push({ texto, fecha: m.date * 1000 })
        } else mandarTelegram(t('Solo entiendo texto, audios, fotos y archivos.'))
      }
      if (updates.length > 0) escribirCola()
      poner({ fase: guardado.chat === null ? 'esperando' : 'conectado', mensaje: motivoEspera })
      // Con un reintento ya puesto, se espera a él: si no, el mismo fallo se repetiría en cada vuelta (~50 s).
      if (!reintento) void procesar()
    } catch (e) {
      if (gen !== generacion) return
      if (e instanceof ErrorTelegram && e.codigo === 401) {
        return poner({ fase: 'error', mensaje: t('Telegram ya no acepta este token: desconecta y pega uno nuevo.') })
      }
      console.error('[telegram]', e)
      poner({ mensaje: e instanceof ErrorTelegram && e.codigo === 409 ? t('Otro programa está leyendo este bot.') : t('Sin conexión con Telegram: reintentando…') })
      await new Promise((r) => setTimeout(r, REINTENTO_RED_MS))
    }
  }
}

export function iniciarTelegram(o: OpcionesTelegram): void {
  opciones = o
  cola = leerCola()
  guardado = leerGuardado()
  void procesar()
  if (!guardado) return poner({ fase: 'desconectado', bot: null })
  poner({ fase: guardado.chat === null ? 'esperando' : 'conectado', bot: guardado.bot })
  void bucle(++generacion)
}

export function estadoTelegram(): EstadoTelegram {
  return estado
}

/** Comprueba el token con Telegram, lo guarda y empieza a escuchar; queda vinculado el chat que mande el código. */
export async function conectarTelegram(token: string): Promise<EstadoTelegram> {
  const tk = String(token).trim()
  if (!/^\d+:[\w-]{20,}$/.test(tk)) {
    poner({ fase: 'desconectado', mensaje: t('Eso no parece un token de bot: es como 123456789:ABC…') })
    return estado
  }
  if (!safeStorage.isEncryptionAvailable()) {
    poner({ fase: 'desconectado', mensaje: t('Este equipo no deja cifrar el token.') })
    return estado
  }
  poner({ fase: 'conectando', mensaje: null })
  try {
    const yo = await llamar<{ username: string }>(tk, 'getMe', {}, AbortSignal.timeout(15_000))
    guardado = { token: tk, bot: yo.username, chat: null, codigo: nuevoCodigo() }
    escribirGuardado()
    cola = { offset: 0, mensajes: cola.mensajes }
    escribirCola()
    poner({ fase: 'esperando', bot: yo.username, mensaje: cifradoDebil() ? avisoCifrado() : null })
    void bucle(++generacion)
  } catch (e) {
    poner({
      fase: 'desconectado',
      mensaje: e instanceof ErrorTelegram && e.codigo === 401 ? t('Telegram no reconoce ese token.') : t('No se ha podido hablar con Telegram. ¿Hay conexión?')
    })
  }
  return estado
}

/** Olvida el token y el chat. Lo que estuviera esperando para ser nodo se queda en la cola. */
export function desconectarTelegram(): EstadoTelegram {
  generacion++
  peticion?.abort()
  guardado = null
  escribirGuardado()
  poner({ fase: 'desconectado', bot: null, mensaje: null })
  return estado
}

/** Un mensaje al chat vinculado, si lo hay. Si falla (sin red), se pierde: no es más que un aviso. */
export function mandarTelegram(texto: string): void {
  const g = guardado
  if (!g || g.chat === null) return
  llamar(g.token, 'sendMessage', { chat_id: g.chat, text: texto.slice(0, 4000), link_preview_options: { is_disabled: true } }, AbortSignal.timeout(20_000)).catch((e: unknown) =>
    console.error('[telegram] aviso no mandado', e)
  )
}

export function cerrarTelegram(): void {
  generacion++
  peticion?.abort()
  if (reintento) clearTimeout(reintento)
}
