/**
 * Atajos: de una pulsación del teclado al formato de Electron («Control+Alt+N»)
 * y de ahí a como se enseña («Ctrl+Alt+N»).
 */
import { t } from './i18n'

export interface Pulsacion {
  code: string
  ctrlKey: boolean
  altKey: boolean
  shiftKey: boolean
  metaKey: boolean
}

const SIGNOS: Record<string, string> = {
  Minus: '-',
  Equal: '=',
  Comma: ',',
  Period: '.',
  Slash: '/',
  Semicolon: ';',
  Quote: "'",
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  Backquote: '`',
  Space: 'Space',
  Enter: 'Enter',
  Tab: 'Tab',
  Backspace: 'Backspace',
  Delete: 'Delete',
  Insert: 'Insert',
  Home: 'Home',
  End: 'End',
  PageUp: 'PageUp',
  PageDown: 'PageDown',
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  ArrowLeft: 'Left',
  ArrowRight: 'Right'
}

/** La tecla «de verdad» de la pulsación, sin modificadores; null si solo son modificadores o no vale. */
function tecla(code: string): string | null {
  let m = /^Key([A-Z])$/.exec(code)
  if (m) return m[1]
  m = /^Digit(\d)$/.exec(code)
  if (m) return m[1]
  m = /^Numpad(\d)$/.exec(code)
  if (m) return `num${m[1]}`
  m = /^F(\d{1,2})$/.exec(code)
  if (m && +m[1] >= 1 && +m[1] <= 24) return `F${m[1]}`
  return SIGNOS[code] ?? null
}

export type Grabado = { acelerador: string } | { falta: string }

/**
 * Convierte una pulsación en un atajo. Tiene que llevar Ctrl, Alt o Win: con
 * solo Mayús (o sin nada) taparía letras normales al escribir en cualquier sitio.
 */
export function aAcelerador(p: Pulsacion): Grabado | null {
  const k = tecla(p.code)
  if (!k) return null
  if (!p.ctrlKey && !p.altKey && !p.metaKey) return { falta: t('Tiene que llevar Ctrl, Alt o Win') }
  const partes: string[] = []
  if (p.ctrlKey) partes.push('Control')
  if (p.altKey) partes.push('Alt')
  if (p.shiftKey) partes.push('Shift')
  if (p.metaKey) partes.push('Super')
  partes.push(k)
  return { acelerador: partes.join('+') }
}

/** «Control+Alt+N» → «Ctrl+Alt+N». */
export function aTexto(acelerador: string): string {
  return acelerador
    .split('+')
    .map((p) => ({ Control: 'Ctrl', CommandOrControl: 'Ctrl', Super: 'Win', Shift: t('Mayús'), Space: t('Espacio') })[p] ?? p)
    .join('+')
}

/** El de guardar y apuntar otra, de serie: solo dentro del cuadro de apuntar. */
export const SEGUIR_POR_DEFECTO = 'Shift+Enter'
/** Teclas que no escriben nada: con solo Mayús no tapan letras al escribir. */
const SIN_TEXTO = /^(Enter|Insert|Delete|Home|End|PageUp|PageDown|F\d{1,2})$/

/**
 * Convierte una pulsación en el atajo de guardar y apuntar otra. Es del cuadro
 * de apuntar, no de todo el equipo: vale con Mayús, pero solo con teclas que
 * no escriben (Mayús+A sería una «A»). No puede ser Intro solo (salto de
 * línea), ni Ctrl+Intro (guardar y cerrar).
 */
export function aAtajoCuadro(p: Pulsacion): Grabado | null {
  const k = tecla(p.code)
  if (!k) return null
  if (!p.ctrlKey && !p.altKey && !p.metaKey) {
    if (!p.shiftKey) return { falta: t('Tiene que llevar Mayús, Ctrl, Alt o Win') }
    if (!SIN_TEXTO.test(k)) return { falta: t('Con solo Mayús, tiene que ser Intro, una F u otra tecla que no escriba') }
  }
  if (k === 'Enter' && p.ctrlKey && !p.altKey && !p.shiftKey && !p.metaKey) return { falta: t('Ctrl+Intro ya es guardar y cerrar') }
  const partes: string[] = []
  if (p.ctrlKey) partes.push('Control')
  if (p.altKey) partes.push('Alt')
  if (p.shiftKey) partes.push('Shift')
  if (p.metaKey) partes.push('Super')
  partes.push(k)
  return { acelerador: partes.join('+') }
}

/** Si una pulsación es justo ese atajo (con los mismos modificadores, ni uno más). */
export function esAtajo(acelerador: string, p: Pulsacion): boolean {
  const g = aAtajoCuadro(p)
  return !!g && 'acelerador' in g && g.acelerador === acelerador
}
