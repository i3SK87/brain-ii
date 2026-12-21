/**
 * Los avisos de lo que ha pasado, cortos (20/12, él: «más compactos, que no pequeños, y sin frases tan largas»;
 * forma elegida sobre maqueta, https://claude.ai/artifact/BawSHTarAUpFX8xB4MUsBT: la mini tarjeta con su icono).
 * En vez de una frase, un rótulo (qué ha pasado), el título corto del nodo o nexo, y a dónde va o un dato:
 * HECHO · Compra del sábado → Sábado en Barcelona. Sin cortar nada (20/12, él: «no cortes mensajes, resúmelos o
 * expande la tarjeta para que quepan»): lo resumido es el título corto del nodo; si aun así no cabe, la tarjeta crece.
 *
 * Viajan como hasta ahora, uno por línea en `EstadoClasificar.aviso`: cada línea es uno de estos en JSON.
 */
import { t } from './i18n'

/** Qué es, para el color y el icono: lo hecho (verde), lo de los nexos (oro), lo de la red (gris) y lo que se va (salmón). */
export type TipoAviso = 'hecho' | 'nexo' | 'red' | 'fuera'

export interface AvisoCorto {
  tipo: TipoAviso
  /** Qué ha pasado, en una o dos palabras: «Hecho», «Nexo nuevo». Se pinta en mayúsculas. */
  rotulo: string
  /** De qué: el título corto del nodo o del nexo, o la cuenta («3 hilos nuevos»). */
  titulo: string
  /** A dónde va, tras una flecha. */
  destino?: string
  /** Un dato más, tras un punto: «5 nodos». */
  extra?: string
}

/** Un aviso listo para la cola de abajo (una línea). */
export function aviso(tipo: TipoAviso, rotulo: string, titulo: string, mas: { destino?: string; extra?: string } = {}): string {
  const limpio = (t: string): string => t.replace(/\s+/g, ' ').trim()
  const a: AvisoCorto = { tipo, rotulo, titulo: limpio(titulo) }
  if (mas.destino) a.destino = limpio(mas.destino)
  if (mas.extra) a.extra = mas.extra
  return JSON.stringify(a)
}

const TIPOS: TipoAviso[] = ['hecho', 'nexo', 'red', 'fuera']

/** Una línea de la cola, leída. Una que no sea de estas (una frase suelta de antes) sale tal cual, en gris. */
export function leerAviso(linea: string): AvisoCorto {
  try {
    const a = JSON.parse(linea) as Partial<AvisoCorto>
    if (a && typeof a === 'object' && TIPOS.includes(a.tipo as TipoAviso) && typeof a.rotulo === 'string' && typeof a.titulo === 'string')
      return { tipo: a.tipo as TipoAviso, rotulo: a.rotulo, titulo: a.titulo, ...(typeof a.destino === 'string' ? { destino: a.destino } : {}), ...(typeof a.extra === 'string' ? { extra: a.extra } : {}) }
  } catch {
    // No es JSON: una frase.
  }
  return { tipo: 'red', rotulo: t('Aviso'), titulo: linea }
}

/** «1 nodo», «3 nodos». */
export function cuenta(n: number, uno: string, varios = `${uno}s`): string {
  return `${n} ${n === 1 ? uno : varios}`
}
