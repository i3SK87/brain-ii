/**
 * Repasa los textos traducibles (21/12/2026).
 *
 *   npm run textos                 claves sin inglés, inglés que sobra, huecos que no casan, partes que se contradicen
 *   npm run textos -- --sospechosos src/main/ipc.ts …
 *                                  además, en esos archivos, textos en español que aún no pasan por t()/tn()
 *
 * Sale con error si falta alguna traducción o algo no casa.
 */
import { build } from 'esbuild'
import { readFileSync, readdirSync, statSync, mkdtempSync, rmSync } from 'node:fs'
import { join, relative } from 'node:path'
import { tmpdir } from 'node:os'
import { pathToFileURL } from 'node:url'

const raiz = join(import.meta.dirname, '..')
const args = process.argv.slice(2)
const iSosp = args.indexOf('--sospechosos')
const sospechosos = iSosp >= 0 ? args.slice(iSosp + 1).map((a) => join(raiz, a)) : []

// El diccionario, compilado al vuelo.
const tmp = mkdtempSync(join(tmpdir(), 'textos-'))
const salida = join(tmp, 'en.mjs')
await build({ entryPoints: [join(raiz, 'src/shared/i18n/en/index.ts')], bundle: true, format: 'esm', platform: 'node', outfile: salida, logLevel: 'silent' })
const { PARTES } = await import(pathToFileURL(salida).href)
rmSync(tmp, { recursive: true, force: true })

const en = {}
const conflictos = []
for (const [parte, dic] of Object.entries(PARTES)) {
  for (const [k, v] of Object.entries(dic)) {
    if (k in en && en[k].v !== v) conflictos.push(`«${k}»: ${en[k].parte} dice «${en[k].v}» y ${parte} «${v}»`)
    en[k] = { v, parte }
  }
}

function archivos(dir) {
  return readdirSync(dir).flatMap((n) => {
    const r = join(dir, n)
    if (statSync(r).isDirectory()) return n === 'i18n' ? [] : archivos(r)
    return /\.(ts|tsx)$/.test(n) ? [r] : []
  })
}

const LIT = String.raw`'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|\`(?:\\.|[^\`\\])*\``
function valor(lit) {
  const cuerpo = lit.slice(1, -1)
  if (lit[0] === '`' && cuerpo.includes('${')) return { error: 'clave con ${…}: usa {hueco}' }
  return { v: cuerpo.replace(/\\(.)/g, (_m, c) => ({ n: '\n', t: '\t' })[c] ?? c) }
}

const usadas = new Map()
const errores = []
const reT = new RegExp(String.raw`(?<![\w.$])t\(\s*(${LIT})`, 'g')
const reTn = new RegExp(String.raw`(?<![\w.$])tn\(([^'"\`]*?),\s*(${LIT})\s*,\s*(${LIT})`, 'gs')
for (const f of archivos(join(raiz, 'src'))) {
  // Sin comentarios (los ejemplos de un comentario no cuentan), con las líneas en su sitio.
  const texto = readFileSync(f, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/^\s*\/\/.*$/gm, '')
  const linea = (i) => texto.slice(0, i).split('\n').length
  const apuntar = (lit, i) => {
    const r = valor(lit)
    const sitio = `${relative(raiz, f)}:${linea(i)}`
    if (r.error) return errores.push(`${sitio}: ${r.error}`)
    if (!usadas.has(r.v)) usadas.set(r.v, sitio)
  }
  for (const m of texto.matchAll(reT)) apuntar(m[1], m.index)
  for (const m of texto.matchAll(reTn)) {
    apuntar(m[2], m.index)
    apuntar(m[3], m.index)
  }
}

const huecos = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',')
const faltan = [...usadas].filter(([k]) => !(k in en))
// Las que se traducen con una variable (`t(e.nombre)`) cuentan si su texto sale en el código.
const todoElCodigo = archivos(join(raiz, 'src')).map((f) => readFileSync(f, 'utf8')).join('\n')
const sobran = Object.keys(en).filter((k) => !usadas.has(k) && !todoElCodigo.includes(`'${k}'`) && !todoElCodigo.includes(`"${k}"`))
const malHuecos = Object.entries(en).filter(([k, { v }]) => huecos(k.split('||')[0]) !== huecos(v)).map(([k, { v }]) => `«${k}» → «${v}»`)

const bloque = (titulo, lista) => lista.length && console.log(`\n${titulo} (${lista.length}):\n  ${lista.join('\n  ')}`)
bloque('Sin inglés', faltan.map(([k, sitio]) => `${sitio}  «${k}»`))
bloque('Claves mal escritas', errores)
bloque('Huecos que no casan', malHuecos)
bloque('Partes que se contradicen', conflictos)
bloque('En el diccionario pero no en el código', sobran.map((k) => `«${k}» (${en[k].parte})`))

// Lo que parece español y no pasa por t(): solo orientativo.
if (sospechosos.length) {
  const esp = /[áéíóúñÁÉÍÓÚÑ¿¡]|\b(?:el|la|los|las|de|del|que|con|sin|para|por|una|un|al|se|es|no|lo|tu|su|más|ya)\b/
  const lista = []
  for (const f of sospechosos) {
    const lineas = readFileSync(f, 'utf8').split('\n')
    let enComentario = false
    lineas.forEach((l, i) => {
      const s = l.trim()
      if (enComentario) {
        if (s.includes('*/')) enComentario = false
        return
      }
      if (s.startsWith('/*') && !s.includes('*/')) return void (enComentario = true)
      if (s.startsWith('//') || s.startsWith('*') || s.startsWith('/*')) return
      const sinT = l.replace(new RegExp(String.raw`(?<![\w.$])tn?\([^)]*\)`, 'g'), '').replace(/\/\/.*$/, '')
      const lits = [...sinT.matchAll(new RegExp(LIT, 'g'))].map((m) => m[0].slice(1, -1))
      const jsx = [...sinT.matchAll(/>([^<>{}]*[A-Za-zÁÉÍÓÚáéíóúñ][^<>{}]*)</g)].map((m) => m[1].trim())
      const malos = [...lits, ...jsx].filter((x) => x.includes(' ') || /[áéíóúñ¿¡]/i.test(x)).filter((x) => esp.test(x))
      if (malos.length) lista.push(`${relative(raiz, f)}:${i + 1}  ${malos.map((x) => `«${x.slice(0, 70)}»`).join(' ')}`)
    })
  }
  bloque('Parece español sin t() (orientativo)', lista)
}

console.log(`\n${usadas.size} textos en el código, ${Object.keys(en).length} en inglés.`)
if (faltan.length || errores.length || malHuecos.length || conflictos.length) process.exit(1)
