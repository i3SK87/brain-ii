/** Iconos pequeños que se repiten: el reloj de los avisos, la chincheta de las fijadas y los del pie del panel de un nexo. */

/** El dorado de lo fijado: la chincheta de la tarjeta y el anillo del nodo en la red (19/12). */
export const DORADO_FIJADA = '#f0c674'

/**
 * El reloj de los avisos, en 11×12: la esfera y las agujas. También la alarma de los nodos en la red (19/12; antes una
 * campana, 20/12 él: «un reloj en lugar de la campanita»).
 */
export const ESFERA_RELOJ = 'M5.5 1.9a4.6 4.6 0 1 1 0 9.2a4.6 4.6 0 1 1 0-9.2Z'
export const AGUJAS_RELOJ = 'M5.5 4.1v2.5l1.6 1'

export function Reloj(): React.JSX.Element {
  return (
    <svg width="11" height="12" viewBox="0 0 11 12" aria-hidden="true">
      <path d={ESFERA_RELOJ} stroke="currentColor" strokeWidth="1.15" fill="none" />
      <path d={AGUJAS_RELOJ} stroke="currentColor" strokeWidth="1.15" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/** Un clip (Lucide «paperclip»): un archivo adjunto. */
export function Clip(): React.JSX.Element {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true">
      <path d="m16 6-8.414 8.586a2 2 0 0 0 2.829 2.829l8.414-8.586a4 4 0 1 0-5.657-5.657l-8.379 8.551a6 6 0 1 0 8.485 8.485l8.379-8.551" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/** Los trazos de la chincheta (Lucide «pin»), en 24×24: la aguja y la cabeza. */
export const AGUJA_CHINCHETA = 'M12 17v5'
export const CABEZA_CHINCHETA =
  'M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1Z'

export function Chincheta({ llena = false, tam = 13 }: { llena?: boolean; tam?: number }): React.JSX.Element {
  return (
    <svg width={tam} height={tam} viewBox="0 0 24 24" aria-hidden="true">
      <path d={AGUJA_CHINCHETA} stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
      <path
        d={CABEZA_CHINCHETA}
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinejoin="round"
        fill={llena ? 'currentColor' : 'none'}
      />
    </svg>
  )
}

/** Los trazos del candado (Lucide «lock» y «lock-open»), en 24×24: el cuerpo y el arco, cerrado o abierto. */
export const CUERPO_CANDADO = 'M5 11h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2Z'
export const ARCO_CANDADO = 'M7 11V7a5 5 0 0 1 10 0v4'
const ARCO_ABIERTO = 'M7 11V7a5 5 0 0 1 9.9-1'

/** Lo bloqueado (19/12, «Chincheta que protege»): no se borra mientras lo esté. */
export function Candado({ cerrado = false, tam = 13 }: { cerrado?: boolean; tam?: number }): React.JSX.Element {
  return (
    <svg width={tam} height={tam} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={cerrado ? ARCO_CANDADO : ARCO_ABIERTO} />
      <path d={CUERPO_CANDADO} fill={cerrado ? 'currentColor' : 'none'} />
    </svg>
  )
}

/** Los del pie del panel de un nexo (16/12, él: iconos en vez de palabras). Trazos de Lucide. */
export type QueIcono = 'borrar' | 'rehacer' | 'copiar' | 'copiado' | 'editar' | 'plegar' | 'desplegar' | 'cerrar' | 'todas' | 'ideas' | 'chispa' | 'deshacer' | 'expandir' | 'enlace'
const TRAZOS: Record<QueIcono, string[]> = {
  borrar: ['M3 6h18', 'M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6', 'M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2'],
  rehacer: ['M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8', 'M3 3v5h5'],
  copiar: ['M10 8h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2Z', 'M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2'],
  copiado: ['M20 6 9 17l-5-5'],
  // Abrir en grande (20/12): un cuadro con una flecha que sale (él: no las dos flechas de desplegar en la red).
  expandir: ['M21 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h6', 'm21 3-9 9', 'M15 3h6v6'],
  cerrar: ['M18 6 6 18', 'm6 6 12 12'],
  enlace: ['M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71', 'M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71'],
  todas: ['M18 6 7 17l-5-5', 'm22 10-7.5 7.5L13 16'],
  ideas: ['M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z', 'M20 3v4', 'M22 5h-4'],
  // La chispa de pedir ideas a Claude (20/12, elegida por él): rayos de distinto largo desde el centro.
  chispa: ['M12 12V2.5', 'M12 12l6.2-7.4', 'M12 12h9.5', 'M12 12l7 6.5', 'M12 12v9.5', 'M12 12l-6.6 7', 'M12 12H2.5', 'M12 12 5.3 5'],
  deshacer: ['M9 14 4 9l5-5', 'M4 9h10.5a5.5 5.5 0 0 1 0 11H11'],
  plegar: ['M4 14h6v6', 'M20 10h-6V4', 'M14 10l7-7', 'M3 21l7-7'],
  desplegar: ['M15 3h6v6', 'M9 21H3v-6', 'M21 3l-7 7', 'M3 21l7-7'],
  editar: ['M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z', 'm15 5 4 4']
}
export function Icono({ que, tam = 15 }: { que: QueIcono; tam?: number }): React.JSX.Element {
  return (
    <svg width={tam} height={tam} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {TRAZOS[que].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  )
}
