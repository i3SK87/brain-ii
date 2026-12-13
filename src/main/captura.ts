/**
 * El cuadro de Ctrl+Alt+N: una ventana sin marco que flota encima de todo, en
 * el monitor donde está el ratón, a un tercio de la altura. Se crea al
 * arrancar y se esconde, para que salga al instante.
 *
 * Ctrl+Enter guarda y la esconde; Esc la esconde sin guardar. Si se pincha en
 * otra ventana, también se esconde, pero lo escrito se queda para la próxima.
 */
import { BrowserWindow, globalShortcut, screen } from 'electron'
import { join } from 'node:path'

const ANCHO = 700
const ALTO = 280
export const ACELERADOR = 'Control+Alt+N'

let ventana: BrowserWindow | null = null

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
      spellcheck: false
    }
  })
  ventana.setAlwaysOnTop(true, 'pop-up-menu')
  ventana.on('blur', () => ventana?.hide())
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

/** Ctrl+Alt+N desde cualquier sitio. Si otro programa ya lo tiene, devuelve false. */
export function registrarAtajo(): boolean {
  return globalShortcut.register(ACELERADOR, () => {
    if (ventana?.isVisible()) esconderCaptura()
    else mostrarCaptura()
  })
}

export function cerrarCaptura(): void {
  globalShortcut.unregisterAll()
  ventana?.destroy()
  ventana = null
}
