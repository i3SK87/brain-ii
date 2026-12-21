/** Lo de Telegram que no necesita Electron (y se puede probar). */
import { leerRecordatorio } from './recordatorios'
import { leerEtiqueta } from './temas'
import { t } from './i18n'
import type { Galaxia } from './tipos'

/**
 * Separa lo que cuenta para los 140 de lo que va delante: «#Tema/Sub# » o
 * «Recordatorio,» no gastan caracteres, como en el cuadro de apuntar.
 */
export function partirMensaje(texto: string): { delante: string; cuerpo: string } {
  const recordatorio = leerRecordatorio(texto)
  if (recordatorio !== null) return { delante: 'Recordatorio ', cuerpo: recordatorio }
  const etiqueta = leerEtiqueta(texto)
  if (etiqueta) return { delante: texto.slice(0, etiqueta.largo), cuerpo: etiqueta.resto.trim() }
  return { delante: '', cuerpo: texto.trim() }
}

/** Un párrafo del texto de un nexo sin su etiqueta en negrita («**Qué sale.** …») ni marcas de Markdown. */
function sinMarcas(p: string): string {
  return p
    .replace(/^\s*\*\*[^*]+\*\*\s*/, '')
    .replace(/\*\*|__|`/g, '')
    .replace(/^\s*-\s+/gm, '· ')
    .trim()
}

const recortar = (s: string, n: number): string => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s)

/**
 * El mensaje de un nexo nuevo para Telegram: el título, el primer párrafo de
 * su texto como resumen y su siguiente paso. Texto plano, sin Markdown.
 */
export function mensajeNexo(n: { titulo: string; texto: string; nodos: number; deNexos?: boolean; app?: boolean }): string {
  const parrafos = n.texto.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean)
  const etiqueta = (p: string): string => (/^\*\*([^*]+)\*\*/.exec(p)?.[1] ?? '').replace(/[.:]\s*$/, '').trim().toLocaleLowerCase('es-ES')
  const resumen = parrafos.find((p) => !['por decidir', 'siguiente paso'].includes(etiqueta(p)))
  const siguiente = parrafos.find((p) => etiqueta(p) === 'siguiente paso')
  const lineas = [
    n.deNexos ? t('Supernexo: {titulo}', { titulo: n.titulo }) : t('Nexo nuevo: {titulo}', { titulo: n.titulo }),
    `${n.deNexos ? t('Junta {n} nexos', { n: n.nodos }) : t('Junta {n} nodos', { n: n.nodos })}${n.app ? ` · ${t('se puede desarrollar')}` : ''}`
  ]
  if (resumen) lineas.push('', recortar(sinMarcas(resumen), 600))
  if (siguiente) lineas.push('', t('Siguiente paso: {texto}', { texto: recortar(sinMarcas(siguiente), 300) }))
  return lineas.join('\n')
}

/** El código que vincula el chat (18/12): seis cifras, para que no se quede con el bot cualquiera que le escriba. */
export function nuevoCodigo(azar: () => number = Math.random): string {
  return String(Math.floor(azar() * 1_000_000)).padStart(6, '0')
}

/** Si un mensaje trae el código: «/start 123456» (el enlace t.me lo manda así), «123456» o «/start123456». */
export function traeCodigo(texto: string, codigo: string): boolean {
  const t = texto.trim().replace(/^\/start(@\w+)?\s*/i, '')
  return t === codigo
}

/**
 * Una pregunta al bot (21/12/2026, él: prefiere preguntarle a Telegram a ver la red en el móvil):
 * el mensaje empieza por «?». Devuelve lo preguntado, vacío si solo trae el «?», o null si es un nodo.
 */
export function leerPregunta(texto: string): string | null {
  const s = texto.trim()
  return s.startsWith('?') ? s.slice(1).trim() : null
}

/** Lo más que se le pasa a Claude de la red: de sobra para miles de nodos. */
export const MAX_RED_EN_TEXTO = 300_000

const dia = (iso: string): string => {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? iso : `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`
}

/**
 * La red en texto, para que Claude conteste preguntas sobre ella: categorías, nodos (con su fecha,
 * categoría, si está hecho y su cita) y nexos (con sus nodos, su texto y cómo va su desarrollo).
 * Los nodos van numerados (n1, n2…) y los nexos (x1, x2…) para que se nombren sin sus id largos.
 */
export function redEnTexto(g: Galaxia): string {
  const temas = new Map(g.temas.map((tm) => [tm.id, tm]))
  const ideas = [...g.ideas].sort((a, b) => a.fecha.localeCompare(b.fecha))
  const nNodo = new Map(ideas.map((i, k) => [i.id, `n${k + 1}`]))
  const sintesis = [...(g.sintesis ?? [])].sort((a, b) => a.fecha.localeCompare(b.fecha))
  const nNexo = new Map(sintesis.map((s, k) => [s.id, `x${k + 1}`]))

  const lineas: string[] = ['# Categorías']
  for (const tm of g.temas) lineas.push(`- ${tm.nombre}${tm.subtemas.length ? ` (subcategorías: ${tm.subtemas.map((s) => s.nombre).join(', ')})` : ''}`)

  lineas.push('', `# Nodos (${ideas.length})`)
  for (const i of ideas) {
    const donde = i.temas
      .map((id) => {
        const tm = temas.get(id)
        const sub = tm?.subtemas.find((s) => s.id === i.subtemas[id])
        return tm ? (sub ? `${tm.nombre} › ${sub.nombre}` : tm.nombre) : null
      })
      .filter(Boolean)
      .join(' y ')
    const marcas = [
      dia(i.fecha),
      donde || 'sin clasificar',
      i.hecha ? 'HECHO' : '',
      i.evento ? `recordatorio para el ${dia(i.evento)}` : '',
      i.adjuntos?.length ? `adjuntos: ${i.adjuntos.join(', ')}` : '',
      i.fijada ? 'fijado' : ''
    ].filter(Boolean)
    lineas.push(`- ${nNodo.get(i.id)} [${marcas.join(' · ')}] ${i.texto.replace(/\s+/g, ' ').trim()}`)
  }

  lineas.push('', `# Nexos (${sintesis.length})`)
  for (const s of sintesis) {
    const estado = s.proyecto
      ? s.proyecto.terminado
        ? `desarrollo terminado el ${dia(s.proyecto.terminado)}`
        : `en desarrollo desde el ${dia(s.proyecto.desde)}`
      : s.app
        ? 'se puede desarrollar'
        : ''
    const cabecera = [dia(s.fecha), s.uniones?.length ? `supernexo de ${s.uniones.map((u) => nNexo.get(u) ?? '?').join(', ')}` : '', estado, s.fijada ? 'fijado' : '']
      .filter(Boolean)
      .join(' · ')
    lineas.push('', `## ${nNexo.get(s.id)} «${s.titulo}» [${cabecera}]`, `Nodos: ${s.de.map((id) => nNodo.get(id)).filter(Boolean).join(', ') || 'ninguno'}`)
    if (s.texto.trim()) lineas.push(s.texto.trim())
    const hitos = s.proyecto?.hitos ?? []
    if (hitos.length) lineas.push(`Hitos: ${hitos.map((h) => `${h.texto} (${h.estado})`).join('; ')}`)
    for (const d of s.decididas ?? []) lineas.push(`Decidido: ${d.pregunta} → ${d.respuesta}`)
  }

  const texto = lineas.join('\n')
  return texto.length > MAX_RED_EN_TEXTO ? `${texto.slice(0, MAX_RED_EN_TEXTO)}\n(… la red sigue, pero no cabe entera)` : texto
}
