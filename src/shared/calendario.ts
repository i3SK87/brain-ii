import type { Idea, Sintesis } from './tipos'
import { textoAlDia } from './recordatorios'
import { t } from './i18n'

/**
 * El texto de un nodo como se lee el día del evento (19/12): «Dentista hoy a las 10». Llega dicho desde hoy
 * («pasado mañana»), y así se quedaba en el móvil si el ordenador no se encendía hasta el día de la cita;
 * además cambiaba cada medianoche y el evento se volvía a subir.
 */
function textoElDia(idea: Idea, cuando: Date): string {
  return textoAlDia(idea.texto, cuando, cuando).trim()
}

/**
 * Los recordatorios (y las notas que dicen cuándo), como eventos de Google Calendar.
 *
 * Es para que el móvil avise aunque el PC esté apagado: los avisos los dispara
 * Google, así que basta con que los eventos estén allí con sus recordatorios.
 * Cada evento empieza a la hora del recordatorio y lleva el mismo aviso que
 * BRAIN II (una hora antes, o a las 9:00 si no dice la hora).
 *
 * Aquí está lo que no habla con nadie; la red está en `src/main/calendario.ts`.
 * Calcado de BONK y GG.
 */

const DURACION_MIN = 30

/** Marca los eventos como de BRAIN II, para no tocar nunca uno que no sea suyo. */
export const MARCA = 'brain'

export interface EventoDeCalendario {
  id: string
  summary: string
  description: string
  start: { dateTime: string; timeZone: string }
  end: { dateTime: string; timeZone: string }
  /** No ocupa la agenda. */
  transparency: 'transparent'
  reminders: { useDefault: false; overrides: Array<{ method: 'popup'; minutes: number }> }
  extendedProperties: { private: { brain: string; firma: string } }
}

/**
 * El id del evento, sacado de la nota: la misma nota es siempre el mismo
 * evento, aunque cambie de hora. Google pide de 5 a 1024 caracteres, de la «a»
 * a la «v» en minúscula y cifras.
 */
export function idDeEvento(idNota: string): string {
  const plano = idNota.toLowerCase().replace(/-/g, '')
  const valido = /^[0-9a-v]+$/.test(plano) ? plano : [...new TextEncoder().encode(idNota)].map((b) => b.toString(16).padStart(2, '0')).join('')
  return `${MARCA}${valido}`
}

/** Un resumen de lo que importa del evento: decide si hay que volver a subirlo. */
function firmaDe(partes: string[]): string {
  let h = 5381
  const texto = partes.join('\u0001')
  for (let i = 0; i < texto.length; i++) h = ((h * 33) ^ texto.charCodeAt(i)) >>> 0
  return h.toString(36)
}

/**
 * Los avisos que le quedan, en minutos antes del evento. Los que ya saltaron
 * en el PC se caen de la lista; da igual, en Google también han pasado.
 */
export function minutosDeAviso(idea: Pick<Idea, 'evento' | 'aviso' | 'avisoLuego' | 'avisada'>): number[] {
  if (idea.avisada || !idea.aviso) return []
  // Una nota normal avisa a la hora que dice: al empezar el evento.
  if (!idea.evento) return [0]
  const evento = Date.parse(idea.evento)
  return [idea.aviso, idea.avisoLuego]
    .filter((a): a is string => !!a)
    .map((a) => Math.round((evento - Date.parse(a)) / 60_000))
    .filter((m) => m >= 0 && m <= 40_320)
    .sort((a, b) => b - a)
}

export function eventoDeRecordatorio(idea: Idea, zona: string): EventoDeCalendario {
  const inicio = new Date(idea.evento ?? idea.aviso!)
  const summary = textoElDia(idea, inicio) || t('Recordatorio')
  const description = `${idea.evento ? t('Recordatorio de BRAIN II.') : t('Nodo de BRAIN II.')}\n\n${t('Lo pone BRAIN II: si lo borras o lo marcas como hecho, el evento se va solo.')}`
  const fin = new Date(inicio.getTime() + DURACION_MIN * 60_000)
  const minutos = minutosDeAviso(idea)
  return {
    id: idDeEvento(idea.id),
    summary,
    description,
    start: { dateTime: inicio.toISOString(), timeZone: zona },
    end: { dateTime: fin.toISOString(), timeZone: zona },
    transparency: 'transparent',
    reminders: { useDefault: false, overrides: minutos.map((m) => ({ method: 'popup' as const, minutes: m })) },
    extendedProperties: {
      private: { brain: '1', firma: firmaDe([summary, description, inicio.toISOString(), fin.toISOString(), zona, minutos.join(',')]) }
    }
  }
}

/** Lo que hace falta de un nexo para juntar sus nodos en un evento. */
export type NexoDeCalendario = Pick<Sintesis, 'id' | 'titulo' | 'de'>

/**
 * Varios nodos del mismo nexo que empiezan a la misma hora, como un solo
 * evento con el nombre del nexo (18/12, él: dos avisos para «comprar el
 * sábado» sobraban). Los avisos son los de todos, sin repetir.
 */
export function eventoDeNexo(nexo: NexoDeCalendario, nodos: readonly Idea[], zona: string): EventoDeCalendario {
  const summary = nexo.titulo.trim() || t('Nexo')
  const inicio = new Date(nodos[0].evento ?? nodos[0].aviso!)
  const lista = nodos.map((n) => `• ${textoElDia(n, inicio) || t('Recordatorio')}`).join('\n')
  const description = `${t('Nexo de BRAIN II.')}\n\n${lista}\n\n${t('Lo pone BRAIN II: si los borras o los marcas como hechos, el evento se va solo.')}`
  const fin = new Date(inicio.getTime() + DURACION_MIN * 60_000)
  const minutos = [...new Set(nodos.flatMap((n) => minutosDeAviso(n)))].sort((a, b) => b - a)
  return {
    id: idDeEvento(`${nexo.id}-${inicio.getTime().toString(32)}`),
    summary,
    description,
    start: { dateTime: inicio.toISOString(), timeZone: zona },
    end: { dateTime: fin.toISOString(), timeZone: zona },
    transparency: 'transparent',
    reminders: { useDefault: false, overrides: minutos.map((m) => ({ method: 'popup' as const, minutes: m })) },
    extendedProperties: {
      private: { brain: '1', firma: firmaDe([summary, description, inicio.toISOString(), fin.toISOString(), zona, minutos.join(',')]) }
    }
  }
}

/**
 * Lo que tiene que haber en el calendario: los recordatorios con fecha y las
 * notas que dicen cuándo, que aún no han llegado y no están hechos. Los de un
 * mismo nexo a la misma hora van juntos en un evento; un nodo que esté en
 * varios nexos va con el primero en el que se junta con otro.
 */
export function eventosDeseados(ideas: readonly Idea[], ahora: Date, zona: string, nexos: readonly NexoDeCalendario[] = []): EventoDeCalendario[] {
  const inicioDe = (i: Idea): number => Date.parse((i.evento ?? i.aviso)!)
  const pendientes = ideas.filter((i) => {
    const cuando = i.evento ?? i.aviso
    return cuando && !i.hecha && !Number.isNaN(Date.parse(cuando)) && Date.parse(cuando) >= ahora.getTime()
  })
  const porId = new Map(pendientes.map((i) => [i.id, i]))
  const juntados = new Set<string>()
  const eventos: EventoDeCalendario[] = []
  for (const nexo of nexos) {
    const porHora = new Map<number, Idea[]>()
    for (const id of nexo.de) {
      const i = porId.get(id)
      if (!i || juntados.has(id)) continue
      porHora.set(inicioDe(i), [...(porHora.get(inicioDe(i)) ?? []), i])
    }
    for (const nodos of porHora.values()) {
      if (nodos.length < 2) continue
      nodos.forEach((n) => juntados.add(n.id))
      eventos.push(eventoDeNexo(nexo, nodos, zona))
    }
  }
  return [...pendientes.filter((i) => !juntados.has(i.id)).map((i) => eventoDeRecordatorio(i, zona)), ...eventos]
}

/** Lo que hay en Google: su id, su firma (null si no es de BRAIN II) y cuándo empieza. */
export interface EventoSubido {
  id: string
  firma: string | null
  inicio: number
}

export interface Cambios {
  crear: EventoDeCalendario[]
  cambiar: EventoDeCalendario[]
  borrar: string[]
}

/**
 * Qué hay que tocar para que el calendario diga lo que dice BRAIN II. Solo se
 * borra lo que aún no ha empezado y solo lo que lleva la marca de BRAIN II: lo
 * apuntado a mano en ese calendario no se toca, y lo pasado se queda de
 * historia.
 */
export function cambiosPendientes(deseados: EventoDeCalendario[], subidos: EventoSubido[], ahora: Date): Cambios {
  const porId = new Map(subidos.map((e) => [e.id, e]))
  const quedan = new Set(deseados.map((e) => e.id))
  const crear: EventoDeCalendario[] = []
  const cambiar: EventoDeCalendario[] = []
  for (const evento of deseados) {
    const subido = porId.get(evento.id)
    if (!subido) crear.push(evento)
    else if (subido.firma !== evento.extendedProperties.private.firma) cambiar.push(evento)
  }
  const borrar = subidos.filter((e) => e.firma != null && e.inicio >= ahora.getTime() && !quedan.has(e.id)).map((e) => e.id)
  return { crear, cambiar, borrar }
}
