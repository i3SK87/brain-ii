import { useEffect, useRef, useState } from 'react'
import { MUESTREO, aWav, haySonido, vigilarSilencio, type EstadoVoz } from '@shared/voz'
import { aTexto } from '@shared/atajos'
import { textoAviso } from '@shared/avisos'
import { ANTES_POR_DEFECTO, opcionesAviso } from '@shared/recordatorios'
import { Campana } from './piezas/Iconos'

interface EnCurso {
  pista: MediaStream
  grabadora: MediaRecorder
  trozos: Blob[]
  /** Se cumple cuando la grabadora ha soltado lo último. */
  acabado: Promise<void>
  /** Lo que escucha el volumen para parar solo tras un silencio. */
  oido: { ctx: AudioContext; reloj: ReturnType<typeof setInterval> }
}

/** El analizador de la grabación en curso: de él beben las ondas (18/12). */
let analizadorEnCurso: AnalyserNode | null = null

/** Las barras de la voz (18/12, él: «esas típicas líneas que se ven si estoy hablando alto o bajo»). */
const BARRAS = 44
export function Ondas(): React.JSX.Element {
  const lienzo = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = lienzo.current
    if (!c) return
    const dpr = window.devicePixelRatio || 1
    const ancho = c.clientWidth
    const alto = c.clientHeight
    c.width = ancho * dpr
    c.height = alto * dpr
    const g = c.getContext('2d')!
    g.scale(dpr, dpr)
    const niveles = new Array<number>(BARRAS).fill(0)
    let datos = new Float32Array(1024)
    let ultimo = 0
    let marco = 0
    const pintar = (t: number): void => {
      marco = requestAnimationFrame(pintar)
      const a = analizadorEnCurso
      // Una barra nueva cada 60 ms, de derecha a izquierda.
      if (t - ultimo >= 60) {
        ultimo = t
        let nivel = 0
        if (a) {
          if (datos.length !== a.fftSize) datos = new Float32Array(a.fftSize)
          a.getFloatTimeDomainData(datos)
          let suma = 0
          for (const v of datos) suma += v * v
          const db = 20 * Math.log10(Math.sqrt(suma / datos.length) || 1e-6)
          nivel = Math.max(0, Math.min(1, (db + 58) / 46))
        }
        niveles.shift()
        niveles.push(nivel)
      }
      g.clearRect(0, 0, ancho, alto)
      const paso = ancho / BARRAS
      const grueso = Math.max(2, paso * 0.5)
      niveles.forEach((n, i) => {
        const h = Math.max(2, n * (alto - 2))
        const x = i * paso + (paso - grueso) / 2
        // Lo más reciente, más vivo; lo de atrás se apaga.
        g.globalAlpha = 0.35 + 0.65 * (i / (BARRAS - 1))
        g.fillStyle = n > 0.05 ? '#f0716b' : '#4a4a52'
        g.beginPath()
        g.roundRect(x, (alto - h) / 2, grueso, h, grueso / 2)
        g.fill()
      })
    }
    marco = requestAnimationFrame(pintar)
    return () => cancelAnimationFrame(marco)
  }, [])
  return <canvas ref={lienzo} className="ondas" aria-hidden="true" />
}

/**
 * Escucha el volumen del micrófono cada 100 ms: tras hablar y quedarse
 * callado unos segundos (o sin oír nada en los primeros ocho), para la grabación como el botón Parar.
 */
function escucharSilencio(pista: MediaStream, alCallar: () => void): EnCurso['oido'] {
  const ctx = new AudioContext()
  const analizador = ctx.createAnalyser()
  analizador.fftSize = 2048
  ctx.createMediaStreamSource(pista).connect(analizador)
  analizadorEnCurso = analizador
  const datos = new Float32Array(analizador.fftSize)
  const vigilar = vigilarSilencio()
  let parado = false
  const reloj = setInterval(() => {
    analizador.getFloatTimeDomainData(datos)
    let suma = 0
    for (const v of datos) suma += v * v
    if (!parado && vigilar(Math.sqrt(suma / datos.length), performance.now())) {
      parado = true
      alCallar()
    }
  }, 100)
  return { ctx, reloj }
}

/** De lo grabado (webm con opus) a muestras de 16 kHz, mono, 16 bits, que es lo que quiere Whisper. */
async function aMuestras(audio: Blob): Promise<Int16Array> {
  const ctx = new OfflineAudioContext(1, 1, MUESTREO)
  const sonido = await ctx.decodeAudioData(await audio.arrayBuffer())
  const canal = sonido.getChannelData(0)
  const fuera = new Int16Array(canal.length)
  for (let i = 0; i < canal.length; i++) {
    const s = Math.max(-1, Math.min(1, canal[i]))
    fuera[i] = s < 0 ? s * 0x8000 : s * 0x7fff
  }
  return fuera
}

function minutos(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

function errorDeMicro(e: unknown): string {
  const nombre = e instanceof DOMException ? e.name : ''
  if (nombre === 'NotAllowedError')
    return navigator.userAgent.includes('Linux') ? 'El sistema no deja usar el micrófono: mira los ajustes de privacidad o de sonido.' : 'Windows no deja usar el micrófono: mira Configuración › Privacidad › Micrófono.'
  if (nombre === 'NotFoundError') return 'No encuentro ningún micrófono.'
  if (nombre === 'NotReadableError') return 'El micrófono lo está usando otro programa.'
  return `No se ha podido grabar: ${e instanceof Error ? e.message : String(e)}`
}

/** La ventanita del centro de la pantalla: graba, cuenta el tiempo y dice por dónde va la nota. */
export function Grabacion(): React.JSX.Element | null {
  const [estado, setEstado] = useState<EstadoVoz>({ fase: 'quieta' })
  const [descarga, setDescarga] = useState<number | null>(null)
  const [atajo, setAtajo] = useState('')
  const [ahora, setAhora] = useState(Date.now())
  const grabacion = useRef<EnCurso | null>(null)
  /** Si se pide parar mientras aún se está abriendo el micrófono. */
  const pararAlEmpezar = useRef(false)
  const abriendo = useRef(false)
  /** Si lo que se para es para tirarlo (18/12): no se manda nada. */
  const tirar = useRef(false)
  const descartar = (): void => {
    tirar.current = true
    void window.brain.voz.descartar()
    void pararYa.current?.()
  }
  const pararYa = useRef<(() => Promise<void>) | null>(null)

  useEffect(() => {
    const parar = async (): Promise<void> => {
      const g = grabacion.current
      if (!g) {
        pararAlEmpezar.current = true
        return
      }
      grabacion.current = null
      clearInterval(g.oido.reloj)
      analizadorEnCurso = null
      void g.oido.ctx.close()
      g.grabadora.stop()
      await g.acabado
      for (const p of g.pista.getTracks()) p.stop()
      if (tirar.current) {
        tirar.current = false
        return
      }
      try {
        const audio = new Blob(g.trozos, { type: g.grabadora.mimeType })
        const muestras = await aMuestras(audio)
        if (!haySonido([muestras])) return void window.brain.voz.fallo('No se ha oído nada. ¿Está bien el micrófono?')
        await window.brain.voz.enviar(new Uint8Array(await audio.arrayBuffer()), aWav([muestras]), muestras.length / MUESTREO)
      } catch (e) {
        void window.brain.voz.fallo(`No se ha podido leer la grabación: ${e instanceof Error ? e.message : String(e)}`)
      }
    }

    pararYa.current = parar
    const empezar = async (): Promise<void> => {
      // Mientras se abre el micro (el permiso tarda), otro «grabar» no abre otro: se quedaba encendido sin dueño (18/12).
      if (grabacion.current || abriendo.current) return
      abriendo.current = true
      pararAlEmpezar.current = false
      tirar.current = false
      try {
        const pista = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } }).finally(() => (abriendo.current = false))
        const grabadora = new MediaRecorder(pista, { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 64000 })
        const trozos: Blob[] = []
        const acabado = new Promise<void>((ok) => grabadora.addEventListener('stop', () => ok(), { once: true }))
        grabadora.addEventListener('dataavailable', (e) => e.data.size > 0 && trozos.push(e.data))
        // Por trozos de un segundo, para no tener una grabación larga entera en un solo búfer.
        grabadora.start(1000)
        // Callado tras hablar: se para solo, como con el botón (el proceso principal lleva la cuenta).
        const oido = escucharSilencio(pista, () => void window.brain.voz.alternar())
        grabacion.current = { pista, grabadora, trozos, acabado, oido }
        if (pararAlEmpezar.current) await parar()
      } catch (e) {
        void window.brain.voz.fallo(errorDeMicro(e))
      }
    }

    window.brain.voz.estado().then(setEstado, () => undefined)
    window.brain.atajo.estado('voz').then((a) => setAtajo(a.activo ? aTexto(a.acelerador) : ''), () => undefined)
    const dejar = [
      window.brain.voz.alEstado(setEstado),
      window.brain.voz.alDescarga(setDescarga),
      window.brain.voz.alGrabar(() => void empezar()),
      window.brain.voz.alParar(() => void parar()),
      window.brain.atajo.alCambiar((a) => a.cual === 'voz' && setAtajo(a.activo ? aTexto(a.acelerador) : ''))
    ]
    return () => dejar.forEach((f) => f())
  }, [])

  // El contador de tiempo, mientras se graba.
  useEffect(() => {
    if (estado.fase !== 'grabando') return
    const reloj = setInterval(() => setAhora(Date.now()), 250)
    return () => clearInterval(reloj)
  }, [estado.fase])

  if (estado.fase === 'quieta') return null
  const carga = (
    <svg className="carga" width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
      <circle cx="7" cy="7" r="5.5" stroke="currentColor" strokeOpacity=".25" strokeWidth="1.6" fill="none" />
      <path d="M7 1.5a5.5 5.5 0 0 1 5.5 5.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" fill="none" />
    </svg>
  )

  return (
    <div className={`pildora ${estado.fase}`} role="status">
      {estado.fase === 'grabando' && (
        <>
          <span className="rojo" aria-hidden="true" />
          <span className="tiempo">{minutos(ahora - estado.desde)}</span>
          <Ondas />
          {descarga !== null && <span className="descarga" title="El modelo de voz se baja solo la primera vez">· modelo {descarga} %</span>}
          <button type="button" className="descartar" title="Descartar: parar sin guardar nada" onClick={descartar}>
            <svg width="13" height="13" viewBox="0 0 16 16" aria-hidden="true">
              <path d="M2.5 4h11M6.5 4V2.5h3V4M4 4l.7 9.5h6.6L12 4" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Descartar
          </button>
          <button type="button" className="parar" title="Parar y guardar la nota" onClick={() => void window.brain.voz.alternar()}>
            Parar {atajo && <kbd>{atajo}</kbd>}
          </button>
        </>
      )}
      {estado.fase === 'esperando' && (
        <>
          {carga}
          <span className="que">{descarga !== null ? `Bajando el modelo de voz, solo esta vez: ${descarga} %` : 'Bajando el modelo de voz…'}</span>
        </>
      )}
      {estado.fase === 'transcribiendo' && (
        <>
          {carga}
          <span className="que">Pasando a texto…</span>
        </>
      )}
      {estado.fase === 'resumiendo' && (
        <>
          {carga}
          <span className="que">Resumiendo…</span>
        </>
      )}
      {estado.fase === 'hecha' && (
        <>
          <svg className="hecho" width="14" height="14" viewBox="0 0 13 13" aria-hidden="true">
            <path d="M2.5 6.8 5.2 9.4 10.5 3.8" stroke="currentColor" strokeWidth="1.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span className="que" title={estado.nota}>
            {estado.nota}
          </span>
        </>
      )}
      {estado.fase === 'avisar' && (
        <div className="avisar">
          <span className="arriba">
            <Campana />
            <span className="que" title={estado.nota}>
              {estado.nota}
            </span>
          </span>
          <span className="cuando">Es {textoAviso(estado.evento)}. ¿Cuándo te aviso?</span>
          <span className="opciones">
            {opcionesAviso(estado.evento).map((o) => (
              <button key={o.clave} type="button" className={o.clave === ANTES_POR_DEFECTO ? 'opcion elegida' : 'opcion'} onClick={() => void window.brain.voz.avisar(o.clave)}>
                {o.texto}
              </button>
            ))}
            <button type="button" className="cerrar-aviso" aria-label="Sin aviso" title="Sin aviso" onClick={() => void window.brain.voz.avisar('ninguno')}>
              ×
            </button>
          </span>
        </div>
      )}
      {estado.fase === 'error' && (
        <>
          <span className="que aviso" title={estado.mensaje}>
            {estado.mensaje}
          </span>
          <button type="button" className="parar" onClick={() => void window.brain.voz.cerrar()}>
            Cerrar
          </button>
        </>
      )}
    </div>
  )
}
