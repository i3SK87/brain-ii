import { useEffect, useRef, useState } from 'react'
import type { EstadoCalendario, EstadoTelegram } from '@shared/tipos'
import { usarAtajo } from './Atajo'
import { SeccionModelos, SeccionUso } from './Uso'
import { activarSonido } from '../sonido'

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
          <div className="nota">Pasa los recordatorios a un calendario «BRAIN II» de tu Google: el móvil avisa aunque el PC esté apagado.</div>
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

/**
 * Nodos desde Telegram: pegar el token de un bot propio y vincular el chat
 * escribiéndole. Lo largo lo acorta Claude.
 */
function SeccionTelegram(): React.JSX.Element | null {
  const [estado, setEstado] = useState<EstadoTelegram | null>(null)
  const [token, setToken] = useState('')

  useEffect(() => {
    const dejar = window.brain.telegram.alCambiar(setEstado)
    window.brain.telegram.estado().then(setEstado, () => undefined)
    return dejar
  }, [])

  if (!estado) return null
  const t = window.brain.telegram
  const conectar = (): void => {
    if (!token.trim()) return
    void t.conectar(token).then((e) => {
      setEstado(e)
      if (e.fase !== 'desconectado') setToken('')
    })
  }
  const esperando = estado.pendientes > 0 ? ` · ${estado.pendientes} por acortar` : ''
  const desconectar = (
    <button type="button" className="boton-sec" onClick={() => void t.desconectar().then(setEstado)}>
      Desconectar
    </button>
  )

  return (
    <section>
      <h3>Telegram</h3>
      {(estado.fase === 'desconectado' || estado.fase === 'conectando') && (
        <>
          <div className="fila">
            <input
              type="password"
              className="token"
              placeholder="Token del bot"
              aria-label="Token del bot de Telegram"
              value={token}
              disabled={estado.fase === 'conectando'}
              onChange={(e) => setToken(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && conectar()}
            />
            <button type="button" className="boton-sec" disabled={estado.fase === 'conectando' || !token.trim()} onClick={conectar}>
              {estado.fase === 'conectando' ? 'Conectando…' : 'Conectar'}
            </button>
          </div>
          <div className="nota">Escribe nodos desde el móvil. Crea un bot con @BotFather en Telegram y pega aquí su token.</div>
        </>
      )}
      {estado.fase === 'esperando' && (
        <>
          <div className="fila">
            <span className="estado-claude">
              <i style={{ background: 'var(--aviso)' }} />
              Mándale a @{estado.bot} este código: <b className="codigo-tg">{estado.codigo}</b>
            </span>
            {desconectar}
          </div>
          <div className="nota">Solo quedará vinculado el chat que mande el código; los demás se ignoran.</div>
        </>
      )}
      {estado.fase === 'conectado' && (
        <>
          <div className="fila">
            <span className="estado-claude">
              <i style={{ background: '#6fd08c' }} />
              Conectado · @{estado.bot}
              {estado.chat ? ` con ${estado.chat}` : ''}
              {esperando}
            </span>
            {desconectar}
          </div>
          <div className="nota">Cada mensaje es un nodo. Si pasa de 140 caracteres, Claude lo acorta.</div>
        </>
      )}
      {estado.fase === 'error' && (
        <div className="fila">
          <span className="estado-claude">
            <i style={{ background: 'var(--aviso)' }} />
            @{estado.bot} sin conexión
          </span>
          {desconectar}
        </div>
      )}
      {estado.mensaje && <div className="nota aviso">{estado.mensaje}</div>}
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
  const [sonido, setSonido] = useState<boolean | null>(null)
  const panel = useRef<HTMLDivElement>(null)

  useEffect(() => {
    window.brain.claude.estado().then(setClaude, () => undefined)
    window.brain.ajustes.avisarRed().then(setAvisarRed, () => undefined)
    window.brain.ajustes.sonido().then(setSonido, () => undefined)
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
                  title="Nexos nuevos y los que se pueden desarrollar"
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
                Cómo instalarlo
              </button>
            )}
            <div className="nota">Clasifica los nodos, resume los de voz y teje la red: hilos, ideas y nexos. Tus nodos se mandan a Anthropic para eso.</div>
          </>
        ) : (
          <>
            <div className="estado-claude">
              <i style={{ background: '#5d5d66' }} />
              Sin conexión: ningún nodo sale del ordenador
            </div>
            <div className="nota">Categorías a mano, con #Tema# o desde el chip. La voz se pasa a texto en el PC, sin resumir.</div>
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
        <FilaAtajo cual="nota" nombre="Nuevo nodo" />
        <FilaAtajo cual="voz" nombre="Nodo de voz" />
        <FilaAtajo cual="seguir" nombre="Guardar y seguir" />
      </section>
      {sonido !== null && (
        <section>
          <h3>Sonido</h3>
          <div className="fila">
            <b id="con-sonido">Sonidos de botones y zoom</b>
            <button
              type="button"
              role="switch"
              aria-checked={sonido}
              aria-labelledby="con-sonido"
              className={sonido ? 'interruptor si' : 'interruptor'}
              onClick={() =>
                window.brain.ajustes.ponerSonido(!sonido).then(
                  (si) => {
                    setSonido(si)
                    activarSonido(si)
                  },
                  (e: unknown) => setError(e instanceof Error ? e.message : String(e))
                )
              }
            />
          </div>
        </section>
      )}
      <section>
        <h3>Nodos</h3>
        <div className="fila">
          <span>Guardados en este ordenador</span>
          <button type="button" className="boton-sec" onClick={() => window.brain.notas.abrirCarpeta().catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))}>
            Abrir la carpeta
          </button>
        </div>
        <div className="fila">
          <b id="ocultar-hechas">Ocultar los hechos</b>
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
      <SeccionTelegram />
      {error && <div className="nota aviso">{error}</div>}
    </div>
  )
}
