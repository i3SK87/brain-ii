/**
 * La red de pensamientos, por encima de la galaxia: los hilos entre notas,
 * las ideas que brotan al expandir una nota y las síntesis que unen varias.
 * Aquí, solo la geometría y las búsquedas; lo que pinta está en App.
 */
import type { Galaxia, Hilo } from './tipos'
import type { Punto } from './galaxia'

/** Lo más cerca de la calavera que puede quedar una síntesis, en el lienzo. */
export const LEJOS_DEL_SOL = 170
/** Lo que se aleja de su nota una idea propuesta, en el lienzo. */
export const LARGO_RAMA = 95

/** El mismo hilo en cualquier orden. */
export function mismoHilo(h: Hilo, a: string, b: string): boolean {
  return (h.a === a && h.b === b) || (h.a === b && h.b === a)
}

/** Los hilos de una nota, con la otra punta. */
export function hilosDe(g: Galaxia, id: string): Array<{ otra: string; motivo: string; rama: boolean; deAqui: boolean }> {
  return (g.hilos ?? [])
    .filter((h) => h.a === id || h.b === id)
    .map((h) => ({ otra: h.a === id ? h.b : h.a, motivo: h.motivo, rama: !!h.rama, deAqui: h.a === id }))
    .filter((h) => g.ideas.some((i) => i.id === h.otra))
}

/**
 * Un hilo como curva suave entre dos puntos (para no confundirlo con las
 * rectas de los temas), y su punto medio, para el rótulo. Con `lejosDe` (la
 * calavera), se arquea hacia el lado contrario, y más cuanto más cerca pasa.
 */
export function curva(a: Punto, b: Punto, curvatura = 0.18, lejosDe?: Punto): { d: string; medio: Punto } {
  const mx = (a.x + b.x) / 2
  const my = (a.y + b.y) / 2
  let k = curvatura
  if (lejosDe) {
    const largo = Math.hypot(b.x - a.x, b.y - a.y) || 1
    // Hacia qué lado queda la calavera de la recta a–b (y a qué distancia).
    const lado = ((b.x - a.x) * (lejosDe.y - a.y) - (b.y - a.y) * (lejosDe.x - a.x)) / largo
    // Lo que hay que separarse del centro para no pisarla: unos 150 del lienzo.
    const falta = Math.max(0, 150 - Math.abs(lado))
    const fuerza = Math.max(curvatura, Math.min(0.9, (2 * falta) / largo))
    // El punto de control, al lado contrario de la calavera.
    k = lado > 0 ? -fuerza : fuerza
  }
  const cx = mx - (b.y - a.y) * k
  const cy = my + (b.x - a.x) * k
  return {
    d: `M${a.x.toFixed(1)} ${a.y.toFixed(1)} Q${cx.toFixed(1)} ${cy.toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`,
    medio: { x: 0.25 * a.x + 0.5 * cx + 0.25 * b.x, y: 0.25 * a.y + 0.5 * cy + 0.25 * b.y }
  }
}

/**
 * Dónde salen las `n` ideas propuestas de una nota: en abanico, hacia fuera
 * de la calavera (para no taparla), a `LARGO_RAMA` de la nota.
 */
export function ramas(origen: Punto, n: number, sol: Punto, largo = LARGO_RAMA): Punto[] {
  if (n <= 0) return []
  const base = Math.atan2(origen.y - sol.y, origen.x - sol.x)
  const abanico = Math.min(Math.PI * 0.9, (n - 1) * 0.5)
  return Array.from({ length: n }, (_, i) => {
    const a = base + (n === 1 ? 0 : -abanico / 2 + (abanico * i) / (n - 1))
    return { x: origen.x + Math.cos(a) * largo, y: origen.y + Math.sin(a) * largo }
  })
}

/** Lo que se aparta una síntesis de las notas que tiene cerca, para no taparlas. */
export const HUECO_SINTESIS = 36

/**
 * El sitio de una síntesis: en medio de sus notas, pero sin pisar la calavera
 * ni las notas que le caigan encima (`otras`). Todo es continuo, así que al
 * girar la galaxia se desliza sin saltos.
 */
export function sitioSintesis(puntos: Punto[], sol: Punto, otras: Punto[] = [], lejos = LEJOS_DEL_SOL): Punto | null {
  if (puntos.length === 0) return null
  let c = { x: puntos.reduce((s, p) => s + p.x, 0) / puntos.length, y: puntos.reduce((s, p) => s + p.y, 0) / puntos.length }
  const fuera = (p: Punto): Punto => {
    const dx = p.x - sol.x
    const dy = p.y - sol.y
    const d = Math.hypot(dx, dy)
    if (d >= lejos) return p
    // En el centro justo, hacia arriba a la izquierda (donde menos estorba la tarjeta).
    const ux = d > 1 ? dx / d : -0.8
    const uy = d > 1 ? dy / d : -0.6
    return { x: sol.x + ux * lejos, y: sol.y + uy * lejos }
  }
  c = fuera(c)
  // Unas pasadas de empujoncitos suaves lejos de las notas cercanas.
  for (let vuelta = 0; vuelta < 4; vuelta++) {
    let ex = 0
    let ey = 0
    for (const o of otras) {
      const dx = c.x - o.x
      const dy = c.y - o.y
      const d = Math.hypot(dx, dy)
      if (d >= HUECO_SINTESIS) continue
      const k = (HUECO_SINTESIS - d) / HUECO_SINTESIS
      // Encima justo: hacia fuera de la calavera.
      const ux = d > 0.5 ? dx / d : (c.x - sol.x) / (Math.hypot(c.x - sol.x, c.y - sol.y) || 1)
      const uy = d > 0.5 ? dy / d : (c.y - sol.y) / (Math.hypot(c.x - sol.x, c.y - sol.y) || 1)
      ex += ux * k * HUECO_SINTESIS * 0.6
      ey += uy * k * HUECO_SINTESIS * 0.6
    }
    if (ex === 0 && ey === 0) break
    c = fuera({ x: c.x + ex, y: c.y + ey })
  }
  return c
}

/** Las notas que se proponen al empezar a unir desde una: ella y las de sus hilos. */
export function vecinas(g: Galaxia, id: string): string[] {
  return [id, ...hilosDe(g, id).map((h) => h.otra)]
}

/** Un texto largo en una línea corta para la galaxia. */
export function acortar(texto: string, max = 34): string {
  const t = texto.replace(/\s+/g, ' ').trim()
  return t.length <= max ? t : `${t.slice(0, max - 1).trimEnd()}…`
}

/** Un trozo de Markdown sencillo, para pintarlo sin librerías ni HTML crudo. */
export type Bloque = { tipo: 'parrafo'; trozos: Trozo[] } | { tipo: 'lista'; elementos: Trozo[][] }
export type Trozo = { texto: string; negrita: boolean }

/** **negrita** dentro de una línea. */
export function trozos(linea: string): Trozo[] {
  const fuera: Trozo[] = []
  const re = /\*\*([^*]+)\*\*/g
  let desde = 0
  for (let m = re.exec(linea); m; m = re.exec(linea)) {
    if (m.index > desde) fuera.push({ texto: linea.slice(desde, m.index), negrita: false })
    fuera.push({ texto: m[1], negrita: true })
    desde = m.index + m[0].length
  }
  if (desde < linea.length) fuera.push({ texto: linea.slice(desde), negrita: false })
  return fuera
}

/** Párrafos separados por líneas en blanco, y listas de líneas que empiezan por «-», «*» o «1.». */
export function bloques(texto: string): Bloque[] {
  const fuera: Bloque[] = []
  let parrafo: string[] = []
  let lista: string[] = []
  const cerrar = (): void => {
    if (parrafo.length) fuera.push({ tipo: 'parrafo', trozos: trozos(parrafo.join(' ')) })
    if (lista.length) fuera.push({ tipo: 'lista', elementos: lista.map(trozos) })
    parrafo = []
    lista = []
  }
  for (const cruda of texto.replace(/\r\n/g, '\n').split('\n')) {
    const linea = cruda.trim().replace(/^#+\s*(.*)$/, '**$1**')
    const item = /^(?:[-*•]|\d+[.)])\s+(.*)$/.exec(linea)
    if (!linea) cerrar()
    else if (item) {
      if (parrafo.length) {
        fuera.push({ tipo: 'parrafo', trozos: trozos(parrafo.join(' ')) })
        parrafo = []
      }
      lista.push(item[1])
    } else {
      if (lista.length) {
        fuera.push({ tipo: 'lista', elementos: lista.map(trozos) })
        lista = []
      }
      parrafo.push(linea)
    }
  }
  cerrar()
  return fuera
}
