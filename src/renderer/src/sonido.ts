/**
 * Los sonidos de la app (18/12, él: «algo muy liminal, soft», la paleta «Niebla»). Se sintetizan en el
 * momento, sin archivos. Bajos de volumen, y se quitan en Ajustes.
 *
 * Varios a la vez (un clic que entra en un nexo y abre su panel) no se pisan: lo que se pide en el mismo
 * instante se junta y suena solo el más importante.
 */

import { ganador, type Sonido } from '@shared/sonido'

export type { Sonido }
/** «Que el volumen no sea muy alto» (18/12): la mitad del muestrario. */
const VOLUMEN = 0.3
/** Lo que se pide dentro de este margen cuenta como el mismo instante. */
const JUNTAR_MS = 30

let activo = true
let ctx: AudioContext | null = null
let salida: GainNode | null = null
let eco: ConvolverNode | null = null
let pedidos: Sonido[] = []
let espera: ReturnType<typeof setTimeout> | null = null

export function activarSonido(si: boolean): void {
  activo = si
}

function audio(): AudioContext {
  if (ctx) return ctx
  ctx = new AudioContext()
  salida = ctx.createGain()
  salida.gain.value = VOLUMEN
  salida.connect(ctx.destination)
  // El aire alrededor de cada sonido: ruido que se apaga.
  const largo = ctx.sampleRate * 3.2
  const ir = ctx.createBuffer(2, largo, ctx.sampleRate)
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c)
    for (let i = 0; i < largo; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / largo, 3.2)
  }
  eco = ctx.createConvolver()
  eco.buffer = ir
  eco.connect(salida)
  return ctx
}

interface Tono {
  f: number
  tipo?: OscillatorType
  ataque?: number
  dura?: number
  vol?: number
  rev?: number
  corte?: number
  retraso?: number
}

function tono({ f, tipo = 'sine', ataque = 0.005, dura = 0.4, vol = 0.3, rev = 0.5, corte = 6000, retraso = 0 }: Tono): void {
  const c = audio()
  const t = c.currentTime + retraso
  const o = c.createOscillator()
  const g = c.createGain()
  const fl = c.createBiquadFilter()
  o.type = tipo
  o.frequency.setValueAtTime(f, t)
  fl.type = 'lowpass'
  fl.frequency.value = corte
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(vol, t + ataque)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dura)
  o.connect(fl)
  fl.connect(g)
  const seco = c.createGain()
  seco.gain.value = 1 - rev * 0.6
  g.connect(seco)
  seco.connect(salida!)
  const mojado = c.createGain()
  mojado.gain.value = rev
  g.connect(mojado)
  mojado.connect(eco!)
  o.start(t)
  o.stop(t + dura + 0.05)
}

function soplo(dura: number, vol: number, desde: number, hasta: number, q: number, rev: number): void {
  const c = audio()
  const t = c.currentTime
  const n = Math.floor(c.sampleRate * dura)
  const b = c.createBuffer(1, n, c.sampleRate)
  const d = b.getChannelData(0)
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1
  const s = c.createBufferSource()
  const fl = c.createBiquadFilter()
  const g = c.createGain()
  s.buffer = b
  fl.type = 'bandpass'
  fl.Q.value = q
  fl.frequency.setValueAtTime(desde, t)
  fl.frequency.exponentialRampToValueAtTime(hasta, t + dura)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(vol, t + dura * 0.35)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dura)
  s.connect(fl)
  fl.connect(g)
  g.connect(salida!)
  const m = c.createGain()
  m.gain.value = rev
  g.connect(m)
  m.connect(eco!)
  s.start(t)
}

/** La paleta «Niebla», tal como quedó en el muestrario. */
const NIEBLA: Record<Sonido, () => void> = {
  clic: () => tono({ f: 196, tipo: 'triangle', dura: 0.45, vol: 0.25, rev: 0.7, corte: 900 }),
  abrir: () => {
    tono({ f: 98, ataque: 0.3, dura: 1.2, vol: 0.18, rev: 0.7, corte: 500 })
    tono({ f: 146.8, ataque: 0.35, dura: 1.2, vol: 0.07, rev: 0.8, corte: 500 })
  },
  cerrar: () => {
    tono({ f: 98, ataque: 0.02, dura: 0.9, vol: 0.18, rev: 0.6, corte: 500 })
    tono({ f: 146.8, ataque: 0.02, dura: 0.7, vol: 0.06, rev: 0.7, corte: 500 })
  },
  entrar: () => {
    tono({ f: 65.4, ataque: 0.25, dura: 1.1, vol: 0.2, rev: 0.75, corte: 900 })
    tono({ f: 196, ataque: 0.4, dura: 1, vol: 0.03, rev: 0.9, corte: 900 })
  },
  salir: () => {
    tono({ f: 65.4, ataque: 0.03, dura: 1.1, vol: 0.2, rev: 0.85, corte: 260 })
    tono({ f: 49, ataque: 0.08, dura: 1.3, vol: 0.08, rev: 0.9, corte: 260 })
  },
  nueva: () => {
    tono({ f: 220, tipo: 'triangle', ataque: 0.05, dura: 0.9, vol: 0.18, rev: 0.8, corte: 1200 })
    soplo(0.6, 0.05, 300, 1200, 1.5, 0.6)
  },
  hecho: () => [164.8, 246.9, 329.6].forEach((f, i) => tono({ f, tipo: 'triangle', ataque: 0.1, dura: 2, vol: 0.13, rev: 0.85, corte: 1300, retraso: i * 0.15 })),
  borrar: () => soplo(0.9, 0.1, 1400, 200, 0.8, 0.7),
  nexo: () => [98, 146.8, 196, 293.7].forEach((f, i) => tono({ f, tipo: 'triangle', ataque: 0.2, dura: 3, vol: 0.12, rev: 0.9, corte: 1400, retraso: i * 0.2 }))
}

/** Pedir un sonido: si en el mismo instante se piden varios, suena el más importante. */
export function sonar(s: Sonido): void {
  if (!activo) return
  pedidos.push(s)
  if (espera) return
  espera = setTimeout(() => {
    espera = null
    const elegido = ganador(pedidos)
    pedidos = []
    if (!elegido || !activo) return
    try {
      const c = audio()
      if (c.state === 'suspended') void c.resume()
      NIEBLA[elegido]()
    } catch {
      /* sin audio en este equipo: nada */
    }
  }, JUNTAR_MS)
}
