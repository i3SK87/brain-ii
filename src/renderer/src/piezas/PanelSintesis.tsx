import { Icono } from './Iconos'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { Galaxia, Sintesis } from '@shared/tipos'
import { bloques, type Trozo } from '@shared/red'
import { Desarrollar, IconoCodigo } from './Desarrollar'

interface Props {
  sintesis: Sintesis
  galaxia: Galaxia
  usarClaude: boolean
  /** Abrir una de sus notas en la tarjeta. */
  alVer: (id: string) => void
  /** Abrir otra unión: de las que sale, con las que está conectada o de la que forma parte. */
  alVerUnion?: (id: string) => void
  /** Con el ratón (o el foco) en una de sus notas: su nodo brilla más en la galaxia; null al salir. */
  alEncender?: (id: string | null) => void
  alCerrar: () => void
}

function enFrase(nombre: string): string {
  const t = nombre.toLocaleLowerCase('es-ES')
  return t.charAt(0).toLocaleUpperCase('es-ES') + t.slice(1)
}

function Linea({ trozos }: { trozos: Trozo[] }): React.JSX.Element {
  return (
    <>
      {trozos.map((t, i) => (t.negrita ? <b key={i}>{t.texto}</b> : <span key={i}>{t.texto}</span>))}
    </>
  )
}

/** Varias notas unidas en algo mayor: se lee, se edita, se rehace con Claude o se borra. */
export function PanelSintesis({ sintesis, galaxia, usarClaude, alVer, alVerUnion, alEncender, alCerrar }: Props): React.JSX.Element {
  const [editando, setEditando] = useState(false)
  const [titulo, setTitulo] = useState('')
  const [texto, setTexto] = useState('')
  const [rehaciendo, setRehaciendo] = useState(false)
  const [confirmar, setConfirmar] = useState(false)
  const [copiada, setCopiada] = useState(false)
  const [error, setError] = useState<string | null>(null)
  /** Replegado: solo la cabecera y el título (14/12, él: «poder replegar este menú, no solo cerrarlo»). */
  const [plegada, setPlegada] = useState(false)
  /** El cuadro de «Desarrollar», abierto. */
  const [desarrollando, setDesarrollando] = useState(false)
  const [abriendo, setAbriendo] = useState(false)
  const campo = useRef<HTMLInputElement>(null)

  useEffect(() => {
    setEditando(false)
    setConfirmar(false)
    setError(null)
    setPlegada(false)
    setDesarrollando(false)
  }, [sintesis.id])

  useEffect(() => {
    if (!confirmar) return
    const reloj = setTimeout(() => setConfirmar(false), 3000)
    return () => clearTimeout(reloj)
  }, [confirmar])

  useEffect(() => {
    if (!copiada) return
    const reloj = setTimeout(() => setCopiada(false), 1500)
    return () => clearTimeout(reloj)
  }, [copiada])

  useEffect(() => {
    if (editando) campo.current?.focus()
  }, [editando])

  const hacer = async (fn: () => Promise<unknown>): Promise<void> => {
    try {
      setError(null)
      await fn()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  const rehacer = async (): Promise<void> => {
    setRehaciendo(true)
    await hacer(() => window.brain.red.rehacer(sintesis.id))
    setRehaciendo(false)
  }

  const guardar = (): Promise<void> =>
    hacer(async () => {
      await window.brain.red.cambiarSintesis(sintesis.id, titulo, texto)
      setEditando(false)
    })

  const borrar = async (): Promise<void> => {
    if (!confirmar) return setConfirmar(true)
    await hacer(async () => {
      await window.brain.red.borrarSintesis(sintesis.id)
      alCerrar()
    })
  }

  const copiar = (): Promise<void> =>
    hacer(async () => {
      await navigator.clipboard.writeText(`# ${sintesis.titulo}\n\n${sintesis.texto}\n`)
      setCopiada(true)
    })

  const abrirProyecto = async (): Promise<void> => {
    setAbriendo(true)
    await hacer(() => window.brain.red.abrirProyecto(sintesis.id))
    setAbriendo(false)
  }

  // Se puede desarrollar si Claude dice que es una app (y Claude está encendido: es quien la programa).
  const desarrollable = usarClaude && !editando && (sintesis.app || !!sintesis.proyecto)
  const notas = sintesis.de.map((id) => galaxia.ideas.find((i) => i.id === id)).filter((i) => !!i)
  // Una unión de uniones sale de uniones, no de notas sueltas.
  const hijas = (sintesis.uniones ?? []).map((id) => galaxia.sintesis?.find((s) => s.id === id)).filter((s) => !!s)
  const motivos = (galaxia.enlaces ?? []).filter((e) => sintesis.uniones?.includes(e.a) && sintesis.uniones?.includes(e.b))
  // Sus nodos, por categoría (15/12, él: «una mera lista y ya»).
  const porCategoria = (() => {
    const grupos = new Map<string, { nombre: string; color: string; nodos: typeof notas }>()
    for (const n of notas) {
      const t = galaxia.temas.find((x) => x.id === n!.temas[0])
      const clave = t?.id ?? ''
      if (!grupos.has(clave)) grupos.set(clave, { nombre: t ? enFrase(t.nombre) : 'Sin clasificar', color: t?.color ?? '#5d5d66', nodos: [] })
      grupos.get(clave)!.nodos.push(n)
    }
    return [...grupos.values()]
  })()
  // Los otros hexágonos conectados: los de sus líneas doradas (con el porqué) y la unión de uniones de la que forma parte.
  const conectadas = (galaxia.enlaces ?? [])
    .filter((e) => e.a === sintesis.id || e.b === sintesis.id)
    .map((e) => ({ union: galaxia.sintesis?.find((x) => x.id === (e.a === sintesis.id ? e.b : e.a)), motivo: e.motivo }))
    .filter((x) => !!x.union)
  const encima = (galaxia.sintesis ?? []).filter((x) => x.uniones?.includes(sintesis.id))
  // Las flechitas de la cabecera (16/12, él) pasan por los nexos que se tocan por líneas
  // doradas, este incluido: el grupo entero, en el mismo orden desde cualquiera de ellos.
  const cadena = (() => {
    const visto = new Set([sintesis.id])
    const cola = [sintesis.id]
    while (cola.length > 0) {
      const id = cola.shift()!
      for (const e of galaxia.enlaces ?? []) {
        const otro = e.a === id ? e.b : e.b === id ? e.a : null
        if (otro && !visto.has(otro) && galaxia.sintesis?.some((x) => x.id === otro)) {
          visto.add(otro)
          cola.push(otro)
        }
      }
    }
    const titulo = (id: string): string => galaxia.sintesis?.find((x) => x.id === id)?.titulo ?? ''
    return [...visto].sort((x, y) => titulo(x).localeCompare(titulo(y), 'es'))
  })()
  const enCadena = cadena.indexOf(sintesis.id)
  const pasarNexo = (paso: number): void => {
    if (cadena.length < 2) return
    alVerUnion?.(cadena[(enCadena + paso + cadena.length) % cadena.length])
  }
  useEffect(() => {
    if (cadena.length < 2 || editando) return
    const tecla = (e: KeyboardEvent): void => {
      const el = e.target as HTMLElement | null
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return
      if (e.ctrlKey || e.altKey || e.metaKey) return
      if (e.key === 'ArrowLeft') pasarNexo(-1)
      else if (e.key === 'ArrowRight') pasarNexo(1)
      else return
      e.preventDefault()
      e.stopPropagation()
    }
    window.addEventListener('keydown', tecla, true)
    return () => window.removeEventListener('keydown', tecla, true)
  })
  const chipUnion = (u: { id: string; titulo: string }, motivo?: string): React.JSX.Element => (
    <button type="button" key={u.id} className="chip union" title={motivo ? `${u.titulo}: ${motivo}` : u.titulo} onClick={() => alVerUnion?.(u.id)}>
      <svg width="10" height="10" viewBox="-6 -6 12 12" aria-hidden="true">
        <polygon points="0,-5.6 4.85,-2.8 4.85,2.8 0,5.6 -4.85,2.8 -4.85,-2.8" fill="#f0c674" />
      </svg>
      <span className="corta">{u.titulo}</span>
    </button>
  )

  return (
    <section className={plegada ? 'sintesis plegada' : 'sintesis'} aria-label={`Nexo: ${sintesis.titulo}`}>
      <div className="cabeza">
        <span className="origen">
          <svg width="11" height="12" viewBox="-6 -6.5 12 13" aria-hidden="true">
            <polygon points="0,-6 5.2,-3 5.2,3 0,6 -5.2,3 -5.2,-3" fill="currentColor" />
          </svg>
          {sintesis.uniones ? 'Nexo de nexos' : 'Nexo'}
          {!sintesis.uniones && !sintesis.auto && sintesis.desfasada ? ' · desfasado: pulsa Rehacer' : ''}
        </span>
        {cadena.length > 1 && !editando && (
          <div className="pasar-nexos">
            <button type="button" className="enlace flecha" aria-label="Nexo conectado anterior (←)" title="Anterior conectado (←)" onClick={() => pasarNexo(-1)}>
              ‹
            </button>
            <span>
              {enCadena + 1} / {cadena.length}
            </span>
            <button type="button" className="enlace flecha" aria-label="Nexo conectado siguiente (→)" title="Siguiente conectado (→)" onClick={() => pasarNexo(1)}>
              ›
            </button>
          </div>
        )}
        {!editando && (
          <button
            type="button"
            className="enlace plegar-panel"
            aria-label={plegada ? 'Desplegar' : 'Replegar'}
            aria-expanded={!plegada}
            title={plegada ? 'Desplegar' : 'Replegar'}
            onClick={() => setPlegada((p) => !p)}
          >
            <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
              <path d="M2.5 7.5 6 4l3.5 3.5" stroke="currentColor" strokeWidth="1.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        )}
        <button type="button" className="enlace cerrar-panel" aria-label="Cerrar (Esc)" title="Cerrar (Esc)" onClick={alCerrar}>
          ×
        </button>
      </div>
      {editando ? (
        <>
          <label className="sr" htmlFor="titulo-sintesis">
            Título
          </label>
          <input id="titulo-sintesis" ref={campo} className="titulo-editar" value={titulo} maxLength={60} onChange={(e) => setTitulo(e.target.value)} />
          <label className="sr" htmlFor="texto-sintesis">
            Texto
          </label>
          <textarea
            id="texto-sintesis"
            className="texto-editar"
            spellCheck
            lang="es"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault()
                e.stopPropagation()
                setEditando(false)
              } else if (e.key === 'Enter' && e.ctrlKey) {
                e.preventDefault()
                void guardar()
              }
            }}
          />
        </>
      ) : (
        <>
          <h2 className="titulo" onClick={plegada ? () => setPlegada(false) : undefined}>
            {sintesis.titulo}
          </h2>
          {desarrollable && (
            <div className="se-puede">
              <IconoCodigo ancho={14} />
              {sintesis.proyecto
                ? `EN DESARROLLO · DESDE EL ${new Date(sintesis.proyecto.desde).toLocaleDateString('es-ES', { day: 'numeric', month: 'numeric' })}`
                : 'SE PUEDE DESARROLLAR'}
            </div>
          )}
          <div className={rehaciendo ? 'cuerpo rehaciendo' : 'cuerpo'}>
            {bloques(sintesis.texto).map((b, i) =>
              b.tipo === 'parrafo' ? (
                <p key={i}>
                  <Linea trozos={b.trozos} />
                </p>
              ) : (
                <ul key={i}>
                  {b.elementos.map((el, j) => (
                    <li key={j}>
                      <Linea trozos={el} />
                    </li>
                  ))}
                </ul>
              )
            )}
          </div>
          {sintesis.uniones && hijas.length > 0 && (
            <>
              <h4>Sale de</h4>
              <div className="de">
                {hijas.map((u) => (
                  <button type="button" key={u!.id} className="chip" title={u!.titulo} onClick={() => alVerUnion?.(u!.id)}>
                    <svg width="10" height="10" viewBox="-6 -6 12 12" aria-hidden="true">
                      <polygon points="0,-5.6 4.85,-2.8 4.85,2.8 0,5.6 -4.85,2.8 -4.85,-2.8" fill="#f0c674" />
                    </svg>
                    <span className="corta">{u!.titulo}</span>
                  </button>
                ))}
              </div>
              {motivos.length > 0 && (
                <p className="motivos">
                  {motivos.map((m) => m.motivo).join(' · ')}
                </p>
              )}
            </>
          )}
          {!sintesis.uniones && notas.length > 0 && (
            <>
              <h4>Sale de</h4>
              {porCategoria.map((g) => (
                <div className="de" key={g.nombre}>
                  <span className="de-cat">
                    <i style={{ background: g.color }} />
                    {g.nombre}
                    <span className="cuenta">{g.nodos.length}</span>
                  </span>
                  {g.nodos.map((n) => (
                    <button type="button" key={n!.id} className="chip" title={n!.texto} onClick={() => alVer(n!.id)} onMouseEnter={() => alEncender?.(n!.id)} onMouseLeave={() => alEncender?.(null)} onFocus={() => alEncender?.(n!.id)} onBlur={() => alEncender?.(null)}>
                      <i style={{ background: g.color }} />
                      <span className="corta">{galaxia.titulos?.[n!.id] ?? n!.texto}</span>
                    </button>
                  ))}
                </div>
              ))}
            </>
          )}
          {conectadas.length > 0 && (
            <>
              <h4>Conectado con</h4>
              <div className="de">{conectadas.map((c) => chipUnion(c.union!, c.motivo))}</div>
            </>
          )}
          {encima.length > 0 && (
            <>
              <h4>Forma parte de</h4>
              <div className="de">{encima.map((u) => chipUnion(u))}</div>
            </>
          )}
        </>
      )}
      {error && <span className="error">{error}</span>}
      <div className="pie">
        {editando ? (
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
            <button type="button" className={confirmar ? 'enlace icono peligro' : 'enlace icono'} title={confirmar ? 'Pulsa otra vez para borrarlo' : 'Borrar'} aria-label={confirmar ? '¿Seguro? Pulsa otra vez para borrar' : 'Borrar'} onClick={() => void borrar()}>
              {confirmar && <span>¿Seguro?</span>}
              <Icono que="borrar" />
            </button>
            {usarClaude && (
              <button type="button" className="enlace icono" disabled={rehaciendo} title={rehaciendo ? 'Rehaciendo…' : 'Rehacer'} aria-label={rehaciendo ? 'Rehaciendo…' : 'Rehacer'} onClick={() => void rehacer()}>
                <Icono que="rehacer" />
              </button>
            )}
            <button type="button" className="enlace icono" title={copiada ? 'Copiado' : 'Copiar'} aria-label={copiada ? 'Copiado' : 'Copiar'} onClick={() => void copiar()}>
              <Icono que={copiada ? 'copiado' : 'copiar'} />
            </button>
            <button
              type="button"
              className="enlace icono"
              title="Editar"
              aria-label="Editar"
              onClick={() => {
                setTitulo(sintesis.titulo)
                setTexto(sintesis.texto)
                setEditando(true)
              }}
            >
              <Icono que="editar" />
            </button>
          </>
        )}
      </div>
      {desarrollable &&
        (sintesis.proyecto ? (
          <div className="desarrollo">
            <button type="button" className="abrir-proyecto" disabled={abriendo} title={sintesis.proyecto.carpeta} onClick={() => void abrirProyecto()}>
              {abriendo ? 'Abriendo…' : 'Abrir el proyecto'}
            </button>
            <span className="pista">Sigue donde lo dejaste, en {sintesis.proyecto.carpeta}</span>
          </div>
        ) : (
          <div className="desarrollo">
            <button type="button" className="boton-desarrollar" onClick={() => setDesarrollando(true)}>
              <IconoCodigo />
              DESARROLLAR
            </button>
            <span className="pista">Claude Code lo programa en una carpeta nueva</span>
          </div>
        ))}
      {desarrollando && createPortal(<Desarrollar sintesis={sintesis} alCerrar={() => setDesarrollando(false)} />, document.body)}
    </section>
  )
}
