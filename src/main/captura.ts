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
import { AtajoGlobal } from './atajo'
import { join } from 'node:path'
import { hayMenuAbierto, menuDeTexto } from './ortografia'
import { t } from '@shared/i18n'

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
const ZONA_CLASIFICAR = 60
const HUECO = 12

let ventana: BrowserWindow | null = null
/** Lo que se hace cada vez que el cuadro se esconde (19/12: empezar a ordenar lo apuntado seguido). */
let alEsconder: () => void = () => undefined
export function alEsconderCaptura(fn: () => void): void {
  alEsconder = fn
}
/** La ventana de la galaxia, si existe. */
let principal: () => BrowserWindow | null = () => null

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
    title: t('Nuevo nodo'),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      // Aislada (18/12, auditoría): el preload solo usa ipcRenderer y contextBridge.
      sandbox: true,
      spellcheck: true
    }
  })
  ventana.setAlwaysOnTop(true, 'pop-up-menu')
  ventana.on('hide', () => alEsconder())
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
 * Con la galaxia abierta, el centro de algo de `alto` píxeles puesto como el cuadro: bajo la calavera,
 * sin tapar Clasificar. Con ella minimizada o en la bandeja, null (18/12: la ventanita de voz, igual).
 */
export function centroBajoCalavera(alto: number): { x: number; y: number } | null {
  const g = principal()
  if (!g || g.isDestroyed() || !g.isVisible() || g.isMinimized()) return null
  const c = g.getContentBounds()
  const k = Math.min(c.width / LIENZO.ancho, c.height / LIENZO.alto)
  const pie = (c.height - LIENZO.alto * k) / 2 + LIENZO.pieCalavera * k
  const arriba = Math.min(pie + HUECO, c.height - ZONA_CLASIFICAR - HUECO - alto)
  return { x: c.x + c.width / 2, y: c.y + Math.max(HUECO, arriba) + alto / 2 }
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
  // Y otra vez ya enseñada, por si Windows no ha hecho caso a la de antes; y un
  // poco después, por si la ha movido al enseñarla (salía arriba a la izquierda).
  ventana.setBounds(sitio)
  for (const ms of [0, 50, 150]) {
    setTimeout(() => {
      const b = ventana?.getBounds()
      if (b && ventana?.isVisible() && (b.x !== sitio.x || b.y !== sitio.y)) ventana.setBounds(sitio)
    }, ms)
  }
  ventana.focus()
  ventana.webContents.send('captura:mostrar')
}

export function esconderCaptura(): void {
  ventana?.hide()
}

/** El atajo de apuntar: saca el cuadro, o lo esconde si ya está. */
export const atajoNota = new AtajoGlobal(() => {
  if (ventana?.isVisible()) esconderCaptura()
  else mostrarCaptura()
})

export function cerrarCaptura(): void {
  globalShortcut.unregisterAll()
  ventana?.destroy()
  ventana = null
}
