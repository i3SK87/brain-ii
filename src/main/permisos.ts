/**
 * Qué permisos de Chromium se conceden a las páginas de BRAIN II: el micrófono
 * (solo audio, para las notas de voz) y escribir en el portapapeles (Copiar).
 * Hasta la 0.34.1 el portapapeles se denegaba y Copiar fallaba en silencio.
 */
export function permisoConcedido(permiso: string, tiposMedia: string[] = []): boolean {
  if (permiso === 'clipboard-sanitized-write') return true
  return permiso === 'media' && tiposMedia.length > 0 && tiposMedia.every((t) => t === 'audio')
}
