/**
 * Las notas de voz. Con su atajo empieza a grabar y sale una ventanita arriba
 * con el tiempo y un botón de parar; con el atajo otra vez (o el botón) para.
 * Entonces Whisper lo pasa a texto en el propio equipo, Claude Code lo resume
 * en una nota de 140 caracteres y la nota se guarda sin clasificar, como una
 * escrita. La grabación y la transcripción no se guardan.
 *
 * Whisper va en el instalador (`resources/whisper`); su modelo, unos 550 MB,
 * se baja la primera vez que se graba, mientras se habla.
 */
import { app, BrowserWindow, net, screen } from 'electron'
import { spawn } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import { createWriteStream, existsSync, mkdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { availableParallelism, tmpdir } from 'node:os'
import { join } from 'node:path'
import { limpiarTranscripcion, type EstadoVoz } from '@shared/voz'
import { AtajoGlobal } from './atajo'
import { resumir } from './resumir'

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
const ANCHO = 460
const ALTO = 62
const ALTO_LARGO = 104
/** Lo que se queda «Nota guardada» a la vista antes de irse, y un error. */
const DURA_HECHA = 4000
const DURA_ERROR = 9000

let ventana: BrowserWindow | null = null
let estado: EstadoVoz = { fase: 'quieta' }
let descarga: Promise<string> | null = null
let ocultar: ReturnType<typeof setTimeout> | null = null
let whisper: ReturnType<typeof spawn> | null = null
let opciones: { raiz: string; carpetaClaude: string; guardar: (texto: string) => void } | null = null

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
  if (ventana && !ventana.isDestroyed()) {
    const [x, y] = ventana.getPosition()
    ventana.setBounds({ x, y, width: ANCHO, height: e.fase === 'hecha' || e.fase === 'error' ? ALTO_LARGO : ALTO })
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
    title: 'Nota de voz',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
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

/** Arriba en el centro de la pantalla del ratón, sin quitar el foco a lo que se esté usando. */
function mostrarVentana(): void {
  if (!ventana) return
  const p = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea
  const sitio = { x: Math.round(p.x + p.width / 2 - ANCHO / 2), y: p.y + 8, width: ANCHO, height: ALTO }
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
  // El modelo, si falta, se empieza a bajar ya, mientras se habla.
  prepararModelo().catch(() => undefined)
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
  if (!opciones) return Promise.reject(new Error('La voz no está lista.'))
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
  try {
    const r = await net.fetch(MODELO_VOZ.url)
    if (!r.ok || !r.body) throw new Error(`código ${r.status}`)
    const total = Number(r.headers.get('content-length')) || MODELO_VOZ.bytes
    const hash = createHash('sha256')
    const archivo = createWriteStream(parte)
    const lector = r.body.getReader()
    let llevados = 0
    let ultimo = -1
    for (;;) {
      const { done, value } = await lector.read()
      if (done) break
      hash.update(value)
      llevados += value.length
      if (!archivo.write(value)) await new Promise<void>((ok) => archivo.once('drain', () => ok()))
      const pct = Math.floor((llevados / total) * 100)
      if (pct !== ultimo) enviar('voz:descarga', (ultimo = pct))
    }
    await new Promise<void>((ok, mal) => archivo.end((e?: Error | null) => (e ? mal(e) : ok())))
    if (hash.digest('hex') !== MODELO_VOZ.sha256) throw new Error('el archivo ha llegado dañado')
    renameSync(parte, ruta)
    enviar('voz:descarga', null)
    return ruta
  } catch (e) {
    rmSync(parte, { force: true })
    enviar('voz:descarga', null)
    throw new Error(`No se ha podido bajar el modelo de voz: ${e instanceof Error ? e.message : String(e)}`)
  }
}

/** Pasa a texto un WAV con Whisper, en el equipo. */
export function transcribir(wav: Uint8Array, modelo: string, exe = join(carpetaWhisper(), 'whisper-cli.exe')): Promise<string> {
  if (!existsSync(exe)) return Promise.reject(new Error('Falta Whisper: reinstala BRAIN II.'))
  const tmp = join(tmpdir(), `brain-ii-voz-${randomBytes(4).toString('hex')}.wav`)
  writeFileSync(tmp, wav)
  const hilos = String(Math.max(1, Math.min(16, availableParallelism())))
  const args = ['-m', modelo, '-f', tmp, '-l', 'es', '-t', hilos, '-nt', '-np', '--prompt', 'BRAIN II, Claude.']
  return new Promise<string>((resolve, reject) => {
    const hijo = spawn(exe, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
    whisper = hijo
    let out = ''
    let err = ''
    hijo.stdout!.setEncoding('utf8').on('data', (d: string) => (out += d))
    hijo.stderr!.setEncoding('utf8').on('data', (d: string) => (err += d))
    hijo.on('error', (e) => reject(new Error(`No se ha podido abrir Whisper: ${e.message}`)))
    hijo.on('close', (codigo) => {
      if (codigo === 0) return resolve(limpiarTranscripcion(out))
      console.error('[voz] whisper', codigo, err.slice(-2000))
      reject(new Error('Whisper no ha podido pasar el audio a texto.'))
    })
  }).finally(() => {
    whisper = null
    rmSync(tmp, { force: true })
  })
}

/** Lo grabado, de la ventanita: a texto, a nota, y guardada. */
export async function recibirAudio(wav: Uint8Array): Promise<void> {
  if (!opciones || estado.fase !== 'grabando') return
  const { carpetaClaude, guardar } = opciones
  try {
    poner({ fase: descarga ? 'esperando' : 'transcribiendo' })
    const modelo = await prepararModelo()
    poner({ fase: 'transcribiendo' })
    const texto = await transcribir(wav, modelo)
    if (!texto) throw new Error('No se ha oído nada.')
    poner({ fase: 'resumiendo' })
    const nota = await resumir(texto, carpetaClaude)
    guardar(nota)
    poner({ fase: 'hecha', nota })
  } catch (e) {
    poner({ fase: 'error', mensaje: e instanceof Error ? e.message : String(e) })
  }
}

export function cerrarVoz(): void {
  whisper?.kill()
  ventana?.destroy()
  ventana = null
}
