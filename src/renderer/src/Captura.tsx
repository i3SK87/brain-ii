import { useEffect, useMemo, useRef, useState } from 'react'
import { MAX_TEXTO, type Tema } from '@shared/tipos'
import { leerEtiqueta } from '@shared/temas'
import { SEGUIR_POR_DEFECTO, aTexto, esAtajo } from '@shared/atajos'
import { normalizar } from '@shared/galaxia'
import { Contador } from './piezas/Contador'
import { Campana } from './piezas/Iconos'
import { buscarAviso, textoAvisoCorto } from '@shared/avisos'
import { ANTES_POR_DEFECTO, leerRecordatorio, opcionesAviso, type Antes } from '@shared/recordatorios'

/** Las sugerencias que caben a la vez bajo la etiqueta. */
const VISIBLES = 3

interface Sugerencia {
  tema: string
  subtema: string
  color: string
}

/** Para comparar «BRAIN II / Audio» con «brain ii/au»: sin tildes, mayúsculas ni espacios junto a la barra. */
const comparable = (s: string): string => normalizar(s).replace(/\s*\/\s*/g, '/')

/**
 * El cuadro de apuntar: escribes, Ctrl+Enter (o el botón Guardar) guarda y se
 * va; Mayús+Enter guarda y se queda abierto, vacío, para apuntar otra (15/12,
 * él: varias seguidas sin repetir el atajo); Esc (o Cerrar) se va sin guardar. Si la nota empieza por «#», salen las
 * categorías que ya hay para elegir una: «#Tema#» o «#Tema/Subtema#».
 */
export function Captura(): React.JSX.Element {
  const [texto, setTexto] = useState('')
  /** Si es un recordatorio: cuándo avisa (sin elegir, no avisa). */
  const [antes, setAntes] = useState<Antes | null>(ANTES_POR_DEFECTO)
  const [cursor, setCursor] = useState(0)
  const [pendientes, setPendientes] = useState(0)
  const [temas, setTemas] = useState<Tema[]>([])
  const [activa, setActiva] = useState(0)
  /** Esc esconde la lista hasta que se vuelva a escribir. */
  const [sinLista, setSinLista] = useState(false)
  const [error, setError] = useState<string | null>(null)
  /** Recién guardada con Mayús+Enter: el pie lo dice un momento. */
  const [guardada, setGuardada] = useState(false)
  const quitarGuardada = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  /** Esc con texto escrito pide un segundo Esc para descartarlo (15/12, él). */
  const [descartar, setDescartar] = useState(false)
  const quitarDescartar = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  /** La bandejita de abajo, con lo menos usado (15/12, él). Se recuerda abierta o cerrada. */
  const [mas, setMas] = useState(() => localStorage.getItem('captura:mas') === '1')
  const alternarMas = (): void => {
    setMas((m) => {
      localStorage.setItem('captura:mas', m ? '0' : '1')
      return !m
    })
    campo.current?.focus()
  }
  /** El atajo de la nota de voz, para enseñarlo junto al micrófono. */
  const [atajoVoz, setAtajoVoz] = useState('')
  /** El de guardar y apuntar otra (se cambia en Ajustes). */
  const [seguir, setSeguir] = useState(SEGUIR_POR_DEFECTO)
  const campo = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    const poner = (a: { acelerador: string; activo: boolean }): void => setAtajoVoz(a.activo ? aTexto(a.acelerador) : '')
    window.brain.atajo.estado('voz').then(poner, () => undefined)
    return window.brain.atajo.alCambiar((a) => a.cual === 'voz' && poner(a))
  }, [])

  useEffect(() => {
    window.brain.atajo.estado('seguir').then((a) => setSeguir(a.acelerador), () => undefined)
    return window.brain.atajo.alCambiar((a) => a.cual === 'seguir' && setSeguir(a.acelerador))
  }, [])

  /** Grabar una nota de voz en vez de escribirla: el cuadro se esconde y lo escrito se queda para la próxima. */
  const grabar = async (): Promise<void> => {
    await window.brain.captura.cerrar()
    await window.brain.voz.alternar()
  }

  useEffect(() => {
    const contar = (): void => {
      window.brain.galaxia.obtener().then((g) => {
        setPendientes(g.ideas.filter((i) => i.temas.length === 0 || i.reclasificar || i.soloSubtema).length)
        setTemas(g.temas)
      }, () => undefined)
    }
    contar()
    const dejar1 = window.brain.galaxia.alCambiar(contar)
    const dejar2 = window.brain.captura.alMostrar(() => {
      setError(null)
      contar()
      // Al volver a salir, el cursor al final de lo que quedó escrito.
      requestAnimationFrame(() => {
        const c = campo.current
        if (!c) return
        c.focus()
        c.setSelectionRange(c.value.length, c.value.length)
      })
    })
    return () => {
      dejar1()
      dejar2()
    }
  }, [])

  /** Lo escrito tras «#» hasta el cursor, si se está escribiendo la etiqueta; si no, `null`. */
  const consulta = useMemo(() => {
    const m = /^\s*#([^#\n]*)$/.exec(texto.slice(0, cursor))
    return m ? m[1] : null
  }, [texto, cursor])

  const sugerencias = useMemo<Sugerencia[]>(() => {
    if (consulta === null || sinLista) return []
    const q = comparable(consulta)
    const fuera: Sugerencia[] = []
    for (const t of temas) {
      if (comparable(t.nombre).includes(q)) fuera.push({ tema: t.nombre, subtema: '', color: t.color })
      for (const s of t.subtemas) if (comparable(`${t.nombre}/${s.nombre}`).includes(q)) fuera.push({ tema: t.nombre, subtema: s.nombre, color: t.color })
    }
    return fuera
  }, [consulta, sinLista, temas])
  const elegida = Math.min(activa, Math.max(0, sugerencias.length - 1))
  const desde = Math.max(0, Math.min(elegida - VISIBLES + 1, sugerencias.length - VISIBLES))

  const cambiar = (valor: string, pos: number): void => {
    // Seguir escribiendo deja el aviso de descartar (también lo pegado o dictado).
    if (descartar) {
      clearTimeout(quitarDescartar.current)
      setDescartar(false)
    }
    setTexto(valor)
    setCursor(pos)
    setActiva(0)
    setSinLista(false)
  }

  /** Pone la categoría elegida como etiqueta, cerrada, y deja el cursor detrás. */
  const elegir = (s: Sugerencia): void => {
    const etiqueta = `#${s.subtema ? `${s.tema}/${s.subtema}` : s.tema}# `
    // Lo que quedaba de la etiqueta a medias (hasta su «#» de cierre, si ya lo tenía) se sustituye.
    const linea = texto.indexOf('\n')
    const finLinea = linea < 0 ? texto.length : linea
    const cierre = texto.indexOf('#', cursor)
    const fin = cierre >= 0 && cierre < finLinea ? cierre + 1 : cursor
    const valor = etiqueta + texto.slice(fin).replace(/^[ \t]+/, '')
    setTexto(valor)
    setCursor(etiqueta.length)
    setActiva(0)
    requestAnimationFrame(() => campo.current?.setSelectionRange(etiqueta.length, etiqueta.length))
  }

  const etiqueta = leerEtiqueta(texto)
  const largo = etiqueta ? etiqueta.resto.trim().length : texto.length
  // «Recordatorio …»: va a Recordatorios y se elige cuándo avisa.
  const recordatorio = leerRecordatorio(texto)
  const evento = recordatorio !== null ? buscarAviso(recordatorio) : null
  const opciones = evento ? opcionesAviso(evento) : []
  const elegido = opciones.some((o) => o.clave === antes) ? antes : null
  const aviso = recordatorio === null ? buscarAviso(texto) : null

  const guardar = async (seguir = false): Promise<void> => {
    if (!texto.trim()) return
    try {
      await window.brain.ideas.guardar(texto, elegido ?? 'ninguno')
      setTexto('')
      setAntes(ANTES_POR_DEFECTO)
      setCursor(0)
      setError(null)
      setSinLista(false)
      if (seguir) {
        setGuardada(true)
        clearTimeout(quitarGuardada.current)
        quitarGuardada.current = setTimeout(() => setGuardada(false), 1800)
        campo.current?.focus()
        return
      }
      await window.brain.captura.cerrar()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  const cerrar = async (): Promise<void> => {
    clearTimeout(quitarDescartar.current)
    setDescartar(false)
    setTexto('')
    setCursor(0)
    setError(null)
    await window.brain.captura.cerrar()
  }

  const tecla = async (e: React.KeyboardEvent<HTMLTextAreaElement>): Promise<void> => {
    if (sugerencias.length > 0) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        const n = sugerencias.length
        setActiva((elegida + (e.key === 'ArrowDown' ? 1 : -1) + n) % n)
        return
      }
      if (e.key === 'Tab' || (e.key === 'Enter' && !e.ctrlKey)) {
        e.preventDefault()
        elegir(sugerencias[elegida])
        return
      }
      if (e.key === 'Escape') {
        e.preventDefault()
        setSinLista(true)
        return
      }
    }
    if (e.key === 'Escape') {
      e.preventDefault()
      if (texto.trim() && !descartar) {
        setDescartar(true)
        clearTimeout(quitarDescartar.current)
        quitarDescartar.current = setTimeout(() => setDescartar(false), 3000)
        return
      }
      await cerrar()
      return
    }
    // Cualquier otra tecla deja el aviso de descartar.
    if (descartar) {
      clearTimeout(quitarDescartar.current)
      setDescartar(false)
    }
    if (e.key === 'Enter' && e.ctrlKey) {
      e.preventDefault()
      await guardar()
      return
    }
    if (esAtajo(seguir, e.nativeEvent)) {
      e.preventDefault()
      await guardar(true)
    }
  }

  return (
    <div className="cuadro">
      <label htmlFor="idea" className="sr">
        Idea
      </label>
      <textarea
        id="idea"
        ref={campo}
        className={[recordatorio !== null && 'con-recordatorio', mas && 'con-mas'].filter(Boolean).join(' ') || undefined}
        autoFocus
        spellCheck
        lang="es"
        // La etiqueta no cuenta para el límite.
        maxLength={MAX_TEXTO + (etiqueta?.largo ?? 0)}
        placeholder="Añade un concepto o una idea…"
        value={texto}
        aria-autocomplete="list"
        aria-controls="categorias"
        aria-expanded={sugerencias.length > 0}
        aria-activedescendant={sugerencias.length > 0 ? `categoria-${elegida}` : undefined}
        onChange={(e) => cambiar(e.target.value, e.target.selectionStart)}
        onSelect={(e) => setCursor(e.currentTarget.selectionStart)}
        onKeyDown={(e) => void tecla(e)}
      />
      {sugerencias.length > 0 && (
        <ul id="categorias" className="categorias" role="listbox" aria-label="Categorías">
          {sugerencias.slice(desde, desde + VISIBLES).map((s, k) => {
            const i = desde + k
            return (
              <li
                key={`${s.tema}/${s.subtema}`}
                id={`categoria-${i}`}
                role="option"
                aria-selected={i === elegida}
                className={i === elegida ? 'activa' : undefined}
                onMouseEnter={() => setActiva(i)}
                // Antes de que el cuadro de texto pierda el foco.
                onMouseDown={(e) => {
                  e.preventDefault()
                  elegir(s)
                }}
              >
                <i style={{ background: s.color }} />
                {s.tema}
                {s.subtema && <span className="sub">/ {s.subtema}</span>}
              </li>
            )
          })}
        </ul>
      )}
      {recordatorio !== null && (
        <div className="recordatorio" role="group" aria-label="Recordatorio">
          <Campana />
          <span className="que">
            {!evento
              ? 'Recordatorio, sin fecha: irá a Recordatorios sin aviso'
              : opciones.length === 0
                ? `Recordatorio · ${textoAvisoCorto(evento)}: es en menos de una hora, sin aviso`
                : `Recordatorio · ${textoAvisoCorto(evento)}${elegido ? '' : ' · ¿avisar?'}`}
          </span>
          {opciones.length > 0 && (
            <span className="opciones">
              {opciones.map((o) => (
                <button
                  key={o.clave}
                  type="button"
                  aria-pressed={o.clave === elegido}
                  className={o.clave === elegido ? 'opcion elegida' : 'opcion'}
                  // Sin quitar el foco al cuadro de texto.
                  onMouseDown={(e) => e.preventDefault()}
                  // Pulsar la elegida la quita: así, sin aviso. Sin tocar nada, una hora antes.
                  onClick={() => setAntes(o.clave === elegido ? null : o.clave)}
                >
                  {o.texto}
                </button>
              ))}
            </span>
          )}
        </div>
      )}
      <div className="pie">
        <div className="estado">
          <button
            type="button"
            className={mas ? 'mas abierta' : 'mas'}
            aria-expanded={mas}
            aria-controls="mas-opciones"
            title={mas ? 'Esconder lo demás' : 'Más: guardar y apuntar otro, nodos sin clasificar'}
            aria-label={mas ? 'Esconder lo demás' : 'Más opciones'}
            onMouseDown={(e) => e.preventDefault()}
            onClick={alternarMas}
          >
            <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
              <path d="M2 3.5 5 6.5 8 3.5" stroke="currentColor" strokeWidth="1.3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          {error ? (
            <span className="error">{error}</span>
          ) : guardada && !texto ? (
            <span className="guardada" role="status">
              Guardado ✓
            </span>
          ) : aviso ? (
            <span className="aviso-nota" title="Te avisará ese día">
              <Campana />
              {textoAvisoCorto(aviso)}
            </span>
          ) : null}
        </div>
        <div className="teclas">
          <Contador largo={largo} />
          <button type="button" className="voz" title={`Nodo de voz${atajoVoz ? ` (${atajoVoz})` : ''}`} aria-label="Grabar un nodo de voz" onClick={() => void grabar()}>
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
              <rect x="4.6" y="1" width="4.8" height="8" rx="2.4" stroke="currentColor" strokeWidth="1.2" fill="none" />
              <path d="M2.6 6.6a4.4 4.4 0 0 0 8.8 0M7 11v2" stroke="currentColor" strokeWidth="1.2" fill="none" strokeLinecap="round" />
            </svg>
            {atajoVoz && <kbd>{atajoVoz}</kbd>}
          </button>
          {/* Tras un Esc con texto escrito, el botón pregunta (15/12, él): el segundo Esc, o el clic, descarta. */}
          <button
            type="button"
            className={descartar ? 'cerrar descartar' : 'cerrar'}
            title={descartar ? 'Descartar lo escrito (Esc)' : 'Cerrar sin guardar (Esc)'}
            onClick={() => void cerrar()}
          >
            {descartar ? '¿Descartar?' : 'Cerrar'} <kbd>Esc</kbd>
          </button>
          {descartar && (
            <span className="solo-lector" role="status">
              Pulsa Esc otra vez para descartar lo escrito
            </span>
          )}
          <button type="button" className="guardar" disabled={!texto.trim()} title="Guardar (Ctrl+Enter)" onClick={() => void guardar()}>
            Guardar <kbd>Ctrl+↵</kbd>
          </button>
        </div>
      </div>
      {mas && (
        <div className="mas-opciones" id="mas-opciones">
          <button type="button" className="seguir" disabled={!texto.trim()} onMouseDown={(e) => e.preventDefault()} onClick={() => void guardar(true)}>
            Guardar y apuntar otro <kbd>{aTexto(seguir).replace('Enter', '↵')}</kbd>
          </button>
          <span>{pendientes === 1 ? '1 sin clasificar' : `${pendientes} sin clasificar`}</span>
        </div>
      )}
    </div>
  )
}
