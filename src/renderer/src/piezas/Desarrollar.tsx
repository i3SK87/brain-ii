import { useEffect, useRef, useState } from 'react'
import type { Sintesis } from '@shared/tipos'
import { t, tn } from '@shared/i18n'
import { Rico } from './Manual'

/** El `</>` de lo que se puede programar. */
export function IconoCodigo({ ancho = 16 }: { ancho?: number }): React.JSX.Element {
  return (
    <svg width={ancho} height={(ancho * 12) / 16} viewBox="-8 -6 16 12" aria-hidden="true">
      <path d="M-3.5 -3.5 l-3.5 3.5 3.5 3.5 M3.5 -3.5 l3.5 3.5 -3.5 3.5 M1.4 -5 l-2.8 10" stroke="currentColor" strokeWidth="1.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

interface Props {
  sintesis: Sintesis
  alCerrar: () => void
}

/**
 * Antes de empezar: la carpeta (se puede cambiar), lo que recibe Claude Code y
 * lo primero que hará. Nada arranca hasta pulsar «Empezar».
 */
export function Desarrollar({ sintesis, alCerrar }: Props): React.JSX.Element {
  const [carpeta, setCarpeta] = useState('')
  // La app que mejora (22/12), si ya existe: Claude Code programa en ella. Vacía, es algo nuevo.
  const [app, setApp] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [empezando, setEmpezando] = useState(false)
  // Esc cierra este cuadro y nada más, esté donde esté el foco (19/12: tras un clic en el texto, cerraba el
  // panel del nexo de detrás); las demás teclas no llegan a la red.
  useEffect(() => {
    const tecla = (e: KeyboardEvent): void => {
      const a = e.target as HTMLElement | null
      const escribiendo = !!a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT')
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        if (!empezando) alCerrar()
      } else if (!escribiendo && !e.ctrlKey && !e.metaKey && !e.altKey && e.key !== 'Tab' && e.key !== 'Enter' && e.key !== ' ') e.stopPropagation()
    }
    window.addEventListener('keydown', tecla, true)
    return () => window.removeEventListener('keydown', tecla, true)
  }, [empezando, alCerrar])
  const campo = useRef<HTMLInputElement>(null)

  useEffect(() => {
    window.brain.red.carpetaProyecto(sintesis.id).then(
      (c) => {
        setCarpeta(c.carpeta)
        setApp(c.app)
        requestAnimationFrame(() => campo.current?.focus())
      },
      (e: unknown) => setError(e instanceof Error ? e.message : String(e))
    )
  }, [sintesis.id])

  const empezar = async (): Promise<void> => {
    setError(null)
    setEmpezando(true)
    try {
      await window.brain.red.desarrollar(sintesis.id, carpeta, app)
      alCerrar()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      setEmpezando(false)
    }
  }

  const notas = sintesis.de.length
  return (
    <div
      className="fondo-desarrollar"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !empezando) alCerrar()
      }}
    >
      <div className="desarrollar" role="dialog" aria-modal="true" aria-labelledby="titulo-desarrollar">
        <div className="marca">
          <IconoCodigo />
          {t('DESARROLLAR')}
        </div>
        <h2 id="titulo-desarrollar">{t('«{titulo}»', { titulo: sintesis.titulo })}</h2>
        <div className="campo">
          <label htmlFor="carpeta-proyecto">{t('CARPETA NUEVA')}</label>
          <input
            id="carpeta-proyecto"
            ref={campo}
            value={carpeta}
            spellCheck={false}
            onChange={(e) => setCarpeta(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && carpeta.trim() && !empezando) void empezar()
            }}
          />
        </div>
        <div className="campo">
          <label htmlFor="carpeta-app">{t('APP QUE MEJORA')}</label>
          <input
            id="carpeta-app"
            value={app}
            spellCheck={false}
            placeholder={t('Vacía si es algo nuevo')}
            onChange={(e) => setApp(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && carpeta.trim() && !empezando) void empezar()
            }}
          />
        </div>
        <div className="recibe">
          <div className="etiqueta">{t('CLAUDE CODE RECIBE')}</div>
          <div className="punto">{t('El plan del nexo: su orden y lo que falta por decidir.')}</div>
          <div className="punto">{tn(notas, 'El nodo del que sale, con sus hilos.', 'Los {n} nodos de los que sale, con sus hilos.')}</div>
          <div className="punto">{t('Que trabaje en español, pregunte antes de decidir y no publique nada.')}</div>
        </div>
        <div className="primero">
          <Rico texto={t('**Lo primero que hará:** escribir una ficha corta de lo que va a construir y preguntarte lo que falte. No programa hasta que la apruebes.')} />
        </div>
        {error && <div className="nota aviso">{error}</div>}
        <div className="botones">
          <button type="button" className="cancelar" disabled={empezando} onClick={alCerrar}>
            {t('Cancelar')}
          </button>
          <button type="button" className="empezar" disabled={empezando || !carpeta.trim()} onClick={() => void empezar()}>
            {empezando ? t('Abriendo…') : t('Empezar')}
          </button>
        </div>
      </div>
    </div>
  )
}
