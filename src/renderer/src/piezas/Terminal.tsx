import { useEffect, useRef, useState } from 'react'
import { Terminal as Xterm } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import '@xterm/xterm/css/xterm.css'
import type { InfoTerminal } from '@shared/tipos'

interface Props {
  info: InfoTerminal
  /** Se ve o está contraída (sigue viva por detrás). */
  visible: boolean
  /** Con el panel del hexágono abierto, se pone a su izquierda. */
  conPanel: boolean
  alContraer: () => void
  alError: (mensaje: string) => void
}

/** Lo que pone su cabecera según lo que hace Claude. */
export function textoEstado(estado: InfoTerminal['estado']): string {
  return estado === 'trabaja' ? 'trabajando…' : estado === 'espera' ? 'te espera' : 'ha terminado'
}

/**
 * Claude Code dentro de la app (15/12, él): una terminal de verdad, junto al
 * panel del proyecto. Contraída, sigue montada y Claude sigue trabajando.
 */
export function Terminal({ info, visible, conPanel, alContraer, alError }: Props): React.JSX.Element {
  const caja = useRef<HTMLDivElement>(null)
  const xterm = useRef<Xterm | null>(null)
  const ajuste = useRef<FitAddon | null>(null)
  const [parando, setParando] = useState(false)

  useEffect(() => {
    const t = new Xterm({
      fontFamily: "'JetBrains Mono', ui-monospace, monospace",
      fontSize: 12.5,
      lineHeight: 1.2,
      cursorBlink: false,
      allowProposedApi: true,
      scrollback: 5000,
      theme: { background: '#0b0b0d', foreground: '#d6d6dc', cursor: '#e6e6ea', selectionBackground: '#3a3a4a' }
    })
    const fit = new FitAddon()
    t.loadAddon(fit)
    xterm.current = t
    ajuste.current = fit
    // Ctrl+C con algo seleccionado copia; Ctrl+V pega (el navegador lo hace solo).
    t.attachCustomKeyEventHandler((e) => {
      if (e.type !== 'keydown' || !e.ctrlKey) return true
      const k = e.key.toLowerCase()
      if (k === 'c' && t.hasSelection()) {
        void navigator.clipboard.writeText(t.getSelection())
        t.clearSelection()
        return false
      }
      return k !== 'v'
    })
    if (caja.current) t.open(caja.current)
    // Primero se escucha y luego se repinta lo que ya había: no se pierde nada por el medio.
    let pendiente: string[] | null = []
    const quitar = window.brain.terminal.alDatos(({ id, datos }) => {
      if (id !== info.id) return
      if (pendiente) pendiente.push(datos)
      else t.write(datos)
    })
    window.brain.terminal
      .salida(info.id)
      .then((antes) => {
        t.write(antes)
        for (const d of pendiente ?? []) t.write(d)
        pendiente = null
      })
      .catch(() => (pendiente = null))
    const escribir = t.onData((d) => void window.brain.terminal.escribir(info.id, d).catch(() => undefined))
    return () => {
      quitar()
      escribir.dispose()
      t.dispose()
      xterm.current = null
    }
  }, [info.id])

  // Ajusta columnas y filas a su caja (y se lo dice a Claude Code).
  useEffect(() => {
    if (!visible || !caja.current) return
    const medir = (): void => {
      const t = xterm.current
      const fit = ajuste.current
      if (!t || !fit || !caja.current || caja.current.clientWidth === 0) return
      try {
        fit.fit()
        void window.brain.terminal.tamano(info.id, t.cols, t.rows).catch(() => undefined)
      } catch {
        /* sin medidas todavía */
      }
    }
    const obs = new ResizeObserver(medir)
    obs.observe(caja.current)
    medir()
    xterm.current?.focus()
    return () => obs.disconnect()
  }, [visible, info.id])

  const fuera = (): void => {
    window.brain.terminal.fuera(info.id).catch((e: unknown) => alError(e instanceof Error ? e.message : String(e)))
  }
  const cerrar = (): void => {
    // Si sigue viva, se pregunta antes: cerrarla para a Claude Code.
    if (info.estado !== 'fin' && !parando) {
      setParando(true)
      return
    }
    window.brain.terminal.cerrar(info.id).catch(() => undefined)
  }

  return (
    <section className={`consola${conPanel ? ' con-panel' : ''}`} hidden={!visible} aria-label={`Claude Code: ${info.titulo}`}>
      <header className="cab">
        <b>
          <svg width="10" height="10" viewBox="-6 -6 12 12" aria-hidden="true">
            <polygon points="0,-5.6 4.85,-2.8 4.85,2.8 0,5.6 -4.85,2.8 -4.85,-2.8" fill="none" stroke="#f0c674" strokeWidth="1.4" />
          </svg>
          Claude Code
        </b>
        <span className="sitio" title={info.carpeta}>
          · {info.titulo}
        </span>
        <span className={`estado ${info.estado}`}>{textoEstado(info.estado)}</span>
        {parando ? (
          <>
            <button type="button" className="parar" onClick={cerrar}>
              ¿Parar Claude Code?
            </button>
            <button type="button" onClick={() => setParando(false)}>
              No
            </button>
          </>
        ) : (
          <>
            <button type="button" title="Contraer: sigue trabajando por detrás" aria-label="Contraer la terminal" onClick={alContraer}>
              –
            </button>
            {info.estado !== 'fin' && (
              <button type="button" title="Pasar a una ventana de Windows Terminal" aria-label="Pasar a Windows Terminal" onClick={fuera}>
                ⧉
              </button>
            )}
            <button type="button" title={info.estado === 'fin' ? 'Cerrar' : 'Parar Claude Code y cerrar'} aria-label="Cerrar la terminal" onClick={cerrar}>
              ×
            </button>
          </>
        )}
      </header>
      {/* El relleno va fuera: el ajuste de columnas mide la caja de dentro entera. */}
      <div className="pantalla">
        <div className="xt" ref={caja} />
      </div>
    </section>
  )
}
