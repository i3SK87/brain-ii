/**
 * El corrector: el de Windows, en español de España. Las palabras mal
 * escritas salen subrayadas, y el clic derecho da las sugerencias, «Añadir al
 * diccionario» y cortar, copiar y pegar.
 */
import { Menu, session, type BrowserWindow, type MenuItemConstructorOptions } from 'electron'

/** Mientras el menú está abierto, el cuadro de Ctrl+Alt+N no debe esconderse al perder el foco. */
let menuAbierto = false
export const hayMenuAbierto = (): boolean => menuAbierto

export function prepararCorrector(): void {
  session.defaultSession.setSpellCheckerLanguages(['es-ES'])
}

export function menuDeTexto(ventana: BrowserWindow): void {
  ventana.webContents.on('context-menu', (_e, p) => {
    if (!p.isEditable) return
    const wc = ventana.webContents
    const items: MenuItemConstructorOptions[] = []
    if (p.misspelledWord) {
      for (const s of p.dictionarySuggestions.slice(0, 6)) items.push({ label: s, click: () => wc.replaceMisspelling(s) })
      if (p.dictionarySuggestions.length === 0) items.push({ label: 'Sin sugerencias', enabled: false })
      items.push(
        { type: 'separator' },
        {
          label: 'Añadir al diccionario',
          click: () => wc.session.addWordToSpellCheckerDictionary(p.misspelledWord)
        },
        { type: 'separator' }
      )
    }
    items.push(
      { label: 'Cortar', role: 'cut', enabled: p.editFlags.canCut },
      { label: 'Copiar', role: 'copy', enabled: p.editFlags.canCopy },
      { label: 'Pegar', role: 'paste', enabled: p.editFlags.canPaste },
      { type: 'separator' },
      { label: 'Seleccionar todo', role: 'selectAll' }
    )
    menuAbierto = true
    Menu.buildFromTemplate(items).popup({
      window: ventana,
      callback: () => {
        menuAbierto = false
        // Si al cerrar el menú se pinchó fuera, el cuadro vuelve a tener el foco igualmente.
        if (!ventana.isDestroyed() && ventana.isVisible()) ventana.focus()
      }
    })
  })
}
