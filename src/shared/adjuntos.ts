/** Los adjuntos de un nodo: nombres seguros en disco y qué se enseña como imagen. */
import { t } from './i18n'

/** Las imágenes que se ven en la tarjeta (y que Claude sabe mirar). */
const IMAGENES: Record<string, string> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp' }

/**
 * Lo único que se abre con un clic (18/12): imágenes, documentos sin macros, texto, audio y vídeo.
 * Todo lo demás se enseña en su carpeta. Antes era al revés, una lista de prohibidos, y siempre
 * se quedaba corta (.chm, .iso, .msc…): los adjuntos llegan de Telegram sin la marca de «bajado
 * de internet», así que Windows no avisaría al abrirlos.
 */
const SEGUROS = new Set([
  ...['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'heic', 'heif', 'avif'],
  ...['pdf', 'txt', 'md', 'csv', 'rtf', 'docx', 'xlsx', 'pptx', 'odt', 'ods', 'odp', 'epub'],
  ...['mp3', 'm4a', 'ogg', 'oga', 'opus', 'wav', 'flac', 'aac', 'mp4', 'm4v', 'mov', 'webm', 'mkv', 'avi']
])

export function extension(nombre: string): string {
  const m = /\.([a-z0-9]+)$/i.exec(nombre)
  return m ? m[1].toLowerCase() : ''
}

/** El tipo de una imagen que se puede enseñar, o null si no lo es. */
export function tipoImagen(nombre: string): string | null {
  return IMAGENES[extension(nombre)] ?? null
}

/** Lo que no se abre con un clic, sino en su carpeta: todo lo que no esté en `SEGUROS`. */
export function esPeligroso(nombre: string): boolean {
  return !/\.[a-z0-9]+$/i.test(nombre) || !SEGUROS.has(extension(nombre))
}

/** Un nombre de archivo de fuera, seguro para el disco y la cabecera del nodo: sin rutas, tildes ni símbolos raros. */
export function nombreAdjunto(nombre: string): string {
  const base = (nombre.split(/[\\/]/).pop() ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\w. ()-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^[\s.-]+/, '')
    // Windows quita los puntos del final: «factura.exe.» sería «factura.exe».
    .replace(/[\s.]+$/, '')
  const ext = extension(base)
  const sinExt = ext ? base.slice(0, -(ext.length + 1)) : base
  const corto = sinExt.slice(0, 80).trim() || t('archivo')
  return ext ? `${corto}.${ext}` : corto
}

/** Si un nombre leído de la cabecera es de los que escribe `nombreAdjunto`. */
export function esNombreAdjunto(v: string): boolean {
  return /^\w[\w. ()-]*$/.test(v) && !v.includes('..') && v.length <= 100
}
