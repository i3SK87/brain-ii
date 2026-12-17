import { app, BrowserWindow, Menu, Notification, Tray, session, shell } from 'electron'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { Almacen } from './almacen'
import { registrarIpc } from './ipc'
import { iniciarActualizaciones } from './actualizaciones'
import { atajoNota, cerrarCaptura, crearCaptura, fijarPrincipal, mostrarCaptura } from './captura'
import { atajoVoz, cerrarVoz, crearVoz } from './voz'
import { AlmacenAjustes } from './ajustes'
import { iniciarAvisos } from './avisos'
import { iniciarCalendario, pedirSincronizacion } from './calendario'
import { cerrarTelegram, iniciarTelegram } from './telegram'
import { menuDeTexto, prepararCorrector } from './ortografia'
import { aTexto } from '@shared/atajos'
import { arrancarConElSistema } from './arranque'
import { permisoConcedido } from './permisos'

const FONDO = '#0b0b0d'
const NOMBRE = 'BRAIN II'
// En Linux no hay .ico: la ventana, la bandeja y los avisos van con el PNG.
const rutaIcono = join(__dirname, process.platform === 'win32' ? '../../resources/icon.ico' : '../../resources/icon.png')
/** Que la notificación de la versión nueva no se pierda mientras sigue en pantalla. */
let avisoVersion: Notification | null = null

let ventana: BrowserWindow | null = null
/** La nota que abrir cuando la galaxia acabe de cargar (de un aviso pulsado con ella cerrada). */
let porAbrir: string | null = null
let bandeja: Tray | null = null
/** Solo se cierra de verdad al salir desde la bandeja, al actualizar o al apagar Windows. */
let saliendo = false

/** Arranca con Windows, escondida en la bandeja; abierta a mano, se ve. */
const EN_BANDEJA = '--bandeja'
const arrancaEscondida = process.argv.includes(EN_BANDEJA)

/** Carga una de las páginas: la galaxia (`index`), el cuadro de apuntar (`captura`) o la ventanita de grabar (`grabacion`). */
function cargar(v: BrowserWindow, pagina: 'index' | 'captura' | 'grabacion'): void {
  if (!app.isPackaged && process.env['ELECTRON_RENDERER_URL']) {
    void v.loadURL(`${process.env['ELECTRON_RENDERER_URL']}/${pagina}.html`)
  } else {
    void v.loadFile(join(__dirname, `../renderer/${pagina}.html`))
  }
}

function crearVentana(): void {
  ventana = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 360,
    minHeight: 560,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: FONDO,
    title: NOMBRE,
    ...(existsSync(rutaIcono) ? { icon: rutaIcono } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: true
    }
  })
  menuDeTexto(ventana)

  ventana.on('ready-to-show', () => ventana?.show())
  // La X la esconde en la bandeja: el atajo tiene que seguir funcionando.
  ventana.on('close', (e) => {
    if (saliendo) return
    e.preventDefault()
    ventana?.hide()
  })
  ventana.on('session-end', () => {
    saliendo = true
  })
  ventana.on('closed', () => {
    ventana = null
  })
  ventana.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  ventana.webContents.on('will-navigate', (e) => e.preventDefault())
  cargar(ventana, 'index')
}

/** Saca la galaxia con una nota abierta (al pulsar su aviso). */
function abrirNota(id: string): void {
  if (ventana && !ventana.webContents.isLoading()) ventana.webContents.send('ideas:abrir', id)
  else porAbrir = id
  mostrar()
}

/** Saca la galaxia: la crea si aún no existe (arrancó en la bandeja). */
function mostrar(): void {
  if (!ventana) return crearVentana()
  if (ventana.isMinimized()) ventana.restore()
  ventana.show()
  ventana.focus()
}

/** El menú de la bandeja, con el atajo de ahora. Se rehace al cambiarlo. */
function menuBandeja(): void {
  if (!bandeja) return
  const { acelerador, activo } = atajoNota.estado()
  bandeja.setToolTip(activo ? `${NOMBRE} · ${aTexto(acelerador)} para apuntar` : NOMBRE)
  bandeja.setContextMenu(
    Menu.buildFromTemplate([
      { label: activo ? `Apuntar una idea\t${aTexto(acelerador)}` : 'Apuntar una idea', click: mostrarCaptura },
      { label: `Abrir ${NOMBRE}`, click: mostrar },
      { type: 'separator' },
      {
        label: 'Salir',
        click: () => {
          saliendo = true
          app.quit()
        }
      }
    ])
  )
}

function crearBandeja(): void {
  bandeja = new Tray(rutaIcono)
  menuBandeja()
  bandeja.on('click', mostrar)
}

// En Linux con Wayland, los atajos globales pasan por el portal del escritorio.
if (process.platform === 'linux') app.commandLine.appendSwitch('enable-features', 'GlobalShortcutsPortal')

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  // Abrirla otra vez (desde Inicio, por ejemplo) saca la que ya está en la bandeja.
  app.on('second-instance', () => mostrar())

  app.whenReady().then(() => {
    if (process.platform === 'win32') app.setAppUserModelId('com.brainii.desktop')
    const datos = app.getPath('userData')
    const almacen = new Almacen(datos)
    const ajustes = new AlmacenAjustes(datos)
    // Una carpeta vacía para que Claude Code no cargue instrucciones de ningún proyecto.
    const carpetaClaude = join(datos, 'claude')
    const trasGuardar = registrarIpc(almacen, ajustes, carpetaClaude, menuBandeja, () => {
      const id = porAbrir
      porAbrir = null
      return id
    })
    // El micrófono (solo audio) y escribir en el portapapeles (los botones de Copiar),
    // solo para las páginas propias (todas son locales). Lo demás, no.
    session.defaultSession.setPermissionRequestHandler((_wc, permiso, responder, detalles) => {
      const tipos = 'mediaTypes' in detalles ? (detalles.mediaTypes ?? []) : []
      responder(permisoConcedido(permiso, tipos))
    })

    if (app.isPackaged) arrancarConElSistema(EN_BANDEJA)
    prepararCorrector()
    crearCaptura(cargar)
    crearVoz(cargar, {
      raiz: datos,
      carpetaClaude,
      guardar: (texto, recordatorio) => {
        const idea = almacen.guardarVoz(texto, new Date(), recordatorio)
        for (const v of BrowserWindow.getAllWindows()) if (!v.isDestroyed()) v.webContents.send('galaxia:cambio')
        trasGuardar()
        return idea
      },
      elegirAviso: (id, antes) => {
        const idea = almacen.elegirAviso(id, antes)
        for (const v of BrowserWindow.getAllWindows()) if (!v.isDestroyed()) v.webContents.send('galaxia:cambio')
        return idea
      },
      usarClaude: () => ajustes.get().usarClaude
    })
    iniciarTelegram({
      raiz: datos,
      carpetaClaude,
      guardar: (texto, fecha, recordatorio) => {
        const idea = recordatorio ? almacen.guardarVoz(texto, fecha, recordatorio, 'telegram') : almacen.guardar(texto, fecha, undefined, 'telegram')
        for (const v of BrowserWindow.getAllWindows()) if (!v.isDestroyed()) v.webContents.send('galaxia:cambio')
        trasGuardar()
        return idea
      },
      adjuntar: (id, nombre, datos) => {
        almacen.adjuntar(id, nombre, datos)
        for (const v of BrowserWindow.getAllWindows()) if (!v.isDestroyed()) v.webContents.send('galaxia:cambio')
      },
      usarClaude: () => ajustes.get().usarClaude,
      avisar: (e) => {
        for (const v of BrowserWindow.getAllWindows()) if (!v.isDestroyed()) v.webContents.send('telegram:cambio', e)
      }
    })
    fijarPrincipal(() => ventana)
    const { atajo, atajoVoz: deVoz } = ajustes.get()
    if (!atajoNota.poner(atajo)) console.error(`[atajo] ${atajo} lo tiene otro programa`)
    if (!atajoVoz.poner(deVoz)) console.error(`[atajo] ${deVoz} lo tiene otro programa`)
    crearBandeja()
    // Escondida, la galaxia no se crea hasta que se abre: no gasta en la bandeja.
    if (!arrancaEscondida) crearVentana()
    iniciarActualizaciones(
      (e) => ventana?.webContents.send('actualizacion:cambio', e),
      // Arrancada en la bandeja, el botón de la ventana no se ve: una notificación lo dice.
      (version) => {
        if (!Notification.isSupported() || (ventana && !ventana.isDestroyed() && ventana.isVisible())) return
        const n = new Notification({ title: 'BRAIN II', body: `Versión ${version} disponible. Pulsa para actualizar.`, ...(existsSync(rutaIcono) ? { icon: rutaIcono } : {}) })
        avisoVersion = n
        n.on('click', () => mostrar())
        n.on('close', () => (avisoVersion = avisoVersion === n ? null : avisoVersion))
        n.show()
      }
    )
    iniciarAvisos(almacen, rutaIcono, abrirNota, () => !!ventana && !ventana.isDestroyed() && ventana.isVisible() && ventana.isFocused())
    // Los recordatorios, también en Google Calendar (si está conectado).
    iniciarCalendario(datos, almacen, (e) => {
      for (const v of BrowserWindow.getAllWindows()) if (!v.isDestroyed()) v.webContents.send('calendario:cambio', e)
    })
    almacen.alCambiarNota = pedirSincronizacion
    // Sin botón de Clasificar: lo que se quedara sin clasificar (un fallo, sin conexión) se reintenta al arrancar.
    trasGuardar()
  })

  app.on('window-all-closed', () => {
    app.quit()
  })

  app.on('before-quit', () => {
    saliendo = true
  })

  app.on('will-quit', () => {
    cerrarVoz()
    cerrarTelegram()
    cerrarCaptura()
  })
}

// Por si algo intentara abrir una ventana nueva.
app.on('web-contents-created', (_e, contenidos) => {
  contenidos.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url)
    return { action: 'deny' }
  })
})
