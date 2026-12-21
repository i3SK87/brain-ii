/**
 * El diccionario inglés, por partes (una por zona de la app) para que cada
 * una se lleve a la vez sin pisarse. Si una clave sale en dos partes, manda
 * la última; `npm run textos` avisa si dicen cosas distintas.
 */
import app from './app'
import tarjetas from './tarjetas'
import paneles from './paneles'
import interfaz from './interfaz'
import principal from './principal'
import servicios from './servicios'
import claude from './claude'

export const PARTES: Record<string, Record<string, string>> = { app, tarjetas, paneles, interfaz, principal, servicios, claude }

const en: Record<string, string> = Object.assign({}, ...Object.values(PARTES))

export default en
