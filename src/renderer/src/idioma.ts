/**
 * El idioma de esta ventana, puesto antes que nada (21/12/2026): las entradas
 * lo importan lo primero, para que todo lo demás ya pinte en su idioma.
 */
import { ponerIdioma } from '@shared/i18n'

ponerIdioma(window.brain?.idioma ?? 'es')
document.documentElement.lang = window.brain?.idioma ?? 'es'
