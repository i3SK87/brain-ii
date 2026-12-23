/**
 * Arrancar con el sistema, escondida en la bandeja. En Windows lo apunta
 * Electron; en Linux, un `.desktop` en `~/.config/autostart` que apunta al
 * AppImage (o al ejecutable del .deb).
 */
import { app } from 'electron'
import { mkdirSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { escritorioDeArranque } from './escritorio'

export function arrancarConElSistema(marca: string): void {
  // La de Mac es de prueba: no se apunta sola en el arranque.
  if (process.platform === 'darwin') return
  if (process.platform !== 'linux') {
    app.setLoginItemSettings({ openAtLogin: true, args: [marca] })
    return
  }
  try {
    const carpeta = join(process.env.XDG_CONFIG_HOME || join(homedir(), '.config'), 'autostart')
    mkdirSync(carpeta, { recursive: true })
    writeFileSync(join(carpeta, 'brain-ii.desktop'), escritorioDeArranque(process.env.APPIMAGE || process.execPath, marca), 'utf8')
  } catch (e) {
    console.error('[arranque] no se ha podido apuntar el arranque', e)
  }
}
