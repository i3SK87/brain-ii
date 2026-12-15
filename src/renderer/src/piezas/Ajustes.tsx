import { useEffect, useRef, useState } from 'react'
import type { EstadoCalendario } from '@shared/tipos'
import { usarAtajo } from './Atajo'
import { SeccionModelos, SeccionUso } from './Uso'

/**
 * Los recordatorios en Google Calendar: conectar, esperar el permiso o cómo va.
 * Sin las credenciales de Google Cloud en la carpeta de datos, no sale.
 */
function SeccionCalendario(): React.JSX.Element | null {
  const [estado, setEstado] = useState<EstadoCalendario | null>(null)
  const [copiado, setCopiado] = useState(false)

  useEffect(() => {
    const dejar = window.brain.calendario.alCambiar(setEstado)
    window.brain.calendario.estado().then(setEstado, () => undefined)
    return dejar
  }, [])

  useEffect(() => setCopiado(false), [estado?.enlace])

  if (!estado || estado.fase === 'sin-credenciales') return null
  const c = window.brain.calendario
  const recordatorios = `${estado.eventos} ${estado.eventos === 1 ? 'aviso' : 'avisos'}`

  return (
    <section>
      <h3>Google Calendar</h3>
      {estado.fase === 'desconectado' && (
        <>
          <div className="fila">
            <b>Recordatorios en el móvil</b>
            <button type="button" className="boton-sec" onClick={() => void c.conectar().then(setEstado)}>
              Conectar
            </button>
          </div>
          <div className="nota">Copia los recordatorios y las notas que dicen cuándo a un calendario «BRAIN II» de tu Google, con los mismos avisos, para que el móvil avise aunque el PC esté apagado.</div>
        </>
      )}
      {estado.fase === 'conectando' && (
        <>
          <div className="estado-claude" role="status">
            <i style={{ background: 'var(--aviso)' }} />
            Esperando el permiso en el navegador…
          </div>
          <div className="fila">
            {estado.enlace ? (
              <button type="button" className="boton-sec" onClick={() => void navigator.clipboard.writeText(estado.enlace!).then(() => setCopiado(true))}>
                {copiado ? 'Enlace copiado' : 'Copiar el enlace'}
              </button>
            ) : (
              <span />
            )}
            <button type="button" className="boton-sec" onClick={() => void c.cancelar().then(setEstado)}>
              Cancelar
            </button>
          </div>
        </>
      )}
      {(estado.fase === 'al-dia' || estado.fase === 'sincronizando') && (
        <div className="estado-claude">
          <i style={{ background: '#6fd08c' }} />
          {estado.fase === 'sincronizando' ? 'Conectado · poniéndolo al día…' : `Conectado · ${recordatorios} por venir`}
        </div>
      )}
      {estado.fase === 'error' && (
        <>
          <div className="fila">
            <span className="estado-claude">
              <i style={{ background: 'var(--aviso)' }} />
              No se ha podido copiar
            </span>
            <button type="button" className="boton-sec" onClick={() => void c.sincronizar().then(setEstado)}>
              Reintentar
            </button>
          </div>
          {estado.mensaje && <div className="nota aviso">{estado.mensaje}</div>}
        </>
      )}
      {estado.fase === 'desconectado' && estado.mensaje && <div className="nota aviso">{estado.mensaje}</div>}
    </section>
  )
}

/** Un atajo en el panel: su nombre, la combinación y «Cambiar». */
function FilaAtajo({ cual, nombre }: { cual: 'nota' | 'voz' | 'seguir'; nombre: string }): React.JSX.Element {
  const { estado, texto, grabando, aviso, alternar } = usarAtajo(cual)
  return (
    <>
      <div className="fila">
        <b>{nombre}</b>
        <span className="atajo-fila">
          <button type="button" className="grabar" onClick={alternar} aria-label={grabando ? 'Pulsa el atajo nuevo; Esc cancela' : `Cambiar el atajo de ${nombre.toLocaleLowerCase('es-ES')}: ${texto}`}>
            <kbd className={grabando ? 'grabando' : undefined}>{grabando ? 'Pulsa el atajo…' : texto}</kbd>
          </button>
          <button type="button" className="cambiar" onClick={alternar}>
            · {grabando ? 'Esc cancela' : 'Cambiar'}
          </button>
        </span>
      </div>
      {aviso ? <div className="nota aviso">{aviso}</div> : estado && !estado.activo && !grabando ? <div className="nota aviso">Lo tiene otro programa: cámbialo.</div> : null}
    </>
  )
}

interface Props {
  usarClaude: boolean
  ocultarHechas: boolean
  alCerrar: () => void
  /** Abrir el tutorial para instalar Claude Code. */
  alTutorial: () => void
}

/**
 * El panel de ajustes, bajo la rueda de arriba a la derecha: usar Claude o no
 * (y si está listo), los dos atajos, la carpeta de las notas, ocultar las
 * hechas y los recordatorios en Google Calendar.
 */
export function Ajustes({ usarClaude, ocultarHechas, alCerrar, alTutorial }: Props): React.JSX.Element {
  const [claude, setClaude] = useState<{ encontrado: boolean; sesion: boolean } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [avisarRed, setAvisarRed] = useState<boolean | null>(null)
  const panel = useRef<HTMLDivElement>(null)

  useEffect(() => {
    window.brain.claude.estado().then(setClaude, () => undefined)
    window.brain.ajustes.avisarRed().then(setAvisarRed, () => undefined)
  }, [])

  // Un clic fuera lo cierra (la rueda se cuida sola: abre y cierra).
  useEffect(() => {
    const fuera = (e: MouseEvent): void => {
      const t = e.target as Element | null
      if (panel.current?.contains(t) || t?.closest('.rueda')) return
      alCerrar()
    }
    document.addEventListener('mousedown', fuera)
    return () => document.removeEventListener('mousedown', fuera)
  }, [alCerrar])

  const ponerClaude = (si: boolean): void => {
    window.brain.ajustes.ponerUsarClaude(si).catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))
  }

  const estadoClaude = !claude
    ? { color: '#5d5d66', texto: 'Mirando Claude Code…' }
    : !claude.encontrado
      ? { color: 'var(--aviso)', texto: 'No encuentro Claude Code en este equipo' }
      : !claude.sesion
        ? { color: 'var(--aviso)', texto: 'Claude Code sin sesión: falta entrar con tu cuenta' }
        : { color: '#6fd08c', texto: 'Claude Code encontrado · sesión iniciada' }

  return (
    <div className="ajustes" ref={panel} role="dialog" aria-label="Ajustes">
      <h2>
        AJUSTES
        <button type="button" className="cerrar-ajustes" aria-label="Cerrar los ajustes" onClick={alCerrar}>
          ×
        </button>
      </h2>
      <section>
        <h3>Claude</h3>
        <div className="fila">
          <b id="usar-claude">Usar Claude</b>
          <button type="button" role="switch" aria-checked={usarClaude} aria-labelledby="usar-claude" className={usarClaude ? 'interruptor si' : 'interruptor'} onClick={() => ponerClaude(!usarClaude)} />
        </div>
        {usarClaude ? (
          <>
            {avisarRed !== null && (
              <div className="fila">
                <b id="avisar-red">Avisar de lo nuevo en la red</b>
                <button
                  type="button"
                  role="switch"
                  aria-checked={avisarRed}
                  aria-labelledby="avisar-red"
                  title="Uniones nuevas, las que se pueden desarrollar e ideas que propone Claude"
                  className={avisarRed ? 'interruptor si' : 'interruptor'}
                  onClick={() => window.brain.ajustes.ponerAvisarRed(!avisarRed).then(setAvisarRed, (e: unknown) => setError(e instanceof Error ? e.message : String(e)))}
                />
              </div>
            )}
            <div className="estado-claude">
              <i style={{ background: estadoClaude.color }} />
              {estadoClaude.texto}
            </div>
            {claude && !(claude.encontrado && claude.sesion) && (
              <button type="button" className="cambiar como-instalar" onClick={alTutorial}>
                Cómo instalarlo, paso a paso
              </button>
            )}
            <div className="nota">Clasifica las notas al guardarlas, junta temas repetidos, resume las de voz y teje la red sola: une notas que tienen que ver, propone ideas que salen de ellas y junta en algo mayor las que forman grupo. Lo que hace se manda a Anthropic; para la red, también tus notas más recientes de todos los temas.</div>
          </>
        ) : (
          <>
            <div className="estado-claude">
              <i style={{ background: '#5d5d66' }} />
              Sin conexión: ninguna nota sale del ordenador
            </div>
            <div className="nota">Las categorías se ponen a mano, con #Tema# o desde el chip. Las notas de voz se pasan a texto en el PC, sin resumir.</div>
          </>
        )}
      </section>
      {usarClaude && claude?.encontrado && claude.sesion && (
        <>
          <SeccionUso />
          <SeccionModelos />
        </>
      )}
      <section>
        <h3>Atajos</h3>
        <FilaAtajo cual="nota" nombre="Nueva nota" />
        <FilaAtajo cual="voz" nombre="Nota de voz" />
        <FilaAtajo cual="seguir" nombre="Guardar y seguir" />
      </section>
      <section>
        <h3>Notas</h3>
        <div className="fila">
          <span>Guardadas en este ordenador</span>
          <button type="button" className="boton-sec" onClick={() => window.brain.notas.abrirCarpeta().catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))}>
            Abrir la carpeta
          </button>
        </div>
        <div className="fila">
          <b id="ocultar-hechas">Ocultar las hechas</b>
          <button
            type="button"
            role="switch"
            aria-checked={ocultarHechas}
            aria-labelledby="ocultar-hechas"
            className={ocultarHechas ? 'interruptor si' : 'interruptor'}
            onClick={() => window.brain.ajustes.ponerOcultarHechas(!ocultarHechas).catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))}
          />
        </div>
      </section>
      <SeccionCalendario />
      {error && <div className="nota aviso">{error}</div>}
    </div>
  )
}
