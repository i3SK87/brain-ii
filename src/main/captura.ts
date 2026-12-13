/**
 * El cuadro de Ctrl+Alt+N: una ventana sin marco que flota encima de todo, en
 * el monitor donde está el ratón, a un tercio de la altura. Se crea al
 * arrancar y se esconde, para que salga al instante.
 *
 * El atajo se puede cambiar desde la galaxia (se guarda en los ajustes).
 * Ctrl+Enter guarda y la esconde; Esc la esconde sin guardar. Si se pincha en
 * otra ventana, también se esconde, pero lo escrito se queda para la próxima.
 */
import { BrowserWindow, globalShortcut, screen } from 'electron'
import { join } from 'node:path'
import { hayMenuAbierto, menuDeTexto } from './ortografia'

const ANCHO = 700
const ALTO = 280

let ventana: BrowserWindow | null = null
/** El atajo puesto ahora, y si Windows lo ha dado por bueno. */
let atajo = ''
let atajoActivo = false

export function crearCaptura(cargar: (v: BrowserWindow, pagina: 'captura') => void): void {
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
    title: 'Apuntar una idea',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: true
    }
  })
  ventana.setAlwaysOnTop(true, 'pop-up-menu')
  ventana.on('blur', () => {
    if (!hayMenuAbierto()) ventana?.hide()
  })
  menuDeTexto(ventana)
  ventana.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  ventana.webContents.on('will-navigate', (e) => e.preventDefault())
  cargar(ventana, 'captura')
}

export function mostrarCaptura(): void {
  if (!ventana) return
  const pantalla = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea
  ventana.setBounds({
    x: Math.round(pantalla.x + (pantalla.width - ANCHO) / 2),
    y: Math.round(pantalla.y + pantalla.height * 0.22),
    width: ANCHO,
    height: ALTO
  })
  ventana.show()
  ventana.focus()
  ventana.webContents.send('captura:mostrar')
}

export function esconderCaptura(): void {
  ventana?.hide()
}

const alPulsar = (): void => {
  if (ventana?.isVisible()) esconderCaptura()
  else mostrarCaptura()
}

function registrar(acelerador: string): boolean {
  try {
    return globalShortcut.register(acelerador, alPulsar)
  } catch {
    // Electron lanza si el acelerador no es válido.
    return false
  }
}

/** El atajo desde cualquier sitio. Si otro programa ya lo tiene, se queda inactivo. */
export function registrarAtajo(acelerador: string): boolean {
  if (atajo && atajoActivo) globalShortcut.unregister(atajo)
  atajo = acelerador
  atajoActivo = registrar(acelerador)
  return atajoActivo
}

/**
 * Cambiar el atajo. Si el nuevo no se puede registrar (lo tiene otro programa
 * o no es válido), se vuelve a poner el de antes y devuelve false.
 */
export function cambiarAtajo(nuevo: string): boolean {
  const anterior = atajo
  if (anterior && atajoActivo) globalShortcut.unregister(anterior)
  if (registrar(nuevo)) {
    atajo = nuevo
    atajoActivo = true
    return true
  }
  atajoActivo = anterior ? registrar(anterior) : false
  return false
}

/** Mientras se graba un atajo nuevo, el viejo no debe saltar. */
export function pausarAtajo(pausa: boolean): void {
  if (!atajo) return
  if (pausa && atajoActivo) {
    globalShortcut.unregister(atajo)
    atajoActivo = false
  } else if (!pausa && !atajoActivo) {
    atajoActivo = registrar(atajo)
  }
}

export function estadoAtajo(): { acelerador: string; activo: boolean } {
  return { acelerador: atajo, activo: atajoActivo }
}

export function cerrarCaptura(): void {
  globalShortcut.unregisterAll()
  ventana?.destroy()
  ventana = null
}
