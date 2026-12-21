import { useCallback, useEffect, useRef, useState } from 'react'
import { t } from '@shared/i18n'

/** Las barras de la onda. */
const BARRAS = 46

function minutos(segundos: number): string {
  const s = Math.max(0, Math.floor(segundos))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** Lo más alto de cada trozo del audio, de 0 a 1, para dibujar la onda. */
function picosDe(sonido: AudioBuffer): number[] {
  const datos = sonido.getChannelData(0)
  const paso = Math.max(1, Math.floor(datos.length / BARRAS))
  const picos: number[] = []
  for (let b = 0; b < BARRAS; b++) {
    let max = 0
    for (let i = b * paso; i < Math.min(datos.length, (b + 1) * paso); i++) max = Math.max(max, Math.abs(datos[i]))
    picos.push(max)
  }
  const mayor = Math.max(...picos, 0.01)
  return picos.map((p) => p / mayor)
}

interface Props {
  id: string
  /** Lo que dura, del archivo de la nota: se enseña antes de cargar el audio. */
  duracion: number
}

/**
 * El audio de una nota de voz: reproducir y pausar, y la onda para ver por
 * dónde va y saltar a otro punto con un clic. Suena con Web Audio desde el
 * audio ya descodificado (el webm que graba Chromium no deja saltar bien).
 */
export function Reproductor({ id, duracion }: Props): React.JSX.Element {
  const [picos, setPicos] = useState<number[] | null>(null)
  const [total, setTotal] = useState(duracion)
  const [pos, setPos] = useState(0)
  const [sonando, setSonando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const ctx = useRef<AudioContext | null>(null)
  const sonido = useRef<AudioBuffer | null>(null)
  const fuente = useRef<AudioBufferSourceNode | null>(null)
  /** Cuándo empezó a sonar (en el reloj del audio) y desde qué segundo. */
  const inicio = useRef({ t0: 0, desde: 0 })

  const parar = useCallback(() => {
    const f = fuente.current
    fuente.current = null
    try {
      f?.stop()
    } catch {
      /* ya parada */
    }
  }, [])

  useEffect(() => {
    let vivo = true
    const c = new AudioContext()
    ctx.current = c
    window.brain.ideas
      .audio(id)
      .then((bytes) => c.decodeAudioData(bytes.slice().buffer))
      .then((s) => {
        if (!vivo) return
        sonido.current = s
        setPicos(picosDe(s))
        setTotal(s.duration)
      })
      .catch((e: unknown) => vivo && setError(e instanceof Error ? e.message : String(e)))
    return () => {
      vivo = false
      parar()
      void c.close()
    }
  }, [id, parar])

  // Mientras suena, por dónde va.
  useEffect(() => {
    if (!sonando) return
    let marco = 0
    const mirar = (): void => {
      const c = ctx.current
      if (c) setPos(Math.min(total, inicio.current.desde + c.currentTime - inicio.current.t0))
      marco = requestAnimationFrame(mirar)
    }
    marco = requestAnimationFrame(mirar)
    return () => cancelAnimationFrame(marco)
  }, [sonando, total])

  const tocar = (desde: number): void => {
    const c = ctx.current
    const s = sonido.current
    if (!c || !s) return
    void c.resume()
    const f = c.createBufferSource()
    f.buffer = s
    f.connect(c.destination)
    f.onended = () => {
      // Solo si ha llegado al final (no si se ha parado para saltar o pausar).
      if (fuente.current !== f) return
      fuente.current = null
      setSonando(false)
      setPos(0)
    }
    fuente.current = f
    inicio.current = { t0: c.currentTime, desde }
    f.start(0, desde)
    setPos(desde)
    setSonando(true)
  }

  const alternar = (): void => {
    if (sonando) {
      parar()
      setSonando(false)
    } else tocar(pos >= total - 0.05 ? 0 : pos)
  }

  const saltar = (e: React.MouseEvent<HTMLSpanElement>): void => {
    if (!sonido.current) return
    const r = e.currentTarget.getBoundingClientRect()
    const p = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * total
    if (sonando) {
      parar()
      tocar(p)
    } else setPos(p)
  }

  const oido = total > 0 ? (pos / total) * BARRAS : 0
  return (
    <div className="audio">
      <button type="button" className="play" disabled={!picos} aria-label={sonando ? t('Pausar') : t('Escuchar')} title={sonando ? t('Pausar') : t('Escuchar')} onClick={alternar}>
        {sonando ? (
          <svg width="10" height="11" viewBox="0 0 10 11" aria-hidden="true">
            <path d="M2 1v9M8 1v9" stroke="currentColor" strokeWidth="2.4" />
          </svg>
        ) : (
          <svg width="10" height="11" viewBox="0 0 10 11" aria-hidden="true">
            <path d="M1.5 1 9 5.5 1.5 10Z" fill="currentColor" />
          </svg>
        )}
      </button>
      <span className="onda" onClick={saltar} title={error ?? undefined}>
        {(picos ?? Array.from({ length: BARRAS }, () => 0.15)).map((p, i) => (
          <i key={i} className={i < oido ? 'oida' : undefined} style={{ height: `${Math.max(3, Math.round(3 + p * 19))}px` }} />
        ))}
      </span>
      <span className="dura">{sonando || pos > 0 ? `${minutos(pos)} / ${minutos(total)}` : minutos(total)}</span>
    </div>
  )
}
