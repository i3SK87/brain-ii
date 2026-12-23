import { app, BrowserWindow, Menu, Notification, Tray, dialog, nativeImage, session, shell, systemPreferences } from 'electron'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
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
import { categoriasConCodigo, cerrarRepaso, iniciarRepaso } from './repaso'
import { menuDeTexto, prepararCorrector } from './ortografia'
import { aTexto } from '@shared/atajos'
import { arrancarConElSistema } from './arranque'
import { permisoConcedido } from './permisos'
import { rotosApartados } from './rotos'
import { ARCHIVO_VERSION, esMasVieja } from '@shared/version'
import { aplicarIdioma, registrarIdioma } from './idioma'
import { locale, t } from '@shared/i18n'

/**
 * Una copia de BRAIN II más vieja que la que abrió los datos por última vez no los abre (18/12):
 * reescribiría notas y nexos sin lo que no conoce. Pasó al apagar el PC a la fuerza a mitad de
 * una actualización: volvió a arrancar la versión de antes. Solo la app instalada lo mira y lo apunta.
 */
function versionDeLosDatos(datos: string): boolean {
  if (!app.isPackaged) return true
  const ruta = join(datos, ARCHIVO_VERSION)
  let ultima = ''
  try {
    ultima = String((JSON.parse(readFileSync(ruta, 'utf8')) as { version?: unknown }).version ?? '')
  } catch {
    // Sin archivo (o roto): se apunta esta.
  }
  const esta = app.getVersion()
  if (ultima && esMasVieja(esta, ultima)) {
    const r = dialog.showMessageBoxSync({
      type: 'warning',
      title: 'BRAIN II',
      message: t('Esta copia de BRAIN II ({esta}) es más vieja que la que abrió tus datos la última vez ({ultima}).', { esta, ultima }),
      detail: t('Para no estropearlos, no se abre. Instala la última versión y ábrela otra vez.'),
      buttons: [t('Descargar la última'), t('Salir')],
      defaultId: 0,
      cancelId: 1
    })
    if (r === 0) void shell.openExternal('https://github.com/i3SK87/brain-ii/releases/latest')
    return false
  }
  if (ultima !== esta) {
    try {
      writeFileSync(ruta, JSON.stringify({ version: esta }) + '\n', 'utf8')
    } catch (e) {
      console.error('[datos] no se ha podido apuntar la versión', e)
    }
  }
  return true
}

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
      // Aislada (18/12, auditoría): el preload solo usa ipcRenderer y contextBridge.
      sandbox: true,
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
  bandeja.setToolTip(activo ? t('{nombre} · {atajo} para apuntar', { nombre: NOMBRE, atajo: aTexto(acelerador) }) : NOMBRE)
  bandeja.setContextMenu(
    Menu.buildFromTemplate([
      { label: activo ? `${t('Apuntar una idea')}\t${aTexto(acelerador)}` : t('Apuntar una idea'), click: mostrarCaptura },
      { label: t('Abrir {nombre}', { nombre: NOMBRE }), click: mostrar },
      { type: 'separator' },
      {
        label: t('Salir'),
        click: () => {
          saliendo = true
          app.quit()
        }
      }
    ])
  )
}

function crearBandeja(): void {
  // La barra de menús del Mac no encoge el icono: hay que dárselo pequeño. Y al pulsarlo sale su menú.
  const enMac = process.platform === 'darwin'
  bandeja = new Tray(enMac ? nativeImage.createFromPath(rutaIcono).resize({ width: 18, height: 18 }) : rutaIcono)
  menuBandeja()
  if (!enMac) bandeja.on('click', mostrar)
}

// En Linux con Wayland, los atajos globales pasan por el portal del escritorio.
if (process.platform === 'linux') app.commandLine.appendSwitch('enable-features', 'GlobalShortcutsPortal')

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  // Abrirla otra vez (desde Inicio, por ejemplo) saca la que ya está en la bandeja.
  app.on('second-instance', () => mostrar())
  // En Mac, pulsar su icono del Dock.
  app.on('activate', () => app.isReady() && mostrar())

  app.whenReady().then(() => {
    if (process.platform === 'win32') app.setAppUserModelId('com.brainii.desktop')
    const datos = app.getPath('userData')
    // Los ajustes, lo primero: el idioma tiene que estar puesto antes de cualquier diálogo, ventana o aviso.
    const ajustes = new AlmacenAjustes(datos)
    aplicarIdioma(ajustes.get().idioma)
    if (!versionDeLosDatos(datos)) return app.exit(0)
    const almacen = new Almacen(datos)
    // Una carpeta vacía para que Claude Code no cargue instrucciones de ningún proyecto.
    const carpetaClaude = join(datos, 'claude')
    const trasGuardar = registrarIpc(almacen, ajustes, carpetaClaude, menuBandeja, () => {
      const id = porAbrir
      porAbrir = null
      return id
    })
    registrarIdioma(ajustes, menuBandeja)
    // El micrófono (solo audio) y escribir en el portapapeles (los botones de Copiar),
    // solo para las páginas propias (todas son locales). Lo demás, no.
    session.defaultSession.setPermissionRequestHandler((_wc, permiso, responder, detalles) => {
      const tipos = 'mediaTypes' in detalles ? (detalles.mediaTypes ?? []) : []
      const vale = permisoConcedido(permiso, tipos)
      // El Mac lo pregunta además él, la primera vez.
      if (vale && permiso === 'media' && process.platform === 'darwin') void systemPreferences.askForMediaAccess('microphone').then(responder, () => responder(false))
      else responder(vale)
    })

    if (app.isPackaged) arrancarConElSistema(EN_BANDEJA)
    prepararCorrector()
    crearCaptura(cargar)
    crearVoz(cargar, {
      raiz: datos,
      carpetaClaude,
      guardar: (texto, grabado, recordatorio, ordenar = true) => {
        const idea = almacen.guardarVoz(texto, grabado, recordatorio)
        for (const v of BrowserWindow.getAllWindows()) if (!v.isDestroyed()) v.webContents.send('galaxia:cambio')
        if (ordenar) trasGuardar()
        return idea
      },
      rescatar: (audio) => {
        const ahora = new Date()
        const hora = ahora.toLocaleString(locale(), { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })
        const idea = almacen.adjuntar(almacen.guardar(t('Nota de voz sin pasar a texto ({hora})', { hora }), ahora).id, t('nota-de-voz.webm'), audio)
        for (const v of BrowserWindow.getAllWindows()) if (!v.isDestroyed()) v.webContents.send('galaxia:cambio')
        trasGuardar()
        return idea
      },
      usarClaude: () => ajustes.get().usarClaude
    })
    iniciarTelegram({
      raiz: datos,
      carpetaClaude,
      guardar: (texto, fecha, recordatorio, ordenar = true) => {
        const idea = recordatorio ? almacen.guardarVoz(texto, fecha, recordatorio, 'telegram') : almacen.guardar(texto, fecha, 'telegram')
        for (const v of BrowserWindow.getAllWindows()) if (!v.isDestroyed()) v.webContents.send('galaxia:cambio')
        if (ordenar) trasGuardar()
        return idea
      },
      adjuntar: (id, nombre, datos) => {
        almacen.adjuntar(id, nombre, datos)
        for (const v of BrowserWindow.getAllWindows()) if (!v.isDestroyed()) v.webContents.send('galaxia:cambio')
      },
      usarClaude: () => ajustes.get().usarClaude,
      avisar: (e) => {
        for (const v of BrowserWindow.getAllWindows()) if (!v.isDestroyed()) v.webContents.send('telegram:cambio', e)
      },
      red: () => almacen.galaxia()
    })
    fijarPrincipal(() => ventana)
    const { atajo, atajoVoz: deVoz } = ajustes.get()
    if (!atajoNota.poner(atajo)) console.error(`[atajo] ${atajo} lo tiene otro programa`)
    if (!atajoVoz.poner(deVoz)) console.error(`[atajo] ${deVoz} lo tiene otro programa`)
    crearBandeja()
    // Escondida, la galaxia no se crea hasta que se abre: no gasta en la bandeja.
    if (!arrancaEscondida) crearVentana()
    // Algún archivo de datos no se podía leer: se ha apartado entero, sin escribir encima. Se dice.
    const rotos = rotosApartados()
    if (rotos.length > 0)
      void dialog
        .showMessageBox({
          type: 'warning',
          title: 'BRAIN II',
          message: rotos.length === 1 ? t('No se ha podido leer {archivo}.', { archivo: rotos[0].archivo }) : t('No se han podido leer {n} archivos de datos.', { n: rotos.length }),
          detail: t('Para no escribir encima, se ha apartado tal cual: {lista}. Lo que tenía está ahí; BRAIN II sigue sin ello.', { lista: rotos.map((r) => `${r.archivo} → ${r.copia}`).join(', ') }),
          buttons: [t('Vale'), t('Ver la carpeta')],
          defaultId: 0
        })
        .then((r) => r.response === 1 && void shell.openPath(datos))
    iniciarActualizaciones(
      (e) => ventana?.webContents.send('actualizacion:cambio', e),
      // Arrancada en la bandeja, el botón de la ventana no se ve: una notificación lo dice.
      (version) => {
        if (!Notification.isSupported() || (ventana && !ventana.isDestroyed() && ventana.isVisible())) return
        const n = new Notification({ title: 'BRAIN II', body: t('Versión {version} disponible. Pulsa para actualizar.', { version }), ...(existsSync(rutaIcono) ? { icon: rutaIcono } : {}) })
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
    // Los desarrollos abiertos, repasados por Claude al arrancar (19/12): marca lo que ya está programado.
    iniciarRepaso(
      datos,
      () => (almacen.galaxia().sintesis ?? []).flatMap((s) => (s.proyecto && !s.proyecto.terminado ? [{ id: s.id, titulo: s.titulo, carpeta: s.proyecto.carpeta }] : [])),
      () => ajustes.get().usarClaude,
      // Y detrás, el repaso general (19/12): los nodos pendientes de la categoría de BRAIN II, con su código.
      (codigo) => categoriasConCodigo(almacen.galaxia().temas, codigo).map((c) => ({ ...c, nodos: almacen.pendientesDe(c.id) }))
    )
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
    cerrarRepaso()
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
