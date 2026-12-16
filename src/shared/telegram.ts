/** Lo de Telegram que no necesita Electron (y se puede probar). */
import { leerRecordatorio } from './recordatorios'
import { leerEtiqueta } from './temas'

/**
 * Separa lo que cuenta para los 140 de lo que va delante: «#Tema/Sub# » o
 * «Recordatorio,» no gastan caracteres, como en el cuadro de apuntar.
 */
export function partirMensaje(texto: string): { delante: string; cuerpo: string } {
  const recordatorio = leerRecordatorio(texto)
  if (recordatorio !== null) return { delante: 'Recordatorio ', cuerpo: recordatorio }
  const etiqueta = leerEtiqueta(texto)
  if (etiqueta) return { delante: texto.slice(0, etiqueta.largo), cuerpo: etiqueta.resto.trim() }
  return { delante: '', cuerpo: texto.trim() }
}
