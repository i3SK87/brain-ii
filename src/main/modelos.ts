/**
 * Qué modelo usa cada tarea, cómo se le llama a Claude Code y lo que este
 * cuenta del uso de la cuenta en cada llamada.
 */
import { MODELOS_POR_DEFECTO, type Modelo, type Tarea, type Uso, type Ventana } from '@shared/tipos'

const elegidos: Record<Tarea, Modelo> = { ...MODELOS_POR_DEFECTO }

export function modeloPara(tarea: Tarea): Modelo {
  return elegidos[tarea]
}

export function ponerModelos(m: Partial<Record<Tarea, Modelo>>): void {
  for (const t of ['ordenar', 'pensar'] as const) if (esModelo(m[t])) elegidos[t] = m[t]
}

export function esModelo(m: unknown): m is Modelo {
  return m === 'haiku' || m === 'sonnet' || m === 'opus' || m === 'fable'
}

/**
 * Las opciones de cada llamada. En `stream-json` llega, además del resultado,
 * el aviso de cuánto lleva gastado la cuenta. `--strict-mcp-config` deja fuera
 * los conectores del usuario: no los necesita y cargaban unos 50.000 tokens.
 */
export function argumentosClaude(modelo: string, esquema: object): string[] {
  return ['-p', '--model', modelo, '--tools', '', '--json-schema', JSON.stringify(esquema), '--output-format', 'stream-json', '--verbose', '--strict-mcp-config', '--no-session-persistence']
}

function ventana(v: unknown): Ventana | undefined {
  const o = v as { utilization?: unknown; resetsAt?: unknown } | undefined
  if (typeof o?.utilization !== 'number' || typeof o.resetsAt !== 'number') return undefined
  return { uso: Math.max(0, Math.min(1, o.utilization)), renueva: o.resetsAt * 1000 }
}

/** El último aviso de uso de una salida de Claude Code, si trae alguno. */
export function leerUso(salida: string, ahora = Date.now()): Uso | null {
  const lineas = salida.split('\n').filter((l) => l.includes('"rate_limit_event"'))
  for (const l of lineas.reverse()) {
    try {
      const info = (JSON.parse(l) as { rate_limit_info?: Record<string, unknown> }).rate_limit_info
      if (!info) continue
      const v = info.unifiedWindows as Record<string, unknown> | undefined
      const uso: Uso = { visto: ahora }
      const cinco = ventana(v?.five_hour)
      const semanal = ventana(v?.seven_day)
      if (cinco) uso.cincoHoras = cinco
      if (semanal) uso.semanal = semanal
      if (!cinco && !semanal) {
        const sola = ventana(info)
        if (sola && info.rateLimitType === 'five_hour') uso.cincoHoras = sola
        else if (sola && info.rateLimitType === 'seven_day') uso.semanal = sola
        else continue
      }
      return uso
    } catch {
      /* una línea rota: a por la anterior */
    }
  }
  return null
}

let oyente: ((u: Uso) => void) | null = null
/** Quién se entera del uso de cada llamada (los ajustes y la ventana). */
export function alLeerUso(fn: ((u: Uso) => void) | null): void {
  oyente = fn
}
export function avisarUso(salida: string): void {
  const u = oyente && leerUso(salida)
  if (u) oyente?.(u)
}
