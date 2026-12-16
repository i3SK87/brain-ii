/** Los adjuntos de un nodo: nombres seguros en disco y qué se enseña como imagen. */

/** Las imágenes que se ven en la tarjeta (y que Claude sabe mirar). */
const IMAGENES: Record<string, string> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp' }

/** Lo que nunca se abre con un clic (se enseña en su carpeta): ejecutables y scripts. */
const PELIGROSOS = /\.(exe|com|bat|cmd|ps1|psm1|vbs|vbe|js|jse|wsf|wsh|msi|msp|scr|lnk|url|hta|jar|reg|cpl|dll|pif|appx|msix|appinstaller|application)$/i

export function extension(nombre: string): string {
  const m = /\.([a-z0-9]+)$/i.exec(nombre)
  return m ? m[1].toLowerCase() : ''
}

/** El tipo de una imagen que se puede enseñar, o null si no lo es. */
export function tipoImagen(nombre: string): string | null {
  return IMAGENES[extension(nombre)] ?? null
}

export function esPeligroso(nombre: string): boolean {
  return PELIGROSOS.test(nombre)
}

/** Un nombre de archivo de fuera, seguro para el disco y la cabecera del nodo: sin rutas, tildes ni símbolos raros. */
export function nombreAdjunto(nombre: string): string {
  const base = (nombre.split(/[\\/]/).pop() ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\w. ()-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^[\s.-]+/, '')
    .trim()
  const ext = extension(base)
  const sinExt = ext ? base.slice(0, -(ext.length + 1)) : base
  const corto = sinExt.slice(0, 80).trim() || 'archivo'
  return ext ? `${corto}.${ext}` : corto
}

/** Si un nombre leído de la cabecera es de los que escribe `nombreAdjunto`. */
export function esNombreAdjunto(v: string): boolean {
  return /^\w[\w. ()-]*$/.test(v) && !v.includes('..') && v.length <= 100
}
