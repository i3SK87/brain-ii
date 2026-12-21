import { useMemo, useState } from 'react'
import type { Galaxia } from '@shared/tipos'
import { sucesos, tandas, type DeDonde, type Suceso, type Tanda } from '@shared/historial'
import { locale, t, tn } from '@shared/i18n'

function quePaso(tipo: Suceso['tipo']): string {
  if (tipo === 'nexo') return t('Nexo nuevo')
  if (tipo === 'desarrollo') return t('Desarrollo empezado')
  if (tipo === 'concluido') return t('Desarrollo concluido')
  return t('Hito conseguido')
}

/** Lo que se ve de entrada (tandas y sucesos); «Ver más» enseña otro tanto. */
const POR_PAGINA = 25

/** «3 nodos», con de dónde vinieron: «de voz», «desde Telegram» o «idea de Claude». */
function cuantosNodos(n: number, origen: DeDonde): string {
  if (origen === 'voz') return tn(n, '{n} nodo de voz', '{n} nodos de voz')
  if (origen === 'telegram') return tn(n, '{n} nodo desde Telegram', '{n} nodos desde Telegram')
  if (origen === 'claude') return tn(n, '{n} nodo idea de Claude', '{n} nodos idea de Claude')
  return tn(n, '{n} nodo', '{n} nodos')
}

/** «Hoy · 20:41», «Ayer · 07:06» o «15 dic · 18:02». */
function cuando(fecha: string, ahora = new Date()): string {
  const d = new Date(fecha)
  const hora = d.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })
  const dia = (x: Date): number => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const dias = Math.round((dia(ahora) - dia(d)) / 86_400_000)
  if (dias === 0) return t('Hoy · {hora}', { hora })
  if (dias === 1) return t('Ayer · {hora}', { hora })
  const fechaCorta = d.toLocaleDateString(locale(), { day: 'numeric', month: 'short', ...(d.getFullYear() !== ahora.getFullYear() ? { year: 'numeric' } : {}) }).replace('.', '')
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
    <div className="ajustes historial" role="dialog" aria-label={t('Historial')}>
      <h2>
        {t('HISTORIAL')}
        <button type="button" className="cerrar-ajustes" aria-label={t('Ocultar el historial')} onClick={alCerrar}>
          ×
        </button>
      </h2>
      <div className="nota">{t('Pincha un nodo o un nexo para ir a él en el mapa, o la hora de una tanda para iluminarla entera.')}</div>
      {lista.length === 0 && <div className="vacia">{t('Aún no hay nada.')}</div>}
      <div className="tandas">
        {lista.slice(0, cuantas).map((x) => {
          if ('suceso' in x) {
            const s = x.suceso
            return (
              <button key={`${s.tipo}-${s.id}-${s.tipo === 'hito' ? s.titulo : ''}`} type="button" className={`suceso ${s.tipo}`} onClick={() => alElegirNexo(s.id)} title={t('Ir al nexo')}>
                <svg className="en-nexo" width="11" height="11" viewBox="-5 -5 10 10" aria-hidden="true">
                  <polygon points="0,-4.6 4,-2.3 4,2.3 0,4.6 -4,2.3 -4,-2.3" />
                </svg>
                <span className="que">
                  {(s.tipo === 'concluido' || s.tipo === 'hito') && '✓ '}
                  {quePaso(s.tipo)} · <span className="cuando">{cuando(s.fecha)}</span>
                </span>
                <span className="texto">
                  {s.titulo}
                  {s.nexo && <span className="de-nexo"> · {s.nexo}</span>}
                </span>
              </button>
            )
          }
          const tanda = x.tanda
          const vista = tandaVista === tanda.fecha
          const ids = tanda.ideas.map((i) => i.id)
          return (
            <section key={tanda.fecha + ids[0]} className={vista ? 'vista' : undefined}>
              <button
                type="button"
                className="cabecera-tanda"
                aria-pressed={vista}
                title={vista ? t('Dejar de iluminarla') : t('Iluminarla en el mapa')}
                onClick={() => alElegirTanda(vista ? null : tanda.fecha, ids)}
              >
                <span>{cuando(tanda.fecha)}</span>
                <span className="cuantos">{cuantosNodos(tanda.ideas.length, tanda.origen)}</span>
              </button>
              <ul>
                {tanda.ideas.map((i) => {
                  const tema = i.temas[0] ? temas.get(i.temas[0]) : undefined
                  const sub = tema?.subtemas.find((s) => s.id === i.subtemas[tema.id])
                  return (
                    <li key={i.id}>
                      <button type="button" className="nodo-historial" onClick={() => alElegirIdea(i.id)} title={i.texto}>
                        <span className="punto" style={{ background: tema?.color ?? '#5d5d66' }} />
                        <span className="donde">
                          {tema ? tema.nombre : t('Clasificando…')}
                          {sub && <> › {sub.nombre}</>}
                          {enNexo.has(i.id) && (
                            <svg className="en-nexo" width="9" height="9" viewBox="-5 -5 10 10" role="img" aria-label={t('En un nexo')}>
                              <polygon points="0,-4.6 4,-2.3 4,2.3 0,4.6 -4,2.3 -4,-2.3" />
                            </svg>
                          )}
                          {i.audio && <span className="marca"> · {t('voz')}</span>}
                          {(i.adjuntos?.length ?? 0) > 0 && <span className="marca"> · {t('adjunto')}</span>}
                        </span>
                        <span className="texto">{i.texto || t('Nodo de voz')}</span>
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
          {t('Ver más')}
        </button>
      )}
    </div>
  )
}
