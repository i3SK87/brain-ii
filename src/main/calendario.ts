import { net, powerMonitor, safeStorage, shell } from 'electron'
import { createHash, randomBytes } from 'node:crypto'
import { createServer, type Server } from 'node:http'
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { cambiosPendientes, eventosDeseados, type EventoDeCalendario, type EventoSubido } from '@shared/calendario'
import type { EstadoCalendario } from '@shared/tipos'
import type { Almacen } from './almacen'
import { avisoCifrado, cifradoDebil } from './cifrado'
import { idioma, t } from '@shared/i18n'

/**
 * Los recordatorios, copiados a un calendario «BRAIN II» de Google
 * Calendar, para que el móvil avise aunque el PC esté apagado.
 *
 * Calcado de BONK y GG. El permiso es `calendar.app.created`: deja crear calendarios
 * y tocar solo los que ha creado esta aplicación; los demás no los ve.
 *
 * El id y el secreto del cliente de Google Cloud viven en `google-oauth.json`,
 * en la carpeta de datos y no en el código, porque el repositorio es público.
 * El permiso concedido se guarda cifrado con DPAPI en `google-token.bin`.
 */

const AMBITO = 'https://www.googleapis.com/auth/calendar.app.created'
const API = 'https://www.googleapis.com/calendar/v3'
const NOMBRE_CALENDARIO = 'BRAIN II'

const ESPERA_TRAS_CAMBIO = 5_000
const PRIMERA = 15_000
const CADA = 30 * 60_000
const PLAZO_PERMISO = 5 * 60_000
/** Lo que se espera a Google en cada petición: sin esto, una que se queda parada dejaba la sincronización colgada para siempre. */
const PLAZO_RED = 30_000

interface Credenciales {
  client_id: string
  client_secret: string
}

interface Guardado {
  refreshToken: string
  calendarId: string | null
}

let carpeta = ''
let almacen: Almacen | null = null
let estado: EstadoCalendario = { fase: 'sin-credenciales', eventos: 0, mensaje: null, enlace: null }
let avisar: (nuevo: EstadoCalendario) => void = () => {}

let acceso: { token: string; caduca: number } | null = null
let enMarcha = false
let otraVez = false
let pendiente: NodeJS.Timeout | null = null
let servidor: Server | null = null
/** Sube con cada «Conectar» o «Cancelar»: solo el último intento cambia el estado. */
let intentos = 0

export function estadoCalendario(): EstadoCalendario {
  return estado
}

function poner(patch: Partial<EstadoCalendario>): void {
  estado = { ...estado, ...patch }
  avisar(estado)
}

const rutaCredenciales = (): string => join(carpeta, 'google-oauth.json')
const rutaToken = (): string => join(carpeta, 'google-token.bin')

function credenciales(): Credenciales | null {
  try {
    const leido = JSON.parse(readFileSync(rutaCredenciales(), 'utf8')) as Partial<Credenciales> & {
      installed?: Partial<Credenciales>
    }
    // Vale el JSON tal cual lo baja Google Cloud ({ installed: {...} }) o plano.
    const c = leido.installed ?? leido
    if (c.client_id && c.client_secret) return { client_id: c.client_id, client_secret: c.client_secret }
  } catch {
    // No está o no se entiende: es lo mismo que no tenerlo.
  }
  return null
}

function leerGuardado(): Guardado | null {
  if (!existsSync(rutaToken())) return null
  try {
    const leido = JSON.parse(safeStorage.decryptString(readFileSync(rutaToken()))) as Partial<Guardado>
    return leido.refreshToken ? { refreshToken: leido.refreshToken, calendarId: leido.calendarId ?? null } : null
  } catch (error) {
    console.error('[calendario]', error)
    return null
  }
}

function escribirGuardado(guardado: Guardado): void {
  if (cifradoDebil()) console.warn('[calendario]', avisoCifrado())
  writeFileSync(rutaToken(), safeStorage.encryptString(JSON.stringify(guardado)))
}

function legible(error: unknown): string {
  const texto = error instanceof Error ? error.message : String(error)
  if (/ENOTFOUND|ENETUNREACH|EAI_AGAIN|ETIMEDOUT|ECONNREFUSED|ECONNRESET|ERR_INTERNET_DISCONNECTED|ERR_NAME_NOT_RESOLVED|ERR_NETWORK/.test(texto)) {
    return t('Sin conexión con Google. Se reintenta sola.')
  }
  return texto
}

class ErrorDeGoogle extends Error {
  constructor(
    readonly status: number,
    mensaje: string
  ) {
    super(mensaje)
  }
}

async function pedirToken(campos: Record<string, string>): Promise<{
  access_token: string
  expires_in: number
  refresh_token?: string
  scope?: string
}> {
  const respuesta = await net.fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(campos).toString(),
    signal: AbortSignal.timeout(PLAZO_RED)
  })
  const cuerpo = (await respuesta.json()) as Record<string, unknown>
  if (!respuesta.ok) throw new ErrorDeGoogle(respuesta.status, String(cuerpo.error ?? respuesta.status))
  return cuerpo as never
}

/** Un token de acceso que valga ahora. Si Google ya no reconoce el permiso, se olvida. */
async function tokenDeAcceso(): Promise<string> {
  if (acceso && acceso.caduca > Date.now() + 60_000) return acceso.token
  const cred = credenciales()
  const guardado = leerGuardado()
  if (!cred || !guardado) throw new Error(t('BRAIN II no está conectado con Google Calendar.'))
  try {
    const tk = await pedirToken({
      client_id: cred.client_id,
      client_secret: cred.client_secret,
      refresh_token: guardado.refreshToken,
      grant_type: 'refresh_token'
    })
    acceso = { token: tk.access_token, caduca: Date.now() + tk.expires_in * 1000 }
    return acceso.token
  } catch (error) {
    if (error instanceof ErrorDeGoogle && error.message === 'invalid_grant') {
      rmSync(rutaToken(), { force: true })
      acceso = null
      throw new Error(t('Google ya no reconoce el permiso. Vuelve a conectar.'))
    }
    throw error
  }
}

async function google<T>(metodo: string, ruta: string, cuerpo?: unknown): Promise<T> {
  const token = await tokenDeAcceso()
  const respuesta = await net.fetch(`${API}${ruta}`, {
    method: metodo,
    headers: { Authorization: `Bearer ${token}`, ...(cuerpo ? { 'Content-Type': 'application/json' } : {}) },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
    signal: AbortSignal.timeout(PLAZO_RED)
  })
  if (respuesta.status === 204) return undefined as T
  const texto = await respuesta.text()
  if (!respuesta.ok) {
    let mensaje = t('Google respondió {status}', { status: respuesta.status })
    try {
      const leido = JSON.parse(texto) as { error?: { message?: string } }
      if (leido.error?.message) mensaje = `${mensaje}: ${leido.error.message}`
    } catch {
      // Sin cuerpo legible: con el código basta.
    }
    throw new ErrorDeGoogle(respuesta.status, mensaje)
  }
  return (texto ? JSON.parse(texto) : undefined) as T
}

const zona = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Madrid'

/** El calendario «BRAIN II»; si se borró a mano desde Google, se hace otro. */
async function calendario(guardado: Guardado): Promise<string> {
  if (guardado.calendarId) {
    try {
      await google('GET', `/calendars/${encodeURIComponent(guardado.calendarId)}`)
      return guardado.calendarId
    } catch (error) {
      if (!(error instanceof ErrorDeGoogle) || (error.status !== 404 && error.status !== 410)) throw error
    }
  }
  const creado = await google<{ id: string }>('POST', '/calendars', {
    summary: NOMBRE_CALENDARIO,
    description: t('Los recordatorios de BRAIN II. Lo rehace BRAIN II solo.'),
    timeZone: zona()
  })
  escribirGuardado({ ...guardado, calendarId: creado.id })
  return creado.id
}

interface EventoDeGoogle {
  id: string
  start?: { dateTime?: string; date?: string }
  extendedProperties?: { private?: Record<string, string> }
}

async function subidos(calendarId: string, ahora: Date): Promise<EventoSubido[]> {
  const salida: EventoSubido[] = []
  let pagina: string | undefined
  const ayer = new Date(ahora.getTime() - 86_400_000)
  do {
    const query = new URLSearchParams({
      timeMin: ayer.toISOString(),
      singleEvents: 'true',
      maxResults: '2500',
      ...(pagina ? { pageToken: pagina } : {})
    })
    const r = await google<{ items?: EventoDeGoogle[]; nextPageToken?: string }>(
      'GET',
      `/calendars/${encodeURIComponent(calendarId)}/events?${query}`
    )
    for (const e of r.items ?? []) {
      const privado = e.extendedProperties?.private
      salida.push({
        id: e.id,
        firma: privado?.brain ? (privado.firma ?? '') : null,
        inicio: Date.parse(e.start?.dateTime ?? e.start?.date ?? '') || 0
      })
    }
    pagina = r.nextPageToken
  } while (pagina)
  return salida
}

async function subir(calendarId: string, evento: EventoDeCalendario, nuevo: boolean): Promise<void> {
  const base = `/calendars/${encodeURIComponent(calendarId)}/events`
  if (!nuevo) {
    await google('PUT', `${base}/${evento.id}`, evento)
    return
  }
  try {
    await google('POST', base, evento)
  } catch (error) {
    // Ese id ya existió y se borró: Google lo guarda cancelado. Se resucita.
    if (error instanceof ErrorDeGoogle && error.status === 409) {
      await google('PUT', `${base}/${evento.id}`, { ...evento, status: 'confirmed' })
      return
    }
    throw error
  }
}

async function pasada(): Promise<void> {
  const guardado = leerGuardado()
  if (!guardado || !almacen) {
    poner({ fase: credenciales() ? 'desconectado' : 'sin-credenciales' })
    return
  }
  poner({ fase: 'sincronizando', mensaje: null })
  const calendarId = await calendario(guardado)
  const ahora = new Date()
  const g = almacen.galaxia()
  const deseados = eventosDeseados(g.ideas, ahora, zona(), g.sintesis ?? [])
  const { crear, cambiar, borrar } = cambiosPendientes(deseados, await subidos(calendarId, ahora), ahora)
  for (const evento of crear) await subir(calendarId, evento, true)
  for (const evento of cambiar) await subir(calendarId, evento, false)
  for (const id of borrar) {
    try {
      await google('DELETE', `/calendars/${encodeURIComponent(calendarId)}/events/${id}`)
    } catch (error) {
      if (!(error instanceof ErrorDeGoogle) || (error.status !== 404 && error.status !== 410)) throw error
    }
  }
  poner({ fase: 'al-dia', eventos: deseados.length, mensaje: null })
}

/** Pone el calendario al día. Si ya hay una pasada en marcha, se apunta otra. */
export async function sincronizarCalendario(): Promise<EstadoCalendario> {
  if (enMarcha) {
    otraVez = true
    return estado
  }
  enMarcha = true
  try {
    do {
      otraVez = false
      await pasada()
    } while (otraVez)
  } catch (error) {
    console.error('[calendario]', error)
    poner({ fase: leerGuardado() ? 'error' : 'desconectado', mensaje: legible(error) })
  } finally {
    enMarcha = false
    // Un cambio pedido mientras una pasada fallaba no se pierde (19/12): otra, dentro de un rato.
    if (otraVez) {
      otraVez = false
      pedirSincronizacion()
    }
  }
  return estado
}

/** Algo ha cambiado en las notas: dentro de unos segundos, una pasada. */
export function pedirSincronizacion(): void {
  if (!existsSync(rutaToken())) return
  if (pendiente) clearTimeout(pendiente)
  pendiente = setTimeout(() => {
    pendiente = null
    void sincronizarCalendario()
  }, ESPERA_TRAS_CAMBIO)
}

function pagina(titulo: string, texto: string): string {
  return `<!DOCTYPE html><html lang="${idioma()}"><meta charset="utf-8"><title>BRAIN II</title>
<body style="font-family:'JetBrains Mono',Consolas,monospace;background:#0b0b0d;color:#e8e8e8;display:grid;place-items:center;height:100vh;margin:0">
<div style="text-align:center;max-width:460px"><h1 style="font-weight:400">${titulo}</h1><p style="opacity:.7">${texto}</p></div></body></html>`
}

/**
 * Pedir permiso: el navegador abre la pantalla de Google y la respuesta vuelve
 * a un puerto local (127.0.0.1), con PKCE. Google no deja iniciar sesión dentro
 * de una ventana de Electron.
 */
export async function conectarCalendario(): Promise<EstadoCalendario> {
  const cred = credenciales()
  if (!cred) {
    poner({ fase: 'sin-credenciales' })
    return estado
  }
  servidor?.close()
  const verificador = randomBytes(32).toString('base64url')
  const reto = createHash('sha256').update(verificador).digest('base64url')
  const marca = randomBytes(16).toString('base64url')
  poner({ fase: 'conectando', mensaje: null, enlace: null })
  // Si se pulsa «Conectar» otra vez (o se cancela), este intento se acaba sin pisar el estado del nuevo.
  const intento = ++intentos
  let srv: Server | null = null

  try {
    const codigo = await new Promise<{ code: string; redirect: string }>((resolver, rechazar) => {
      srv = createServer((peticion, respuesta) => {
        const url = new URL(peticion.url ?? '/', 'http://127.0.0.1')
        if (url.pathname !== '/') {
          respuesta.writeHead(404).end()
          return
        }
        const error = url.searchParams.get('error')
        const code = url.searchParams.get('code')
        respuesta.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
        if (url.searchParams.get('state') !== marca || (!code && !error)) {
          respuesta.end(pagina(t('Algo no cuadra'), t('Esta respuesta no es la que esperaba BRAIN II. Vuelve a intentarlo.')))
          return
        }
        if (error || !code) {
          respuesta.end(pagina(t('Sin permiso'), t('No se ha conectado nada. Puedes cerrar esta pestaña.')))
          rechazar(new Error(t('No se dio permiso en Google.')))
          return
        }
        respuesta.end(pagina(t('BRAIN II conectado'), t('Puedes cerrar esta pestaña y volver a BRAIN II.')))
        const { port } = srv!.address() as { port: number }
        resolver({ code, redirect: `http://127.0.0.1:${port}` })
      })
      servidor = srv
      const plazo = setTimeout(() => rechazar(new Error(t('Se acabó el tiempo para dar permiso en Google.'))), PLAZO_PERMISO)
      // Cerrado antes de contestar (cancelado, u otro intento): la espera se acaba; si no, se quedaba colgada.
      srv.on('close', () => {
        clearTimeout(plazo)
        rechazar(new Error(t('Se ha cancelado la conexión.')))
      })
      srv.listen(0, '127.0.0.1', () => {
        const { port } = srv!.address() as { port: number }
        const auth = new URL('https://accounts.google.com/o/oauth2/v2/auth')
        auth.search = new URLSearchParams({
          client_id: cred.client_id,
          redirect_uri: `http://127.0.0.1:${port}`,
          response_type: 'code',
          scope: AMBITO,
          code_challenge: reto,
          code_challenge_method: 'S256',
          access_type: 'offline',
          prompt: 'consent',
          state: marca
        }).toString()
        poner({ enlace: auth.toString() })
        void shell.openExternal(auth.toString())
      })
    }).finally(() => {
      srv?.close()
      if (servidor === srv) {
        servidor = null
        poner({ enlace: null })
      }
    })

    const tk = await pedirToken({
      client_id: cred.client_id,
      client_secret: cred.client_secret,
      code: codigo.code,
      code_verifier: verificador,
      redirect_uri: codigo.redirect,
      grant_type: 'authorization_code'
    })
    if (!tk.refresh_token) throw new Error(t('Google no devolvió un permiso duradero. Vuelve a intentarlo.'))
    if (tk.scope && !tk.scope.split(' ').includes(AMBITO)) {
      throw new Error(t('Hace falta marcar el permiso de calendarios en la pantalla de Google.'))
    }
    const anterior = leerGuardado()
    escribirGuardado({ refreshToken: tk.refresh_token, calendarId: anterior?.calendarId ?? null })
    acceso = { token: tk.access_token, caduca: Date.now() + tk.expires_in * 1000 }
  } catch (error) {
    if (intento === intentos) poner({ fase: leerGuardado() ? 'error' : 'desconectado', mensaje: legible(error) })
    return estado
  }
  return sincronizarCalendario()
}

/** Dejar de esperar el permiso (se cerró la pestaña de Google sin contestar). */
export function cancelarConexion(): EstadoCalendario {
  intentos++
  servidor?.close()
  servidor = null
  poner({ fase: leerGuardado() ? 'al-dia' : credenciales() ? 'desconectado' : 'sin-credenciales', enlace: null, mensaje: null })
  return estado
}

/** Quitar el permiso. El calendario «BRAIN II» se queda en Google con lo que tenía. */
export async function desconectarCalendario(): Promise<EstadoCalendario> {
  const guardado = leerGuardado()
  rmSync(rutaToken(), { force: true })
  acceso = null
  if (guardado) {
    try {
      await net.fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(guardado.refreshToken)}`, {
        method: 'POST',
        signal: AbortSignal.timeout(PLAZO_RED)
      })
    } catch (error) {
      console.error('[calendario]', error)
    }
  }
  poner({ fase: credenciales() ? 'desconectado' : 'sin-credenciales', eventos: 0, mensaje: null })
  return estado
}

/** Una pasada al poco de abrir, otra cada media hora y otra al volver de suspender. */
export function iniciarCalendario(
  datos: string,
  notas: Almacen,
  notificar: (estado: EstadoCalendario) => void
): void {
  carpeta = datos
  almacen = notas
  avisar = notificar
  const conectado = leerGuardado() != null
  estado = { ...estado, fase: conectado ? 'al-dia' : credenciales() ? 'desconectado' : 'sin-credenciales' }
  if (conectado) setTimeout(() => void sincronizarCalendario(), PRIMERA)
  setInterval(() => {
    if (existsSync(rutaToken())) void sincronizarCalendario()
  }, CADA)
  powerMonitor.on('resume', () => pedirSincronizacion())
}
