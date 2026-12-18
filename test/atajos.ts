import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { permisoConcedido } from '../src/main/permisos'
import { SEGUIR_POR_DEFECTO, aAcelerador, aAtajoCuadro, aTexto, esAtajo } from '../src/shared/atajos'
import { AlmacenAjustes } from '../src/main/ajustes'
import { carpeta, cierto, igual, prueba } from './ayudas'

export async function pruebasAtajos(): Promise<void> {
  console.log('Atajos')
  await prueba('permisos: el micrófono (solo audio) y el portapapeles; lo demás, no', () => {
    cierto(permisoConcedido('clipboard-sanitized-write'), 'Copiar')
    cierto(permisoConcedido('media', ['audio']), 'micrófono')
    cierto(!permisoConcedido('media', ['audio', 'video']), 'cámara')
    cierto(!permisoConcedido('media', []), 'sin decir qué')
    cierto(!permisoConcedido('notifications') && !permisoConcedido('geolocation') && !permisoConcedido('clipboard-read'), 'lo demás')
  })

  await prueba('guardar y apuntar otra: su atajo, con Mayús pero sin tapar letras', () => {
    const p = (code: string, m: Partial<{ ctrlKey: boolean; altKey: boolean; shiftKey: boolean; metaKey: boolean }> = {}) => ({ code, ctrlKey: false, altKey: false, shiftKey: false, metaKey: false, ...m })
    igual(SEGUIR_POR_DEFECTO, 'Shift+Enter')
    igual(aAtajoCuadro(p('Enter', { shiftKey: true })), { acelerador: 'Shift+Enter' })
    igual(aAtajoCuadro(p('F2', { shiftKey: true })), { acelerador: 'Shift+F2' })
    igual(aAtajoCuadro(p('KeyS', { altKey: true })), { acelerador: 'Alt+S' })
    cierto('falta' in (aAtajoCuadro(p('KeyA', { shiftKey: true })) ?? {}), 'Mayús+A escribiría una A')
    cierto('falta' in (aAtajoCuadro(p('Enter')) ?? {}), 'Intro solo es salto de línea')
    cierto('falta' in (aAtajoCuadro(p('Enter', { ctrlKey: true })) ?? {}), 'Ctrl+Intro ya es guardar y cerrar')
    igual(aAtajoCuadro(p('ShiftLeft', { shiftKey: true })), null, 'solo el modificador, aún nada')
    cierto(esAtajo('Shift+Enter', p('Enter', { shiftKey: true })), 'Mayús+Intro')
    cierto(!esAtajo('Shift+Enter', p('Enter', { shiftKey: true, ctrlKey: true })), 'con otro modificador de más, no')
    cierto(!esAtajo('Shift+Enter', p('Enter')), 'Intro solo, no')
    igual(aTexto('Shift+Enter'), 'Mayús+Enter')
    // En los ajustes: de serie, y se guarda el cambiado.
    const dir = join(carpeta, 'ajustes-seguir')
    mkdirSync(dir, { recursive: true })
    igual(new AlmacenAjustes(dir).get().atajoSeguir, 'Shift+Enter')
    new AlmacenAjustes(dir).poner({ atajoSeguir: 'Alt+S' })
    igual(new AlmacenAjustes(dir).get().atajoSeguir, 'Alt+S')
  })

  await prueba('de la pulsación al atajo y a como se enseña', () => {
    const p = (code: string, m: Partial<{ ctrlKey: boolean; altKey: boolean; shiftKey: boolean; metaKey: boolean }> = {}) => ({ code, ctrlKey: false, altKey: false, shiftKey: false, metaKey: false, ...m })
    igual(aAcelerador(p('KeyN', { ctrlKey: true, altKey: true })), { acelerador: 'Control+Alt+N' })
    igual(aAcelerador(p('Space', { metaKey: true, shiftKey: true })), { acelerador: 'Shift+Super+Space' })
    igual(aAcelerador(p('ControlLeft', { ctrlKey: true })), null, 'solo modificadores:')
    igual(aAcelerador(p('KeyN', { shiftKey: true })), { falta: 'Tiene que llevar Ctrl, Alt o Win' })
    igual(aTexto('Control+Alt+N'), 'Ctrl+Alt+N')
    igual(aTexto('Shift+Super+Space'), 'Mayús+Win+Espacio')
  })
}
