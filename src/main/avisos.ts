/**
 * Los avisos de las notas: cada medio minuto se mira si a alguna le toca, y
 * sale una notificación de Windows con su texto. Pulsarla abre la galaxia con
 * esa nota. Lo que tocó con el ordenador apagado avisa al arrancar.
 */
import { BrowserWindow, Notification } from 'electron'
import { existsSync } from 'node:fs'
import type { Almacen } from './almacen'
import { cuandoEs, textoAlDia } from '@shared/recordatorios'

const CADA = 30_000

export function iniciarAvisos(almacen: Almacen, icono: string, abrir: (id: string) => void): void {
  if (!Notification.isSupported()) return console.error('[avisos] este Windows no deja notificar')
  // Que no se pierdan mientras siguen en pantalla.
  const vivas = new Set<Notification>()
  const mirar = (): void => {
    for (const idea of almacen.porAvisar()) {
      const n = new Notification({
        title: 'BRAIN II',
        body: (cuandoEs(idea) ? textoAlDia(idea.texto, new Date(cuandoEs(idea)!)) : idea.texto) || 'Nota de voz',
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
