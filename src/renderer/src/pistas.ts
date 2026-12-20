/**
 * Los tooltips con el diseño de la app (20/12, él: «que tengan el mismo diseño de la app»), en vez de los de
 * Windows. Todo `title` se guarda en `data-pista` (así el sistema no pinta el suyo) y un globo propio sale al
 * dejar el ratón encima. Se hace una vez, antes de pintar nada, para todas las piezas a la vez: no hay que tocar
 * ningún botón, y un `title` que cambia o se quita sigue funcionando igual.
 */

const ESPERA = 450
const MARGEN = 8

export function instalarPistas(): void {
  const proto = Element.prototype
  const poner = proto.setAttribute
  const quitar = proto.removeAttribute
  proto.setAttribute = function (nombre: string, valor: string): void {
    if (nombre === 'title' && !(this instanceof SVGTitleElement)) return poner.call(this, 'data-pista', valor)
    return poner.call(this, nombre, valor)
  }
  proto.removeAttribute = function (nombre: string): void {
    return quitar.call(this, nombre === 'title' ? 'data-pista' : nombre)
  }
  // Por si alguno llegó antes (el HTML de partida).
  const pasar = (): void => {
    for (const el of document.querySelectorAll('[title]')) {
      poner.call(el, 'data-pista', el.getAttribute('title') ?? '')
      quitar.call(el, 'title')
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', pasar, { once: true })
  else pasar()

  let globo: HTMLDivElement | null = null
  let sobre: Element | null = null
  let reloj = 0

  const esconder = (): void => {
    clearTimeout(reloj)
    sobre = null
    globo?.classList.remove('visible')
  }
  const mostrar = (el: Element): void => {
    const texto = el.getAttribute('data-pista')?.trim()
    if (!texto || !el.isConnected) return
    if (!globo) {
      globo = document.createElement('div')
      globo.className = 'pista'
      globo.setAttribute('role', 'tooltip')
      document.body.append(globo)
    }
    globo.textContent = texto
    globo.classList.remove('visible')
    // Debajo del elemento y centrado; si no cabe, encima; y siempre dentro de la ventana.
    const r = el.getBoundingClientRect()
    const g = globo.getBoundingClientRect()
    let y = r.bottom + MARGEN
    let arriba = false
    if (y + g.height > window.innerHeight - MARGEN) {
      y = r.top - MARGEN - g.height
      arriba = true
    }
    const x = Math.min(Math.max(MARGEN, r.left + r.width / 2 - g.width / 2), window.innerWidth - g.width - MARGEN)
    globo.style.left = `${Math.round(x)}px`
    globo.style.top = `${Math.round(Math.max(MARGEN, y))}px`
    globo.classList.toggle('arriba', arriba)
    void globo.offsetWidth
    globo.classList.add('visible')
  }

  document.addEventListener(
    'pointerover',
    (e) => {
      const el = (e.target as Element | null)?.closest?.('[data-pista]') ?? null
      if (el === sobre) return
      esconder()
      if (!el || e.pointerType === 'touch') return
      sobre = el
      reloj = window.setTimeout(() => sobre === el && mostrar(el), ESPERA)
    },
    true
  )
  document.addEventListener(
    'pointerout',
    (e) => {
      if (!sobre) return
      const a = e.relatedTarget as Node | null
      if (a && sobre.contains(a)) return
      esconder()
    },
    true
  )
  for (const ev of ['pointerdown', 'wheel', 'keydown', 'scroll'] as const) document.addEventListener(ev, esconder, { capture: true, passive: true })
  window.addEventListener('blur', esconder)
}
