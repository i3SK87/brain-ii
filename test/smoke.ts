/**
 * Pruebas rápidas sin Electron: el almacén en una carpeta temporal, cómo se
 * interpreta lo que contesta Claude Code (con un lanzador falso) y que la
 * galaxia no se salga del lienzo.
 *
 *   npm test
 *
 * Una por tema (18/12; antes, todas en este archivo), en el mismo orden de siempre.
 */
import { rmSync } from 'node:fs'
import { carpeta, cuenta } from './ayudas'
import { pruebasAlmacen } from './almacen'
import { pruebasTemas } from './temas'
import { pruebasVoz } from './voz'
import { pruebasUniones } from './uniones'
import { pruebasRamificaciones } from './ramificaciones'
import { pruebasAtajos } from './atajos'
import { pruebasHechas } from './hechas'
import { pruebasRecordatorios } from './recordatorios'
import { pruebasSilencio } from './silencio'
import { pruebasNotasDeVoz } from './notas-de-voz'
import { pruebasOcultarYEnlaces } from './ocultar-y-enlaces'
import { pruebasAvisos } from './avisos'
import { pruebasClaude } from './claude'
import { pruebasGalaxia } from './galaxia'
import { pruebasRed } from './red'
import { pruebasRepaso } from './repaso'
import { pruebasReglas } from './reglas'

async function todas(): Promise<void> {
  await pruebasAlmacen()
  await pruebasTemas()
  await pruebasVoz()
  await pruebasUniones()
  await pruebasRamificaciones()
  await pruebasAtajos()
  await pruebasHechas()
  await pruebasRecordatorios()
  await pruebasSilencio()
  await pruebasNotasDeVoz()
  await pruebasOcultarYEnlaces()
  await pruebasAvisos()
  await pruebasClaude()
  await pruebasGalaxia()
  await pruebasRed()
  await pruebasRepaso()
  await pruebasReglas()
}

todas()
  .catch((e) => {
    cuenta.fallos++
    console.error(e)
  })
  .finally(() => {
    rmSync(carpeta, { recursive: true, force: true })
    console.log(`\n${cuenta.pruebas - cuenta.fallos}/${cuenta.pruebas} bien`)
    process.exit(cuenta.fallos ? 1 : 0)
  })
