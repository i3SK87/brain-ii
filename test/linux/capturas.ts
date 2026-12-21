/**
 * Capturas de BRAIN II en Linux, para GitHub Actions (con xvfb): la app de
 * verdad (lo compilado en out/) con datos de ejemplo, primero sin Claude Code
 * y luego con él. Las deja en capturas/.
 *
 *   xvfb-run -a node_modules/.bin/electron out/test/linux/capturas.cjs
 */
import { app, BrowserWindow } from 'electron'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Almacen } from '../../src/main/almacen'
import { AlmacenAjustes } from '../../src/main/ajustes'
import { registrarIpc } from '../../src/main/ipc'
import { registrarIdioma } from '../../src/main/idioma'

const RAIZ = process.cwd()
const SALIDA = join(RAIZ, 'capturas')
const TMP = mkdtempSync(join(tmpdir(), 'brain-linux-'))
const CASA = join(TMP, 'casa')
mkdirSync(CASA, { recursive: true })
mkdirSync(SALIDA, { recursive: true })
process.env.HOME = CASA
process.env.PATH = '/usr/bin:/bin'
app.setPath('userData', join(TMP, 'perfil'))
const espera = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

app.whenReady().then(async () => {
  try {
    const datos = join(TMP, 'datos')
    const almacen = new Almacen(datos)
    const ajustes = new AlmacenAjustes(datos)
    const g = (t: string) => almacen.guardar(t)
    const cafe = ['#Café# Apuntar cada café que pruebo con su origen', '#Café# Puntuar acidez y chocolate del 1 al 5', '#Café# La receta de V60 que mejor le va al Brasil', '#Café# Colombia frente a Brasil: cuál repetir'].map(g)
    const viaje = ['#Viajes# Ir a Lisboa en primavera', '#Viajes# Mirar vuelos baratos en febrero', '#Viajes# Lista de cafeterías de especialidad en Lisboa'].map(g)
    ;['#Juegos# Zombis torpes que tropiezan con las puertas', '#Juegos# Extracción en interiores con linterna', '#Libros# Terminar Dune Mesías', '#Libros# Club de lectura con los amigos', '#Casa# Comprar estantería para los vinilos'].map(g)
    almacen.ponerHilos([...cafe.slice(1).map((n, k) => ({ a: cafe[k].id, b: n.id, motivo: 'café' })), { a: viaje[2].id, b: cafe[0].id, motivo: 'cafeterías' }])
    almacen.crearSintesis('Diario de cafés', '**Qué es.** Una app para apuntar cada café que pruebas.\n\n**Por decidir.**\n- ¿Foto de la bolsa o solo texto?\n\n**Siguiente paso.** La ficha de un café.', cafe.map((n) => n.id), new Date(), true, true)
    const ahora = Date.now()
    ajustes.poner({ uso: { visto: ahora - 3 * 60000, cincoHoras: { uso: 0.32, renueva: ahora + 3 * 3600000 }, semanal: { uso: 0.46, renueva: ahora + 4 * 86400000 } } })
    registrarIpc(almacen, ajustes, join(TMP, 'claude'), () => {}, () => null)
    registrarIdioma(ajustes, () => {})

    const v = new BrowserWindow({ width: 1280, height: 800, show: false, backgroundColor: '#0b0b0d', webPreferences: { offscreen: true, preload: join(RAIZ, 'out/preload/index.js'), contextIsolation: true, sandbox: false } })
    v.webContents.on('console-message', (_e, nivel, m) => nivel >= 2 && console.log('[página]', m))
    await v.loadFile(join(RAIZ, 'out/renderer/index.html'))
    await espera(4000)
    const js = (code: string): Promise<unknown> => v.webContents.executeJavaScript(code)
    const foto = async (n: string): Promise<void> => writeFileSync(join(SALIDA, `${n}.png`), (await v.webContents.capturePage()).toPNG())
    const clic = (sel: string): Promise<unknown> => js(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return 'falta ' + ${JSON.stringify(sel)}; e.dispatchEvent(new MouseEvent('click', { bubbles: true })); return 'ok' })()`)

    console.log('bienvenida:', await js(`document.querySelector('.bienvenida')?.innerText.slice(0, 400)`))
    await foto('1-bienvenida-sin-claude')
    console.log(await clic('.bienvenida .luego'))
    await espera(800)
    await foto('2-recordatorio')
    // Claude Code «instalado» donde lo deja su instalador, y con sesión.
    mkdirSync(join(CASA, '.local', 'bin'), { recursive: true })
    writeFileSync(join(CASA, '.local', 'bin', 'claude'), '#!/bin/sh\nexit 1\n', { mode: 0o755 })
    mkdirSync(join(CASA, '.claude'), { recursive: true })
    writeFileSync(join(CASA, '.claude', '.credentials.json'), '{}')
    console.log(await clic('.falta-claude'))
    await espera(3500)
    await foto('3-bienvenida-lista')
    await js(`document.querySelector('.bienvenida .empezar')?.click()`)
    await espera(2500)
    await foto('4-red')
    console.log(await clic('[aria-label="Ajustes"]'))
    await espera(800)
    await foto('5-ajustes')
    console.log(await clic('[aria-label="Ajustes"]'))
    console.log(await clic('[aria-label^="Nexo:"]'))
    await espera(1500)
    await foto('6-union')
  } catch (e) {
    console.error(e)
    process.exitCode = 1
  }
  app.quit()
})
