/**
 * El idioma de la app en el proceso principal (21/12/2026). Se pone al
 * arrancar, antes de crear ventanas, bandeja o avisos; las ventanas lo piden
 * de forma síncrona al cargar (`idioma:actual`) para pintar ya en su idioma.
 *
 * Al cambiarlo en Ajustes no hace falta reiniciar: se pone, se rehace la
 * bandeja y el corrector, y se recargan las ventanas.
 *
 * `BRAIN_II_IDIOMA=es|en` lo fuerza por encima de los ajustes (pruebas y
 * capturas, que buscan textos concretos).
 */
import { app, BrowserWindow, ipcMain } from 'electron'
import { esIdioma, idioma, idiomaDelSistema, ponerIdioma, type Idioma, type IdiomaElegido } from '@shared/i18n'
import type { AlmacenAjustes } from './ajustes'
import { prepararCorrector } from './ortografia'

function forzado(): Idioma | null {
  const v = process.env['BRAIN_II_IDIOMA']
  return esIdioma(v) ? v : null
}

export function resolverIdioma(elegido: IdiomaElegido): Idioma {
  const f = forzado()
  if (f) return f
  if (elegido !== 'auto') return elegido
  let preferidos: string[] = []
  try {
    preferidos = app.getPreferredSystemLanguages()
  } catch {
    // Antes de `ready` en algún sistema: se queda con el de la app.
  }
  if (preferidos.length === 0) preferidos = [app.getLocale()]
  return idiomaDelSistema(preferidos)
}

/** Lo pone en todo el proceso principal. Al arrancar va antes de nada que tenga texto. */
export function aplicarIdioma(elegido: IdiomaElegido): void {
  ponerIdioma(resolverIdioma(elegido))
}

/** Las llamadas de las ventanas: el actual (síncrono), el elegido y cambiarlo. */
export function registrarIdioma(ajustes: AlmacenAjustes, alCambiar: () => void): void {
  ipcMain.on('idioma:actual', (e) => {
    e.returnValue = idioma()
  })
  ipcMain.handle('ajustes:idioma', () => ({ ok: true, data: { elegido: ajustes.get().idioma, actual: idioma() } }))
  ipcMain.handle('ajustes:ponerIdioma', (_e, elegido: unknown) => {
    if (elegido !== 'auto' && !esIdioma(elegido)) return { ok: false, error: 'Idioma desconocido' }
    ajustes.poner({ idioma: elegido })
    const antes = idioma()
    aplicarIdioma(elegido)
    if (idioma() !== antes) {
      prepararCorrector()
      alCambiar()
      // Después de responder, para que la ventana que lo pidió no se quede esperando.
      setTimeout(() => {
        for (const v of BrowserWindow.getAllWindows()) if (!v.isDestroyed()) v.webContents.reload()
      }, 50)
    }
    return { ok: true, data: { elegido, actual: idioma() } }
  })
}
