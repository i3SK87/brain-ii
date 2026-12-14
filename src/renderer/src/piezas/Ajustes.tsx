import { useEffect, useRef, useState } from 'react'
import type { EstadoCopia } from '@shared/tipos'
import { usarAtajo } from './Atajo'

/** «hoy a las 14:05», «ayer a las 9:30» o «12 dic a las 9:30». */
function cuando(iso: string): string {
  const d = new Date(iso)
  const hora = d.toLocaleTimeString('es-ES', { hour: 'numeric', minute: '2-digit' })
  const dias = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(iso).setHours(0, 0, 0, 0)) / 86_400_000)
  const dia = dias === 0 ? 'hoy' : dias === 1 ? 'ayer' : d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }).replace('.', '')
  return `${dia} a las ${hora}`
}

/** La copia de seguridad: elegir la carpeta, cuándo fue la última y copiar ya. */
function Copia({ alError }: { alError: (e: string) => void }): React.JSX.Element {
  const [copia, setCopia] = useState<EstadoCopia | null>(null)
  useEffect(() => {
    window.brain.copia.estado().then(setCopia, () => undefined)
    return window.brain.copia.alCambiar(setCopia)
  }, [])
  const hacer = (p: Promise<EstadoCopia | void>): void => {
    p.then((e) => e && setCopia(e)).catch((e: unknown) => alError(e instanceof Error ? e.message : String(e)))
  }
  if (!copia) return <section />
  return (
    <section>
      <h3>Copia de seguridad</h3>
      {copia.carpeta ? (
        <>
          <div className="fila">
            <button type="button" className="ruta" title={`Abrir ${copia.carpeta}`} onClick={() => hacer(window.brain.copia.abrir())}>
              {copia.carpeta}
            </button>
            <button type="button" className="boton-sec" disabled={copia.copiando} onClick={() => hacer(window.brain.copia.ahora())}>
              {copia.copiando ? 'Copiando…' : 'Copiar ahora'}
            </button>
          </div>
          {copia.error ? (
            <div className="nota aviso">No se ha podido copiar: {copia.error}</div>
          ) : (
            <div className="nota">{copia.ultima ? `Última copia: ${cuando(copia.ultima)}.` : 'Aún sin copia.'} Una al día; se guardan las 7 últimas.</div>
          )}
          <div className="nota">
            <button type="button" className="cambiar" onClick={() => hacer(window.brain.copia.elegir())}>
              Cambiar de carpeta
            </button>
            <button type="button" className="cambiar" onClick={() => hacer(window.brain.copia.quitar())}>
              · Dejar de copiar
            </button>
          </div>
        </>
      ) : (
        <div className="fila">
          <span>Sin copia</span>
          <button type="button" className="boton-sec" onClick={() => hacer(window.brain.copia.elegir())}>
            Elegir carpeta
          </button>
        </div>
      )}
    </section>
  )
}

/** Un atajo en el panel: su nombre, la combinación y «Cambiar». */
function FilaAtajo({ cual, nombre }: { cual: 'nota' | 'voz'; nombre: string }): React.JSX.Element {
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
}

/**
 * El panel de ajustes, bajo la rueda de arriba a la derecha: usar Claude o no
 * (y si está listo), los dos atajos, la carpeta de las notas, ocultar las
 * hechas y la copia de seguridad.
 */
export function Ajustes({ usarClaude, ocultarHechas, alCerrar }: Props): React.JSX.Element {
  const [claude, setClaude] = useState<{ encontrado: boolean; sesion: boolean } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const panel = useRef<HTMLDivElement>(null)

  useEffect(() => {
    window.brain.claude.estado().then(setClaude, () => undefined)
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
        ? { color: 'var(--aviso)', texto: 'Claude Code sin sesión: abre «claude» en la terminal y entra' }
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
            <div className="estado-claude">
              <i style={{ background: estadoClaude.color }} />
              {estadoClaude.texto}
            </div>
            <div className="nota">Clasifica las notas al guardarlas, junta temas repetidos y resume las de voz. Lo que clasifica o resume se manda a Anthropic.</div>
          </>
        ) : (
          <>
            <div className="estado-claude">
              <i style={{ background: '#5d5d66' }} />
              Sin conexión: ninguna nota sale del ordenador
            </div>
            <div className="nota">Las categorías se ponen a mano, con #Tema# o desde el chip. Las notas de voz se guardan solo como audio.</div>
          </>
        )}
      </section>
      <section>
        <h3>Atajos</h3>
        <FilaAtajo cual="nota" nombre="Nueva nota" />
        <FilaAtajo cual="voz" nombre="Nota de voz" />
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
      <Copia alError={setError} />
      {error && <div className="nota aviso">{error}</div>}
    </div>
  )
}
