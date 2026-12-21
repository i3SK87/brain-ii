/**
 * Los avisos de las notas: cada medio minuto se mira si a alguna le toca, y
 * sale una notificación de Windows con su texto. Pulsarla abre la galaxia con
 * esa nota. Lo que tocó con el ordenador apagado avisa al arrancar.
 */
import { BrowserWindow, Notification } from 'electron'
import { existsSync } from 'node:fs'
import type { Almacen } from './almacen'
import { cuandoEs, textoAlDia } from '@shared/recordatorios'
import { avisoDeNovedades, type Novedad } from '@shared/novedades'
import { t } from '@shared/i18n'

const CADA = 30_000

/** Para avisar de lo que hace la red; lo pone `iniciarAvisos`. */
let avisarRed: ((lista: Novedad[]) => void) | null = null

/** Lo nuevo de la red en una tanda, en un solo aviso. No avisa si se está mirando la galaxia. */
export function avisarNovedades(lista: Novedad[]): void {
  avisarRed?.(lista)
}

export function iniciarAvisos(almacen: Almacen, icono: string, abrir: (id: string) => void, mirandola: () => boolean): void {
  if (!Notification.isSupported()) return console.error('[avisos] este Windows no deja notificar')
  // Que no se pierdan mientras siguen en pantalla.
  const vivas = new Set<Notification>()
  avisarRed = (lista) => {
    const aviso = avisoDeNovedades(lista)
    if (!aviso || mirandola()) return
    const n = new Notification({ title: aviso.titulo, body: aviso.cuerpo, ...(existsSync(icono) ? { icon: icono } : {}) })
    vivas.add(n)
    n.on('click', () => abrir(aviso.abrir))
    n.on('close', () => vivas.delete(n))
    n.show()
  }
  const mirar = (): void => {
    for (const idea of almacen.porAvisar()) {
      const n = new Notification({
        title: 'BRAIN II',
        body: (cuandoEs(idea) ? textoAlDia(idea.texto, new Date(cuandoEs(idea)!)) : idea.texto) || t('Nodo de voz'),
        ...(existsSync(icono) ? { icon: icono } : {})
      })
      vivas.add(n)
      n.on('click', () => abrir(idea.id))
      n.on('close', () => vivas.delete(n))
      n.show()
      almacen.marcarAvisada(idea.id)
      for (const v of BrowserWindow.getAllWindows()) if (!v.isDestroyed()) v.webContents.send('galaxia:cambio')
    }
  }
  setTimeout(mirar, 5_000)
  setInterval(mirar, CADA)
}
