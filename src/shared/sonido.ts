/** Los sonidos de la app (18/12) y cuál gana cuando coinciden: el resto vive en el renderer (sonido.ts). */

export type Sonido = 'clic' | 'abrir' | 'cerrar' | 'entrar' | 'salir' | 'nueva' | 'hecho' | 'borrar' | 'nexo'

/** De más a menos importante: en un mismo instante suena el primero. */
const ORDEN: Sonido[] = ['nexo', 'borrar', 'hecho', 'nueva', 'entrar', 'salir', 'abrir', 'cerrar', 'clic']

/** Qué suena de una tanda de pedidos que llegan a la vez. */
export function ganador(lista: Sonido[]): Sonido | undefined {
  return ORDEN.find((x) => lista.includes(x))
}
