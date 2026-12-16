import { useEffect, useState } from 'react'
import type { EstadoCalendario, EstadoTelegram } from '@shared/tipos'

export interface EstadoClaude {
  encontrado: boolean
  sesion: boolean
}

/** En Linux, los pasos con su terminal y su orden. */
const EN_LINUX = navigator.userAgent.includes('Linux')
/** La orden de instalar, de la guía oficial de Claude Code: PowerShell sin ser administrador, o la terminal de Linux sin sudo. */
const INSTALAR = EN_LINUX ? 'curl -fsSL https://claude.ai/install.sh | bash' : 'irm https://claude.ai/install.ps1 | iex'
const GUIA = 'https://code.claude.com/docs/en/setup'
const PLANES = 'https://claude.com/pricing'
/** Cada cuánto se mira si ya está, con el tutorial abierto. */
const CADA_MS = 2500

function Orden({ texto }: { texto: string }): React.JSX.Element {
  const [copiada, setCopiada] = useState(false)
  useEffect(() => {
    if (!copiada) return
    const reloj = setTimeout(() => setCopiada(false), 1500)
    return () => clearTimeout(reloj)
  }, [copiada])
  return (
    <div className="orden">
      <code>{texto}</code>
      <button
        type="button"
        className="copiar-orden"
        onClick={() => navigator.clipboard.writeText(texto).then(() => setCopiada(true), () => undefined)}
      >
        {copiada ? 'Copiada' : 'Copiar'}
      </button>
    </div>
  )
}

function Paso({ n, hecho, titulo, children }: { n: number; hecho: boolean | null; titulo: string; children: React.ReactNode }): React.JSX.Element {
  return (
    <li className={hecho ? 'paso hecho' : 'paso'}>
      <span className="numero" aria-label={hecho ? 'Hecho' : `Paso ${n}`}>
        {hecho ? (
          <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
            <path d="M2.4 6.2l2.4 2.4L9.6 3.6" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        ) : (
          n
        )}
      </span>
      <div className="cuerpo-paso">
        <b>{titulo}</b>
        {children}
      </div>
    </li>
  )
}

/** Las ventanas del tutorial, una tras otra (16/12): Claude, Google Calendar y Telegram. */
export type PasoTutorial = 'claude' | 'calendario' | 'telegram'

interface Props {
  /** Lo último que se sabe de Claude Code (la bienvenida lo pone al día mientras está abierta). */
  estado: EstadoClaude | null
  alEstado: (e: EstadoClaude) => void
  /** Por dónde empieza: sin Claude encendido, por Google Calendar. */
  inicio?: PasoTutorial
  /** Al acabar, o con Esc: se cierra y no vuelve a salir sola. */
  alCerrar: () => void
  /** «Usarla sin Claude»: apaga Claude en los ajustes (y sigue con la ventana siguiente). */
  alSinClaude: () => void
}

/** Los botones de abajo: a la izquierda, lo opcional; a la derecha, saltar o seguir. */
function Botones({ listo, ultimo, alSeguir, izquierda }: { listo: boolean; ultimo: boolean; alSeguir: () => void; izquierda?: React.ReactNode }): React.JSX.Element {
  return (
    <div className="botones">
      {izquierda}
      <button type="button" className={listo ? 'empezar' : 'luego'} onClick={alSeguir} autoFocus>
        {listo ? (ultimo ? 'Empezar' : 'Siguiente') : ultimo ? 'Saltar y empezar' : 'Saltar'}
      </button>
    </div>
  )
}

/** Google Calendar: los recordatorios, también en el móvil. Opcional. */
function VentanaCalendario({ estado, ultimo, alSeguir }: { estado: EstadoCalendario; ultimo: boolean; alSeguir: () => void }): React.JSX.Element {
  const [copiado, setCopiado] = useState(false)
  const c = window.brain.calendario
  const listo = estado.fase === 'al-dia' || estado.fase === 'sincronizando'
  return (
    <>
      <h2 id="titulo-bienvenida">{listo ? 'Google Calendar, conectado' : 'Los avisos, también en el móvil'}</h2>
      <p className="intro">
        Opcional. BRAIN II copia tus recordatorios a un calendario «BRAIN II» de tu <b>Google Calendar</b>, y el móvil te avisa aunque el PC esté apagado. Solo puede tocar ese calendario: los tuyos no los ve.
      </p>
      <ol className="pasos">
        <Paso n={1} hecho={listo || estado.fase === 'conectando'} titulo="Conecta tu cuenta de Google">
          {estado.fase === 'desconectado' || estado.fase === 'error' ? (
            <span>
              <button type="button" className="copiar-orden" onClick={() => void c.conectar().catch(() => undefined)}>
                Conectar con Google
              </button>
            </span>
          ) : estado.fase === 'conectando' ? (
            <span className="fila-bienvenida">
              Esperando el permiso en el navegador…
              {estado.enlace && (
                <button type="button" className="enlace-bienvenida" onClick={() => void navigator.clipboard.writeText(estado.enlace!).then(() => setCopiado(true))}>
                  {copiado ? 'Enlace copiado' : 'Copiar el enlace'}
                </button>
              )}
              <button type="button" className="enlace-bienvenida" onClick={() => void c.cancelar().catch(() => undefined)}>
                Cancelar
              </button>
            </span>
          ) : (
            <span>Conectado.</span>
          )}
        </Paso>
        <Paso n={2} hecho={listo} titulo="Dale permiso">
          <span>En el navegador, elige tu cuenta y pulsa «Continuar». Si Google avisa de que la aplicación no está verificada, entra en «Configuración avanzada» y sigue.</span>
        </Paso>
      </ol>
      <div className="vigila" role="status">
        {listo ? `Listo: ${estado.eventos === 1 ? 'un aviso por venir' : `${estado.eventos} avisos por venir`} en tu calendario.` : estado.mensaje ?? 'Cada paso se marca solo al hacerlo. Se puede conectar más tarde en Ajustes.'}
      </div>
      <Botones listo={listo} ultimo={ultimo} alSeguir={alSeguir} />
    </>
  )
}

/** Telegram: nodos desde el móvil, con un bot propio. Opcional. */
function VentanaTelegram({ estado, ultimo, alSeguir, abrir }: { estado: EstadoTelegram; ultimo: boolean; alSeguir: () => void; abrir: (url: string) => void }): React.JSX.Element {
  const [token, setToken] = useState('')
  const t = window.brain.telegram
  const conToken = estado.fase === 'esperando' || estado.fase === 'conectado' || estado.fase === 'error'
  const listo = estado.fase === 'conectado'
  const conectar = (): void => {
    if (!token.trim()) return
    void t.conectar(token).then((e) => e.fase !== 'desconectado' && setToken(''), () => undefined)
  }
  return (
    <>
      <h2 id="titulo-bienvenida">{listo ? 'Telegram, conectado' : 'Nodos desde el móvil'}</h2>
      <p className="intro">
        Opcional. Con un bot tuyo de <b>Telegram</b>, cada mensaje que le mandes es un nodo; también los audios, las fotos y los archivos. Llegan mientras BRAIN II esté abierta.
      </p>
      <ol className="pasos">
        <Paso n={1} hecho={conToken} titulo="Crea tu bot">
          <span>
            En Telegram, escribe a @BotFather, mándale <code className="corto">/newbot</code> y elige un nombre y un usuario que acabe en «bot».{' '}
            <button type="button" className="enlace-bienvenida" onClick={() => abrir('https://t.me/BotFather')}>
              Abrir @BotFather
            </button>
          </span>
        </Paso>
        <Paso n={2} hecho={conToken} titulo="Pega aquí su token">
          <span>BotFather te contesta con un token, algo como «123456789:AAH…».</span>
          {!conToken && (
            <div className="orden">
              <input
                type="password"
                className="token-bienvenida"
                placeholder="Token del bot"
                aria-label="Token del bot de Telegram"
                value={token}
                disabled={estado.fase === 'conectando'}
                onChange={(e) => setToken(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && conectar()}
              />
              <button type="button" className="copiar-orden" disabled={estado.fase === 'conectando' || !token.trim()} onClick={conectar}>
                {estado.fase === 'conectando' ? 'Conectando…' : 'Conectar'}
              </button>
            </div>
          )}
        </Paso>
        <Paso n={3} hecho={listo} titulo="Escríbele">
          <span>
            Mándale cualquier mensaje{estado.bot ? ` a @${estado.bot}` : ''}: solo valdrá el chat que le escriba primero.{' '}
            {estado.bot && !listo && (
              <button type="button" className="enlace-bienvenida" onClick={() => abrir(`https://t.me/${estado.bot}`)}>
                Abrir @{estado.bot}
              </button>
            )}
          </span>
        </Paso>
      </ol>
      <div className="vigila" role="status">
        {estado.mensaje ?? (listo ? 'Listo: lo que le escribas a tu bot llegará como nodo.' : 'Cada paso se marca solo al hacerlo. Se puede conectar más tarde en Ajustes.')}
      </div>
      <Botones listo={listo} ultimo={ultimo} alSeguir={alSeguir} />
    </>
  )
}

/**
 * La primera vez (o desde Ajustes, o la línea de abajo): qué hace falta para
 * que la red crezca sola, y los pasos para instalar Claude Code; luego, una
 * ventana tras otra, Google Calendar y Telegram, que se pueden saltar. Cada
 * paso se marca solo cuando se cumple.
 */
export function Bienvenida({ estado, alEstado, inicio = 'claude', alCerrar, alSinClaude }: Props): React.JSX.Element {
  const [paso, setPaso] = useState<PasoTutorial>(inicio)
  const [calendario, setCalendario] = useState<EstadoCalendario | null>(null)
  const [telegram, setTelegram] = useState<EstadoTelegram | null>(null)
  useEffect(() => {
    const dejar1 = window.brain.calendario.alCambiar(setCalendario)
    const dejar2 = window.brain.telegram.alCambiar(setTelegram)
    window.brain.calendario.estado().then(setCalendario, () => undefined)
    window.brain.telegram.estado().then(setTelegram, () => undefined)
    return () => {
      dejar1()
      dejar2()
    }
  }, [])
  // Sin las credenciales de Google en este equipo, la ventana de Calendar no sale.
  const pasos: PasoTutorial[] = [...(inicio === 'claude' ? ['claude' as const] : []), ...(calendario?.fase === 'sin-credenciales' ? [] : ['calendario' as const]), 'telegram']
  const actual = pasos.includes(paso) ? paso : 'telegram'
  const n = pasos.indexOf(actual)
  const ultimo = n === pasos.length - 1
  const seguir = (): void => (ultimo ? alCerrar() : setPaso(pasos[n + 1]))
  useEffect(() => {
    const mirar = (): void => {
      window.brain.claude.estado().then(alEstado, () => undefined)
    }
    mirar()
    const reloj = setInterval(mirar, CADA_MS)
    return () => clearInterval(reloj)
  }, [alEstado])

  const listo = !!estado?.encontrado && !!estado.sesion
  const abrir = (url: string): void => {
    window.brain.abrirEnlace(url).catch(() => undefined)
  }

  return (
    <div
      className="fondo-bienvenida"
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return
        e.stopPropagation()
        alCerrar()
      }}
    >
      <div className="bienvenida" role="dialog" aria-modal="true" aria-labelledby="titulo-bienvenida">
        <div className="marca">
          BRAIN II
          {pasos.length > 1 && (
            <span className="puntos-tutorial" aria-label={`Paso ${n + 1} de ${pasos.length}`}>
              {pasos.map((x, k) => (
                <i key={x} className={k === n ? 'actual' : k < n ? 'visto' : undefined} />
              ))}
            </span>
          )}
        </div>
        {actual === 'calendario' && calendario && <VentanaCalendario key="calendario" estado={calendario} ultimo={ultimo} alSeguir={seguir} />}
        {actual === 'telegram' && telegram && <VentanaTelegram key="telegram" estado={telegram} ultimo={ultimo} alSeguir={seguir} abrir={abrir} />}
        {actual === 'claude' && (
          <>
        <h2 id="titulo-bienvenida">{listo ? 'Todo listo' : 'Para que tu red piense sola'}</h2>
        <p className="intro">
          BRAIN II ya funciona así. Para que la red crezca sola necesita <b>Claude Code</b>, el Claude de la terminal (Claude Desktop no vale).
        </p>
        <ol className="pasos">
          <Paso n={1} hecho={null} titulo="Una cuenta de pago de Claude">
            <span>
              Pro, Max, Team o Enterprise: el plan gratis no incluye Claude Code.{' '}
              <button type="button" className="enlace-bienvenida" onClick={() => abrir(PLANES)}>
                Ver los planes
              </button>
            </span>
          </Paso>
          <Paso n={2} hecho={!!estado?.encontrado} titulo="Instala Claude Code">
            <span>{EN_LINUX ? 'Abre una terminal y pega esta línea:' : 'Abre PowerShell (pulsa Inicio y escribe «PowerShell») y pega esta línea:'}</span>
            <Orden texto={INSTALAR} />
            <span className="pista-paso">
              {EN_LINUX ? 'Sin sudo. Si luego no encuentra «claude», abre otra terminal.' : 'Tarda un poco: espera a que vuelva el cursor.'}
            </span>
          </Paso>
          <Paso n={3} hecho={!!estado?.sesion} titulo="Entra con tu cuenta">
            <span>{EN_LINUX ? 'Abre otra terminal y escribe:' : 'Cierra PowerShell, abre otra y escribe:'}</span>
            <Orden texto="claude" />
            <span className="pista-paso">Se abre el navegador para entrar. Luego puedes cerrar la terminal.</span>
          </Paso>
        </ol>
        <div className="vigila" role="status">
          {listo ? (
            'Claude Code listo: tu red ya puede crecer sola.'
          ) : (
            <>
              Cada paso se marca solo al hacerlo. ¿Algo falla?{' '}
              <button type="button" className="enlace-bienvenida" onClick={() => abrir(GUIA)}>
                Guía oficial de instalación
              </button>
            </>
          )}
        </div>
        <Botones
          listo={listo}
          ultimo={ultimo}
          alSeguir={seguir}
          izquierda={
            !listo && (
              <button
                type="button"
                className="sin-claude"
                onClick={() => {
                  alSinClaude()
                  seguir()
                }}
              >
                Usarla sin Claude
              </button>
            )
          }
        />
          </>
        )}
      </div>
    </div>
  )
}
