import { useMemo, useState } from 'react'
import type { Galaxia, Idea, Sintesis } from '@shared/tipos'
import { alarmaPendiente, normalizar, ordenPorFecha } from '@shared/galaxia'
import { nexoHecho } from '@shared/vista'
import { piezasDe, todoAcabado } from '@shared/red'
import { Reloj, Chincheta } from './Iconos'
import { Hexagono } from './Hexagono'
import { locale, t, tn } from '@shared/i18n'

function enFrase(nombre: string): string {
  // Con sus mayúsculas tal como se escribieron (16/12: «respeta las mayúsculas de los nombres»): solo la primera, en mayúscula.
  const t = nombre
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
  if (dias === 0) return t('Hoy')
  if (dias === 1) return t('Ayer')
  const semana = d.toLocaleDateString(locale(), { weekday: 'short' }).replace('.', '')
  const mes = d.toLocaleDateString(locale(), { month: 'short' }).replace('.', '')
  const fecha = t('{semana} {dia} {mes}', { semana, dia: d.getDate(), mes })
  return d.getFullYear() === ahora.getFullYear() ? fecha : t('{fecha} {año}', { fecha, año: d.getFullYear() })
}

function hora(iso: string): string {
  return new Date(iso).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })
}

interface Props {
  galaxia: Galaxia
  /** Lo que hay escrito en el buscador: la lista se queda con lo que coincide. */
  consulta: string
  sel: string | null
  /** La unión con su panel abierto. */
  abierta: string | null
  alElegir: (id: string) => void
  alElegirUnion: (id: string) => void
}

/** El hueco de las notas sin categoría, al final de la lista. */
const SIN = '__sin__'

/**
 * La lista (15/12, él): arriba las categorías, cerradas, y debajo las uniones;
 * pulsar una categoría despliega sus notas (fijadas primero, luego de la más nueva a la
 * más vieja), que si no es todo muy largo. Al buscar, se abren solas las que
 * tienen algo que coincide. Pulsar una nota o una unión la abre en la tarjeta
 * (o en su panel), como en la red.
 */
export function Lista({ galaxia, consulta, sel, abierta, alElegir, alElegirUnion }: Props): React.JSX.Element {
  const temas = useMemo(() => new Map(galaxia.temas.map((t) => [t.id, t])), [galaxia])
  const [abiertas, setAbiertas] = useState<Set<string>>(() => new Set())
  const buscando = consulta.trim() !== ''
  const categorias = useMemo(() => {
    const q = normalizar(consulta.trim())
    const coincide = (i: Idea): boolean =>
      !q ||
      normalizar(i.texto).includes(q) ||
      i.temas.some((id) => {
        const t = temas.get(id)
        const s = t?.subtemas.find((x) => x.id === i.subtemas[id])
        return !!t && (normalizar(t.nombre).includes(q) || (!!s && normalizar(s.nombre).includes(q)))
      })
    const orden = (a: Idea, b: Idea): number => (a.fijada === b.fijada ? -ordenPorFecha(a, b) : a.fijada ? -1 : 1)
    const fuera = galaxia.temas
      .map((t) => ({ id: t.id, nombre: enFrase(t.nombre), color: t.color, ideas: galaxia.ideas.filter((i) => i.temas.includes(t.id) && coincide(i)).sort(orden) }))
      .filter((c) => c.ideas.length > 0)
      .sort((a, b) => a.nombre.localeCompare(b.nombre, locale()))
    const sueltas = galaxia.ideas.filter((i) => !i.temas.some((id) => temas.has(id)) && coincide(i)).sort(orden)
    if (sueltas.length > 0) fuera.push({ id: SIN, nombre: t('Sin clasificar'), color: '#5d5d66', ideas: sueltas })
    return fuera
  }, [galaxia, consulta, temas])

  const uniones = useMemo<Sintesis[]>(() => {
    const q = normalizar(consulta.trim())
    return (galaxia.sintesis ?? [])
      .filter((s) => !q || normalizar(s.titulo).includes(q) || normalizar(s.texto).includes(q))
      .sort((a, b) => (a.fecha < b.fecha ? 1 : -1))
  }, [galaxia, consulta])

  const alternar = (id: string): void =>
    setAbiertas((a) => {
      const n = new Set(a)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })

  return (
    <div className="lista" role="region" aria-label={t('Categorías y nexos')}>
      <div className="lista-dentro">
        {categorias.length === 0 && uniones.length === 0 && <p className="nada">{buscando ? t('Nada con «{consulta}»', { consulta: consulta.trim() }) : t('Aún no hay nodos.')}</p>}
        {categorias.length > 0 && (
          <section>
            <h2>{t('Categorías')}</h2>
            <ul>
              {categorias.map((c) => {
                const desplegada = buscando || abiertas.has(c.id)
                return (
                  <li key={c.id}>
                    <button type="button" className="categoria" aria-expanded={desplegada} onClick={() => alternar(c.id)}>
                      <i className="punto" style={{ background: c.color }} />
                      <span className="cuerpo">
                        <span className="texto">{c.nombre}</span>
                      </span>
                      <span className="meta cuenta">{c.ideas.length}</span>
                      <svg className={desplegada ? 'flecha abierta' : 'flecha'} width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                        <path d="M3.5 2 6.5 5 3.5 8" stroke="currentColor" strokeWidth="1.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </button>
                    {desplegada && (
                      <ul className="notas-de">
                        {c.ideas.map((i) => {
                          const suyos = i.temas.map((id) => temas.get(id)).filter((t) => !!t)
                          const otras = suyos.filter((t) => t.id !== c.id)
                          // Como en la red: un hecho ya no avisa.
                          const pendienteAviso = alarmaPendiente(i)
                          return (
                            <li key={i.id}>
                              <button type="button" className={[sel === i.id ? 'elegida' : '', i.hecha ? 'hecha' : ''].join(' ').trim() || undefined} onClick={() => alElegir(i.id)}>
                                <i className="punto" style={{ background: suyos[0]?.color ?? '#5d5d66' }} />
                                <span className="cuerpo">
                                  <span className={i.texto ? 'texto' : 'texto vacio'}>{i.texto || t('Nodo de voz · {duracion}', { duracion: minutos(i.duracion ?? 0) })}</span>
                                  <span className="meta">
                                    {nombreDia(i.fecha)} · {hora(i.fecha)}
                                    {otras.length > 0 ? ` · ${t('también en {lista}', { lista: otras.map((x) => enFrase(x.nombre)).join(', ') })}` : ''}
                                  </span>
                                </span>
                                <span className="marcas">
                                  {i.audio && (
                                    <svg width="12" height="11" viewBox="0 0 12 11" aria-label={t('Nodo de voz')}>
                                      <path d="M1 5.5h0M3.5 3v5M6 1v9M8.5 3.5v4M11 5v1" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                                    </svg>
                                  )}
                                  {pendienteAviso && (
                                    <span aria-label={t('Con aviso')} title={t('Con aviso')}>
                                      <Reloj />
                                    </span>
                                  )}
                                  {i.fijada && (
                                    <span className="estrella" aria-label={t('Fijado')}>
                                      <Chincheta llena tam={12} />
                                    </span>
                                  )}
                                  {i.hecha && (
                                    <svg className="check" width="11" height="11" viewBox="0 0 11 11" aria-label={t('Hecho')}>
                                      <path d="M2 5.7 4.3 8 9 3.2" stroke="currentColor" strokeWidth="1.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
                                    </svg>
                                  )}
                                </span>
                              </button>
                            </li>
                          )
                        })}
                      </ul>
                    )}
                  </li>
                )
              })}
            </ul>
          </section>
        )}
        {uniones.length > 0 && (
          <section>
            <h2>{t('Nexos')}</h2>
            <ul>
              {uniones.map((s) => (
                <li key={s.id}>
                  <button type="button" className={abierta === s.id ? 'elegida' : undefined} onClick={() => alElegirUnion(s.id)}>
                    <span className="punto-hex">
                      <Hexagono />
                    </span>
                    <span className="cuerpo">
                      <span className="texto">{s.titulo}</span>
                      <span className="meta">
                        {s.uniones
                          ? s.espera?.length
                            ? t('junta {n} nexos, {m} en espera', { n: piezasDe(s).length, m: s.espera.length })
                            : t('junta {n} nexos', { n: piezasDe(s).length })
                          : tn(s.de.length, '{n} nodo', '{n} nodos')}
                        {s.proyecto?.terminado || nexoHecho(s, galaxia.ideas) || todoAcabado(s, galaxia) ? ` · ${t('hecho')}` : s.proyecto ? ` · ${t('en desarrollo')}` : s.app ? ` · ${t('se puede desarrollar')}` : ''}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  )
}
