import { useMemo, useState } from 'react'
import type { Galaxia } from '@shared/tipos'
import { sucesos, tandas, type DeDonde, type Suceso, type Tanda } from '@shared/historial'

const QUE_PASO: Record<Suceso['tipo'], string> = {
  nexo: 'Nexo nuevo',
  desarrollo: 'Desarrollo empezado',
  concluido: 'Desarrollo concluido',
  hito: 'Hito conseguido'
}

/** Lo que se ve de entrada (tandas y sucesos); «Ver más» enseña otro tanto. */
const POR_PAGINA = 25

const DE_DONDE: Record<DeDonde, string> = {
  mano: '',
  voz: 'de voz',
  telegram: 'desde Telegram',
  claude: 'idea de Claude'
}

/** «Hoy · 20:41», «Ayer · 07:06» o «15 dic · 18:02». */
function cuando(fecha: string, ahora = new Date()): string {
  const d = new Date(fecha)
  const hora = d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })
  const dia = (x: Date): number => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const dias = Math.round((dia(ahora) - dia(d)) / 86_400_000)
  if (dias === 0) return `Hoy · ${hora}`
  if (dias === 1) return `Ayer · ${hora}`
  const fechaCorta = d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', ...(d.getFullYear() !== ahora.getFullYear() ? { year: 'numeric' } : {}) }).replace('.', '')
  return `${fechaCorta} · ${hora}`
}

interface Props {
  galaxia: Galaxia
  /** Los nodos de un nexo plegado: salen con su marca. */
  enNexo: Map<string, string>
  /** La tanda que brilla ahora en el lienzo (su fecha), si hay. */
  tandaVista: string | null
  alElegirIdea: (id: string) => void
  alElegirTanda: (fecha: string | null, ids: string[]) => void
  alElegirNexo: (id: string) => void
  alCerrar: () => void
}

/**
 * El historial (17/12), bajo su botón de arriba: los nodos añadidos, del más nuevo al más antiguo,
 * en tandas. Pinchar un nodo lleva a él en el mapa; pinchar la cabecera de una tanda la ilumina
 * entera. Se oculta con su botón, con «×» o con Esc; mientras está abierto se puede seguir
 * navegando por el mapa.
 */
export function Historial({ galaxia, enNexo, tandaVista, alElegirIdea, alElegirTanda, alElegirNexo, alCerrar }: Props): React.JSX.Element {
  const [cuantas, setCuantas] = useState(POR_PAGINA)
  // Las tandas de nodos y los sucesos de la red (17/12), juntos y del más nuevo al más antiguo.
  const lista = useMemo(
    () =>
      [...tandas(galaxia.ideas).map((t): { tanda: Tanda } => ({ tanda: t })), ...sucesos(galaxia).map((s): { suceso: Suceso } => ({ suceso: s }))].sort(
        (a, b) => Date.parse('tanda' in b ? b.tanda.fecha : b.suceso.fecha) - Date.parse('tanda' in a ? a.tanda.fecha : a.suceso.fecha)
      ),
    [galaxia]
  )
  const temas = useMemo(() => new Map(galaxia.temas.map((t) => [t.id, t])), [galaxia.temas])

  return (
    <div className="ajustes historial" role="dialog" aria-label="Historial">
      <h2>
        HISTORIAL
        <button type="button" className="cerrar-ajustes" aria-label="Ocultar el historial" onClick={alCerrar}>
          ×
        </button>
      </h2>
      <div className="nota">Pincha un nodo o un nexo para ir a él en el mapa, o la hora de una tanda para iluminarla entera.</div>
      {lista.length === 0 && <div className="vacia">Aún no hay nada.</div>}
      <div className="tandas">
        {lista.slice(0, cuantas).map((x) => {
          if ('suceso' in x) {
            const s = x.suceso
            return (
              <button key={`${s.tipo}-${s.id}-${s.tipo === 'hito' ? s.titulo : ''}`} type="button" className={`suceso ${s.tipo}`} onClick={() => alElegirNexo(s.id)} title="Ir al nexo">
                <svg className="en-nexo" width="11" height="11" viewBox="-5 -5 10 10" aria-hidden="true">
                  <polygon points="0,-4.6 4,-2.3 4,2.3 0,4.6 -4,2.3 -4,-2.3" />
                </svg>
                <span className="que">
                  {(s.tipo === 'concluido' || s.tipo === 'hito') && '✓ '}
                  {QUE_PASO[s.tipo]} · <span className="cuando">{cuando(s.fecha)}</span>
                </span>
                <span className="texto">
                  {s.titulo}
                  {s.nexo && <span className="de-nexo"> · {s.nexo}</span>}
                </span>
              </button>
            )
          }
          const t = x.tanda
          const vista = tandaVista === t.fecha
          const ids = t.ideas.map((i) => i.id)
          return (
            <section key={t.fecha + ids[0]} className={vista ? 'vista' : undefined}>
              <button
                type="button"
                className="cabecera-tanda"
                aria-pressed={vista}
                title={vista ? 'Dejar de iluminarla' : 'Iluminarla en el mapa'}
                onClick={() => alElegirTanda(vista ? null : t.fecha, ids)}
              >
                <span>{cuando(t.fecha)}</span>
                <span className="cuantos">
                  {t.ideas.length === 1 ? '1 nodo' : `${t.ideas.length} nodos`}
                  {DE_DONDE[t.origen] && ` ${DE_DONDE[t.origen]}`}
                </span>
              </button>
              <ul>
                {t.ideas.map((i) => {
                  const tema = i.temas[0] ? temas.get(i.temas[0]) : undefined
                  const sub = tema?.subtemas.find((s) => s.id === i.subtemas[tema.id])
                  return (
                    <li key={i.id}>
                      <button type="button" className="nodo-historial" onClick={() => alElegirIdea(i.id)} title={i.texto}>
                        <span className="punto" style={{ background: tema?.color ?? '#5d5d66' }} />
                        <span className="donde">
                          {tema ? tema.nombre : 'Clasificando…'}
                          {sub && <> › {sub.nombre}</>}
                          {enNexo.has(i.id) && (
                            <svg className="en-nexo" width="9" height="9" viewBox="-5 -5 10 10" role="img" aria-label="En un nexo">
                              <polygon points="0,-4.6 4,-2.3 4,2.3 0,4.6 -4,2.3 -4,-2.3" />
                            </svg>
                          )}
                          {i.audio && <span className="marca"> · voz</span>}
                          {(i.adjuntos?.length ?? 0) > 0 && <span className="marca"> · adjunto</span>}
                        </span>
                        <span className="texto">{i.texto || 'Nodo de voz'}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </section>
          )
        })}
      </div>
      {lista.length > cuantas && (
        <button type="button" className="cambiar ver-mas" onClick={() => setCuantas((c) => c + POR_PAGINA)}>
          Ver más
        </button>
      )}
    </div>
  )
}
