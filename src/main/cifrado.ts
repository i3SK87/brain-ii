import { safeStorage } from 'electron'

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

export const AVISO_CIFRADO = 'Este Linux no tiene llavero (GNOME Keyring o KWallet): el token se guarda casi sin cifrar.'
