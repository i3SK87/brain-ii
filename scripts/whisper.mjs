/**
 * Baja whisper.cpp (la versión fija de abajo, para procesador) y deja en
 * `vendor/whisper` solo lo que hace falta para transcribir: `whisper-cli.exe`
 * y sus bibliotecas. El instalador lo copia a `resources/whisper`.
 *
 *   node scripts/whisper.mjs
 *
 * Si ya está, no hace nada. El modelo no va aquí: lo baja la app la primera
 * vez que se graba una nota de voz.
 */
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, copyFileSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const VERSION = 'b5907'
const URL_ZIP = `https://github.com/ggml-org/whisper.cpp/releases/download/${VERSION}/whisper-bin-x64.zip`
const SHA256 = 'ecca07b277d943e9b9f4712856a144b857271a6b333104e511e1988e80db582b'
const DESTINO = join(import.meta.dirname, '..', 'vendor', 'whisper')
const MARCA = join(DESTINO, 'version.txt')
const SIRVE = (n) => n === 'whisper-cli.exe' || n === 'whisper.dll' || n === 'ggml.dll' || n === 'ggml-base.dll' || /^ggml-cpu-.+\.dll$/.test(n)

if (existsSync(MARCA) && readFileSync(MARCA, 'utf8').trim() === VERSION) {
  console.log(`whisper.cpp ${VERSION} ya está en vendor/whisper`)
  process.exit(0)
}

const r = await fetch(URL_ZIP)
if (!r.ok) throw new Error(`No se ha podido bajar whisper.cpp: ${r.status}`)
const zip = Buffer.from(await r.arrayBuffer())
const huella = createHash('sha256').update(zip).digest('hex')
if (huella !== SHA256) throw new Error(`whisper.cpp no coincide con su huella: ${huella}`)

const tmp = mkdtempSync(join(tmpdir(), 'brain-whisper-'))
try {
  writeFileSync(join(tmp, 'whisper.zip'), zip)
  // El tar de Windows abre zip (el de Git, que puede ir antes en el PATH, no).
  execFileSync(join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe'), ['-xf', 'whisper.zip'], { cwd: tmp })
  const origen = join(tmp, 'Release')
  rmSync(DESTINO, { recursive: true, force: true })
  mkdirSync(DESTINO, { recursive: true })
  const copiados = readdirSync(origen).filter(SIRVE)
  for (const n of copiados) copyFileSync(join(origen, n), join(DESTINO, n))
  if (!copiados.includes('whisper-cli.exe')) throw new Error('El zip de whisper.cpp no trae whisper-cli.exe')
  writeFileSync(MARCA, VERSION + '\n')
  console.log(`whisper.cpp ${VERSION}: ${copiados.length} archivos en vendor/whisper`)
} finally {
  rmSync(tmp, { recursive: true, force: true })
}
