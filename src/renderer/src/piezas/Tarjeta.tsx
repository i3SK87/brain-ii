import { useEffect, useRef, useState } from 'react'
import { MAX_TEXTO, type Idea, type Propuesta, type Tema } from '@shared/tipos'
import { Contador } from './Contador'
import { ElegirCategoria } from './ElegirCategoria'
import { Reproductor } from './Reproductor'
import { trozosConEnlaces } from '@shared/vista'
import { textoAvisoCorto } from '@shared/avisos'
import { antesElegido, opcionesAviso } from '@shared/recordatorios'
import { Campana, Chincheta, Clip } from './Iconos'
import { tipoImagen } from '@shared/adjuntos'

function fechaCorta(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime()) || d.getTime() === 0) return ''
  const mes = d.toLocaleDateString('es-ES', { month: 'short' }).replace('.', '')
  const hora = d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })
  const año = d.getFullYear() === new Date().getFullYear() ? '' : ` ${d.getFullYear()}`
  return `${d.getDate()} ${mes}${año} · ${hora}`
}

/** Un nodo en la tarjeta de una categoría: su título, y lo que enseña el lector. */
export interface NodoDeGrupo {
  id: string
  texto: string
  hecha: boolean
  completo: string
  fecha: string
}

/** El texto de un nodo con sus enlaces pulsables. */
function TextoConEnlaces({ texto }: { texto: string }): React.JSX.Element {
  return (
    <span className="texto">
      {trozosConEnlaces(texto).map((t, i) =>
        t.enlace ? (
          <a
            key={i}
            href={t.url}
            title={t.url}
            onClick={(e) => {
              e.preventDefault()
              void window.brain.abrirEnlace(t.url).catch(() => undefined)
            }}
          >
            {t.texto}
          </a>
        ) : (
          t.texto
        )
      )}
    </span>
  )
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
  /** La nota a la que se parece, si Claude ha visto una, y su tema. */
  parecida: { id: string; tema: string | null } | null
  /** Abrir otra nota en la tarjeta. */
  alVer: (id: string) => void
  /** Con el ratón (o el foco) en una nota unida: su nodo brilla más en la galaxia; null al salir. */
  alEncender?: (id: string | null) => void
  /** En la vista de lista no hay nodos: se pulsa una nota. */
  enLista?: boolean
  /** Dentro de una categoría o subcategoría, sin nodo elegido: sus nodos, para abrirlos (15/12, él). */
  grupo?: {
    nombre: string
    color: string
    /** Los de la categoría misma (o los de la subcategoría, si se está en una). */
    nodos: NodoDeGrupo[]
    /** Cada subcategoría con los suyos, debajo. */
    secciones: Array<{ id: string; nombre: string; nodos: NodoDeGrupo[] }>
  } | null
  /** La red: sus hilos y lo que propone Claude al expandirla. */
  red: {
    hilos: Array<{ otra: Idea; motivo: string; color: string }>
    usarClaude: boolean
    /** Lo propuesto al expandir esta nota, si se ha pedido. */
    ramas: { propuestas: Propuesta[]; cargando: boolean; error: string | null } | null
    alOtras: () => void
    alAceptar: (p: Propuesta) => Promise<void>
    alDescartar: (p: Propuesta) => void
    alAceptarTodas: () => Promise<void>
    alCerrarRamas: () => void
  }
}

/** Cuántos hilos se enseñan antes de «y N más». */
const HILOS_VISIBLES = 4

/** La tarjeta de abajo a la derecha: la idea elegida, con Editar y Borrar. */
/**
 * Los adjuntos de un nodo (de Telegram): las imágenes en miniatura y los demás
 * archivos por su nombre. Un clic abre cada uno con su programa.
 */
function Adjuntos({ id, archivos, alError }: { id: string; archivos: string[]; alError: (e: string) => void }): React.JSX.Element {
  const [imagenes, setImagenes] = useState<Record<string, string>>({})
  useEffect(() => {
    let vivo = true
    for (const a of archivos.filter((x) => tipoImagen(x)))
      window.brain.ideas.imagen(id, a).then(
        (url) => vivo && setImagenes((antes) => ({ ...antes, [a]: url })),
        () => undefined
      )
    return () => {
      vivo = false
    }
  }, [id, archivos])
  const abrir = (a: string): void => {
    window.brain.ideas.abrirAdjunto(id, a).catch((e: unknown) => alError(e instanceof Error ? e.message : String(e)))
  }
  const fotos = archivos.filter((a) => tipoImagen(a))
  const otros = archivos.filter((a) => !tipoImagen(a))
  return (
    <div className="adjuntos">
      {fotos.length > 0 && (
        <div className="fotos">
          {fotos.map((a) => (
            <button type="button" key={a} className="foto" title={`Abrir ${a}`} aria-label={`Abrir la imagen ${a}`} onClick={() => abrir(a)}>
              {imagenes[a] ? <img src={imagenes[a]} alt="" /> : <span className="cargando" />}
            </button>
          ))}
        </div>
      )}
      {otros.map((a) => (
        <button type="button" key={a} className="archivo" title={`Abrir ${a}`} onClick={() => abrir(a)}>
          <Clip />
          <span>{a}</span>
        </button>
      ))}
    </div>
  )
}

export function Tarjeta({ idea, temas, hayIdeas, posicion, total, alPasar, alBorrar, parecida, alVer, alEncender, enLista, grupo, red }: Props): React.JSX.Element | null {
  /** Enseñar todos los hilos, no solo los primeros. */
  const [todos, setTodos] = useState(false)
  /** El lector de la tarjeta de una categoría (16/12, él): el nodo que se lee, o la lista. */
  const [leyendo, setLeyendo] = useState<string | null>(null)
  const listaGrupo = grupo ? [...grupo.nodos.map((n) => ({ ...n, seccion: null as string | null })), ...grupo.secciones.flatMap((x) => x.nodos.map((n) => ({ ...n, seccion: x.nombre })))] : []
  const enLector = !idea && leyendo ? listaGrupo.findIndex((n) => n.id === leyendo) : -1
  const moverLector = (paso: number): void => {
    if (enLector < 0 || listaGrupo.length < 2) return
    setLeyendo(listaGrupo[(enLector + paso + listaGrupo.length) % listaGrupo.length].id)
  }
  // Otra categoría o subcategoría: vuelve a la lista.
  useEffect(() => setLeyendo(null), [grupo?.nombre])
  // Leyendo, ← y → pasan de nodo y Esc vuelve a la lista (antes que los atajos de la red).
  useEffect(() => {
    if (enLector < 0) return
    const tecla = (e: KeyboardEvent): void => {
      const el = e.target as HTMLElement | null
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return
      if (e.ctrlKey || e.altKey || e.metaKey) return
      if (e.key === 'ArrowLeft') moverLector(-1)
      else if (e.key === 'ArrowRight') moverLector(1)
      else if (e.key === 'Escape') setLeyendo(null)
      else return
      e.preventDefault()
      e.stopPropagation()
    }
    window.addEventListener('keydown', tecla, true)
    return () => window.removeEventListener('keydown', tecla, true)
  })
  /** Aceptando una propuesta: no se puede pulsar otra a la vez. */
  const [aceptando, setAceptando] = useState(false)
  const [editando, setEditando] = useState(false)
  const [borrador, setBorrador] = useState('')
  /** Tras editar una idea con tema: ¿se vuelve a clasificar o se queda donde está? */
  const [preguntar, setPreguntar] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Un recordatorio con cita por venir: su aviso se cambia aquí, con las opciones de siempre.
  const opcionesCita = idea?.evento && !idea.hecha && !idea.avisada ? opcionesAviso(idea.evento) : []
  const cambiarAviso = opcionesCita.length > 0
  const elegido = idea ? antesElegido(idea) : 'ninguno'
  /** Recién copiada: el icono pasa a ser una marca un momento. */
  const [copiada, setCopiada] = useState(false)
  /** Cambiando la categoría desde un chip: el id del tema que se cambia ('' si estaba sin clasificar). */
  const [cambiando, setCambiando] = useState<string | null>(null)
  const campo = useRef<HTMLTextAreaElement>(null)

  // Otra idea: fuera lo que estuviera a medias.
  useEffect(() => {
    setEditando(false)
    setPreguntar(false)
    setCopiada(false)
    setCambiando(null)
    setError(null)
    setTodos(false)
  }, [idea?.id])

  useEffect(() => {
    if (!copiada) return
    const reloj = setTimeout(() => setCopiada(false), 1500)
    return () => clearTimeout(reloj)
  }, [copiada])

  useEffect(() => {
    if (editando) campo.current?.focus()
  }, [editando])

  if (!idea) {
    // Sin ideas no hay nada que leer: el atajo ya se ve abajo a la izquierda.
    if (!hayIdeas) return null
    const total = grupo ? grupo.nodos.length + grupo.secciones.reduce((t, x) => t + x.nodos.length, 0) : 0
    if (grupo && total > 0) {
      const fila = (n: NodoDeGrupo): React.JSX.Element => (
        <div className={n.hecha ? 'hilo hecha' : 'hilo'} key={n.id}>
          <i style={{ background: grupo.color }} />
          <button type="button" className="ir" onClick={() => setLeyendo(n.id)} onMouseEnter={() => alEncender?.(n.id)} onMouseLeave={() => alEncender?.(null)} onFocus={() => alEncender?.(n.id)} onBlur={() => alEncender?.(null)}>
            <span className="t">{n.texto}</span>
          </button>
        </div>
      )
      const n = enLector >= 0 ? listaGrupo[enLector] : null
      if (n)
        return (
          <div className="tarjeta grupo lector" role="region" aria-label={`Leyendo ${n.texto}, de ${grupo.nombre}`} onMouseEnter={() => alEncender?.(n.id)} onMouseLeave={() => alEncender?.(null)}>
            <div className="cabeza-grupo">
              <button type="button" className="flecha volver" aria-label="Volver a la lista (Esc)" title="Volver a la lista (Esc)" onClick={() => setLeyendo(null)}>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                  <path d="M4 6h16M4 12h16M4 18h16" />
                </svg>
              </button>
              <i style={{ background: grupo.color }} />
              <span className="nombre">
                {enFrase(grupo.nombre)}
                {n.seccion && <span className="seccion-de"> › {n.seccion}</span>}
              </span>
              {listaGrupo.length > 1 && (
                <div className="pasar">
                  <button type="button" className="flecha" aria-label="Nodo anterior (←)" title="Anterior (←)" onClick={() => moverLector(-1)}>
                    ‹
                  </button>
                  <span>
                    {enLector + 1} / {listaGrupo.length}
                  </span>
                  <button type="button" className="flecha" aria-label="Nodo siguiente (→)" title="Siguiente (→)" onClick={() => moverLector(1)}>
                    ›
                  </button>
                </div>
              )}
            </div>
            <div className="fecha">
              {fechaCorta(n.fecha)}
              {n.hecha && <span className="hecha">✓ Hecho</span>}
            </div>
            {n.completo ? <TextoConEnlaces texto={n.completo} /> : <span className="texto vacio">Nodo de voz</span>}
            <div className="pie">
              <button type="button" className="enlace" onClick={() => alVer(n.id)}>
                Abrir en la red
              </button>
            </div>
          </div>
        )
      return (
        <div className="tarjeta grupo" role="region" aria-label={`Nodos de ${grupo.nombre}`}>
          <div className="cabeza-grupo">
            <i style={{ background: grupo.color }} />
            <span className="nombre">{enFrase(grupo.nombre)}</span>
            <span className="cuenta">{total}</span>
          </div>
          {grupo.nodos.length > 0 && <div className="hilos">{grupo.nodos.map(fila)}</div>}
          {grupo.secciones.map((x) => (
            <div className="hilos seccion" key={x.id}>
              <h4>
                {x.nombre}
                <span className="cuenta">{x.nodos.length}</span>
              </h4>
              {x.nodos.map(fila)}
            </div>
          ))}
        </div>
      )
    }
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

  const cambiarCategoria = async (tema: string, subtema: string): Promise<void> => {
    const viejo = cambiando || null
    setCambiando(null)
    try {
      await window.brain.ideas.cambiarCategoria(idea.id, viejo, tema, subtema)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  const marcarHecha = async (): Promise<void> => {
    try {
      await window.brain.ideas.marcarHecha(idea.id, !idea.hecha)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  /** Fijar, quitar el aviso o quitar la marca de parecida. */
  const hacer = async (fn: () => Promise<unknown>): Promise<void> => {
    try {
      await fn()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  /** De un clic: va a la papelera, que la guarda 24 h. */
  const borrar = async (): Promise<void> => {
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
        <span className="fecha">
          {fechaCorta(idea.fecha)}
          {idea.audio && (
            <span className="voz">
              <svg width="12" height="11" viewBox="0 0 12 11" aria-hidden="true">
                <path d="M1 5.5h0M3.5 3v5M6 1v9M8.5 3.5v4M11 5v1" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
              </svg>
              Voz
            </span>
          )}
          {idea.hecha && (
            <span className="hecha">
              <svg width="11" height="11" viewBox="0 0 11 11" aria-hidden="true">
                <path d="M2 5.7 4.3 8 9 3.2" stroke="currentColor" strokeWidth="1.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              Hecho
            </span>
          )}
        </span>
        {total > 1 && !editando && (
          <div className="pasar">
            <button type="button" className="flecha" aria-label="Nodo anterior de la categoría (←)" title="Anterior (←)" onClick={() => alPasar(-1)}>
              ‹
            </button>
            <span>
              {posicion + 1} / {total}
            </span>
            <button type="button" className="flecha" aria-label="Nodo siguiente de la categoría (→)" title="Siguiente (→)" onClick={() => alPasar(1)}>
              ›
            </button>
          </div>
        )}
        {!editando && (
          <div className="pasar copiar">
            <button
              type="button"
              className={idea.fijada ? 'flecha fijada' : 'flecha'}
              aria-pressed={!!idea.fijada}
              aria-label={idea.fijada ? 'Soltar el nodo' : 'Fijar el nodo'}
              title={idea.fijada ? 'Soltar' : 'Fijar'}
              onClick={() => void hacer(() => window.brain.ideas.fijar(idea.id, !idea.fijada))}
            >
              <Chincheta llena={!!idea.fijada} />
            </button>
            {idea.texto && (
              <button
                type="button"
                className="flecha"
                aria-label={copiada ? 'Copiado' : 'Copiar el texto'}
                title={copiada ? 'Copiado' : 'Copiar'}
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
            )}
          </div>
        )}
      </div>
      {editando ? (
        <>
          <label htmlFor="editar" className="sr">
            Texto del nodo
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
      ) : idea.texto ? (
        <TextoConEnlaces texto={idea.texto} />
      ) : (
        <span className="texto vacio">Nodo de voz</span>
      )}
      {idea.audio && !editando && <Reproductor key={idea.id} id={idea.id} duracion={idea.duracion ?? 0} />}
      {idea.adjuntos?.length && !editando ? <Adjuntos key={idea.id} id={idea.id} archivos={idea.adjuntos} alError={setError} /> : null}
      {cambiarAviso && !editando ? (
        <div className="linea-nota con-opciones">
          <Campana />
          <span>{elegido === 'ninguno' || !idea.aviso ? 'Sin aviso' : `${textoAvisoCorto(idea.aviso)}${idea.avisoLuego ? ` y ${textoAvisoCorto(idea.avisoLuego)}` : ''}`}</span>
          <span className="opciones">
            {opcionesCita.map((o) => (
              <button
                key={o.clave}
                type="button"
                aria-pressed={o.clave === elegido}
                className={o.clave === elegido ? 'opcion elegida' : 'opcion'}
                // Pulsar la elegida la quita: sin aviso, como al apuntarlo.
                onClick={() => void hacer(() => window.brain.ideas.elegirAviso(idea.id, o.clave === elegido ? 'ninguno' : o.clave))}
              >
                {o.texto}
              </button>
            ))}
          </span>
        </div>
      ) : idea.aviso && !editando && (
        <div className={idea.avisada ? 'linea-nota pasada' : 'linea-nota'}>
          <Campana />
          <span>
            {idea.avisada ? `Avisó ${textoAvisoCorto(idea.aviso)}` : textoAvisoCorto(idea.aviso)}
            {idea.avisoLuego && !idea.avisada ? ` y ${textoAvisoCorto(idea.avisoLuego)}` : ''}
          </span>
          <button type="button" className="enlace" onClick={() => void hacer(() => window.brain.ideas.quitarAviso(idea.id))}>
            Quitar
          </button>
        </div>
      )}
      {parecida && !editando && (
        <div className="linea-nota parecida">
          <span className="igual" aria-hidden="true">
            ≈
          </span>
          <span>Parecida a otra{parecida.tema ? ` en ${enFrase(parecida.tema)}` : ''}</span>
          <button type="button" className="enlace" onClick={() => alVer(parecida.id)}>
            Ver
          </button>
          <button type="button" className="enlace" title="No es el mismo: quitar el aviso" aria-label="No es el mismo: quitar el aviso" onClick={() => void hacer(() => window.brain.ideas.quitarParecida(idea.id))}>
            ×
          </button>
        </div>
      )}
      {red.hilos.length > 0 && !editando && (
        <div className="hilos">
          <h4>Unido a</h4>
          {(todos ? red.hilos : red.hilos.slice(0, HILOS_VISIBLES)).map((h) => (
            <div className="hilo" key={h.otra.id}>
              <i style={{ background: h.color }} />
              <button type="button" className="ir" title="Abrir ese nodo" onClick={() => alVer(h.otra.id)} onMouseEnter={() => alEncender?.(h.otra.id)} onMouseLeave={() => alEncender?.(null)} onFocus={() => alEncender?.(h.otra.id)} onBlur={() => alEncender?.(null)}>
                <span className="t">{h.otra.texto || 'Nodo de voz'}</span>
                {h.motivo && <span className="m">{h.motivo}</span>}
              </button>
              <button
                type="button"
                className="enlace quitar"
                title="No tienen que ver: quitar el hilo"
                aria-label="Quitar el hilo"
                onClick={() => void hacer(() => window.brain.red.quitarHilo(idea.id, h.otra.id))}
              >
                ×
              </button>
            </div>
          ))}
          {!todos && red.hilos.length > HILOS_VISIBLES && (
            <button type="button" className="enlace mas" onClick={() => setTodos(true)}>
              y {red.hilos.length - HILOS_VISIBLES} más
            </button>
          )}
        </div>
      )}
      {red.ramas && !editando && (
        <div className="propone" aria-live="polite">
          <h4>Claude propone</h4>
          {red.ramas.cargando && (
            <span className="pensando">
              <svg className="carga" width="12" height="12" viewBox="0 0 14 14" aria-hidden="true">
                <circle cx="7" cy="7" r="5.5" stroke="currentColor" strokeOpacity=".25" strokeWidth="1.6" fill="none" />
                <path d="M7 1.5a5.5 5.5 0 0 1 5.5 5.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" fill="none" />
              </svg>
              Pensando ideas…
            </span>
          )}
          {red.ramas.error && <span className="error">{red.ramas.error}</span>}
          {!red.ramas.cargando &&
            red.ramas.propuestas.map((p) => (
              <div className="fantasma" key={p.texto}>
                <span className="t">
                  {p.texto}
                  <span className="m">{p.motivo}</span>
                </span>
                <button
                  type="button"
                  className="si"
                  disabled={aceptando}
                  title="Apuntarla como nodo"
                  aria-label={`Apuntar: ${p.texto}`}
                  onClick={async () => {
                    setAceptando(true)
                    await red.alAceptar(p)
                    setAceptando(false)
                  }}
                >
                  ✓
                </button>
                <button type="button" className="no" disabled={aceptando} title="Descartarla" aria-label={`Descartar: ${p.texto}`} onClick={() => red.alDescartar(p)}>
                  ×
                </button>
              </div>
            ))}
          {/* Las acciones de las ideas, en su caja (15/12): el pie se queda con Borrar, Hecha y Editar. */}
          <div className="propone-acciones">
            {red.usarClaude && (
              <button type="button" className="enlace" disabled={red.ramas.cargando || aceptando} onClick={red.alOtras}>
                Otras ideas
              </button>
            )}
            <button
              type="button"
              className="enlace"
              disabled={red.ramas.cargando || aceptando || red.ramas.propuestas.length === 0}
              onClick={async () => {
                setAceptando(true)
                await red.alAceptarTodas()
                setAceptando(false)
              }}
            >
              Aceptar todas
            </button>
            <button type="button" className="enlace" disabled={red.ramas.cargando || aceptando} onClick={red.alCerrarRamas}>
              Descartarlas
            </button>
          </div>
        </div>
      )}
      {cambiando !== null ? (
        <ElegirCategoria temas={temas} alElegir={(t, s) => void cambiarCategoria(t, s)} alCerrar={() => setCambiando(null)} />
      ) : (
        <div className="chips">
          {suyos.length === 0 ? (
            <button type="button" className="chip" title="Elegir categoría" disabled={editando} onClick={() => setCambiando('')}>
              <i style={{ background: '#5d5d66' }} />
              sin clasificar
            </button>
          ) : (
            suyos.map((t) => {
              const sub = t.subtemas.find((s) => s.id === idea.subtemas[t.id])
              return (
                <button type="button" className="chip" key={t.id} title="Cambiar categoría" disabled={editando} onClick={() => setCambiando(t.id)} style={{ ['--tema' as string]: t.color }}>
                  <i style={{ background: t.color }} />
                  {enFrase(t.nombre)}
                  {sub && <span className="sub">· {enFrase(sub.nombre)}</span>}
                </button>
              )
            })
          )}
        </div>
      )}
      {editando && (
        <span className="cuenta">
          <Contador largo={borrador.length} />
        </span>
      )}
      {error && <span className="error">{error}</span>}
      <div className="pie">
        {cambiando !== null ? (
          <button type="button" className="enlace" onClick={() => setCambiando(null)}>
            Cancelar
          </button>
        ) : preguntar ? (
          <>
            <span className="pregunta">¿Lo vuelves a clasificar?</span>
            <button type="button" className="enlace" onClick={() => setPreguntar(false)}>
              Dejarlo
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
            <button type="button" className="enlace" title="A la papelera (24 h)" onClick={() => void borrar()}>
              Borrar
            </button>
            <button type="button" className="enlace" onClick={() => void marcarHecha()}>
              {idea.hecha ? 'Sin hacer' : 'Hecho'}
            </button>
            {idea.texto && (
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
            )}
          </>
        )}
      </div>
    </div>
  )
}
