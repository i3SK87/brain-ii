import { useEffect, useState } from 'react'
import { ESFUERZOS, MODELOS, type Esfuerzo, type Modelo, type Tarea, type Uso, type Ventana } from '@shared/tipos'
import { locale, t } from '@shared/i18n'

/** Lo que lleva gastado la cuenta de Claude, al día: lo cuenta Claude Code en cada llamada de BRAIN II. */
export function usarUso(): { uso: Uso | null; ahora: number } {
  const [uso, setUso] = useState<Uso | null>(null)
  const [ahora, setAhora] = useState(() => Date.now())
  useEffect(() => {
    const dejar = window.brain.claude.alCambiarUso(setUso)
    window.brain.claude.uso().then((u) => u && setUso(u), () => undefined)
    // Cada minuto: para saber cuándo se ha renovado una franja y cuánto hace que se miró.
    const reloj = setInterval(() => setAhora(Date.now()), 60_000)
    return () => {
      dejar()
      clearInterval(reloj)
    }
  }, [])
  return { uso, ahora }
}

/** Una franja tal como está ahora: si ya pasó su hora de renovarse, vuelve a cero. */
export function actual(v: Ventana | undefined, ahora: number): Ventana | null {
  if (!v) return null
  return v.renueva <= ahora ? { uso: 0, renueva: 0 } : v
}

const pct = (v: Ventana): number => Math.round(v.uso * 100)
/** «42 %» (en inglés, «42%»). */
const porcentaje = (v: Ventana): string => t('{n} %', { n: pct(v) })
const dia = (d: Date): string => d.toLocaleDateString(locale(), { weekday: 'short' })
const hora = (d: Date): string => d.toLocaleTimeString(locale(), { hour: 'numeric', minute: '2-digit' })

/** «se renueva a las 14:00», o con el día si no es hoy. */
export function cuandoRenueva(v: Ventana, ahora: number): string {
  if (!v.renueva) return t('renovada')
  const d = new Date(v.renueva)
  const hoy = new Date(ahora)
  const mismoDia = d.toDateString() === hoy.toDateString()
  return mismoDia ? t('se renueva a las {hora}', { hora: hora(d) }) : t('se renueva el {dia} {n} a las {hora}', { dia: dia(d), n: d.getDate(), hora: hora(d) })
}

function haceCuanto(visto: number, ahora: number): string {
  const min = Math.floor((ahora - visto) / 60_000)
  if (min < 1) return t('ahora mismo')
  if (min < 60) return t('hace {n} min', { n: min })
  const h = Math.floor(min / 60)
  return h < 24 ? t('hace {n} h', { n: h }) : t('hace {n} d', { n: Math.floor(h / 24) })
}

function Barra({ v }: { v: Ventana }): React.JSX.Element {
  return (
    <span className={v.uso >= 0.8 ? 'barra-uso alto' : 'barra-uso'}>
      <i style={{ width: `${Math.max(2, pct(v))}%` }} />
    </span>
  )
}

/** El medidor de arriba: las dos franjas en pequeño; un clic abre los ajustes. */
export function MedidorUso({ alAbrir }: { alAbrir: () => void }): React.JSX.Element | null {
  const { uso, ahora } = usarUso()
  const cinco = actual(uso?.cincoHoras, ahora)
  const semana = actual(uso?.semanal, ahora)
  if (!uso || (!cinco && !semana)) return null
  const titulo = [
    cinco && t('Franja de 5 h: {pct} · {cuando}', { pct: porcentaje(cinco), cuando: cuandoRenueva(cinco, ahora) }),
    semana && t('Semana: {pct} · {cuando}', { pct: porcentaje(semana), cuando: cuandoRenueva(semana, ahora) }),
    t('Visto {cuando}; cuenta todo tu uso de Claude', { cuando: haceCuanto(uso.visto, ahora) })
  ]
    .filter(Boolean)
    .join('\n')
  return (
    <button type="button" className="medidor-uso" title={titulo} aria-label={t('Uso de Claude. {titulo}', { titulo })} onClick={alAbrir}>
      {cinco && (
        <span className="franja">
          <span className="etiqueta">5 h</span>
          <Barra v={cinco} />
          <span className={cinco.uso >= 0.8 ? 'cifra alto' : 'cifra'}>{porcentaje(cinco)}</span>
        </span>
      )}
      {semana && (
        <span className="franja">
          <span className="etiqueta">{t('sem')}</span>
          <Barra v={semana} />
          <span className={semana.uso >= 0.8 ? 'cifra alto' : 'cifra'}>{porcentaje(semana)}</span>
        </span>
      )}
    </button>
  )
}

/** En los ajustes: las dos franjas con su hora de renovarse. */
export function SeccionUso(): React.JSX.Element {
  const { uso, ahora } = usarUso()
  const filas: [string, Ventana | null][] = [
    [t('Franja de 5 horas'), actual(uso?.cincoHoras, ahora)],
    [t('Esta semana'), actual(uso?.semanal, ahora)]
  ]
  return (
    <section>
      <h3>{t('Uso de Claude')}</h3>
      {!uso ? (
        <div className="nota">{t('Sale en cuanto BRAIN II use a Claude.')}</div>
      ) : (
        <>
          {filas.map(
            ([nombre, v]) =>
              v && (
                <div key={nombre} className="uso-fila">
                  <div className="fila">
                    <b>{nombre}</b>
                    <span className={v.uso >= 0.8 ? 'cifra alto' : 'cifra'}>{porcentaje(v)}</span>
                  </div>
                  <Barra v={v} />
                  <div className="nota">{cuandoRenueva(v, ahora)}</div>
                </div>
              )
          )}
          <div className="nota">{t('Visto {cuando}. Cuenta todo tu uso de Claude, no solo BRAIN II.', { cuando: haceCuanto(uso.visto, ahora) })}</div>
        </>
      )}
    </section>
  )
}

const tareas = (): { id: Tarea; nombre: string }[] => [
  { id: 'ordenar', nombre: t('Ordenar') },
  { id: 'pensar', nombre: t('Pensar') }
]

/** Qué modelo y qué esfuerzo usa cada cosa. Sin explicaciones (15/12): lo quiso compacto. */
export function SeccionModelos(): React.JSX.Element | null {
  const [modelos, setModelos] = useState<Record<Tarea, Modelo> | null>(null)
  const [esfuerzos, setEsfuerzos] = useState<Record<Tarea, Esfuerzo> | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    window.brain.ajustes.modelos().then(setModelos, () => undefined)
    window.brain.ajustes.esfuerzos().then(setEsfuerzos, () => undefined)
  }, [])
  if (!modelos || !esfuerzos) return null

  const ponerEsfuerzo = (tarea: Tarea, esfuerzo: Esfuerzo): void => {
    setError(null)
    window.brain.ajustes.ponerEsfuerzo(tarea, esfuerzo).then(setEsfuerzos, (e: unknown) => setError(e instanceof Error ? e.message : String(e)))
  }

  const poner = (tarea: Tarea, modelo: Modelo): void => {
    setError(null)
    window.brain.ajustes.ponerModelo(tarea, modelo).then(setModelos, (e: unknown) => setError(e instanceof Error ? e.message : String(e)))
  }

  return (
    <section>
      <h3>{t('Modelos')}</h3>
      {tareas().map((tarea) => (
        <div key={tarea.id} className="fila modelo-fila">
          <label htmlFor={`modelo-${tarea.id}`}>
            <b>{tarea.nombre}</b>
          </label>
          <span className="modelo-elegir">
            <select id={`modelo-${tarea.id}`} className="elegir-modelo" title={t('Modelo')} value={modelos[tarea.id]} onChange={(e) => poner(tarea.id, e.target.value as Modelo)}>
              {MODELOS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nombre}
                </option>
              ))}
            </select>
            <select
              aria-label={t('Esfuerzo para {tarea}', { tarea: tarea.nombre.toLowerCase() })}
              className="elegir-modelo"
              title={t('Esfuerzo')}
              value={esfuerzos[tarea.id]}
              onChange={(e) => ponerEsfuerzo(tarea.id, e.target.value as Esfuerzo)}
            >
              {ESFUERZOS.map((e) => (
                <option key={e.id} value={e.id}>
                  {t(e.nombre)}
                </option>
              ))}
            </select>
          </span>
        </div>
      ))}
      {error && <div className="nota aviso">{error}</div>}
    </section>
  )
}
