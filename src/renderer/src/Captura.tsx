import { useEffect, useRef, useState } from 'react'
import { MAX_TEXTO } from '@shared/tipos'
import { Contador } from './piezas/Contador'

/** El cuadro de apuntar: escribes, Ctrl+Enter (o el botón Guardar) guarda y se va; Esc (o Cerrar) se va sin guardar. */
export function Captura(): React.JSX.Element {
  const [texto, setTexto] = useState('')
  const [pendientes, setPendientes] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const campo = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    const contar = (): void => {
      window.brain.galaxia.obtener().then((g) => setPendientes(g.ideas.filter((i) => i.temas.length === 0 || i.reclasificar).length), () => undefined)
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

  const guardar = async (): Promise<void> => {
    if (!texto.trim()) return
    try {
      await window.brain.ideas.guardar(texto)
      setTexto('')
      setError(null)
      await window.brain.captura.cerrar()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  const cerrar = async (): Promise<void> => {
    setTexto('')
    setError(null)
    await window.brain.captura.cerrar()
  }

  const tecla = async (e: React.KeyboardEvent<HTMLTextAreaElement>): Promise<void> => {
    if (e.key === 'Escape') {
      e.preventDefault()
      await cerrar()
      return
    }
    if (e.key === 'Enter' && e.ctrlKey) {
      e.preventDefault()
      await guardar()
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
        autoFocus
        spellCheck
        lang="es"
        maxLength={MAX_TEXTO}
        placeholder="Añade un concepto o una idea..."
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        onKeyDown={(e) => void tecla(e)}
      />
      <div className="pie">
        {error ? <span className="error">{error}</span> : <span>{pendientes === 1 ? '1 sin clasificar' : `${pendientes} sin clasificar`}</span>}
        <div className="teclas">
          <Contador largo={texto.length} />
          <button type="button" className="cerrar" title="Cerrar sin guardar (Esc)" onClick={() => void cerrar()}>
            Cerrar <kbd>Esc</kbd>
          </button>
          <button type="button" className="guardar" disabled={!texto.trim()} title="Guardar (Ctrl+Enter)" onClick={() => void guardar()}>
            Guardar <kbd>Ctrl+↵</kbd>
          </button>
        </div>
      </div>
    </div>
  )
}
