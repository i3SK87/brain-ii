/**
 * El cuadro de apuntar: una ventana sin marco que flota encima de todo: bajo
 * la calavera si la galaxia está abierta, o en el centro de la pantalla. Se crea al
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
/**
 * Dónde está la caja visible dentro de su ventana transparente (el resto es
 * margen para la sombra). Medido en `estilos.css`: `.cuadro`.
 */
const CAJA = { izq: 24, arriba: 20, ancho: 653, alto: 183 }
/**
 * La galaxia se pinta en un lienzo de 1280 × 800 que se escala para caber
 * (como `preserveAspectRatio="xMidYMid meet"`). La calavera acaba a 482 de
 * alto en ese lienzo: 400 de centro más 82 de media calavera.
 */
const LIENZO = { ancho: 1280, alto: 800, pieCalavera: 482 }
/** Lo que ocupa abajo la zona de Clasificar (botón, su texto y margen), en píxeles: el cuadro no la tapa. */
const ZONA_CLASIFICAR = 120
const HUECO = 12

let ventana: BrowserWindow | null = null
/** La ventana de la galaxia, si existe. */
let principal: () => BrowserWindow | null = () => null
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
  // La primera vez que se enseñaba salía arriba a la izquierda; las siguientes, bien.
  // Así, al cargar se enseña y se esconde una vez sin que se vea, y la primera de
  // verdad ya es «la segunda».
  ventana.webContents.once('did-finish-load', () => {
    const v = ventana
    if (!v || v.isVisible()) return
    v.setOpacity(0)
    v.showInactive()
    v.hide()
    v.setOpacity(1)
  })
  cargar(ventana, 'captura')
}

export function fijarPrincipal(fn: () => BrowserWindow | null): void {
  principal = fn
}

/**
 * Con la galaxia abierta, el cuadro sale centrado bajo la calavera; con ella
 * minimizada o en la bandeja, en el centro de la pantalla donde está el ratón.
 */
export function mostrarCaptura(): void {
  if (!ventana) return
  const g = principal()
  let x: number
  let y: number
  if (g && !g.isDestroyed() && g.isVisible() && !g.isMinimized()) {
    // Centrado y justo bajo la calavera; si no cabe, sube lo justo para no tapar Clasificar.
    const c = g.getContentBounds()
    const k = Math.min(c.width / LIENZO.ancho, c.height / LIENZO.alto)
    const pie = (c.height - LIENZO.alto * k) / 2 + LIENZO.pieCalavera * k
    const arriba = Math.min(pie + HUECO, c.height - ZONA_CLASIFICAR - HUECO - CAJA.alto)
    x = c.x + c.width / 2 - (CAJA.izq + CAJA.ancho / 2)
    y = c.y + Math.max(HUECO, arriba) - CAJA.arriba
  } else {
    const p = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea
    x = p.x + p.width / 2 - (CAJA.izq + CAJA.ancho / 2)
    y = p.y + p.height / 2 - (CAJA.arriba + CAJA.alto / 2)
  }
  const sitio = { x: Math.round(x), y: Math.round(y), width: ANCHO, height: ALTO }
  ventana.setBounds(sitio)
  ventana.show()
  // Y otra vez ya enseñada, por si Windows no ha hecho caso a la de antes.
  ventana.setBounds(sitio)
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
