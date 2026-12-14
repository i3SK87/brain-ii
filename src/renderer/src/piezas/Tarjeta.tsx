import { useEffect, useRef, useState } from 'react'
import { MAX_TEXTO, type Idea, type Tema } from '@shared/tipos'
import { Contador } from './Contador'

function fechaCorta(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime()) || d.getTime() === 0) return ''
  const mes = d.toLocaleDateString('es-ES', { month: 'short' }).replace('.', '')
  const hora = d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })
  const año = d.getFullYear() === new Date().getFullYear() ? '' : ` ${d.getFullYear()}`
  return `${d.getDate()} ${mes}${año} · ${hora}`
}

/** El tema en minúsculas salvo la primera letra, como en la maqueta: «APPS PROPIAS» → «Apps propias». */
function enFrase(nombre: string): string {
  const t = nombre.toLocaleLowerCase('es-ES')
  return t.charAt(0).toLocaleUpperCase('es-ES') + t.slice(1)
}

interface Props {
  idea: Idea | null
  temas: Tema[]
  hayIdeas: boolean
  /** Su sitio entre las ideas de su mismo tema (o entre las sin clasificar). */
  posicion: number
  total: number
  /** Pasar a la idea siguiente (1) o a la anterior (−1) de su tema. */
  alPasar: (paso: number) => void
  /** Borra la idea (la galaxia se encarga de despedirla). */
  alBorrar: (id: string) => Promise<void>
}

/** La tarjeta de abajo a la derecha: la idea elegida, con Editar y Borrar. */
export function Tarjeta({ idea, temas, hayIdeas, posicion, total, alPasar, alBorrar }: Props): React.JSX.Element | null {
  const [editando, setEditando] = useState(false)
  const [borrador, setBorrador] = useState('')
  const [confirmar, setConfirmar] = useState(false)
  /** Tras editar una idea con tema: ¿se vuelve a clasificar o se queda donde está? */
  const [preguntar, setPreguntar] = useState(false)
  const [error, setError] = useState<string | null>(null)
  /** Recién copiada: el icono pasa a ser una marca un momento. */
  const [copiada, setCopiada] = useState(false)
  const campo = useRef<HTMLTextAreaElement>(null)

  // Otra idea: fuera lo que estuviera a medias.
  useEffect(() => {
    setEditando(false)
    setConfirmar(false)
    setPreguntar(false)
    setCopiada(false)
    setError(null)
  }, [idea?.id])

  useEffect(() => {
    if (!copiada) return
    const reloj = setTimeout(() => setCopiada(false), 1500)
    return () => clearTimeout(reloj)
  }, [copiada])

  useEffect(() => {
    if (!confirmar) return
    const reloj = setTimeout(() => setConfirmar(false), 3000)
    return () => clearTimeout(reloj)
  }, [confirmar])

  useEffect(() => {
    if (editando) campo.current?.focus()
  }, [editando])

  if (!idea) {
    // Sin ideas no hay nada que leer: el atajo ya se ve abajo a la izquierda.
    if (!hayIdeas) return null
    return (
      <div className="tarjeta vacia">
        <span className="pista">Pulsa un nodo para leerlo</span>
      </div>
    )
  }

  const guardar = async (): Promise<void> => {
    if (!borrador.trim()) return
    try {
      const cambiada = borrador.trim() !== idea.texto.trim()
      await window.brain.ideas.editar(idea.id, borrador)
      setEditando(false)
      setError(null)
      if (cambiada && idea.temas.length > 0) setPreguntar(true)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  const reclasificar = async (): Promise<void> => {
    setPreguntar(false)
    try {
      await window.brain.ideas.reclasificar(idea.id)
      await window.brain.clasificar.empezar()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  const copiar = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(idea.texto)
      setCopiada(true)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  const borrar = async (): Promise<void> => {
    if (!confirmar) return setConfirmar(true)
    try {
      await alBorrar(idea.id)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  const suyos = idea.temas.map((id) => temas.find((t) => t.id === id)).filter((t): t is Tema => !!t)

  return (
    <div className="tarjeta">
      <div className="cabeza">
        <span className="fecha">{fechaCorta(idea.fecha)}</span>
        {total > 1 && !editando && (
          <div className="pasar">
            <button type="button" className="flecha" aria-label="Idea anterior del tema (←)" title="Anterior (←)" onClick={() => alPasar(-1)}>
              ‹
            </button>
            <span>
              {posicion + 1} / {total}
            </span>
            <button type="button" className="flecha" aria-label="Idea siguiente del tema (→)" title="Siguiente (→)" onClick={() => alPasar(1)}>
              ›
            </button>
          </div>
        )}
        {!editando && (
          <div className="pasar copiar">
            <button
              type="button"
              className="flecha"
              aria-label={copiada ? 'Copiada' : 'Copiar el texto'}
              title={copiada ? 'Copiada' : 'Copiar'}
              onClick={() => void copiar()}
            >
              {copiada ? (
                <svg width="13" height="13" viewBox="0 0 13 13" aria-hidden="true">
                  <path d="M2.5 6.8 5.2 9.4 10.5 3.8" stroke="currentColor" strokeWidth="1.3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              ) : (
                <svg width="13" height="13" viewBox="0 0 13 13" aria-hidden="true">
                  <rect x="4.15" y="4.15" width="7.2" height="7.2" rx="1.4" stroke="currentColor" strokeWidth="1.2" fill="none" />
                  <path d="M8.85 2.6V2.4a1.4 1.4 0 0 0-1.4-1.4H2.4A1.4 1.4 0 0 0 1 2.4v5.05a1.4 1.4 0 0 0 1.4 1.4h.2" stroke="currentColor" strokeWidth="1.2" fill="none" />
                </svg>
              )}
            </button>
          </div>
        )}
      </div>
      {editando ? (
        <>
          <label htmlFor="editar" className="sr">
            Texto de la idea
          </label>
          <textarea
            id="editar"
            ref={campo}
            spellCheck
            lang="es"
            maxLength={Math.max(MAX_TEXTO, idea.texto.length)}
            value={borrador}
            onChange={(e) => setBorrador(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault()
                setEditando(false)
              } else if (e.key === 'Enter' && e.ctrlKey) {
                e.preventDefault()
                void guardar()
              }
            }}
          />
        </>
      ) : (
        <span className="texto">{idea.texto}</span>
      )}
      <div className="chips">
        {suyos.length === 0 ? (
          <span className="chip">
            <i style={{ background: '#5d5d66' }} />
            sin clasificar
          </span>
        ) : (
          suyos.map((t) => {
            const sub = t.subtemas.find((s) => s.id === idea.subtemas[t.id])
            return (
              <span className="chip" key={t.id}>
                <i style={{ background: t.color }} />
                {enFrase(t.nombre)}
                {sub && <span className="sub">· {enFrase(sub.nombre)}</span>}
              </span>
            )
          })
        )}
      </div>
      {editando && (
        <span className="cuenta">
          <Contador largo={borrador.length} />
        </span>
      )}
      {error && <span className="error">{error}</span>}
      <div className="pie">
        {preguntar ? (
          <>
            <span className="pregunta">¿La vuelves a clasificar?</span>
            <button type="button" className="enlace" onClick={() => setPreguntar(false)}>
              Dejarla
            </button>
            <button type="button" className="enlace" onClick={() => void reclasificar()}>
              Reclasificar
            </button>
          </>
        ) : editando ? (
          <>
            <button type="button" className="enlace" onClick={() => setEditando(false)}>
              Cancelar
            </button>
            <button type="button" className="enlace" onClick={() => void guardar()}>
              Guardar
            </button>
          </>
        ) : (
          <>
            <button type="button" className={confirmar ? 'enlace peligro' : 'enlace'} onClick={() => void borrar()}>
              {confirmar ? '¿Seguro? Pulsa otra vez' : 'Borrar'}
            </button>
            <button
              type="button"
              className="enlace"
              onClick={() => {
                setBorrador(idea.texto)
                setEditando(true)
              }}
            >
              Editar
            </button>
          </>
        )}
      </div>
    </div>
  )
}
