import { useEffect, useRef, useState } from 'react'
import type { Sintesis } from '@shared/tipos'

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
  const [error, setError] = useState<string | null>(null)
  const [empezando, setEmpezando] = useState(false)
  const campo = useRef<HTMLInputElement>(null)

  useEffect(() => {
    window.brain.red.carpetaProyecto(sintesis.id).then(
      (c) => {
        setCarpeta(c)
        requestAnimationFrame(() => campo.current?.focus())
      },
      (e: unknown) => setError(e instanceof Error ? e.message : String(e))
    )
  }, [sintesis.id])

  const empezar = async (): Promise<void> => {
    setError(null)
    setEmpezando(true)
    try {
      await window.brain.red.desarrollar(sintesis.id, carpeta)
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
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return
        e.stopPropagation()
        if (!empezando) alCerrar()
      }}
    >
      <div className="desarrollar" role="dialog" aria-modal="true" aria-labelledby="titulo-desarrollar">
        <div className="marca">
          <IconoCodigo />
          DESARROLLAR
        </div>
        <h2 id="titulo-desarrollar">«{sintesis.titulo}»</h2>
        <div className="campo">
          <label htmlFor="carpeta-proyecto">CARPETA NUEVA</label>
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
        <div className="recibe">
          <div className="etiqueta">CLAUDE CODE RECIBE</div>
          <div className="punto">El plan de la unión: orden, lo que queda por decidir y el siguiente paso.</div>
          <div className="punto">
            {notas === 1 ? 'La nota' : `Las ${notas} notas`} de las que sale, con sus hilos.
          </div>
          <div className="punto">Cómo trabajar: en español de España, preguntando antes de decidir y sin publicar nada.</div>
        </div>
        <div className="primero">
          <b>Lo primero que hará:</b> preguntarte lo que queda por decidir. No escribe código hasta que contestes, y no crea repositorios ni publica nada.
        </div>
        {error && <div className="nota aviso">{error}</div>}
        <div className="botones">
          <button type="button" className="cancelar" disabled={empezando} onClick={alCerrar}>
            Cancelar
          </button>
          <button type="button" className="empezar" disabled={empezando || !carpeta.trim()} onClick={() => void empezar()}>
            {empezando ? 'Abriendo…' : 'Empezar'}
          </button>
        </div>
      </div>
    </div>
  )
}
