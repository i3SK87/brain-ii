/**
 * Plegar y desplegar, por pasos y sin parpadeos (20/12, él: «no van bien en el orden que tienen que ir, hazlas
 * suaves y estoy viendo títulos e iconos parpadear»). Con animaciones de código (Web Animations), que no pisan las
 * de entrada de cada tarjeta: con clases, al quitarlas el navegador volvía a la de entrada y la repetía entera.
 * El orden, siempre el mismo: al plegar, se van las de al lado, de fuera adentro, y luego se recoge ella; al desplegar, se abre ella y
 * luego vuelve la de al lado.
 */

export const sinMovimiento = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Las curvas: la de moverse, la de irse y la de llegar. */
export const SUAVE = 'cubic-bezier(.4, 0, .2, 1)'
export const SALE = 'cubic-bezier(.4, 0, 1, 1)'
export const ENTRA = 'cubic-bezier(0, 0, .2, 1)'

/** Lo que dura cada paso, en ms. */
export const MS = { lado: 180, recoge: 300, abre: 340, apaga: 110 }

const acabada = (a: Animation): Promise<unknown> => a.finished.catch(() => undefined)

/**
 * Las de al lado se van y se quedan sin verse hasta que React las quite. De una en una (28/12, él: «en orden, no a la
 * vez»): primero la más lejana de la principal, que está a la derecha, y luego la siguiente.
 */
export async function irseLados(lados: Element[]): Promise<Animation[]> {
  const enOrden = lados.map((el) => ({ el, x: el.getBoundingClientRect().left })).sort((a, b) => a.x - b.x)
  const as: Animation[] = []
  for (const { el } of enOrden) {
    const a = el.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateX(24px)' }], { duration: MS.lado, easing: SALE, fill: 'forwards' })
    as.push(a)
    await acabada(a)
  }
  return as
}

/** Apagarse suave y quedarse apagado (hasta `cancelar`, ya con lo nuevo puesto). */
export function apagar(els: Element[], ms = MS.apaga): Promise<Animation[]> {
  const as = els.map((el) => el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms, easing: SALE, fill: 'forwards' }))
  return Promise.all(as.map(acabada)).then(() => as)
}

export function cancelar(as: Animation[]): void {
  for (const a of as) a.cancel()
}

/** Lo que mediría con una clase puesta: con una copia invisible al lado, sin tocar la de verdad. */
export function altoCon(el: HTMLElement, clase: string): number {
  const copia = el.cloneNode(true) as HTMLElement
  copia.classList.add(clase)
  copia.classList.remove('anima')
  copia.setAttribute('aria-hidden', 'true')
  copia.style.visibility = 'hidden'
  copia.style.pointerEvents = 'none'
  el.parentElement!.append(copia)
  const alto = copia.getBoundingClientRect().height
  copia.remove()
  return alto
}

/**
 * Recoger una tarjeta hasta su cabecera: se recorta por abajo y lo de dentro se apaga. Con `abajo`, la cabecera baja
 * con ella (la tarjeta del nodo, pegada abajo); si no, se queda arriba (el panel del nexo). Acaba en el último
 * fotograma, quieta: quien la llama pone la clase de plegada y luego cancela.
 */
export function recoger(el: HTMLElement, alto: number, dentro: Element[], abajo: boolean): Promise<Animation[]> {
  const total = el.getBoundingClientRect().height
  const corte = Math.max(0, total - alto)
  const caja = el.animate(
    [
      { clipPath: 'inset(0 0 0 0 round 12px)', transform: 'translateY(0)' },
      { clipPath: `inset(0 0 ${corte}px 0 round 12px)`, transform: abajo ? `translateY(${corte}px)` : 'translateY(0)' }
    ],
    { duration: MS.recoge, easing: SUAVE, fill: 'forwards' }
  )
  const apagados = dentro.map((d) => d.animate([{ opacity: 1 }, { opacity: 0 }], { duration: MS.recoge * 0.45, easing: SALE, fill: 'forwards' }))
  const todas = [caja, ...apagados]
  return Promise.all(todas.map(acabada)).then(() => todas)
}

/**
 * Abrirla desde su cabecera (ya desplegada en el DOM): se destapa hacia abajo (o hacia arriba con `abajo`) y lo de
 * dentro llega escalonado.
 */
export function abrir(el: HTMLElement, alto: number, dentro: Element[], abajo: boolean): Promise<void> {
  const total = el.getBoundingClientRect().height
  const corte = Math.max(0, total - alto)
  const caja = el.animate(
    [
      { clipPath: `inset(0 0 ${corte}px 0 round 12px)`, transform: abajo ? `translateY(${corte}px)` : 'translateY(0)' },
      { clipPath: 'inset(0 0 0 0 round 12px)', transform: 'translateY(0)' }
    ],
    { duration: MS.abre, easing: SUAVE }
  )
  const llegan = dentro.map((d, k) =>
    d.animate([{ opacity: 0, transform: 'translateY(-6px)' }, { opacity: 1, transform: 'none' }], { duration: 240, delay: 70 + k * 35, easing: ENTRA, fill: 'backwards' })
  )
  return Promise.all([caja, ...llegan].map(acabada)).then(() => undefined)
}

/** Lo de una franja que se apaga al plegarla o desplegarla: todo menos su botón de plegar, que no se mueve. */
function menosElDePlegar(el: Element): Element[] {
  const fuera: Element[] = []
  const mirar = (x: Element): void => {
    for (const h of x.children) {
      if (h.matches('.flecha.plegar')) continue
      if (h.querySelector('.flecha.plegar')) mirar(h)
      else fuera.push(h)
    }
  }
  mirar(el)
  return fuera
}

/**
 * Plegar o desplegar una franja de lado («Unido a», «Propuestas», «Sus nodos»): primero se apaga lo de dentro,
 * suave, y luego cambia (`cambiar`, con `flushSync`); lo nuevo entra con su animación de siempre. Antes el título
 * desaparecía de golpe y volvía: un parpadeo.
 */
export async function cambiarFranja(el: Element | null | undefined, cambiar: () => void): Promise<void> {
  if (!el || sinMovimiento()) return cambiar()
  const as = await apagar(menosElDePlegar(el), 90)
  cambiar()
  cancelar(as)
}
