/**
 * El icono de BRAIN II: el logo de la barra de arriba, tres puntos unidos
 * (azul, ámbar y violeta) sobre el casi negro de la app.
 *
 *   node scripts/icono.mjs   →   resources/icon.ico y resources/icon.png
 *
 * Se dibuja a 1024 px por distancias (bordes suaves) y las tallas pequeñas
 * salen reduciendo. PNG e ICO se escriben a mano con el zlib de Node, como GG.
 */
import { deflateSync, crc32 } from 'node:zlib'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const LADO = 1024
/** El logo está en una caja de 16 × 16; aquí ocupa el 80 % del icono. */
const ESCALA = (LADO * 0.8) / 16
const MARGEN = (LADO - 16 * ESCALA) / 2
const a = (v) => MARGEN + v * ESCALA

const FONDO = [11, 11, 13]
const LINEA = [93, 93, 102]
const PUNTOS = [
  { x: 4, y: 11, r: 2, color: [142, 168, 255] },
  { x: 11, y: 4, r: 2, color: [242, 184, 128] },
  { x: 12, y: 12, r: 1.5, color: [199, 155, 242] }
]
const TRAZO = [
  [4, 11],
  [11, 4],
  [12, 12]
]

function pintar(c, x, y, [r, g, b], al) {
  const i = (y * LADO + x) * 4
  const ad = c[i + 3]
  const ao = al + ad * (1 - al)
  if (ao === 0) return
  c[i] = (r * al + c[i] * ad * (1 - al)) / ao
  c[i + 1] = (g * al + c[i + 1] * ad * (1 - al)) / ao
  c[i + 2] = (b * al + c[i + 2] * ad * (1 - al)) / ao
  c[i + 3] = ao
}

/** Cuánto cubre una figura un píxel, a partir de su distancia con signo (negativa dentro). */
const cubre = (d) => Math.min(1, Math.max(0, 0.5 - d))

function distSegmento(px, py, [x1, y1], [x2, y2]) {
  const dx = x2 - x1
  const dy = y2 - y1
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy)))
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy))
}

function dibujar() {
  const c = new Float64Array(LADO * LADO * 4)
  const radio = LADO * 0.16
  const grueso = 1.1 * ESCALA
  const trazo = TRAZO.map(([x, y]) => [a(x), a(y)])
  for (let y = 0; y < LADO; y++)
    for (let x = 0; x < LADO; x++) {
      const px = x + 0.5
      const py = y + 0.5
      // Fondo con las esquinas redondeadas de un icono de Windows.
      const qx = Math.max(Math.abs(px - LADO / 2) - (LADO / 2 - radio), 0)
      const qy = Math.max(Math.abs(py - LADO / 2) - (LADO / 2 - radio), 0)
      const fondo = cubre(Math.hypot(qx, qy) - radio)
      if (fondo === 0) continue
      pintar(c, x, y, FONDO, fondo)
      const dl = Math.min(distSegmento(px, py, trazo[0], trazo[1]), distSegmento(px, py, trazo[1], trazo[2]))
      pintar(c, x, y, LINEA, cubre(dl - grueso / 2) * fondo)
      for (const p of PUNTOS) {
        const d = Math.hypot(px - a(p.x), py - a(p.y)) - p.r * ESCALA
        // Un halo suave, como el de las estrellas de la galaxia.
        const halo = Math.max(0, 1 - (d + p.r * ESCALA) / (p.r * ESCALA * 3.2)) ** 2 * 0.22
        if (halo > 0) pintar(c, x, y, p.color, halo * fondo)
        pintar(c, x, y, p.color, cubre(d) * fondo)
      }
    }
  return c
}

/** Reduce por media de áreas, ponderando por alfa. */
function reducir(c, lado) {
  const f = LADO / lado
  const fuera = Buffer.alloc(lado * lado * 4)
  for (let y = 0; y < lado; y++)
    for (let x = 0; x < lado; x++) {
      let r = 0, g = 0, b = 0, al = 0, n = 0
      for (let sy = Math.floor(y * f); sy < Math.floor((y + 1) * f); sy++)
        for (let sx = Math.floor(x * f); sx < Math.floor((x + 1) * f); sx++) {
          const i = (sy * LADO + sx) * 4
          const ai = c[i + 3]
          r += c[i] * ai
          g += c[i + 1] * ai
          b += c[i + 2] * ai
          al += ai
          n++
        }
      const o = (y * lado + x) * 4
      fuera[o] = al ? Math.round(r / al) : 0
      fuera[o + 1] = al ? Math.round(g / al) : 0
      fuera[o + 2] = al ? Math.round(b / al) : 0
      fuera[o + 3] = Math.round((al / n) * 255)
    }
  return fuera
}

function trozo(tipo, contenido) {
  const cabecera = Buffer.alloc(8)
  cabecera.writeUInt32BE(contenido.length, 0)
  cabecera.write(tipo, 4, 'ascii')
  const suma = Buffer.alloc(4)
  suma.writeUInt32BE(crc32(Buffer.concat([Buffer.from(tipo, 'ascii'), contenido])) >>> 0, 0)
  return Buffer.concat([cabecera, contenido, suma])
}

function png(rgba, lado) {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(lado, 0)
  ihdr.writeUInt32BE(lado, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  const filas = Buffer.alloc(lado * (lado * 4 + 1))
  for (let y = 0; y < lado; y++) rgba.copy(filas, y * (lado * 4 + 1) + 1, y * lado * 4, (y + 1) * lado * 4)
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    trozo('IHDR', ihdr),
    trozo('IDAT', deflateSync(filas, { level: 9 })),
    trozo('IEND', Buffer.alloc(0))
  ])
}

function ico(imagenes) {
  const cabecera = Buffer.alloc(6)
  cabecera.writeUInt16LE(0, 0)
  cabecera.writeUInt16LE(1, 2)
  cabecera.writeUInt16LE(imagenes.length, 4)
  const entradas = []
  let desplazamiento = 6 + 16 * imagenes.length
  for (const { lado, datos } of imagenes) {
    const e = Buffer.alloc(16)
    e[0] = lado >= 256 ? 0 : lado
    e[1] = lado >= 256 ? 0 : lado
    e.writeUInt16LE(1, 4)
    e.writeUInt16LE(32, 6)
    e.writeUInt32LE(datos.length, 8)
    e.writeUInt32LE(desplazamiento, 12)
    desplazamiento += datos.length
    entradas.push(e)
  }
  return Buffer.concat([cabecera, ...entradas, ...imagenes.map((i) => i.datos)])
}

const salida = join(dirname(fileURLToPath(import.meta.url)), '..', 'resources')
mkdirSync(salida, { recursive: true })
const grande = dibujar()
const imagenes = [16, 20, 24, 32, 40, 48, 64, 128, 256].map((lado) => ({ lado, datos: png(reducir(grande, lado), lado) }))
writeFileSync(join(salida, 'icon.ico'), ico(imagenes))
writeFileSync(join(salida, 'icon.png'), imagenes[imagenes.length - 1].datos)
console.log('icono → ' + salida)
