/**
 * El aviso de abajo, sin tapar los paneles del nodo abierto (19/12, él: «los avisos de Claude no deben tapar los
 * menús de notas, Claude propone ni a dónde va unido»). La regla está en `@shared/hueco`; aquí se mide la
 * pantalla y se coloca, cada vez que cambia algo: se abre o se cierra un panel, cambia de tamaño uno, el aviso o
 * la ventana. Sin animación: va a su sitio de golpe.
 */
import { useLayoutEffect, useRef } from 'react'
import { sitioDelAviso, type CajaAviso } from '@shared/hueco'

const caja = (e: Element): CajaAviso => {
  const r = e.getBoundingClientRect()
  return { izq: r.left, arriba: r.top, der: r.right, abajo: r.bottom }
}

/** La referencia que hay que ponerle al contenedor del aviso (`.clasificar`). */
export function useAvisoSinTapar(): React.RefObject<HTMLDivElement | null> {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    const raiz = el?.parentElement
    if (!el || !raiz) return
    const mirados = new Set<Element>()
    const colocar = (): void => {
      // Primero a su sitio de siempre, para medirlo ahí.
      el.style.left = ''
      el.style.bottom = ''
      el.style.maxWidth = ''
      el.style.width = ''
      el.classList.remove('estrecho')
      // En estrecho la pantalla se ordena de otra manera (el aviso va encima de la tarjeta).
      const paneles = window.innerWidth > 760 ? [...raiz.querySelectorAll(':scope > .tarjeta:not(.vacia)')] : []
      for (const p of paneles) {
        if (mirados.has(p)) continue
        mirados.add(p)
        tamaños.observe(p)
      }
      for (const p of [...mirados]) {
        if (p.isConnected) continue
        mirados.delete(p)
        tamaños.unobserve(p)
      }
      if (paneles.length === 0) return
      const atajo = raiz.querySelector(':scope > .atajo')
      const barra = raiz.querySelector(':scope > .barra')
      const sitio = sitioDelAviso({
        aviso: caja(el),
        paneles: paneles.map(caja),
        desde: atajo ? caja(atajo).der : 0,
        ancho: window.innerWidth,
        alto: window.innerHeight,
        barra: barra ? caja(barra).abajo : 0
      })
      if (sitio.donde === 'igual') return
      el.style.left = `${sitio.centro}px`
      // Movido hacia un lado le queda menos sitio hasta el borde y se encogería: que mida lo suyo.
      el.style.width = 'max-content'
      if (sitio.donde === 'encima') el.style.bottom = `${sitio.abajo}px`
      if (sitio.donde !== 'hueco' || !sitio.ancho) return
      el.style.maxWidth = `${sitio.ancho}px`
      el.classList.add('estrecho')
    }
    const tamaños = new ResizeObserver(colocar)
    tamaños.observe(el)
    tamaños.observe(raiz)
    const atajo = raiz.querySelector(':scope > .atajo')
    if (atajo) tamaños.observe(atajo)
    // Los paneles son hijos directos de la raíz: al abrirse o cerrarse uno, se coloca otra vez.
    const hijos = new MutationObserver(colocar)
    hijos.observe(raiz, { childList: true })
    colocar()
    return () => {
      tamaños.disconnect()
      hijos.disconnect()
    }
  }, [])
  return ref
}
