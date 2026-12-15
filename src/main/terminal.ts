/**
 * Claude Code dentro de BRAIN II (15/12, él): al desarrollar una unión, su
 * terminal se abre en la propia app, junto al panel del proyecto, en vez de en
 * una ventana de Windows Terminal. Sigue trabajando aunque se contraiga o se
 * cierre el panel; solo para si se cierra la terminal o la app.
 *
 * Para saber si Claude trabaja o te espera, sus hooks escriben una palabra en
 * un archivo que se vigila: «trabaja» al recibir un encargo o usar una
 * herramienta, «espera» al acabar su turno o al pedir permiso.
 */
import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { IPty } from 'node-pty'
import type { EstadoTerminal, InfoTerminal } from '@shared/tipos'
import { argumentosClaude } from './desarrollar'

/** Lo que se guarda de la salida para repintarla al volver a abrir el panel. */
const MAX_SALIDA = 400_000
/** Cada cuánto se mira si los hooks han dejado un estado nuevo. */
const VIGILAR_MS = 700

interface Terminal {
  info: InfoTerminal
  proceso: IPty
  salida: string
  marca: string
  visto: number
}

const terminales = new Map<string, Terminal>()
let carpeta = ''
let enviar: (canal: string, dato: unknown) => void = () => {}
let vigia: ReturnType<typeof setInterval> | null = null

export function iniciarTerminales(carpetaDatos: string, avisar: (canal: string, dato: unknown) => void): void {
  carpeta = join(carpetaDatos, 'terminales')
  enviar = avisar
}

/** Los hooks de Claude Code de esta terminal: cada uno escribe su estado en la marca. */
export function ajustesHooks(marca: string): string {
  const escribir = (estado: EstadoTerminal): Array<{ hooks: Array<{ type: 'command'; command: string }> }> => [{ hooks: [{ type: 'command', command: `echo ${estado} > "${marca.replace(/\\/g, '/')}"` }] }]
  return JSON.stringify({
    hooks: {
      UserPromptSubmit: escribir('trabaja'),
      PreToolUse: escribir('trabaja'),
      PostToolUse: escribir('trabaja'),
      Notification: escribir('espera'),
      Stop: escribir('espera')
    }
  })
}

function nombreSeguro(id: string): string {
  return id.replace(/[^a-zA-Z0-9_-]/g, '_')
}

function avisarEstado(t: Terminal): void {
  enviar('terminal:estado', { ...t.info })
}

function vigilar(): void {
  if (vigia) return
  vigia = setInterval(() => {
    for (const t of terminales.values()) {
      if (t.info.estado === 'fin') continue
      try {
        const m = statSync(t.marca).mtimeMs
        if (m === t.visto) continue
        t.visto = m
        // Según la consola, «echo» escribe en UTF-8 o en UTF-16: solo cuentan las letras.
        const dice = readFileSync(t.marca, 'latin1').replace(/[^a-z]/g, '')
        const estado: EstadoTerminal = dice.includes('espera') ? 'espera' : 'trabaja'
        if (estado !== t.info.estado) {
          t.info.estado = estado
          avisarEstado(t)
        }
      } catch {
        /* aún no ha escrito nada */
      }
    }
    if (terminales.size === 0 && vigia) {
      clearInterval(vigia)
      vigia = null
    }
  }, VIGILAR_MS)
}

/** Abre (o devuelve, si ya está) la terminal de una unión con Claude Code dentro. */
export async function abrirTerminal(id: string, titulo: string, dir: string, exe: string | null, primera: boolean): Promise<InfoTerminal> {
  const ya = terminales.get(id)
  if (ya && ya.info.estado !== 'fin') {
    enviar('terminal:mostrar', { ...ya.info })
    return { ...ya.info }
  }
  if (ya) cerrarTerminal(id)
  if (!exe) throw new Error('No encuentro Claude Code en este equipo.')
  mkdirSync(carpeta, { recursive: true })
  const marca = join(carpeta, `${nombreSeguro(id)}.estado`)
  const ajustes = join(carpeta, `${nombreSeguro(id)}.json`)
  rmSync(marca, { force: true })
  writeFileSync(ajustes, ajustesHooks(marca), 'utf8')
  // Se carga aquí, no arriba: si el módulo nativo fallara, la app arranca igual y solo falla esto.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const pty = require('node-pty') as typeof import('node-pty')
  const proceso = pty.spawn(exe, ['--settings', ajustes, ...argumentosClaude(primera)], {
    name: 'xterm-256color',
    cols: 100,
    rows: 30,
    cwd: dir,
    env: { ...process.env, FORCE_COLOR: '1' } as Record<string, string>
  })
  const t: Terminal = { info: { id, titulo, carpeta: dir, estado: primera ? 'trabaja' : 'espera' }, proceso, salida: '', marca, visto: 0 }
  terminales.set(id, t)
  proceso.onData((d) => {
    t.salida = (t.salida + d).slice(-MAX_SALIDA)
    enviar('terminal:datos', { id, datos: d })
  })
  proceso.onExit(() => {
    t.info.estado = 'fin'
    avisarEstado(t)
  })
  vigilar()
  enviar('terminal:mostrar', { ...t.info })
  return { ...t.info }
}

export function escribirTerminal(id: string, datos: string): void {
  const t = terminales.get(id)
  if (t && t.info.estado !== 'fin') t.proceso.write(datos)
}

export function tamanoTerminal(id: string, cols: number, rows: number): void {
  const t = terminales.get(id)
  if (!t || t.info.estado === 'fin' || !(cols > 1 && rows > 1)) return
  try {
    t.proceso.resize(Math.floor(cols), Math.floor(rows))
  } catch {
    /* ya se había ido */
  }
}

export function salidaTerminal(id: string): string {
  return terminales.get(id)?.salida ?? ''
}

export function listaTerminales(): InfoTerminal[] {
  return [...terminales.values()].map((t) => ({ ...t.info }))
}

/** Para a Claude Code y quita la terminal. */
export function cerrarTerminal(id: string): void {
  const t = terminales.get(id)
  if (!t) return
  terminales.delete(id)
  try {
    if (t.info.estado !== 'fin') t.proceso.kill()
  } catch {
    /* ya se había ido */
  }
  rmSync(t.marca, { force: true })
  enviar('terminal:cerrada', id)
}

/** Al salir de la app no se dejan Claudes sueltos. */
export function cerrarTodas(): void {
  for (const id of [...terminales.keys()]) cerrarTerminal(id)
}
