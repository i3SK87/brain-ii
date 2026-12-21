/** Lo de Telegram que no necesita Electron (y se puede probar). */
import { leerRecordatorio } from './recordatorios'
import { leerEtiqueta } from './temas'
import { t } from './i18n'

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

/** Un párrafo del texto de un nexo sin su etiqueta en negrita («**Qué sale.** …») ni marcas de Markdown. */
function sinMarcas(p: string): string {
  return p
    .replace(/^\s*\*\*[^*]+\*\*\s*/, '')
    .replace(/\*\*|__|`/g, '')
    .replace(/^\s*-\s+/gm, '· ')
    .trim()
}

const recortar = (s: string, n: number): string => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s)

/**
 * El mensaje de un nexo nuevo para Telegram: el título, el primer párrafo de
 * su texto como resumen y su siguiente paso. Texto plano, sin Markdown.
 */
export function mensajeNexo(n: { titulo: string; texto: string; nodos: number; deNexos?: boolean; app?: boolean }): string {
  const parrafos = n.texto.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean)
  const etiqueta = (p: string): string => (/^\*\*([^*]+)\*\*/.exec(p)?.[1] ?? '').replace(/[.:]\s*$/, '').trim().toLocaleLowerCase('es-ES')
  const resumen = parrafos.find((p) => !['por decidir', 'siguiente paso'].includes(etiqueta(p)))
  const siguiente = parrafos.find((p) => etiqueta(p) === 'siguiente paso')
  const lineas = [
    n.deNexos ? t('Supernexo: {titulo}', { titulo: n.titulo }) : t('Nexo nuevo: {titulo}', { titulo: n.titulo }),
    `${n.deNexos ? t('Junta {n} nexos', { n: n.nodos }) : t('Junta {n} nodos', { n: n.nodos })}${n.app ? ` · ${t('se puede desarrollar')}` : ''}`
  ]
  if (resumen) lineas.push('', recortar(sinMarcas(resumen), 600))
  if (siguiente) lineas.push('', t('Siguiente paso: {texto}', { texto: recortar(sinMarcas(siguiente), 300) }))
  return lineas.join('\n')
}

/** El código que vincula el chat (18/12): seis cifras, para que no se quede con el bot cualquiera que le escriba. */
export function nuevoCodigo(azar: () => number = Math.random): string {
  return String(Math.floor(azar() * 1_000_000)).padStart(6, '0')
}

/** Si un mensaje trae el código: «/start 123456» (el enlace t.me lo manda así), «123456» o «/start123456». */
export function traeCodigo(texto: string, codigo: string): boolean {
  const t = texto.trim().replace(/^\/start(@\w+)?\s*/i, '')
  return t === codigo
}
