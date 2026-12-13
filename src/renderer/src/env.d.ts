/// <reference types="vite/client" />
import type { ApiBrain } from '../../preload/index'

declare global {
  interface Window {
    brain: ApiBrain
  }
}
