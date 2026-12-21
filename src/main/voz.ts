/**
 * Las notas de voz. Con su atajo empieza a grabar y sale una ventanita en el
 * centro de la pantalla con el tiempo y un botón de parar; con el atajo otra
 * vez, el botón o tres segundos callado después de hablar, para.
 *
 * Whisper lo pasa a texto en el propio equipo y, con Claude, Claude Code lo
 * resume en 140 caracteres: ese resumen es el texto de la nota; sin Claude,
 * lo dicho. El audio no se guarda (14/12), salvo si no se ha podido pasar a
 * texto (18/12): entonces se guarda como adjunto de una nota, para no perderlo.
 *
 * Whisper va en el instalador (`resources/whisper`); su modelo, unos 550 MB,
 * se baja la primera vez que se graba, mientras se habla.
 */
import { app, BrowserWindow, net, screen } from 'electron'
import { centroBajoCalavera } from './captura'
import { spawn } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import { createWriteStream, existsSync, mkdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { availableParallelism, tmpdir } from 'node:os'
import { join } from 'node:path'
import { MUESTREO, aWav, limpiarTranscripcion, partirEnNotas, recortarNota, type EstadoVoz } from '@shared/voz'
import { buscarAviso, diceHora, textoAvisoCorto } from '@shared/avisos'
import { DICE_HORA, avisoDeCita, leerRecordatorio } from '@shared/recordatorios'
import { idioma, t, tn } from '@shared/i18n'
import type { Idea } from '@shared/tipos'
import { AtajoGlobal } from './atajo'
import { resumirEnNodos, resumirVoz } from './resumir'

/** El modelo de Whisper: large-v3-turbo comprimido, el mejor en español por lo que pesa. */
export const MODELO_VOZ = {
  archivo: 'ggml-large-v3-turbo-q5_0.bin',
  url: 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-large-v3-turbo-q5_0.bin',
  sha256: '394221709cd5ad1f40c46e6031ca61bce88931e6e088c188294c6d5a55ffa7e2',
  bytes: 574041195
}

/**
 * La ventana entera; la píldora visible va centrada dentro, con poco margen
 * para la sombra (lo transparente también tapa los clics). Más alta solo con
 * la nota guardada o un error, que ocupan hasta tres líneas.
 */
const ANCHO = 580
const ALTO = 76
const ALTO_LARGO = 112
/** Lo que se queda «Nota guardada» a la vista antes de irse, y un error. */
const DURA_HECHA = 4000
const DURA_ERROR = 9000

let ventana: BrowserWindow | null = null
let estado: EstadoVoz = { fase: 'quieta' }
let descarga: Promise<string> | null = null
let ocultar: ReturnType<typeof setTimeout> | null = null
/** Los Whisper en marcha (la ventanita y Telegram pueden transcribir a la vez): se matan al cerrar. */
const whispers = new Set<ReturnType<typeof spawn>>()
/** Dónde está el centro de la ventanita: se queda ahí aunque cambie de alto. */
let centro: { x: number; y: number } | null = null
let opciones: {
  raiz: string
  carpetaClaude: string
  /** Guarda la nota de voz (el resumen, o lo dicho); si es un recordatorio, cuándo es. */
  /** Con `ordenar` en false no arranca el ordenado: para los nodos de un audio partido, menos el último (19/12). */
  /** `grabado`, cuándo se grabó: de ahí se cuentan «mañana» o «el viernes» (19/12), no de cuando acaba de resumirse. */
  guardar: (texto: string, grabado: Date, recordatorio?: { evento: Date | null; conHora?: boolean }, ordenar?: boolean) => Idea
  /** Lo grabado que no se ha podido pasar a texto: una nota con el audio adjunto. */
  rescatar: (audio: Uint8Array) => Idea
  usarClaude: () => boolean
} | null = null

/** El atajo de grabar: empieza, o para si ya se está grabando. */
export const atajoVoz = new AtajoGlobal(() => alternarVoz())

function carpetaWhisper(): string {
  return app.isPackaged ? join(process.resourcesPath, 'whisper') : join(app.getAppPath(), 'vendor', 'whisper')
}

function enviar(canal: string, dato?: unknown): void {
  if (ventana && !ventana.isDestroyed()) ventana.webContents.send(canal, dato)
}

function poner(e: EstadoVoz): void {
  estado = e
  if (ocultar) clearTimeout(ocultar)
  ocultar = null
  enviar('voz:estado', e)
  if (ventana && !ventana.isDestroyed() && centro) {
    const alto = e.fase === 'hecha' || e.fase === 'error' ? ALTO_LARGO : ALTO
    ventana.setBounds({ x: Math.round(centro.x - ANCHO / 2), y: Math.round(centro.y - alto / 2), width: ANCHO, height: alto })
  }
  if (e.fase === 'quieta') ventana?.hide()
  else if (e.fase === 'hecha' || e.fase === 'error') {
    ocultar = setTimeout(() => poner({ fase: 'quieta' }), e.fase === 'hecha' ? DURA_HECHA : DURA_ERROR)
  }
}

export function estadoVoz(): EstadoVoz {
  return estado
}

export function crearVoz(cargar: (v: BrowserWindow, pagina: 'grabacion') => void, o: NonNullable<typeof opciones>): void {
  opciones = o
  ventana = new BrowserWindow({
    width: ANCHO,
    height: ALTO,
    show: false,
    frame: false,
    transparent: true,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    hasShadow: false,
    focusable: true,
    title: t('Nodo de voz'),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      // Aislada (18/12, auditoría): el preload solo usa ipcRenderer y contextBridge.
      sandbox: true,
      // Escondida o sin foco, tiene que seguir grabando y contando.
      backgroundThrottling: false
    }
  })
  ventana.setAlwaysOnTop(true, 'pop-up-menu')
  ventana.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  ventana.webContents.on('will-navigate', (e) => e.preventDefault())
  // Como el cuadro de apuntar: una vez enseñada sin verse, para que la primera salga en su sitio.
  ventana.webContents.once('did-finish-load', () => {
    const v = ventana
    if (!v || v.isVisible()) return
    v.setOpacity(0)
    v.showInactive()
    v.hide()
    v.setOpacity(1)
  })
  cargar(ventana, 'grabacion')
}

/**
 * Con la app abierta, dentro de ella, bajo la calavera, como el cuadro de apuntar (18/12, él); si no, en el
 * centro de la pantalla del ratón. Sin quitar el foco a lo que se esté usando.
 */
function mostrarVentana(): void {
  if (!ventana) return
  const p = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea
  centro = centroBajoCalavera(ALTO) ?? { x: p.x + p.width / 2, y: p.y + p.height / 2 }
  const sitio = { x: Math.round(centro.x - ANCHO / 2), y: Math.round(centro.y - ALTO / 2), width: ANCHO, height: ALTO }
  ventana.setBounds(sitio)
  ventana.showInactive()
  ventana.setBounds(sitio)
}

/** El atajo y el botón: empezar a grabar, o parar si ya se graba. Mientras se procesa, no hace nada. */
export function alternarVoz(): void {
  if (!ventana) return
  if (estado.fase === 'grabando') return enviar('voz:parar')
  if (estado.fase !== 'quieta' && estado.fase !== 'hecha' && estado.fase !== 'error') return mostrarVentana()
  mostrarVentana()
  poner({ fase: 'grabando', desde: Date.now() })
  enviar('voz:grabar')
  // El modelo, si falta, se empieza a bajar ya, mientras se habla (sin Claude no hace falta).
  if (opciones?.usarClaude()) prepararModelo().catch(() => undefined)
}

/** Descartar lo que se está grabando (18/12, él): ni texto ni nodo; la ventanita se va. */
export function descartarVoz(): void {
  if (estado.fase === 'grabando') poner({ fase: 'quieta' })
}

/** La ventanita no ha podido grabar (sin micrófono, sin permiso, silencio…). */
export function falloVoz(mensaje: string): void {
  poner({ fase: 'error', mensaje })
}

export function cerrarAviso(): void {
  if (estado.fase === 'hecha' || estado.fase === 'error') poner({ fase: 'quieta' })
}

/** El modelo en disco: si no está, lo baja (una sola descarga aunque se pida varias veces). */
export function prepararModelo(): Promise<string> {
  if (!opciones) return Promise.reject(new Error(t('La voz no está lista.')))
  const carpeta = join(opciones.raiz, 'whisper')
  const ruta = join(carpeta, MODELO_VOZ.archivo)
  if (existsSync(ruta) && statSync(ruta).size === MODELO_VOZ.bytes) return Promise.resolve(ruta)
  if (descarga) return descarga
  descarga = bajarModelo(carpeta, ruta).finally(() => {
    descarga = null
  })
  return descarga
}

async function bajarModelo(carpeta: string, ruta: string): Promise<string> {
  mkdirSync(carpeta, { recursive: true })
  const parte = `${ruta}.part`
  enviar('voz:descarga', 0)
  // Parada sin llegar nada en un minuto (19/12), se corta: antes la voz y Telegram se quedaban esperando para siempre.
  const corte = new AbortController()
  let parada: ReturnType<typeof setTimeout> | undefined
  const vigilar = (): void => {
    clearTimeout(parada)
    parada = setTimeout(() => corte.abort(new Error(t('la descarga se ha parado'))), 60_000)
  }
  vigilar()
  let archivo: ReturnType<typeof createWriteStream> | undefined
  try {
    const r = await net.fetch(MODELO_VOZ.url, { signal: corte.signal })
    if (!r.ok || !r.body) throw new Error(t('código {codigo}', { codigo: r.status }))
    const total = Number(r.headers.get('content-length')) || MODELO_VOZ.bytes
    const hash = createHash('sha256')
    archivo = createWriteStream(parte)
    const escrito = archivo
    // Sin sitio en el disco o sin permiso (19/12): se corta, en vez de esperar para siempre a que escriba.
    escrito.once('error', (e) => corte.abort(e))
    const lector = r.body.getReader()
    let llevados = 0
    let ultimo = -1
    for (;;) {
      const { done, value } = await lector.read()
      if (done) break
      vigilar()
      hash.update(value)
      llevados += value.length
      if (!escrito.write(value))
        await new Promise<void>((ok, mal) => {
          const cortado = (): void => mal(corte.signal.reason instanceof Error ? corte.signal.reason : new Error(t('descarga cortada')))
          if (corte.signal.aborted) return cortado()
          corte.signal.addEventListener('abort', cortado, { once: true })
          escrito.once('drain', () => {
            corte.signal.removeEventListener('abort', cortado)
            ok()
          })
        })
      const pct = Math.floor((llevados / total) * 100)
      if (pct !== ultimo) enviar('voz:descarga', (ultimo = pct))
    }
    await new Promise<void>((ok, mal) => escrito.end((e?: Error | null) => (e ? mal(e) : ok())))
    if (hash.digest('hex') !== MODELO_VOZ.sha256) throw new Error(t('el archivo ha llegado dañado'))
    renameSync(parte, ruta)
    enviar('voz:descarga', null)
    return ruta
  } catch (e) {
    if (corte.signal.aborted) e = corte.signal.reason
    if (archivo && !archivo.closed) await new Promise<void>((ok) => archivo!.destroy().once('close', () => ok()))
    rmSync(parte, { force: true })
    enviar('voz:descarga', null)
    throw new Error(t('No se ha podido bajar el modelo de voz: {error}', { error: e instanceof Error ? e.message : String(e) }))
  } finally {
    clearTimeout(parada)
  }
}

/**
 * Un audio de fuera (los de Telegram son Ogg Opus, que Whisper no lee) en WAV
 * de 16 kHz y un canal: lo decodifica Chromium en una página en blanco,
 * escondida y aislada, que se cierra al acabar.
 */
export async function audioAWav(audio: Uint8Array): Promise<Uint8Array> {
  const v = new BrowserWindow({ show: false, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } })
  try {
    await v.loadURL('about:blank')
    const b64 = Buffer.from(audio).toString('base64')
    const salida = (await v.webContents.executeJavaScript(`(async () => {
      const bytes = Uint8Array.from(atob(${JSON.stringify(b64)}), (c) => c.charCodeAt(0))
      const leido = await new OfflineAudioContext(1, 1, ${MUESTREO}).decodeAudioData(bytes.buffer)
      const ctx = new OfflineAudioContext(1, Math.max(1, Math.ceil(leido.duration * ${MUESTREO})), ${MUESTREO})
      const fuente = ctx.createBufferSource()
      fuente.buffer = leido
      fuente.connect(ctx.destination)
      fuente.start()
      const f = (await ctx.startRendering()).getChannelData(0)
      const pcm = new Int16Array(f.length)
      for (let i = 0; i < f.length; i++) pcm[i] = Math.round(Math.max(-1, Math.min(1, f[i])) * 32767)
      const u8 = new Uint8Array(pcm.buffer)
      let s = ''
      for (let i = 0; i < u8.length; i += 32768) s += String.fromCharCode(...u8.subarray(i, i + 32768))
      return btoa(s)
    })()`)) as string
    const pcm = new Uint8Array(Buffer.from(salida, 'base64'))
    return aWav([new Int16Array(pcm.buffer, 0, pcm.length >> 1)])
  } finally {
    v.destroy()
  }
}

/** Pasa a texto un WAV con Whisper, en el equipo. */
export function transcribir(wav: Uint8Array, modelo: string, exe = join(carpetaWhisper(), process.platform === 'win32' ? 'whisper-cli.exe' : 'whisper-cli')): Promise<string> {
  if (!existsSync(exe)) return Promise.reject(new Error(t('Falta Whisper: reinstala BRAIN II.')))
  const tmp = join(tmpdir(), `brain-ii-voz-${randomBytes(4).toString('hex')}.wav`)
  writeFileSync(tmp, wav)
  const hilos = String(Math.max(1, Math.min(16, availableParallelism())))
  // Whisper escucha en el idioma de la app (21/12/2026; antes, siempre en español).
  const args = ['-m', modelo, '-f', tmp, '-l', idioma(), '-t', hilos, '-nt', '-np', '--prompt', 'BRAIN II, Claude.']
  // Si se cuelga (modelo dañado, poca memoria), no se espera para siempre: tres veces lo que dura el audio, y un minuto.
  const limite = 60_000 + 3 * Math.round((wav.length / (MUESTREO * 2)) * 1000)
  let reloj: NodeJS.Timeout | undefined
  let hijo: ReturnType<typeof spawn> | undefined
  return new Promise<string>((resolve, reject) => {
    hijo = spawn(exe, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
    whispers.add(hijo)
    reloj = setTimeout(() => {
      hijo?.kill()
      reject(new Error(t('Whisper tarda demasiado: se ha parado.')))
    }, limite)
    let out = ''
    let err = ''
    hijo.stdout!.setEncoding('utf8').on('data', (d: string) => (out += d))
    hijo.stderr!.setEncoding('utf8').on('data', (d: string) => (err += d))
    hijo.on('error', (e) => reject(new Error(t('No se ha podido abrir Whisper: {error}', { error: e.message }))))
    hijo.on('close', (codigo) => {
      if (codigo === 0) return resolve(limpiarTranscripcion(out))
      console.error('[voz] whisper', codigo, err.slice(-2000))
      reject(new Error(t('Whisper no ha podido pasar el audio a texto.')))
    })
  }).finally(() => {
    clearTimeout(reloj)
    if (hijo) whispers.delete(hijo)
    rmSync(tmp, { force: true })
  })
}

/**
 * Lo grabado, de la ventanita: el WAV para Whisper (el audio no se guarda).
 * Se pasa a texto en el PC y, con Claude, se resume; sin Claude, o si el
 * resumen falla, se guarda lo dicho tal cual.
 */
export async function recibirAudio(audio: Uint8Array, wav: Uint8Array, _duracion: number): Promise<void> {
  if (!opciones || estado.fase !== 'grabando') return
  // Lo dicho cuenta desde que se grabó (19/12, «Recordatorios por voz»): pasarlo a texto y resumirlo lleva un rato,
  // y grabado a las 23:59, «mañana» no puede pasar a ser pasado mañana.
  const grabado = new Date()
  const { carpetaClaude, guardar, usarClaude, rescatar } = opciones
  try {
    let texto: string
    try {
      poner({ fase: descarga ? 'esperando' : 'transcribiendo' })
      const modelo = await prepararModelo()
      poner({ fase: 'transcribiendo' })
      texto = await transcribir(wav, modelo)
    } catch (e) {
      // Sin red la primera vez (no baja el modelo) o Whisper falla: lo grabado no se pierde.
      if (audio.length === 0) throw e
      console.error('[voz] sin pasar a texto; se guarda el audio', e)
      rescatar(audio)
      // Cortos en la píldora (20/12, él: «salen en el centro con el texto muy largo»): lo dicho, en su nodo.
      return poner({ fase: 'hecha', nota: t('Sin pasar a texto: el audio, en una nota') })
    }
    if (!texto) throw new Error(t('No se ha oído nada.'))
    // «Recordatorio, …»: se guarda lo de detrás y avisa solo, una hora antes (a las 9:00 si no dice la hora). Sin decirlo (17/12): si es una
    // cita («tengo dentista el 30 a las 7»), también; lo dice Claude al resumir o, sin Claude, que diga la hora.
    const recordatorio = leerRecordatorio(texto)
    const dicho = recordatorio ?? texto
    let nota = recortarNota(dicho)
    let cita = !usarClaude() && DICE_HORA.test(dicho)
    if (recordatorio === null) {
      // Si dice varias cosas, un nodo por idea (19/12, él: «si una nota de audio es muy larga, que se separe
      // en varios nodos»). Con «Recordatorio» delante es uno solo, como siempre.
      // Sin Claude, o si falla, lo dicho entero en trozos (19/12): antes se guardaban los primeros 140 caracteres
      // y lo demás se perdía.
      const enTrozos = (): Array<{ nota: string; cita: boolean }> => partirEnNotas(dicho).map((n) => ({ nota: n, cita: DICE_HORA.test(n) }))
      if (usarClaude()) poner({ fase: 'resumiendo' })
      const nodos = usarClaude()
        ? await resumirEnNodos(dicho, carpetaClaude).catch((e: unknown) => {
            console.error('[resumir]', e)
            return enTrozos()
          })
        : enTrozos()
      if (nodos.length > 1) {
        nodos.forEach((n, k) => {
          // Solo el último arranca el ordenado: así van todos juntos en una pasada.
          const ultimo = k === nodos.length - 1
          const evento = n.cita ? buscarAviso(n.nota, grabado) : null
          guardar(n.nota, grabado, evento ? { evento, conHora: diceHora(n.nota) } : undefined, ultimo)
        })
        return poner({ fase: 'hecha', nota: tn(nodos.length, 'Guardado · {n} nodo', 'Guardado · {n} nodos') })
      }
      nota = nodos[0].nota
      cita = nodos[0].cita
    } else if (usarClaude()) {
      poner({ fase: 'resumiendo' })
      const r = await resumirVoz(dicho, carpetaClaude).catch((e: unknown) => {
        console.error('[resumir]', e)
        return { nota, cita: DICE_HORA.test(dicho) }
      })
      nota = r.nota
      cita = r.cita
    }
    // La fecha, mejor de lo dicho tal cual que del resumen.
    const deDicho = recordatorio !== null || cita ? buscarAviso(dicho, grabado) : null
    const cuando = recordatorio !== null || cita ? (deDicho ?? buscarAviso(nota, grabado)) : null
    if (recordatorio === null && !cuando) {
      guardar(nota, grabado)
      return poner({ fase: 'hecha', nota: t('Guardado como nodo') })
    }
    const evento = cuando
    const conHora = diceHora(deDicho ? dicho : nota)
    guardar(nota, grabado, { evento, conHora })
    const aviso = evento ? avisoDeCita(evento, conHora) : null
    poner({ fase: 'hecha', nota: aviso ? t('Recordatorio · aviso {cuando}', { cuando: textoAvisoCorto(aviso) }) : evento ? t('Recordatorio · sin aviso, ya no da tiempo') : t('En Recordatorios') })
  } catch (e) {
    poner({ fase: 'error', mensaje: e instanceof Error ? e.message : String(e) })
  }
}

export function cerrarVoz(): void {
  for (const w of whispers) w.kill()
  ventana?.destroy()
  ventana = null
}
