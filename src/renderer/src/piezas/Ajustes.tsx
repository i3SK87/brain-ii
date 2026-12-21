import { useEffect, useRef, useState } from 'react'
import type { EstadoCalendario, EstadoTelegram } from '@shared/tipos'
import { NOMBRES_IDIOMA, esIdiomaElegido, locale, t, tn, type IdiomaElegido } from '@shared/i18n'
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

  return (
    <section>
      <h3>Google Calendar</h3>
      {estado.fase === 'desconectado' && (
        <>
          <div className="fila">
            <b>{t('Recordatorios en el móvil')}</b>
            <button type="button" className="boton-sec" onClick={() => void c.conectar().then(setEstado)}>
              {t('Conectar')}
            </button>
          </div>
          <div className="nota">{t('Pasa los recordatorios a un calendario «BRAIN II» de tu Google: el móvil avisa aunque el PC esté apagado.')}</div>
        </>
      )}
      {estado.fase === 'conectando' && (
        <>
          <div className="estado-claude" role="status">
            <i style={{ background: 'var(--aviso)' }} />
            {t('Esperando el permiso en el navegador…')}
          </div>
          <div className="fila">
            {estado.enlace ? (
              <button type="button" className="boton-sec" onClick={() => void navigator.clipboard.writeText(estado.enlace!).then(() => setCopiado(true))}>
                {copiado ? t('Enlace copiado') : t('Copiar el enlace')}
              </button>
            ) : (
              <span />
            )}
            <button type="button" className="boton-sec" onClick={() => void c.cancelar().then(setEstado)}>
              {t('Cancelar')}
            </button>
          </div>
        </>
      )}
      {(estado.fase === 'al-dia' || estado.fase === 'sincronizando') && (
        <div className="estado-claude">
          <i style={{ background: '#6fd08c' }} />
          {estado.fase === 'sincronizando'
            ? t('Conectado · poniéndolo al día…')
            : tn(estado.eventos, 'Conectado · {n} aviso por venir', 'Conectado · {n} avisos por venir')}
        </div>
      )}
      {estado.fase === 'error' && (
        <>
          <div className="fila">
            <span className="estado-claude">
              <i style={{ background: 'var(--aviso)' }} />
              {t('No se ha podido copiar')}
            </span>
            <button type="button" className="boton-sec" onClick={() => void c.sincronizar().then(setEstado)}>
              {t('Reintentar')}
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
  const tg = window.brain.telegram
  const conectar = (): void => {
    if (!token.trim()) return
    void tg.conectar(token).then((e) => {
      setEstado(e)
      if (e.fase !== 'desconectado') setToken('')
    })
  }
  const esperando = estado.pendientes > 0 ? ` · ${t('{n} por acortar', { n: estado.pendientes })}` : ''
  const desconectar = (
    <button type="button" className="boton-sec" onClick={() => void tg.desconectar().then(setEstado)}>
      {t('Desconectar')}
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
              placeholder={t('Token del bot')}
              aria-label={t('Token del bot de Telegram')}
              value={token}
              disabled={estado.fase === 'conectando'}
              onChange={(e) => setToken(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && conectar()}
            />
            <button type="button" className="boton-sec" disabled={estado.fase === 'conectando' || !token.trim()} onClick={conectar}>
              {estado.fase === 'conectando' ? t('Conectando…') : t('Conectar')}
            </button>
          </div>
          <div className="nota">{t('Escribe nodos desde el móvil. Crea un bot con @BotFather en Telegram y pega aquí su token.')}</div>
        </>
      )}
      {estado.fase === 'esperando' && (
        <>
          <div className="fila">
            <span className="estado-claude">
              <i style={{ background: 'var(--aviso)' }} />
              {t('Mándale a @{bot} este código:', { bot: estado.bot ?? '' })} <b className="codigo-tg">{estado.codigo}</b>
            </span>
            {desconectar}
          </div>
          <div className="nota">{t('Solo quedará vinculado el chat que mande el código; los demás se ignoran.')}</div>
        </>
      )}
      {estado.fase === 'conectado' && (
        <>
          <div className="fila">
            <span className="estado-claude">
              <i style={{ background: '#6fd08c' }} />
              {estado.chat ? t('Conectado · @{bot} con {chat}', { bot: estado.bot ?? '', chat: estado.chat }) : t('Conectado · @{bot}', { bot: estado.bot ?? '' })}
              {esperando}
            </span>
            {desconectar}
          </div>
          <div className="nota">{t('Cada mensaje es un nodo. Si pasa de 140 caracteres, Claude lo acorta.')}</div>
        </>
      )}
      {estado.fase === 'error' && (
        <div className="fila">
          <span className="estado-claude">
            <i style={{ background: 'var(--aviso)' }} />
            {t('@{bot} sin conexión', { bot: estado.bot ?? '' })}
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
          <button type="button" className="grabar" onClick={alternar} aria-label={grabando ? t('Pulsa el atajo nuevo; Esc cancela') : t('Cambiar el atajo de {nombre}: {atajo}', { nombre: nombre.toLocaleLowerCase(locale()), atajo: texto })}>
            <kbd className={grabando ? 'grabando' : undefined}>{grabando ? t('Pulsa el atajo…') : texto}</kbd>
          </button>
          <button type="button" className="cambiar" onClick={alternar}>
            · {grabando ? t('Esc cancela') : t('Cambiar')}
          </button>
        </span>
      </div>
      {aviso ? <div className="nota aviso">{aviso}</div> : estado && !estado.activo && !grabando ? <div className="nota aviso">{t('Lo tiene otro programa: cámbialo.')}</div> : null}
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
  const [idiomaElegido, setIdiomaElegido] = useState<IdiomaElegido | null>(null)
  const panel = useRef<HTMLDivElement>(null)

  useEffect(() => {
    window.brain.claude.estado().then(setClaude, () => undefined)
    window.brain.ajustes.avisarRed().then(setAvisarRed, () => undefined)
    window.brain.ajustes.sonido().then(setSonido, () => undefined)
    window.brain.ajustes.idioma().then((i) => setIdiomaElegido(i.elegido), () => undefined)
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
    ? { color: '#5d5d66', texto: t('Mirando Claude Code…') }
    : !claude.encontrado
      ? { color: 'var(--aviso)', texto: t('No encuentro Claude Code en este equipo') }
      : !claude.sesion
        ? { color: 'var(--aviso)', texto: t('Claude Code sin sesión: falta entrar con tu cuenta') }
        : { color: '#6fd08c', texto: t('Claude Code encontrado · sesión iniciada') }

  return (
    <div className="ajustes" ref={panel} role="dialog" aria-label={t('Ajustes')}>
      <h2>
        {t('AJUSTES')}
        <button type="button" className="cerrar-ajustes" aria-label={t('Cerrar los ajustes')} onClick={alCerrar}>
          ×
        </button>
      </h2>
      <section>
        <h3>Claude</h3>
        <div className="fila">
          <b id="usar-claude">{t('Usar Claude')}</b>
          <button type="button" role="switch" aria-checked={usarClaude} aria-labelledby="usar-claude" className={usarClaude ? 'interruptor si' : 'interruptor'} onClick={() => ponerClaude(!usarClaude)} />
        </div>
        {usarClaude ? (
          <>
            {avisarRed !== null && (
              <div className="fila">
                <b id="avisar-red">{t('Avisar de lo nuevo en la red')}</b>
                <button
                  type="button"
                  role="switch"
                  aria-checked={avisarRed}
                  aria-labelledby="avisar-red"
                  title={t('Nexos nuevos y los que se pueden desarrollar')}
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
                {t('Cómo instalarlo')}
              </button>
            )}
            <div className="nota">{t('Clasifica los nodos, resume los de voz y teje la red: hilos, ideas y nexos. Tus nodos se mandan a Anthropic para eso.')}</div>
          </>
        ) : (
          <>
            <div className="estado-claude">
              <i style={{ background: '#5d5d66' }} />
              {t('Sin conexión: ningún nodo sale del ordenador')}
            </div>
            <div className="nota">{t('Categorías a mano, con #Tema# o desde el chip. La voz se pasa a texto en el PC, sin resumir.')}</div>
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
        <h3>{t('Atajos')}</h3>
        <FilaAtajo cual="nota" nombre={t('Nuevo nodo')} />
        <FilaAtajo cual="voz" nombre={t('Nodo de voz')} />
        <FilaAtajo cual="seguir" nombre={t('Guardar y seguir')} />
      </section>
      {sonido !== null && (
        <section>
          <h3>{t('Sonido')}</h3>
          <div className="fila">
            <b id="con-sonido">{t('Sonidos de botones y zoom')}</b>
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
      {idiomaElegido !== null && (
        <section>
          <h3>{t('Idioma')}</h3>
          <div className="fila">
            <label htmlFor="idioma">
              <b>{t('Idioma de la app')}</b>
            </label>
            <select
              id="idioma"
              className="elegir-modelo"
              value={idiomaElegido}
              onChange={(e) => {
                const v = e.target.value
                if (!esIdiomaElegido(v)) return
                setError(null)
                // Si el idioma cambia, el proceso principal recarga las ventanas solo.
                window.brain.ajustes.ponerIdioma(v).then((i) => setIdiomaElegido(i.elegido), (err: unknown) => setError(err instanceof Error ? err.message : String(err)))
              }}
            >
              <option value="auto">{t('Automático')}</option>
              <option value="es">{NOMBRES_IDIOMA.es}</option>
              <option value="en">{NOMBRES_IDIOMA.en}</option>
            </select>
          </div>
        </section>
      )}
      <section>
        <h3>{t('Nodos')}</h3>
        <div className="fila">
          <span>{t('Guardados en este ordenador')}</span>
          <button type="button" className="boton-sec" onClick={() => window.brain.notas.abrirCarpeta().catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)))}>
            {t('Abrir la carpeta')}
          </button>
        </div>
        <div className="fila">
          <b id="ocultar-hechas">{t('Ocultar los hechos')}</b>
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
