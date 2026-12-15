import { useEffect, useState } from 'react'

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

interface Props {
  /** Lo último que se sabe de Claude Code (la bienvenida lo pone al día mientras está abierta). */
  estado: EstadoClaude | null
  alEstado: (e: EstadoClaude) => void
  /** «Más tarde» o «Empezar»: se cierra y no vuelve a salir sola. */
  alCerrar: () => void
  /** «Usarla sin Claude»: apaga Claude en los ajustes. */
  alSinClaude: () => void
}

/**
 * La primera vez (o desde Ajustes, o la línea de abajo): qué hace falta para
 * que la red crezca sola, y los pasos para instalar Claude Code. Cada paso se
 * marca solo cuando se cumple.
 */
export function Bienvenida({ estado, alEstado, alCerrar, alSinClaude }: Props): React.JSX.Element {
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
        <div className="marca">BRAIN II</div>
        <h2 id="titulo-bienvenida">{listo ? 'Todo listo' : 'Para que tu red piense sola'}</h2>
        <p className="intro">
          BRAIN II ya funciona como app de nodos. Para que la red crezca sola (clasificar tus nodos, conectarlas, proponerte ideas, unirlas y desarrollarlas) necesita <b>Claude Code</b>, el Claude de la terminal. Con Claude Desktop no basta.
        </p>
        <ol className="pasos">
          <Paso n={1} hecho={null} titulo="Una cuenta de pago de Claude">
            <span>
              Pro, Max, Team o Enterprise: el plan gratis no incluye Claude Code. No hace falta clave de API ni pagar nada aparte.{' '}
              <button type="button" className="enlace-bienvenida" onClick={() => abrir(PLANES)}>
                Ver los planes
              </button>
            </span>
          </Paso>
          <Paso n={2} hecho={!!estado?.encontrado} titulo="Instala Claude Code">
            <span>{EN_LINUX ? 'Abre una terminal y pega esta línea:' : 'Abre PowerShell (pulsa Inicio y escribe «PowerShell») y pega esta línea:'}</span>
            <Orden texto={INSTALAR} />
            <span className="pista-paso">
              {EN_LINUX ? 'No hace falta sudo. Lo deja en ~/.local/bin; si la terminal no encuentra «claude», ciérrala y abre otra.' : 'No hace falta ser administrador. Tarda un poco y no enseña cómo va: espera a que vuelva a salir el cursor.'}
            </span>
          </Paso>
          <Paso n={3} hecho={!!estado?.sesion} titulo="Entra con tu cuenta">
            <span>{EN_LINUX ? 'Abre otra terminal y escribe:' : 'Cierra PowerShell, abre otra y escribe:'}</span>
            <Orden texto="claude" />
            <span className="pista-paso">Se abre el navegador para entrar con tu cuenta de Claude. Cuando acabes, puedes cerrar la terminal: BRAIN II lo abre solo cuando lo necesita.</span>
          </Paso>
        </ol>
        <div className="vigila" role="status">
          {listo ? (
            'Claude Code encontrado y con la sesión iniciada: tu red ya puede crecer sola.'
          ) : (
            <>
              Lo voy mirando solo: cada paso se marca en cuanto está hecho. ¿Algo falla?{' '}
              <button type="button" className="enlace-bienvenida" onClick={() => abrir(GUIA)}>
                Guía oficial de instalación
              </button>
            </>
          )}
        </div>
        <div className="botones">
          {!listo && (
            <button type="button" className="sin-claude" onClick={alSinClaude}>
              Usarla sin Claude
            </button>
          )}
          <button type="button" className={listo ? 'empezar' : 'luego'} onClick={alCerrar} autoFocus>
            {listo ? 'Empezar' : 'Más tarde'}
          </button>
        </div>
      </div>
    </div>
  )
}
