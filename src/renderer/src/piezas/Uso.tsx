import { useEffect, useState } from 'react'
import { ESFUERZOS, MODELOS, type Esfuerzo, type Modelo, type Tarea, type Uso, type Ventana } from '@shared/tipos'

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
const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb']
const hora = (d: Date): string => `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`

/** «se renueva a las 14:00», o con el día si no es hoy. */
export function cuandoRenueva(v: Ventana, ahora: number): string {
  if (!v.renueva) return 'renovada'
  const d = new Date(v.renueva)
  const hoy = new Date(ahora)
  const mismoDia = d.toDateString() === hoy.toDateString()
  return mismoDia ? `se renueva a las ${hora(d)}` : `se renueva el ${DIAS[d.getDay()]} ${d.getDate()} a las ${hora(d)}`
}

function haceCuanto(visto: number, ahora: number): string {
  const min = Math.floor((ahora - visto) / 60_000)
  if (min < 1) return 'ahora mismo'
  if (min < 60) return `hace ${min} min`
  const h = Math.floor(min / 60)
  return h < 24 ? `hace ${h} h` : `hace ${Math.floor(h / 24)} d`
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
  const titulo = [cinco && `Franja de 5 h: ${pct(cinco)} % · ${cuandoRenueva(cinco, ahora)}`, semana && `Semana: ${pct(semana)} % · ${cuandoRenueva(semana, ahora)}`, `Visto ${haceCuanto(uso.visto, ahora)}; cuenta todo lo de tu cuenta de Claude`]
    .filter(Boolean)
    .join('\n')
  return (
    <button type="button" className="medidor-uso" title={titulo} aria-label={`Uso de Claude. ${titulo}`} onClick={alAbrir}>
      {cinco && (
        <span className="franja">
          <span className="etiqueta">5 h</span>
          <Barra v={cinco} />
          <span className={cinco.uso >= 0.8 ? 'cifra alto' : 'cifra'}>{pct(cinco)} %</span>
        </span>
      )}
      {semana && (
        <span className="franja">
          <span className="etiqueta">sem</span>
          <Barra v={semana} />
          <span className={semana.uso >= 0.8 ? 'cifra alto' : 'cifra'}>{pct(semana)} %</span>
        </span>
      )}
    </button>
  )
}

/** En los ajustes: las dos franjas con su hora de renovarse. */
export function SeccionUso(): React.JSX.Element {
  const { uso, ahora } = usarUso()
  const filas: [string, Ventana | null][] = [
    ['Franja de 5 horas', actual(uso?.cincoHoras, ahora)],
    ['Esta semana', actual(uso?.semanal, ahora)]
  ]
  return (
    <section>
      <h3>Uso de Claude</h3>
      {!uso ? (
        <div className="nota">Se sabrá en cuanto BRAIN II le pida algo a Claude.</div>
      ) : (
        <>
          {filas.map(
            ([nombre, v]) =>
              v && (
                <div key={nombre} className="uso-fila">
                  <div className="fila">
                    <b>{nombre}</b>
                    <span className={v.uso >= 0.8 ? 'cifra alto' : 'cifra'}>{pct(v)} %</span>
                  </div>
                  <Barra v={v} />
                  <div className="nota">{cuandoRenueva(v, ahora)}</div>
                </div>
              )
          )}
          <div className="nota">Visto {haceCuanto(uso.visto, ahora)}. Cuenta todo lo que gastas con tu cuenta de Claude, no solo BRAIN II.</div>
        </>
      )}
    </section>
  )
}

const TAREAS: { id: Tarea; nombre: string; que: string }[] = [
  { id: 'ordenar', nombre: 'Para ordenar', que: 'Clasificar cada nota al guardarla, los títulos, las parecidas y los hilos entre temas.' },
  { id: 'pensar', nombre: 'Para pensar', que: 'Proponer ideas nuevas, unir notas en planes y resumir las notas de voz.' }
]

/** Qué modelo usa cada cosa, y lo que conlleva elegir otro. */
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
      <h3>Modelos</h3>
      {TAREAS.map((t) => {
        const elegido = MODELOS.find((m) => m.id === modelos[t.id]) ?? MODELOS[0]
        const nivel = ESFUERZOS.find((e) => e.id === esfuerzos[t.id]) ?? ESFUERZOS[0]
        return (
          <div key={t.id} className="modelo-fila">
            <div className="fila">
              <label htmlFor={`modelo-${t.id}`}>
                <b>{t.nombre}</b>
              </label>
              <select id={`modelo-${t.id}`} className="elegir-modelo" value={elegido.id} onChange={(e) => poner(t.id, e.target.value as Modelo)}>
                {MODELOS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.nombre} · ×{m.veces}
                  </option>
                ))}
              </select>
            </div>
            <div className="nota">{t.que}</div>
            <div className={elegido.id === 'fable' ? 'nota aviso' : 'nota conlleva'}>{elegido.nota}</div>
            {t.id === 'ordenar' && elegido.veces >= 20 && (
              <div className="nota aviso">Ordenar se hace con cada nota que guardas: con este modelo la franja de 5 horas se va mucho antes.</div>
            )}
            <div className="fila esfuerzo">
              <label htmlFor={`esfuerzo-${t.id}`}>Esfuerzo</label>
              <select id={`esfuerzo-${t.id}`} className="elegir-modelo" value={nivel.id} onChange={(e) => ponerEsfuerzo(t.id, e.target.value as Esfuerzo)}>
                {ESFUERZOS.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.nombre}
                  </option>
                ))}
              </select>
            </div>
            <div className={nivel.id === 'max' || nivel.id === 'xhigh' ? 'nota aviso' : 'nota conlleva'}>{nivel.nota}</div>
            {t.id === 'ordenar' && (nivel.id === 'xhigh' || nivel.id === 'max') && (
              <div className="nota aviso">Con cada nota que guardas: este nivel gasta mucho más y tarda en clasificar.</div>
            )}
          </div>
        )
      })}
      <div className="nota">×N es lo que gasta cada modelo frente a Haiku, aproximado por su precio; cuanto más esfuerzo, más gasta también. Todo sale de los límites de tu suscripción de Claude.</div>
      {error && <div className="nota aviso">{error}</div>}
    </section>
  )
}
