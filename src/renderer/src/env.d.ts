/// <reference types="vite/client" />
import type { ApiBrain } from '../../preload/index'

declare global {
  /** La versión de la app, de package.json (la pone electron-vite al compilar). */
  const __VERSION__: string
  interface Window {
    brain: ApiBrain
  }
}
