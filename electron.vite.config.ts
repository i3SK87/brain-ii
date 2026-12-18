import { resolve } from 'node:path'
import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import react from '@vitejs/plugin-react'
import { version } from './package.json'

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin()],
    build: {
      rollupOptions: { input: { index: resolve(__dirname, 'src/main/index.ts') } }
    },
    resolve: { alias: { '@shared': resolve('src/shared') } }
  },
  preload: {
    plugins: [externalizeDepsPlugin()],
    build: {
      rollupOptions: { input: { index: resolve(__dirname, 'src/preload/index.ts') } }
    },
    resolve: { alias: { '@shared': resolve('src/shared') } }
  },
  renderer: {
    root: resolve(__dirname, 'src/renderer'),
    // La versión, debajo del título (18/12, él): sale de package.json al compilar.
    define: { __VERSION__: JSON.stringify(version) },
    build: {
      minify: 'esbuild',
      // La calavera pesa 1,3 MB: que vaya como archivo, no incrustada.
      assetsInlineLimit: 0,
      rollupOptions: {
        input: {
          index: resolve(__dirname, 'src/renderer/index.html'),
          captura: resolve(__dirname, 'src/renderer/captura.html'),
          grabacion: resolve(__dirname, 'src/renderer/grabacion.html')
        }
      }
    },
    resolve: {
      alias: { '@': resolve('src/renderer/src'), '@shared': resolve('src/shared') }
    },
    plugins: [react()]
  }
})
