import { useEffect, useRef, useState } from 'react'
import { HORAS_PAPELERA, type EnPapelera } from '@shared/tipos'

/** «quedan 23 h» o «quedan 40 min»: lo que le falta para irse del todo. */
function queda(borrada: string, ahora: number): string {
  const ms = Date.parse(borrada) + HORAS_PAPELERA * 3_600_000 - ahora
  if (ms <= 60_000) return 'se va ya'
  const min = Math.floor(ms / 60_000)
  return min >= 60 ? `quedan ${Math.floor(min / 60)} h` : `quedan ${min} min`
}

/** Lo de una categoría borrada va junto (sus uniones, las últimas); las notas y las uniones borradas sueltas, aparte. */
function agrupar(lista: EnPapelera[]): Array<{ categoria: string | null; uniones?: boolean; notas: EnPapelera[] }> {
  const grupos: Array<{ categoria: string | null; uniones?: boolean; notas: EnPapelera[] }> = []
  const sueltas: EnPapelera[] = []
  const uniones: EnPapelera[] = []
  for (const e of [...lista.filter((x) => !x.union), ...lista.filter((x) => x.union)]) {
    if (!e.categoria) {
      ;(e.union ? uniones : sueltas).push(e)
      continue
    }
    // La misma categoría borrada a la vez: un grupo (si se borró dos veces, dos grupos).
    const g = grupos.find((x) => x.categoria === e.categoria && x.notas[0].borrada === e.borrada)
    if (g) g.notas.push(e)
    else grupos.push({ categoria: e.categoria, notas: [e] })
  }
  if (sueltas.length > 0) grupos.push({ categoria: null, notas: sueltas })
  if (uniones.length > 0) grupos.push({ categoria: null, uniones: true, notas: uniones })
  return grupos
}

interface Props {
  alCerrar: () => void
}

/**
 * La papelera, bajo su botón de arriba a la derecha: lo borrado en las
 * últimas 24 h, con «Recuperar». Lo que cumple las 24 h se va solo.
 */
export function Papelera({ alCerrar }: Props): React.JSX.Element {
  const [lista, setLista] = useState<EnPapelera[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [ahora, setAhora] = useState(() => Date.now())
  const panel = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const leer = (): void => {
      window.brain.papelera.ver().then(setLista, (e: unknown) => setError(e instanceof Error ? e.message : String(e)))
      setAhora(Date.now())
    }
    leer()
    const dejar = window.brain.galaxia.alCambiar(leer)
    const reloj = setInterval(() => setAhora(Date.now()), 60_000)
    return () => {
      dejar()
      clearInterval(reloj)
    }
  }, [])

  // Un clic fuera lo cierra (su botón se cuida solo: abre y cierra).
  useEffect(() => {
    const fuera = (e: MouseEvent): void => {
      const t = e.target as Element | null
      if (panel.current?.contains(t) || t?.closest('.boton-papelera')) return
      alCerrar()
    }
    document.addEventListener('mousedown', fuera)
    return () => document.removeEventListener('mousedown', fuera)
  }, [alCerrar])

  const recuperar = (ids: string[]): void => {
    setError(null)
    window.brain.papelera.recuperar(ids).catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
  }

  return (
    <div className="ajustes papelera" ref={panel} role="dialog" aria-label="Papelera">
      <h2>
        PAPELERA
        <button type="button" className="cerrar-ajustes" aria-label="Cerrar la papelera" onClick={alCerrar}>
          ×
        </button>
      </h2>
      <div className="nota">
        Lo que borras espera aquí {HORAS_PAPELERA} h, por si lo quieres recuperar; mientras tanto no cuenta en la red. Luego se va del todo.
      </div>
      {lista && lista.length === 0 && <div className="vacia">Vacía.</div>}
      {lista &&
        agrupar(lista).map((g) => (
          <section key={g.categoria ? `${g.categoria}-${g.notas[0].borrada}` : g.uniones ? 'uniones' : 'sueltas'}>
            {g.categoria ? (
              <div className="fila">
                <h3>Categoría «{g.categoria}»</h3>
                {g.notas.length > 1 && (
                  <button type="button" className="cambiar" onClick={() => recuperar(g.notas.map((n) => n.id))}>
                    Recuperar todo
                  </button>
                )}
              </div>
            ) : (
              <h3>{g.uniones ? 'Uniones' : 'Notas'}</h3>
            )}
            <ul>
              {g.notas.map((n) => (
                <li key={n.id}>
                  {n.union && (
                    <svg className="hexagono-borrado" width="10" height="10" viewBox="-5 -5 10 10" role="img" aria-label="Unión">
                      <polygon points="0,-4.6 4,-2.3 4,2.3 0,4.6 -4,2.3 -4,-2.3" />
                    </svg>
                  )}
                  <span className="texto-borrado" title={n.texto}>
                    {n.texto || 'Nota de voz'}
                  </span>
                  <span className="queda">{queda(n.borrada, ahora)}</span>
                  <button type="button" className="cambiar" onClick={() => recuperar([n.id])}>
                    Recuperar
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      {error && <div className="nota aviso">{error}</div>}
    </div>
  )
}
