import { safeStorage } from 'electron'
import { t } from '@shared/i18n'

/**
 * En un Linux sin llavero (sin GNOME Keyring ni KWallet), Electron «cifra» con una clave fija: los
 * tokens quedan casi en claro en el disco (18/12, auditoría). Se avisa, no se impide.
 */
export function cifradoDebil(): boolean {
  if (process.platform !== 'linux') return false
  try {
    return safeStorage.getSelectedStorageBackend() === 'basic_text'
  } catch {
    return false
  }
}

/** Se pide al usarlo, no al cargar el módulo: así sale en el idioma puesto. */
export function avisoCifrado(): string {
  return t('Este Linux no tiene llavero (GNOME Keyring o KWallet): el token se guarda casi sin cifrar.')
}
