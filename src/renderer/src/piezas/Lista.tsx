import { useMemo } from 'react'
import type { Galaxia, Idea } from '@shared/tipos'
import { normalizar, ordenPorFecha } from '@shared/galaxia'
import { Campana, Chincheta } from './Iconos'

function enFrase(nombre: string): string {
  const t = nombre.toLocaleLowerCase('es-ES')
  return t.charAt(0).toLocaleUpperCase('es-ES') + t.slice(1)
}

function minutos(segundos: number): string {
  const s = Math.max(0, Math.round(segundos))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** «Hoy», «Ayer» o «lun 12 dic» (con el año si no es este). */
function nombreDia(iso: string, ahora = new Date()): string {
  const d = new Date(iso)
  const dia = (x: Date): number => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const dias = Math.round((dia(ahora) - dia(d)) / 86_400_000)
  if (dias === 0) return 'Hoy'
  if (dias === 1) return 'Ayer'
  const semana = d.toLocaleDateString('es-ES', { weekday: 'short' }).replace('.', '')
  const mes = d.toLocaleDateString('es-ES', { month: 'short' }).replace('.', '')
  return `${semana} ${d.getDate()} ${mes}${d.getFullYear() === ahora.getFullYear() ? '' : ` ${d.getFullYear()}`}`
}

function hora(iso: string): string {
  return new Date(iso).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })
}

interface Props {
  galaxia: Galaxia
  /** Lo que hay escrito en el buscador: la lista se queda con lo que coincide. */
  consulta: string
  sel: string | null
  alElegir: (id: string) => void
}

/**
 * Todas las notas en una lista, de la más nueva a la más vieja, por días; las
 * fijadas, arriba. Pulsar una la abre en la tarjeta, como en la galaxia.
 */
export function Lista({ galaxia, consulta, sel, alElegir }: Props): React.JSX.Element {
  const temas = useMemo(() => new Map(galaxia.temas.map((t) => [t.id, t])), [galaxia])
  const grupos = useMemo(() => {
    const q = normalizar(consulta.trim())
    const coincide = (i: Idea): boolean =>
      !q ||
      normalizar(i.texto).includes(q) ||
      i.temas.some((id) => {
        const t = temas.get(id)
        const s = t?.subtemas.find((x) => x.id === i.subtemas[id])
        return !!t && (normalizar(t.nombre).includes(q) || (!!s && normalizar(s.nombre).includes(q)))
      })
    const ideas = galaxia.ideas.filter(coincide).sort((a, b) => -ordenPorFecha(a, b))
    const fuera: Array<{ nombre: string; ideas: Idea[] }> = []
    const fijadas = ideas.filter((i) => i.fijada)
    if (fijadas.length > 0) fuera.push({ nombre: 'Fijadas', ideas: fijadas })
    for (const i of ideas.filter((x) => !x.fijada)) {
      const nombre = nombreDia(i.fecha)
      const ultimo = fuera.at(-1)
      if (ultimo && ultimo.nombre === nombre) ultimo.ideas.push(i)
      else fuera.push({ nombre, ideas: [i] })
    }
    return fuera
  }, [galaxia, consulta, temas])

  return (
    <div className="lista" role="region" aria-label="Todas las notas">
      <div className="lista-dentro">
        {grupos.length === 0 && <p className="nada">{consulta.trim() ? `Nada con «${consulta.trim()}»` : 'Aún no hay notas.'}</p>}
        {grupos.map((g) => (
          <section key={g.nombre}>
            <h2>{g.nombre}</h2>
            <ul>
              {g.ideas.map((i) => {
                const suyos = i.temas.map((id) => temas.get(id)).filter((t) => !!t)
                const pendienteAviso = i.aviso && !i.avisada
                return (
                  <li key={i.id}>
                    <button type="button" className={[sel === i.id ? 'elegida' : '', i.hecha ? 'hecha' : ''].join(' ').trim() || undefined} onClick={() => alElegir(i.id)}>
                      <i className="punto" style={{ background: suyos[0]?.color ?? '#5d5d66' }} />
                      <span className="cuerpo">
                        <span className={i.texto ? 'texto' : 'texto vacio'}>{i.texto || `Nota de voz · ${minutos(i.duracion ?? 0)}`}</span>
                        <span className="meta">
                          {g.nombre === 'Fijadas' ? `${nombreDia(i.fecha)} · ` : ''}
                          {hora(i.fecha)}
                          {suyos.length > 0 ? ` · ${suyos.map((t) => enFrase(t.nombre)).join(', ')}` : ' · sin clasificar'}
                        </span>
                      </span>
                      <span className="marcas">
                        {i.audio && (
                          <svg width="12" height="11" viewBox="0 0 12 11" aria-label="Nota de voz">
                            <path d="M1 5.5h0M3.5 3v5M6 1v9M8.5 3.5v4M11 5v1" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                          </svg>
                        )}
                        {pendienteAviso && (
                          <span aria-label="Con aviso" title="Con aviso">
                            <Campana />
                          </span>
                        )}
                        {i.fijada && (
                          <span className="estrella" aria-label="Fijada">
                            <Chincheta llena tam={12} />
                          </span>
                        )}
                        {i.hecha && (
                          <svg className="check" width="11" height="11" viewBox="0 0 11 11" aria-label="Hecha">
                            <path d="M2 5.7 4.3 8 9 3.2" stroke="currentColor" strokeWidth="1.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                        )}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
      </div>
    </div>
  )
}
