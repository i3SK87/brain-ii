import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { EstadoClasificar, Galaxia, Idea, Propuesta, Sintesis } from '@shared/tipos'
import { acortar, colocarRotulos, curvaFija, hilosDe, piezasDe, todoAcabado, ramas as abanico, sitioJuntoATema, sitioSintesis, type Caja } from '@shared/red'
import { PanelSintesis } from './piezas/PanelSintesis'
import {
  ALTO,
  ANCHO,
  APAGADA,
  CAMARA_NORMAL,
  CX,
  CY,
  RELOJ_CERO,
  VIAJE,
  ZOOM_ENTRAR,
  PX,
  PY,
  sinCamara,
  sujetar,
  type Sujeta,
  type Transicion,
  ZOOM_MAX,
  ZOOM_MIN,
  anclaTema,
  anclaRama,
  crearPolvo,
  escena,
  normalizar,
  fijadasPrimero,
  giroPolvo,
  type Camara,
  type Escena,
  type IdeaEnEscena,
  type RamaEnEscena,
  type Llegada,
  type Punto,
  type Reloj,
  ordenPorFecha,
  nexosPlegados,
  casaDeNexo,
} from '@shared/galaxia'
import { Actualizacion } from './piezas/Actualizacion'
import { Ajustes } from './piezas/Ajustes'
import { Papelera } from './piezas/Papelera'
import { Historial } from './piezas/Historial'
import { Actividad, IconoAviso, MiniAviso } from './piezas/Actividad'
import { Manual } from './piezas/Manual'
import { Bienvenida, type EstadoClaude, type PasoTutorial } from './piezas/Bienvenida'
import { MedidorUso } from './piezas/Uso'
import { Lista } from './piezas/Lista'
import { conAbsorbidosEnSuSitio, conHuecosVacios, conLosQueSeVan, huecosDeBorrados, nexoHecho, nexosQueSeFueron, nodosQueSeFueron, piezasQueSeFueron, recienAbsorbidos, sinCategorias, sinHechas, type NexoQueSeVa, type NodoQueSeFue, type PiezasIdas } from '@shared/vista'
import { Mostrar } from './piezas/Mostrar'
import { avanceDelOrden } from '@shared/hitos'
import { Atajo } from './piezas/Atajo'
import { Buscador } from './piezas/Buscador'
import { Logo } from './piezas/Logo'
import { AGUJAS_RELOJ, ARCO_CANDADO, CUERPO_CANDADO, DORADO_FIJADA, ESFERA_RELOJ } from './piezas/Iconos'
import { Tarjeta, type NodoDeGrupo } from './piezas/Tarjeta'
import calavera from './recursos/calavera.webp'
import { activarSonido, sonar } from './sonido'
import { locale, t, tn } from '@shared/i18n'

const POLVO = crearPolvo()

/** Las motas del fondo, siempre las mismas: se pintan una vez y luego solo gira su capa. */
const Polvo = memo(function Polvo(): React.JSX.Element {
  return (
    <>
      {POLVO.map((m, i) => (
        <circle
          key={i}
          cx={m.px.toFixed(1)}
          cy={m.py.toFixed(1)}
          r={(m.r / 0.8).toFixed(2)}
          fill="#ffffff"
          fillOpacity={m.o.toFixed(2)}
          style={{ animation: `tw ${m.dur.toFixed(1)}s ease-in-out ${m.del.toFixed(1)}s infinite` }}
        />
      ))}
    </>
  )
})
/** Lo mínimo entre dos fotogramas, en ms: unos 30 por segundo (el movimiento es lento y así gasta poco). */
const MINIMO_MS = 31
/** Lo rápido que la cámara alcanza su sitio (más, más rápido). */
const CAMARA_RAPIDEZ = 6
/** Lo que tarda la cámara en entrar en un tema o en salir, en segundos. */
const VIAJE_CAMARA = 1.3
/** Lo que tarda en apagarse un nodo hecho al ocultarse (19/12, él: «que se apague poco a poco en vez de esfumarse»), en ms. */
const APAGAR_HECHA_MS = 1400
/** Arranca y frena despacio. */
const suaveCamara = (p: number): number => (1 - Math.cos(Math.PI * p)) / 2
/** Lo que tarda una nota o un hexágono soltado en volver a su órbita, en segundos. */
const SOLTAR_DURA = 0.45

/**
 * Los grupos (categorías) que se paran con el ratón encima de un nodo: los de
 * la nota, o los de las notas de un hexágono (y de sus uniones, si es una
 * unión de uniones).
 */
function gruposDe(g: Galaxia, id: string | null): Set<string> {
  const fuera = new Set<string>()
  if (!id) return fuera
  // Encima de una categoría o una subcategoría: se para su categoría (15/12, él).
  if (id.startsWith('tema:')) return fuera.add(id.slice(5))
  const temasDe = (nota: string): void => g.ideas.find((i) => i.id === nota)?.temas.forEach((t) => fuera.add(t))
  const union = (u: string): void => {
    const s = g.sintesis?.find((x) => x.id === u)
    if (!s) return
    s.de.forEach(temasDe)
    if (s.uniones) piezasDe(s).forEach(union)
  }
  temasDe(id)
  union(id)
  return fuera
}
/** Lo que se acerca o aleja cada pulsación de + y −. */
const PASO_ZOOM = 1.4
/** Lo que dura cada aviso de lo que ha pasado, también el último (20/12, él: «que no tengan una duración excesiva»; antes 5 s y 12 s). */
const AVISO_DURA = 4_000
/** Lo que dura un error (20/12; antes se quedaba hasta lo siguiente). */
const ERROR_DURA = 8_000
/** El verde del check de las ideas hechas. */
const VERDE_HECHA = '#6fd08c'
/**
 * A qué distancia, en cada eje, van los iconos de un nodo (candado, reloj, check y voz), en diagonal (20/12, él: que
 * no se solapen con sus estados). Por fuera del anillo más grande que puede llevar: el de elegido sobre el del pin si
 * está fijado (r + 8,5), o el de encendido (10); y siempre igual, para que no salten al elegirlo.
 */
const iconoAparte = (n: { r: number; fijada?: boolean }): number => ((n.fijada ? n.r + 9.1 : 10.6) + 8.5) / Math.SQRT2
/** El id del degradado del brillo de un color (16/12). */
const brilloDe = (color: string): string => `brillo-${color.replace(/[^a-z0-9]/gi, '')}`

/** Lo que tarda cada nodo en entrar en su nexo al absorberlo, y lo que se retrasa uno tras otro (16/12). */
const ABSORBER = 0.75
const ABSORBER_PASO = 0.06
/** Un nexo absorbiendo o soltando sus nodos: de dónde venía su hexágono y, al absorber, sus nodos de camino. */
interface Absorcion {
  t0: number
  dura: number
  plegar: boolean
  desde: Punto
  tam: number
  /** Cuántos guardaba al empezar: al soltarlos, el número baja desde ahí. */
  cuenta: number
  /** `hex`: un nexo que vuela hacia su nexo mayor (19/12); `r`, entonces, su tamaño. */
  fantasmas: Array<{ id: string; x: number; y: number; color: string; r: number; hex?: boolean }>
}
const suave = (p: number): number => 1 - Math.pow(1 - Math.min(1, Math.max(0, p)), 3)

/**
 * Lo que se borra se despide en su sitio, sin moverse (20/12, él): primero pierde sus líneas, una a una, como una
 * luz que parpadea y se va; luego parpadea él, y al final revienta de un petardazo (lo eligió él frente a una
 * desintegración en calma).
 * El borrado de verdad llega al acabar: mientras tanto sigue en la red, girando con ella.
 */
/** Lo que parpadea cada línea antes de apagarse. */
const PARPADEO = 0.55
/** Lo que parpadea el elemento ya sin líneas. */
const TIRITA = 0.45
/** Lo que vuelan los trozos del petardazo. */
const PETARDO = 1.5
/** El nexo que quita la red sola, más despacio que al borrarlo (22/12, él: «pasa demasiado rápido»). */
const LENTO_SOLO = 2.2

/** Una mota o un trozo de lo que se deshace, relativo a su centro. */
interface Mota {
  x0: number
  y0: number
  /** Su velocidad (px/s). */
  vx: number
  vy: number
  r: number
  retraso: number
  fase: number
  color: string
}

interface Despedida {
  id: string
  /** Cuándo empieza a perder sus líneas. */
  t0: number
  x: number
  y: number
  /** El radio de lo que se deshace, ya a la escala de la red. */
  r: number
  color: string
  forma: 'punto' | 'nexo' | 'supernexo' | 'categoria'
  escala: number
  /** Sus líneas, en el orden en que se apagan. */
  lineas: Map<string, number>
  motas: Mota[] | null
  listo: () => void
  hecho: boolean
  /** Sin petardazo (21/12, al ocultar categorías): se desconecta y se apaga, nada más. */
  calma?: boolean
  /** Cuántas veces más despacio que al borrar (22/12, él: el nexo que quita la red «pasa demasiado rápido»). */
  lento: number
}

/** Ruido fijo para el parpadeo: el mismo en cada fotograma para la misma línea y el mismo instante. */
const ruido = (a: number, b: number): number => {
  const x = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453
  return x - Math.floor(x)
}
/** Una luz que falla: encendida, a ratos apagada, cada vez más apagada, hasta irse. */
const parpadeo = (u: number, dura: number, semilla: number): number => {
  if (u < 0) return 1
  if (u >= dura) return 0
  const j = Math.floor(u * 22)
  const umbral = 0.2 + 0.75 * (u / dura)
  return ruido(semilla, j) > umbral ? 0.55 + 0.45 * ruido(semilla + 7.3, j) : 0.04
}
/** Entre línea y línea: más deprisa cuantas más tiene. */
const pasoDe = (d: Despedida): number => Math.min(0.32, Math.max(0.12, 1.6 / Math.max(1, d.lineas.size))) * d.lento
/** Cuándo se queda sin líneas y cuándo empieza a deshacerse. */
const sinLineas = (d: Despedida): number => d.t0 + (d.lineas.size ? (d.lineas.size - 1) * pasoDe(d) + PARPADEO * d.lento : 0)
const seDeshace = (d: Despedida): number => sinLineas(d) + TIRITA * d.lento
/** Cuándo ya no se ve el elemento (se puede borrar de verdad) y cuándo acaba todo. */
const yaNoSeVe = (d: Despedida): number => seDeshace(d) + 0.05
// Al ocultar, lo apagado sigue apagado hasta que su categoría entera se quita (y deja de pintarse).
const acaba = (d: Despedida): number => seDeshace(d) + (d.calma ? 8 : PETARDO)

/**
 * Lo que vuelve al enseñar una categoría oculta (21/12, él: «que vuelvan con la misma animación pero
 * conectándose»): la despedida al revés. Primero parpadea él hasta encenderse; luego sus líneas, una a una.
 */
interface Conexion {
  id: string
  t0: number
  lineas: Map<string, number>
}
/** Una luz que arranca: apagada, a ratos encendida, cada vez más, hasta quedarse. */
const encender = (u: number, dura: number, semilla: number): number => (u <= 0 ? 0 : u >= dura ? 1 : parpadeo(dura - u, dura, semilla))
const pasoCon = (c: Conexion): number => Math.min(0.32, Math.max(0.12, 1.6 / Math.max(1, c.lineas.size)))
const conectada = (c: Conexion): number => c.t0 + TIRITA + c.lineas.size * pasoCon(c) + PARPADEO + 0.1

/** Cuánto se ve el elemento: entero, parpadeando o apagándose. */
function vidaDe(d: Despedida, t: number): number {
  const u = (t - sinLineas(d)) / d.lento
  if (u < 0) return 1
  return u < TIRITA ? Math.max(0.15, parpadeo(u, TIRITA * 1.6, 99)) : 0
}

function motasDe(d: Despedida): Mota[] {
  const r = d.r
  // Petardazo: trozos cuadrados que saltan hacia todos lados, algo hacia arriba, y caen.
  const n = Math.round(Math.min(80, Math.max(28, r * 3)))
  const fuerza = 0.6 + Math.min(0.7, r / 35)
  return Array.from({ length: n }, (_, k) => {
    const a = Math.random() * Math.PI * 2
    const v = (45 + Math.random() * 85) * fuerza
    return {
      x0: (Math.random() - 0.5) * r,
      y0: (Math.random() - 0.5) * r,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v - 60 * fuerza,
      r: 1.3 + Math.random() * 1.3,
      retraso: Math.random() * 0.05,
      fase: 0.75 + Math.random() * 0.35,
      color: k % 5 === 0 ? '#ffffff' : k % 5 === 1 ? '#f0a35e' : d.color
    }
  })
}

/** Dónde está cada cosa que se puede borrar, y cómo se deshace. */
interface SitioDeshacer {
  x: number
  y: number
  r: number
  color: string
  forma: Despedida['forma']
  escala: number
}


const acercarse = (a: number, b: number, k: number): number => a + (b - a) * k
const limitarZoom = (z: number): number => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z))

/**
 * Lo que cambia con el tamaño de la ventana, para que quepa en una zona
 * estrecha. El lienzo de 1280 × 800 encoge entero para caber a lo ancho, así
 * que en una ventana estrecha:
 * - `lupa`: los puntos y los nombres crecen dentro del lienzo, para verse en
 *   pantalla como mucho a lo que se ven a 960 de ancho; con la ventana
 *   normal, 1.
 * - `base`: el zoom de partida. La galaxia mide unos 800 × 600 y le sobra
 *   alto, así que se acerca hasta casi llenar el ancho; con la ventana más
 *   ancha que alta, 1.
 */
function medidas(ancho: number, alto: number): { lupa: number; base: number } {
  // Una ventana de 0 × 0 (minimizada) daba NaN, y la cámara se quedaba en NaN para siempre (18/12).
  if (!(ancho > 0) || !(alto > 0)) return { lupa: 1, base: 1 }
  const s = Math.min(ancho / ANCHO, alto / ALTO)
  const lupa = Math.min(2.2, Math.max(1, 0.75 / s))
  const base = Math.max(1, Math.min(ANCHO / 920, ANCHO / ALTO / (ancho / alto)))
  return { lupa, base }
}

/** Lo que se dice abajo: solo mientras clasifica, si falla o si hay algo que contar. */
/** El color de la red que piensa Claude: las síntesis y las notas elegidas para unir. */
const ORO = '#f0c674'

/** Los nombres de las categorías, con la primera letra en mayúscula y el resto como se escribieron. */
function enFrase(nombre: string): string {
  // Con sus mayúsculas tal como se escribieron (16/12: «respeta las mayúsculas de los nombres»): solo la primera, en mayúscula.
  const t = nombre
  return t.charAt(0).toLocaleUpperCase('es-ES') + t.slice(1)
}
/** Lo hecho de un desarrollo, de 0 a 1, según sus hitos (17/12). Sin hitos, 0. */
const avanceDe = (s: Sintesis): number => {
  const { hechos, total } = avanceDelOrden(s.texto, s.proyecto?.hitos)
  return total > 0 ? hechos / total : 0
}
const HEXAGONO = [0, 60, 120, 180, 240, 300].map((g) => `${(9 * Math.sin((g * Math.PI) / 180)).toFixed(2)},${(-9 * Math.cos((g * Math.PI) / 180)).toFixed(2)}`).join(' ')

/** «1/3» cuando hay varios avisos en la tanda (20/12): los ya vistos más los que quedan. */
function cuentaAvisos(clas: EstadoClasificar, vistos: number): string | undefined {
  if (clas.fase !== 'quieto' || !clas.aviso) return undefined
  const total = vistos + clas.aviso.split('\n').length
  return total > 1 ? `${vistos + 1}/${total}` : undefined
}

function textoEstado(clas: EstadoClasificar): string {
  if (clas.fase === 'clasificando') return clas.que ?? t('Clasificando')
  if (clas.fase === 'error') return clas.mensaje
  return clas.aviso ?? ''
}

/** Lo que se busca: las ideas cuyo texto, tema o subtema lo contiene. */
function coincidencias(g: Galaxia, consulta: string): Set<string> | null {
  const q = normalizar(consulta.trim())
  if (!q) return null
  const temas = new Map(g.temas.map((t) => [t.id, t]))
  return new Set(
    g.ideas
      .filter((i) => {
        if (normalizar(i.texto).includes(q)) return true
        return i.temas.some((id) => {
          const t = temas.get(id)
          if (!t) return false
          const sub = t.subtemas.find((s) => s.id === i.subtemas[id])
          return normalizar(t.nombre).includes(q) || (!!sub && normalizar(sub.nombre).includes(q))
        })
      })
      .map((i) => i.id)
  )
}

/** El tema por el que se pasa de una idea a otra: el elegido si es suyo; si no, el primero. */
function temaDeNavegacion(idea: Idea, foco: string | null): string | null {
  if (idea.temas.length === 0) return null
  return foco && idea.temas.includes(foco) ? foco : idea.temas[0]
}

/** Dentro de una categoría: la rama o el hexágono en el que se ha entrado (el hexágono, con su encuadre). */
/** En un hexágono, `sigue`: la categoría (o subcategoría) elegida en su menú, a la que la cámara acompaña
 * mientras la red gira, a la distancia `dx`, `dy` de su ancla (16/12). */
type Subfoco = { tipo: 'rama'; id: string } | { tipo: 'hex'; id: string; ancla: Punto; notas: string[]; sigue?: { tema: string; rama?: string; dx: number; dy: number } } | null

/**
 * Al borrar una rama con sus nodos o una categoría (19/12, «Chincheta que protege»): cuántos van a la
 * papelera, cuántos se quedan en otra categoría y cuántos se salvan por estar bloqueados.
 */
function cuentaAlBorrar(suyas: Idea[]): { solo: number; compartidas: number; bloqueadas: number } {
  const libres = suyas.filter((i) => !i.bloqueada)
  const solo = libres.filter((i) => i.temas.length === 1).length
  return { solo, compartidas: libres.length - solo, bloqueadas: suyas.length - libres.length }
}

/** La pregunta del botón de borrar, con lo que va a la papelera. */
function seguroAPapelera(n: number): string {
  return n === 0 ? t('¿Seguro? Ningún nodo va a la papelera') : tn(n, '¿Seguro? {n} nodo va a la papelera', '¿Seguro? {n} nodos van a la papelera')
}

/** Lo que se dice de los que se salvan por bloqueados: `rama`, al borrar una subcategoría; si no, una categoría. */
function seSalvan(n: number, tema: string, rama: boolean): string {
  return rama
    ? tn(n, 'Se salva {n} nodo bloqueado: se quedan en {tema}, sin subcategoría.', 'Se salvan {n} nodos bloqueados: se quedan en {tema}, sin subcategoría.', { tema })
    : tn(n, 'Se salva {n} nodo bloqueado: {tema} sigue solo con él.', 'Se salvan {n} nodos bloqueados: {tema} sigue solo con ellos.', { tema })
}

export function App(): React.JSX.Element {
  const [galaxia, setGalaxia] = useState<Galaxia>({ ideas: [], temas: [] })
  const [clas, setClas] = useState<EstadoClasificar>({ fase: 'quieto' })
  /** Con Claude (clasifica, junta temas, resume la voz) o sin él (nada sale del equipo). */
  const [usarClaude, setUsarClaude] = useState(true)
  /** El desarrollo que Claude repasa ahora, al arrancar (19/12, él: «creía que el programa no estaba haciendo nada»). */
  const [repaso, setRepaso] = useState<string | null>(null)
  /** Con el ratón encima, el aviso no se va (20/12): cuenta de nuevo al quitarlo. */
  const [avisoQuieto, setAvisoQuieto] = useState(false)
  /** Los avisos ya enseñados de la tanda que se está enseñando, para el «1/3». */
  const avisosVistos = useRef(0)
  /** Si está Claude Code y con sesión; y la bienvenida con su tutorial, abierta. */
  const [claude, setClaude] = useState<EstadoClaude | null>(null)
  const [bienvenida, setBienvenida] = useState(false)
  const [inicioTutorial, setInicioTutorial] = useState<PasoTutorial>('claude')
  const [ajustes, setAjustes] = useState(false)
  /** La galaxia o la lista de todas las notas por fecha. */
  const [modo, setModo] = useState<'galaxia' | 'lista'>('galaxia')
  /** Las hechas, fuera de la galaxia. La galaxia tal cual llega se guarda para volver a enseñarlas. */
  const [ocultarHechas, setOcultarHechas] = useState(false)
  const ocultar = useRef(false)
  const cruda = useRef<Galaxia | null>(null)
  /** Las categorías ocultas (21/12): solo vista; se guardan en los ajustes. */
  const [categoriasOcultas, setCategoriasOcultas] = useState<string[]>([])
  const ocultasCat = useRef<Set<string>>(new Set())
  /** Nodos recién clasificados en una categoría oculta: su aviso espera a que acabe de clasificar. */
  const avisosOcultas = useRef<string[]>([])
  /** Con «Ocultar los hechos»: las hechas que se están apagando y cuándo empezaron (performance.now()). */
  const apagando = useRef(new Map<string, number>())
  /** El nodo que se lee en la tarjeta: hecho, no se oculta hasta cerrarla (19/12). */
  const vistaId = useRef<string | null>(null)
  const pintarRef = useRef<() => void>(() => undefined)
  const enfocarRef = useRef<(id: string | null) => void>(() => undefined)
  const despedirRef = useRef<(ids: string[], escalon?: number, calma?: boolean, retraso?: number, lento?: number) => Promise<void>>(() => Promise.resolve())
  /** La última vez que se cambiaron las ocultas: lo que se despide de antes no pisa a lo nuevo. */
  const vezOcultas = useRef(0)
  /** Los nexos que la red ha quitado sola (22/12): siguen a la vista hasta que revientan. */
  const seVanSolos = useRef(new Map<string, NexoQueSeVa & { casa?: string }>())
  /** Y, ya reventados, su sitio vacío (22/12): lo de alrededor no se mueve hasta que nace otro nexo. */
  const huecosVacios = useRef(new Map<string, Sintesis>())
  /** Y el de los nodos borrados (22/12): lo de su categoría, también el nexo que se queda sin ellos, no se mueve. */
  const nodosVacios = useRef(new Map<string, NodoQueSeFue>())
  /** Y las piezas que se le han ido a cada supernexo (23/12): sin contarlas, saltaría a otra categoría. */
  const piezasIdas = useRef(new Map<string, PiezasIdas>())
  /**
   * Y lo recién absorbido (22/12, él: que al absorber nada pierda su sitio, como al borrar): sus nodos se
   * colocan donde estaban, sin pintarse, y cada supernexo con sus piezas de antes, hasta que nace otro nexo.
   */
  const absorbidasFuera = useRef(new Map<string, boolean>())
  const mayoresFuera = useRef(new Map<string, Sintesis>())
  const conVacios = useRef(new WeakMap<Galaxia, Galaxia>())
  /** La red para colocarla: con los huecos vacíos de los nexos y nodos que se han ido, y lo absorbido en su sitio. */
  const disp = (g: Galaxia): Galaxia => {
    if (huecosVacios.current.size === 0 && nodosVacios.current.size === 0 && piezasIdas.current.size === 0 && absorbidasFuera.current.size === 0) return g
    let h = conVacios.current.get(g)
    if (!h) conVacios.current.set(g, (h = conAbsorbidosEnSuSitio(conHuecosVacios(g, huecosVacios.current, nodosVacios.current, piezasIdas.current), absorbidasFuera.current, mayoresFuera.current)))
    return h
  }
  /**
   * La escena sin los nodos que solo guardan su sitio: ni ellos, ni sus rectas, ni una rama que solo tenga de esos.
   * Los absorbidos que aún guardan el suyo van con su nexo, como los plegados: no se pintan y sus hilos salen de él.
   */
  const sinVacios = (e: Escena, g: Galaxia): Escena => {
    const v = nodosVacios.current
    const fuera = absorbidasFuera.current
    if (v.size === 0 && fuera.size === 0) return e
    const suNexo = new Map(fuera.size ? nexosPlegados(g).flatMap((n) => n.notas.filter((id) => fuera.has(id)).map((id): [string, string] => [id, n.id])) : [])
    const guarda = (id: string): boolean => !v.has(id) && !suNexo.has(id)
    return {
      ...e,
      ideas: e.ideas.filter((n) => !v.has(n.id)).map((n) => (suNexo.has(n.id) ? { ...n, nexo: suNexo.get(n.id) } : n)),
      lineas: e.lineas.filter((l) => !l.idea || guarda(l.idea)),
      ramas: e.ramas.filter((r) => r.notas.some(guarda))
    }
  }
  /** Lo que se ha despedido a mano antes de borrarlo, y cuándo (performance.now()): eso no se despide dos veces. */
  const despedidosAMano = useRef(new Map<string, number>())
  /** La subcategoría en la que se está, para seguirla si cambia de id. */
  const ramaVista = useRef<{ id: string; sub: string | null; notas: string[] } | null>(null)
  const cerrarAjustes = useCallback(() => setAjustes(false), [])
  const [papelera, setPapelera] = useState(false)
  /** El manual ilustrado, bajo su botón de arriba (17/12). */
  const [manual, setManual] = useState(false)
  const cerrarManual = useCallback(() => setManual(false), [])
  const cerrarPapelera = useCallback(() => setPapelera(false), [])
  // El historial (17/12): oculto hasta que se abre con su botón; abierto, se puede seguir navegando.
  const [verHistorial, setHistorial] = useState(false)
  // La tanda del historial que brilla en el lienzo: su fecha y sus nodos.
  const [tandaVista, setTandaVista] = useState<{ fecha: string; ids: Set<string> } | null>(null)
  const cerrarHistorial = useCallback(() => {
    setHistorial(false)
    setTandaVista(null)
  }, [])
  /** El menú del clic derecho en una categoría: dónde sale y si ya se pulsó «Borrar» una vez. */
  /** El menú de una categoría o, con `rama`, el de una de sus ramas. */
  /** El menú del clic derecho: de una categoría, de una rama o (con `cosa`) de un nodo o un hexágono (15/12, él: «acercar y borrar como lo demás»). */
  const [menuTema, setMenuTema] = useState<{ id: string; x: number; y: number; confirmar: boolean; rama?: string; cosa?: { tipo: 'nodo' | 'hex'; abrir: () => void } } | null>(null)
  const [errorMenu, setErrorMenu] = useState<string | null>(null)
  const menu = useRef<HTMLDivElement>(null)
  const [sel, setSel] = useState<string | null>(null)
  /** El nodo que se lee en la tarjeta de una categoría, sin elegir ninguno (18/12). */
  const [leyendoCat, setLeyendoCat] = useState<string | null>(null)
  /**
   * Expandir a mano una nota: mientras Claude piensa, y lo ya propuesto (para
   * que «Nuevas» no repita). Lo propuesto se guarda en la nota y llega con
   * la galaxia: brota de ella y se acepta o se descarta en la tarjeta.
   */
  const [ramas, setRamas] = useState<{ origen: string; cargando: boolean; error: string | null; vistas: string[] } | null>(null)
  /** Eligiendo notas para unirlas: al pulsar una nota, entra o sale. */
  /** La síntesis abierta en su panel. */
  const [abierta, setAbierta] = useState<string | null>(null)
  // El botón del enlace oculta las líneas entre nexos y las discontinuas: hilos y nodo → nexo (16/12, él); se recuerda.
  const [entreNexos, setEntreNexos] = useState(() => localStorage.getItem('red:entreNexos') !== '0')
  const cambiarEntreNexos = (): void =>
    setEntreNexos((v) => {
      localStorage.setItem('red:entreNexos', v ? '0' : '1')
      return !v
    })
  /** La nota de «Unida a» o «Sale de» con el ratón encima: su nodo brilla más (14/12). */
  const [encendida, setEncendida] = useState<string | null>(null)
  // Antes que los efectos de los paneles (19/12): el del carrusel del nexo enciende su nodo al abrirse y esto lo apagaba.
  useLayoutEffect(() => setEncendida(null), [sel, abierta])
  // El de «Unido a» con el ratón encima, aparte (18/12, él): así el nodo que se lee no pierde su brillo.
  const [hiloEncendido, setHiloEncendido] = useState<string | null>(null)
  useEffect(() => setHiloEncendido(null), [sel, abierta])
  /**
   * La categoría o subcategoría que enseña un chip (el de la tarjeta o el de sitios del nexo): su puntito
   * brilla en el lienzo; sus nodos no, que ya brillan cuando toca (16/12). Lo apaga quien lo enciende.
   */
  const [sitioEncendido, setSitioEncendido] = useState<string | null>(null)
  const [foco, setFoco] = useState<string | null>(null)
  /** Dentro de la categoría elegida, la subcategoría (rama) o el hexágono en el que se ha entrado. */
  const [subfoco, setSubfoco] = useState<Subfoco>(null)

  // Sonidos (18/12, la paleta «Niebla»): entrar y salir con el zoom, abrir y cerrar el panel de un nexo, un nodo nuevo
  // y el clic de los botones principales (18/12, él: no al abrir una foto ni al botón de actualizar). Lo que
  // pasa a la vez suena una sola vez: lo más importante (sonido.ts).
  const nivel = useRef<{ hondo: number; donde: string } | null>(null)
  useEffect(() => {
    const ahora = { hondo: (foco ? 1 : 0) + (subfoco ? 1 : 0), donde: `${foco}|${subfoco?.id ?? ''}` }
    const antes = nivel.current
    nivel.current = ahora
    if (!antes || antes.donde === ahora.donde) return
    sonar(ahora.hondo < antes.hondo ? 'salir' : 'entrar')
  }, [foco, subfoco])
  // Solo el panel de un nexo: Ajustes, Papelera y Manual abren y cierran callados (20/12, él).
  const nexoAntes = useRef<string | null | undefined>(undefined)
  useEffect(() => {
    const antes = nexoAntes.current
    nexoAntes.current = abierta
    if (antes === undefined || antes === abierta) return
    sonar(abierta === null ? 'cerrar' : 'abrir')
  }, [abierta])
  const conocidas = useRef<Set<string> | null>(null)
  useEffect(() => {
    const ids = new Set(galaxia.ideas.map((i) => i.id))
    const antes = conocidas.current
    conocidas.current = ids
    if (!antes || antes.size === 0) return
    // Uno apuntado aquí, ahora (no los que llegan de Telegram ni las ideas de Claude).
    if (galaxia.ideas.some((i) => !antes.has(i.id) && !i.origen && Date.now() - Date.parse(i.fecha) < 15000)) sonar('nueva')
  }, [galaxia])
  useEffect(() => {
    const clic = (e: MouseEvent): void => {
      if ((e.target as Element | null)?.closest?.('button.principal, button.boton-desarrollar, button.empezar')) sonar('clic')
    }
    document.addEventListener('click', clic)
    return () => document.removeEventListener('click', clic)
  }, [])
  const [consulta, setConsulta] = useState('')
  const [arrastrando, setArrastrando] = useState(false)
  const [, setTic] = useState(0)
  const repintar = useCallback(() => setTic((n) => n + 1), [])

  const quieto = useRef(window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const reloj = useRef<Reloj>({ ...RELOJ_CERO, fases: {}, abiertos: {} })
  /** Adónde va la cámara: el zoom y lo que se ha movido respecto a su ancla (el tema elegido o el centro). */
  const vista = useRef({ z: 1, ox: 0, oy: 0 })
  /** Dónde se estaba al entrar en un hexágono: al salir se vuelve justo ahí (15/12, él). */
  const antesDelHex = useRef<{ foco: string | null; subfoco: Subfoco; vista: { z: number; ox: number; oy: number }; ze: number } | null>(null)
  /** El tamaño de la ventana manda en la lupa y en el zoom de partida (`vista.z` va respecto a este). */
  const [{ lupa, base }, setMedidas] = useState(() => medidas(window.innerWidth, window.innerHeight))
  /** Lo más que se puede acercar la red entera sin que un rótulo se salga por los lados (en ventanas estrechas). */
  const [tope, setTope] = useState(Infinity)
  /** La nota o el hexágono que tiene el ratón encima, y lo sujeto (quieto o volviendo). */
  const bajoRaton = useRef<string | null>(null)
  /** La categoría elegida en el menú de un nexo: quieta en el lienzo mientras se lee (16/12). */
  const temaQuieto = useRef<string | null>(null)
  /** Un clic en un hueco despeja la tarjeta de la categoría (16/12); vuelve al cambiar de sitio o elegir un nodo. */
  const [despejada, setDespejada] = useState(false)
  /** El nodo por el que empieza el carrusel del nexo al abrirlo desde el buscador (16/12). */
  const [empezarEn, setEmpezarEn] = useState<string | null>(null)
  const sujetas = useRef(new Map<string, Sujeta>())
  /** Qué nexo mayor plegado tiene dentro a cada nexo (lo último pintado), para los efectos. */
  const absorbidosRef = useRef(new Map<string, string>())
  /** Dónde se pintó cada nota y cada hexágono en el último fotograma, para sujetarlo justo ahí. */
  const sitiosNodos = useRef(new Map<string, Punto>())
  const zoomBase = useRef(base)
  zoomBase.current = Math.max(0.6, Math.min(base, tope))
  /** El zoom al que se entra en el tema elegido (menos que ZOOM_ENTRAR si sus ramas no caben). */
  const zoomEntrada = useRef(ZOOM_ENTRAR)
  /**
   * El zoom con el que se abren las notas: llegar al tema elegido cuenta como
   * ZOOM_ENTRAR aunque se haya entrado con menos, así se abren del todo.
   */
  const zoomDeAire = (): number => {
    const r = camara.current.z / zoomBase.current
    const ze = zoomEntrada.current
    return ze > 1.01 && ze < ZOOM_ENTRAR ? 1 + ((r - 1) * (ZOOM_ENTRAR - 1)) / (ze - 1) : r
  }
  const camara = useRef<Camara>(CAMARA_NORMAL)
  /** Si la cámara va de camino a un tema (o fuera de él): desde dónde y desde cuándo. */
  const viajeCamara = useRef<{ desde: Camara; t0: number } | null>(null)
  const llegadas = useRef<Record<string, Llegada>>({})
  /** Dónde se vio por última vez cada idea sin clasificar: de ahí sale al clasificarse. */
  const enFila = useRef<Record<string, Punto>>({})
  const anterior = useRef<Galaxia | null>(null)
  const ultimaEscena = useRef<Escena | null>(null)
  const puntero = useRef<Punto | null>(null)
  const arrastre = useRef<{ x: number; y: number; ox: number; oy: number; movido: boolean } | null>(null)
  const despedidas = useRef<Despedida[]>([])
  const conexiones = useRef<Conexion[]>([])
  /** Lo que llega es solo otra vista (categorías ocultas o enseñadas): nada viaja ni se recoloca. */
  const soloVista = useRef(false)
  const absorciones = useRef<Record<string, Absorcion>>({})
  /** Dónde y de qué tamaño se pintó cada hexágono en el último fotograma: de ahí sale su animación. */
  const hexPintados = useRef(new Map<string, { x: number; y: number; tam: number; guarda: number }>())
  /** Dónde se puso el nombre de cada hexágono la última vez (19/12): se queda mientras quepa. */
  const rotulosAntes = useRef(new Map<string, number>())
  /** Dónde está cada nexo mayor (19/12): a él vuelan sus nexos al absorberlos. */
  const cumbresSitios = useRef(new Map<string, Punto>())
  const sitiosDeshacer = useRef(new Map<string, SitioDeshacer>())
  /** Lo de la categoría recolocándose tras absorber o soltar: de dónde viene cada cosa (16/12). */
  const transicion = useRef<Transicion | null>(null)
  const lienzo = useRef<SVGSVGElement>(null)
  const buscador = useRef<HTMLInputElement>(null)
  const estado = useRef({ galaxia, foco, subfoco, abierta, modo, sel })
  estado.current = { galaxia, foco, subfoco, abierta, modo, sel }

  const recibir = useCallback((g: Galaxia) => {
    const antes = anterior.current
    const vista = soloVista.current
    soloVista.current = false
    if (antes && !quieto.current && !vista) {
      const pendientesAntes = new Set(antes.ideas.filter((i) => i.temas.length === 0).map((i) => i.id))
      let k = 0
      for (const idea of g.ideas) {
        if (idea.temas.length > 0 && pendientesAntes.has(idea.id)) {
          const desde = enFila.current[idea.id] ?? { x: ANCHO / 2, y: ALTO - 84 }
          llegadas.current[idea.id] = { t0: reloj.current.t + k * 0.18, ...desde }
          k++
        }
      }
      // Las que cambian de tema (reclasificadas, cambiadas a mano o de un tema
      // que se ha juntado con otro) viajan desde donde estaban hasta su sitio nuevo.
      const estaban = new Map((ultimaEscena.current?.ideas ?? []).map((n) => [n.id, n]))
      for (const idea of g.ideas) {
        const vieja = antes.ideas.find((i) => i.id === idea.id)
        const n = estaban.get(idea.id)
        if (!vieja || !n || vieja.temas.length === 0 || idea.temas.length === 0) continue
        if ((vieja.reclasificar && !idea.reclasificar) || vieja.temas.join() !== idea.temas.join()) llegadas.current[idea.id] = { t0: reloj.current.t, x: n.x, y: n.y }
      }
      // Absorber o soltar (16/12: «que plegar y desplegar tenga alguna animación»): al absorber, los
      // nodos vuelan uno tras otro hacia su hexágono, que crece; al soltar, salen de él hacia su sitio.
      const plegadaAntes = new Map((antes.sintesis ?? []).map((s) => [s.id, !!s.plegada]))
      for (const s of g.sintesis ?? []) {
        if (!plegadaAntes.has(s.id) || plegadaAntes.get(s.id) === !!s.plegada) continue
        // Un todo que absorbe sus nexos (19/12): sus hexágonos vuelan uno tras otro hacia él, y
        // detrás los nodos que tenían sueltos (entran enteros). Al soltarlos, salen de él hacia su sitio.
        if (s.uniones) {
          const c = cumbresSitios.current.get(s.id)
          if (!c) continue
          if (s.plegada) {
            const hexes = s.uniones.flatMap((u) => {
              const h = hexPintados.current.get(u)
              return h ? [{ id: u, x: h.x, y: h.y, color: ORO, r: h.tam, hex: true }] : []
            })
            const suyas = new Set(s.uniones.flatMap((u) => g.sintesis?.find((x) => x.id === u)?.de ?? []))
            const nodos = (ultimaEscena.current?.ideas ?? []).filter((n) => suyas.has(n.id) && !n.nexo).map((n) => ({ id: n.id, x: n.x, y: n.y, color: n.color, r: n.r }))
            const fantasmas = [...hexes, ...nodos]
            absorciones.current[s.id] = { t0: reloj.current.t, dura: ABSORBER + ABSORBER_PASO * Math.max(0, fantasmas.length - 1), plegar: true, desde: c, tam: 1, cuenta: 0, fantasmas }
          } else absorciones.current[s.id] = { t0: reloj.current.t, dura: VIAJE, plegar: false, desde: c, tam: 1, cuenta: s.uniones.length, fantasmas: [] }
          if (ultimaEscena.current) transicion.current = { t0: reloj.current.t, dura: VIAJE, desde: ultimaEscena.current.planos }
          continue
        }
        const hex = hexPintados.current.get(s.id)
        if (!hex) continue
        const plegar = !!s.plegada
        const fantasmas = plegar ? (ultimaEscena.current?.ideas ?? []).filter((n) => s.de.includes(n.id) && !n.nexo).map((n) => ({ id: n.id, x: n.x, y: n.y, color: n.color, r: n.r })) : []
        const dura = plegar ? ABSORBER + ABSORBER_PASO * Math.max(0, fantasmas.length - 1) : VIAJE
        absorciones.current[s.id] = { t0: reloj.current.t, dura, plegar, desde: { x: hex.x, y: hex.y }, tam: hex.tam, cuenta: hex.guarda, fantasmas }
        // Lo demás de su categoría se recoloca sin saltos: al soltar, sus nodos salen del hexágono.
        if (ultimaEscena.current) transicion.current = { t0: reloj.current.t, dura: VIAJE, desde: ultimaEscena.current.planos }
      }
    }
    anterior.current = g
    setGalaxia(g)
    setSel((s) => (s && g.ideas.some((i) => i.id === s) ? s : null))
    // La categoría en la que se estaba ya no existe (su último nodo borrado, movido u oculto): a toda la red, con
    // su cámara (19/12: solo se quitaba el foco y la cámara se quedaba pegada a la calavera). Dentro de un nexo,
    // la cámara sigue en él.
    const f = estado.current.foco
    if (f && !g.temas.some((x) => x.id === f)) {
      if (estado.current.subfoco?.tipo === 'hex') setFoco(null)
      else enfocarRef.current(null)
    }
  }, [])

  useEffect(() => {
    const pintar = (): void => {
      const real = cruda.current
      if (!real) return
      const g = conLosQueSeVan(real, seVanSolos.current)
      // Las categorías ocultas, lo último: lo que queda se coloca como en la red de antes de ocultarlas.
      if (!ocultar.current) {
        apagando.current.clear()
        return recibir(sinCategorias(g, ocultasCat.current))
      }
      const ahora = performance.now()
      for (const [id, t0] of apagando.current) if (ahora - t0 >= APAGAR_HECHA_MS) apagando.current.delete(id)
      const quedan = new Set(apagando.current.keys())
      if (vistaId.current) quedan.add(vistaId.current)
      recibir(sinCategorias(sinHechas(g, quedan), ocultasCat.current))
    }
    pintarRef.current = pintar
    const traer = (): void => {
      window.brain.galaxia.obtener().then((g) => {
        // Un nodo que acaba de caer en una categoría oculta (21/12): se avisa abajo, en vez de enseñarla.
        const antes = cruda.current
        if (antes && ocultasCat.current.size > 0) {
          const temasAntes = new Map(antes.ideas.map((i) => [i.id, i.temas]))
          for (const i of g.ideas) {
            const viejos = temasAntes.get(i.id) ?? []
            if (i.temas.length === 0 || i.temas.some((t) => !ocultasCat.current.has(t))) continue
            if (viejos.length > 0 && viejos.every((t) => i.temas.includes(t))) continue
            const tema = g.temas.find((x) => x.id === i.temas[0])?.nombre ?? ''
            avisosOcultas.current.push(t('Guardado en {tema}, que tienes oculta', { tema }))
          }
          if (avisosOcultas.current.length > 0) setClas((c) => ({ ...c }))
        }
        // Los nexos que se ha quedado sin nodos la red (22/12, él): se desconectan y revientan como al borrarlos.
        const ahora = performance.now()
        for (const [id, t0] of despedidosAMano.current) if (ahora - t0 > 60000) despedidosAMano.current.delete(id)
        const idos = antes ? nexosQueSeFueron(antes, g, new Set(despedidosAMano.current.keys())) : []
        const borrados = antes ? huecosDeBorrados(disp(antes), g, new Set(despedidosAMano.current.keys())) : new Map<string, Sintesis>()
        for (const id of despedidosAMano.current.keys()) if (!(g.sintesis ?? []).some((s) => s.id === id)) despedidosAMano.current.delete(id)
        for (const x of idos) seVanSolos.current.set(x.s.id, { ...x, casa: casaDeNexo(antes!, x.s.id) })
        // Nace un nexo (o vuelve uno) o llega un nodo a una categoría: la red se recoloca entera, y los sitios
        // vacíos se olvidan. Si no, lo borrado deja el suyo.
        const habia = new Set((antes?.sintesis ?? []).map((s) => s.id))
        const yaEstaban = new Set((antes?.ideas ?? []).filter((i) => i.temas.length > 0).map((i) => i.id))
        const recoloca = (g.sintesis ?? []).some((s) => !habia.has(s.id)) || g.ideas.some((i) => i.temas.length > 0 && !yaEstaban.has(i.id))
        if (recoloca && huecosVacios.current.size + nodosVacios.current.size + piezasIdas.current.size + absorbidasFuera.current.size > 0) {
          huecosVacios.current.clear()
          nodosVacios.current.clear()
          piezasIdas.current.clear()
          absorbidasFuera.current.clear()
          mayoresFuera.current.clear()
          conVacios.current = new WeakMap()
        }
        if (antes && !recoloca) {
          const idas = nodosQueSeFueron(antes, g)
          for (const x of idas) nodosVacios.current.set(x.idea.id, x)
          if (idas.length > 0) conVacios.current = new WeakMap()
          // Los nexos borrados a mano dejan su hueco, y su supernexo sigue contándolos (23/12).
          for (const [id, s] of borrados) huecosVacios.current.set(id, s)
          const piezas = piezasQueSeFueron(antes, g)
          for (const [id, p] of piezas) {
            const ya = piezasIdas.current.get(id)
            piezasIdas.current.set(id, ya ? { uniones: [...ya.uniones, ...p.uniones], espera: [...ya.espera, ...p.espera], plegada: ya.plegada || p.plegada } : p)
          }
          if (borrados.size + piezas.size > 0) conVacios.current = new WeakMap()
          // Lo que acaba de absorber un nexo o un supernexo: guarda su sitio, como lo borrado (lo primero que se vio).
          const abs = recienAbsorbidos(antes, g)
          for (const [id, hecha] of abs.ideas) if (!absorbidasFuera.current.has(id)) absorbidasFuera.current.set(id, hecha)
          for (const m of abs.mayores) if (!mayoresFuera.current.has(m.id)) mayoresFuera.current.set(m.id, m)
          if (abs.ideas.size > 0) conVacios.current = new WeakMap()
        }
        cruda.current = g
        pintar()
        if (idos.length > 0) {
          const ids = idos.map((x) => x.s.id)
          void despedirRef.current(ids, 0.14, false, 0, LENTO_SOLO).then(() => {
            for (const id of ids) {
              const x = seVanSolos.current.get(id)
              if (x?.casa && !(cruda.current?.sintesis ?? []).some((s) => s.id === id)) huecosVacios.current.set(id, { ...x.s, vacio: x.casa })
              seVanSolos.current.delete(id)
            }
            conVacios.current = new WeakMap()
            pintar()
          })
        }
      }, (e) => console.error(e))
    }
    const alOcultar = (si: boolean): void => {
      ocultar.current = si
      setOcultarHechas(si)
      pintar()
    }
    // Al ocultar (21/12, él): lo que se va se desconecta en su sitio, como al borrar pero sin petardazo, y lo
    // que queda no se mueve. Al volver a enseñarlas, aparecen sin más.
    // De una en una y a ritmo irregular (21/12, él: «que lo hagan de una en una… que sea algo irregular»): cada
    // categoría empieza un poco después que la anterior, sin compás fijo, y se quita en cuanto acaba la suya.
    const visibles = (g: Galaxia): Set<string> => new Set([...g.temas.map((x) => x.id), ...g.ideas.map((i) => i.id), ...(g.sintesis ?? []).map((x) => x.id)])
    const barajar = <T,>(xs: T[]): T[] => {
      const a = [...xs]
      for (let k = a.length - 1; k > 0; k--) {
        const j = Math.floor(Math.random() * (k + 1))
        ;[a[k], a[j]] = [a[j], a[k]]
      }
      return a
    }
    /** Lo que tarda en arrancar la siguiente categoría: entre 0,35 y 1 s. */
    const hueco = (): number => 0.35 + Math.random() * 0.65
    const alOcultarCategorias = (ids: string[]): void => {
      setCategoriasOcultas(ids)
      const vez = ++vezOcultas.current
      // Lo que se estaba ocultando de antes se olvida: lo que siga yéndose empieza de nuevo, lo que vuelve se ve.
      despedidas.current = despedidas.current.filter((d) => !d.calma)
      const final = new Set(ids)
      const nuevas = barajar(ids.filter((id) => !ocultasCat.current.has(id)))
      const vuelven = barajar([...ocultasCat.current].filter((id) => !final.has(id)))
      const animar = !quieto.current && estado.current.modo !== 'lista'
      // Las que vuelven: fuera del filtro todas a la vez, pero cada una se enciende en su turno (hasta entonces, apagada).
      if (vuelven.length > 0) {
        const base = anterior.current ? (anterior.current.molde ?? anterior.current) : null
        const acum = new Set(ocultasCat.current)
        for (const id of vuelven) ocultasCat.current.delete(id)
        soloVista.current = true
        pintar()
        if (base && animar) {
          let t = reloj.current.t
          const llegan: Conexion[] = []
          for (const c of vuelven) {
            const antes = visibles(sinCategorias(base, acum))
            acum.delete(c)
            const suyas = [...visibles(sinCategorias(base, acum))].filter((id) => !antes.has(id))
            // Primero la categoría, luego lo suyo, sin compás fijo.
            const orden = [c, ...barajar(suyas.filter((id) => id !== c))]
            let at = t
            for (const id of orden) {
              llegan.push({ id, t0: at, lineas: new Map() })
              at += Math.min(0.12, 0.8 / orden.length) * (0.4 + Math.random() * 1.2)
            }
            t += hueco()
          }
          const ya = new Set(llegan.map((c) => c.id))
          conexiones.current = [...conexiones.current.filter((c) => !ya.has(c.id)), ...llegan]
        }
      }
      // Las que se van: cada una se desconecta en su turno y se quita al acabar la suya.
      if (nuevas.length === 0) return
      const vis = estado.current.galaxia
      const acum = new Set<string>()
      let retraso = 0
      for (const c of nuevas) {
        const antes = visibles(sinCategorias(vis, acum))
        acum.add(c)
        const despues = visibles(sinCategorias(vis, acum))
        const seVan = [
          ...barajar([...antes].filter((id) => !despues.has(id) && id !== c)),
          ...(ultimaEscena.current?.ramas ?? []).filter((r) => r.tema === c).map((r) => r.id),
          c
        ]
        const quitar = (): void => {
          if (vez !== vezOcultas.current) return
          ocultasCat.current.add(c)
          soloVista.current = true
          pintar()
        }
        despedirRef.current(seVan, Math.min(0.12, 0.8 / Math.max(1, seVan.length)), true, retraso).then(quitar, quitar)
        retraso += hueco()
      }
    }
    Promise.all([window.brain.ajustes.ocultarHechas(), window.brain.ajustes.categoriasOcultas().catch(() => [] as string[])]).then(([si, ids]) => {
      ocultar.current = si
      setOcultarHechas(si)
      ocultasCat.current = new Set(ids)
      setCategoriasOcultas(ids)
      traer()
    }, traer)
    window.brain.clasificar.estado().then(setClas, () => undefined)
    window.brain.repaso.estado().then(setRepaso, () => undefined)
    const dejar6 = window.brain.repaso.alCambiar(setRepaso)
    window.brain.ajustes.usarClaude().then(setUsarClaude, () => undefined)
    window.brain.ajustes.sonido().then(activarSonido, () => undefined)
    // La primera vez, si falta Claude Code (o su sesión): la bienvenida con el tutorial.
    Promise.all([window.brain.claude.estado(), window.brain.ajustes.bienvenidaVista(), window.brain.ajustes.usarClaude()]).then(
      ([e, vista, usar]) => {
        setClaude(e)
        // La primera vez, el tutorial entero (16/12: Claude, Google Calendar y Telegram, todo saltable);
        // con Claude apagado, empieza por Google Calendar.
        if (!vista) {
          setInicioTutorial(usar ? 'claude' : 'calendario')
          setBienvenida(true)
        }
      },
      () => undefined
    )
    const dejar1 = window.brain.galaxia.alCambiar(traer)
    const dejar2 = window.brain.clasificar.alCambiar(setClas)
    const dejar3 = window.brain.ajustes.alCambiarUsarClaude(setUsarClaude)
    const dejar4 = window.brain.ajustes.alCambiarOcultarHechas(alOcultar)
    const dejar7 = window.brain.ajustes.alCambiarCategoriasOcultas(alOcultarCategorias)
    // Al pulsar el aviso de una nota: se abre en la tarjeta.
    // De un aviso: una nota, o una unión (`union:<id>`).
    const abrirAviso = (id: string): void => {
      if (id.startsWith('union:')) {
        setSel(null)
        setAbierta(id.slice(6))
      } else {
        // Con el panel de un nexo abierto la tarjeta no se ve: se cierra (19/12).
        setAbierta(null)
        setSel(id)
      }
    }
    const dejar5 = window.brain.ideas.alAbrir(abrirAviso)
    window.brain.ideas.porAbrir().then((id) => id && abrirAviso(id), () => undefined)
    return () => {
      dejar1()
      dejar2()
      dejar3()
      dejar4()
      dejar5()
      dejar6()
      dejar7()
    }
  }, [recibir])

  // Despejada con un clic en un hueco: su tarjeta vuelve al elegir un nodo, al pulsar una categoría o
  // subcategoría, o al llegar a la red entera.
  useEffect(() => {
    if (sel || !foco) setDespejada(false)
  }, [sel, foco])

  // Otro nexo o ninguno: la categoría que estuviera elegida en su menú vuelve a moverse.
  useEffect(() => {
    temaQuieto.current = null
    // El nodo buscado ya lo ha tomado su carrusel: la próxima vez que se abra, empieza por el principio.
    setEmpezarEn(null)
  }, [abierta])

  // Al abrir un nexo, su hexágono se clava donde está (16/12: «si entro en un nexo, páralo; no quiero
  // perderlo de vista mientras leo su menú» y «para al nodo dentro de la rotación del lienzo»): la red sigue
  // girando y él no se mueve de la pantalla. Al cerrarlo, vuelve a su órbita poco a poco (SOLTAR_DURA).
  useEffect(() => {
    // Sin animaciones la red no gira: no hace falta clavarlo, y sin el reloj nunca se soltaba (19/12).
    if (!abierta || quieto.current) return
    const p = sitiosNodos.current.get(abierta)
    if (p) sujetas.current.set(abierta, { p: sinCamara(p, camara.current), peso: 1 })
  }, [abierta])

  // Expandir a mano es cosa de una nota: al abrir otra, se olvida (lo propuesto queda guardado en ella).
  useEffect(() => {
    setRamas((r) => (r && r.origen !== sel ? null : r))
  }, [sel])
  // Aceptadas todas, la tarjeta de las propuestas se cierra (23/12, él: se quedaba vacía). Solo al pasar de
  // haber a no haber: recién pensadas, aún no han llegado con la red y no hay que cerrarla.
  const quedanPropuestas = ramas ? (galaxia.propuestas?.[ramas.origen]?.length ?? 0) : 0
  const [habiaPropuestas, setHabiaPropuestas] = useState(0)
  if (quedanPropuestas !== habiaPropuestas) {
    setHabiaPropuestas(quedanPropuestas)
    if (quedanPropuestas === 0 && ramas && !ramas.cargando) setRamas(null)
  }
  // Una síntesis borrada (o una nota que ya no está en la unión) no se queda colgando.
  // También al abrir uno que ya no está, desde un aviso o el historial (19/12).
  useEffect(() => {
    // Antes de que llegue la red no se sabe qué hay: el aviso pulsado con la app en la bandeja no se pierde.
    if (!cruda.current) return
    setAbierta((a) => (a && !galaxia.sintesis?.some((s) => s.id === a) ? null : a))
    setSel((x) => (x && !galaxia.ideas.some((i) => i.id === x) ? null : x))
  }, [galaxia, abierta, sel])

  /** Pide a Claude ideas que salgan de una nota; `vistas`, lo ya propuesto (para no repetir). */
  const expandir = useCallback(async (origen: string, vistas: string[]) => {
    setRamas({ origen, cargando: true, error: null, vistas })
    try {
      const propuestas = await window.brain.red.expandir(origen, vistas)
      setRamas((r) => (r && r.origen === origen ? { ...r, cargando: false, vistas: [...vistas, ...propuestas.map((p) => p.texto)] } : r))
    } catch (e) {
      setRamas((r) => (r && r.origen === origen ? { ...r, cargando: false, error: e instanceof Error ? e.message : String(e) } : r))
    }
  }, [])

  /** Una propuesta pasa a ser nota (unida a la suya) y sale de la lista. */
  const aceptar = useCallback(async (origen: string, p: Propuesta) => {
    try {
      await window.brain.red.aceptar(origen, p.texto, p.motivo)
    } catch (e) {
      setRamas({ origen, cargando: false, error: e instanceof Error ? e.message : String(e), vistas: [] })
    }
  }, [])

  /** Al pulsar una nota: se abre (y se cierra la síntesis que hubiera). */
  const pulsarNota = (id: string): void => {
    setAbierta(null)
    setSel(id)
  }

  // Los avisos de lo que ha pasado salen de uno en uno (17/12, él: «avisos individuales»): cada uno un
  // rato y luego el siguiente; el último se va solo al rato.
  // Desde el 20/12, 4 s cada uno, y quietos con el ratón encima.
  useEffect(() => {
    // Los de nodos guardados en una categoría oculta, a la cola, cuando ya no clasifica.
    if (clas.fase === 'quieto' && avisosOcultas.current.length > 0) {
      const nuevos = avisosOcultas.current.splice(0)
      setClas({ fase: 'quieto', aviso: [...(clas.aviso ? [clas.aviso] : []), ...nuevos].join('\n') })
      return
    }
    if (avisoQuieto) return
    if (clas.fase === 'error') {
      const reloj = setTimeout(() => setClas((c) => (c === clas ? { fase: 'quieto' } : c)), ERROR_DURA)
      return () => clearTimeout(reloj)
    }
    if (clas.fase !== 'quieto' || !clas.aviso) {
      avisosVistos.current = 0
      return
    }
    const [, ...resto] = clas.aviso.split('\n')
    const reloj = setTimeout(() => {
      avisosVistos.current = resto.length > 0 ? avisosVistos.current + 1 : 0
      setClas(resto.length > 0 ? { fase: 'quieto', aviso: resto.join('\n') } : { fase: 'quieto' })
    }, AVISO_DURA)
    return () => clearTimeout(reloj)
  }, [clas, avisoQuieto])

  /** El sitio exacto al que apunta la cámara ahora mismo. */
  const objetivo = useCallback((): Camara => {
    const { galaxia: g, foco: f } = estado.current
    const s = estado.current.subfoco
    // Siguiendo una categoría desde el menú de un nexo: la cámara va con ella, como al entrar en ella.
    const sigue = s?.tipo === 'hex' && s.sigue ? (s.sigue.rama ? anclaRama(g, s.sigue.tema, s.sigue.rama, reloj.current, zoomDeAire()) : anclaTema(g, s.sigue.tema, reloj.current)) : null
    const ancla = (sigue && s?.tipo === 'hex' && s.sigue ? { x: sigue.x + s.sigue.dx, y: sigue.y + s.sigue.dy } : null) ?? (s?.tipo === 'hex' ? s.ancla : s?.tipo === 'rama' && f ? anclaRama(g, f, s.id, reloj.current, zoomDeAire()) : null) ?? (f ? anclaTema(g, f, reloj.current) : null) ?? { x: CX, y: CY }
    const v = vista.current
    return { z: v.z * zoomBase.current, x: ancla.x + v.ox, y: ancla.y + v.oy }
  }, [])


  // El reloj de la animación. Con «reducir animaciones» de Windows, todo quieto.
  useEffect(() => {
    if (quieto.current) return
    let ultimo = performance.now()
    let id = 0
    const bucle = (ahora: number): void => {
      id = requestAnimationFrame(bucle)
      if (ahora - ultimo < MINIMO_MS) return
      // En la lista la red no se ve: no se pinta (antes la lista entera se repintaba 30 veces por segundo).
      if (estado.current.modo === 'lista' || document.hidden) {
        ultimo = ahora
        return
      }
      const dt = Math.min(0.1, (ahora - ultimo) / 1000)
      ultimo = ahora
      const r = reloj.current
      // Lo sujeto por el ratón: quieto; lo que se suelta vuelve a su órbita poco a poco.
      for (const [id, s] of sujetas.current) {
        // El nexo abierto se queda clavado mientras se lee su panel; la red sigue girando alrededor.
        // También el nexo mayor mientras se lee uno de los nexos que tiene dentro (19/12).
        if (id === bajoRaton.current || id === estado.current.abierta || absorbidosRef.current.get(estado.current.abierta ?? '') === id) s.peso = 1
        else if ((s.peso -= dt / SOLTAR_DURA) <= 0) sujetas.current.delete(id)
      }
      // Con el ratón encima de una nota o un hexágono se para su grupo entero (15/12,
      // él): así no se estira ninguna línea ni hay nada que vuelva a su sitio.
      const parados = gruposDe(estado.current.galaxia, bajoRaton.current)
      // Lo mismo con el nodo elegido de un clic, mientras siga elegido (20/12, él: «que lo haga además cuando clico en él»).
      // Con el panel de un nexo abierto, no: ahí la red sigue girando (16/12, él).
      const elegido = estado.current.abierta ? null : estado.current.sel
      for (const t of gruposDe(estado.current.galaxia, elegido)) parados.add(t)
      // Elegida en el menú de un nexo una categoría o una subcategoría, se para su giro propio; la red sigue
      // girando y la cámara la acompaña (16/12: «lo demás sí tiene que seguir rotando, igual que con los nexos»).
      const quieto = estado.current.abierta ? temaQuieto.current : null
      if (quieto) parados.add(quieto)
      // Lo mismo al pinchar una categoría o una subcategoría en el lienzo: ella y sus hijos, quietos; la red
      // sigue girando y la cámara la acompaña (16/12: «si pincho en un elemento padre, se pausen él y sus hijos»).
      const dentro = estado.current.subfoco?.tipo === 'hex' ? null : estado.current.foco
      if (dentro) parados.add(dentro)
      for (const t of estado.current.galaxia.temas) if (!parados.has(t.id)) r.fases[t.id] = (r.fases[t.id] ?? r.t) + dt
      // El giro lento de toda la red también lo movería: se espera mientras tanto.
      if (!bajoRaton.current && !elegido) r.giro += dt
      r.t += dt
      const o = objetivo()
      const c = camara.current
      const v = viajeCamara.current
      if (v) {
        // Entrar o salir de un tema: un viaje con su duración, suave al empezar y al acabar.
        const p = Math.min(1, (ahora - v.t0) / 1000 / VIAJE_CAMARA)
        const e = suaveCamara(p)
        camara.current = { z: v.desde.z * Math.pow(o.z / v.desde.z, e), x: acercarse(v.desde.x, o.x, e), y: acercarse(v.desde.y, o.y, e) }
        if (p >= 1) viajeCamara.current = null
      } else {
        // La rueda, los botones y el arrastre: la cámara los sigue enseguida.
        const k = 1 - Math.exp(-dt * CAMARA_RAPIDEZ)
        camara.current = { z: acercarse(c.z, o.z, k), x: acercarse(c.x, o.x, k), y: acercarse(c.y, o.y, k) }
      }
      repintar()
    }
    id = requestAnimationFrame(bucle)
    return () => cancelAnimationFrame(id)
  }, [objetivo, repintar])

  // Sin animación, la cámara salta y el tema se abre de golpe.
  if (quieto.current) {
    camara.current = objetivo()
    // Sin el reloj, nada termina su viaje solo (19/12): la cámara ya ha llegado y nada se queda sujeto.
    viajeCamara.current = null
    sujetas.current.clear()
  }

  const buscadas = useMemo(() => coincidencias(galaxia, consulta), [galaxia, consulta])
  // Dentro de un hexágono, solo brillan sus notas (como al buscar).
  const resaltar = subfoco?.tipo === 'hex' ? new Set(subfoco.notas) : (tandaVista?.ids ?? buscadas)
  const esc = sinVacios(escena({ galaxia: disp(galaxia), reloj: reloj.current, foco: subfoco?.tipo === 'hex' ? null : foco, focoRama: subfoco?.tipo === 'rama' ? subfoco.id : null, camara: camara.current, llegadas: llegadas.current, resaltar, zoomRelativo: zoomDeAire(), sujetas: sujetas.current, transicion: transicion.current }), galaxia)
  if (transicion.current && reloj.current.t > transicion.current.t0 + transicion.current.dura) transicion.current = null
  ultimaEscena.current = esc
  if (apagando.current.size) {
    const ahora = performance.now()
    for (const n of esc.ideas) {
      const t0 = apagando.current.get(n.id)
      if (t0 !== undefined) n.o *= Math.max(0, 1 - (ahora - t0) / APAGAR_HECHA_MS)
    }
  }
  for (const i of esc.ideas) if (i.hueco !== null) enFila.current[i.id] = { x: i.x, y: i.y }
  for (const [id, ll] of Object.entries(llegadas.current)) if (reloj.current.t > ll.t0 + VIAJE + 1) delete llegadas.current[id]
  // Lo que ya no se ve se borra de verdad; lo que ha acabado, fuera.
  for (const d of despedidas.current) {
    if (!d.hecho && reloj.current.t >= yaNoSeVe(d)) {
      d.hecho = true
      queueMicrotask(d.listo)
    }
  }
  despedidas.current = despedidas.current.filter((d) => !d.hecho || reloj.current.t < acaba(d))
  for (const [id, a] of Object.entries(absorciones.current)) if (reloj.current.t > a.t0 + a.dura + 0.1) delete absorciones.current[id]
  const despidiendose = new Map(despedidas.current.map((d) => [d.id, d]))
  conexiones.current = conexiones.current.filter((c) => reloj.current.t < conectada(c))
  const conectandose = new Map(conexiones.current.map((c) => [c.id, c]))
  /** Cuánto se ve algo que se está despidiendo o conectando (1 si no). */
  const vida = (id: string): number => {
    const d = despidiendose.get(id)
    if (d) return vidaDe(d, reloj.current.t)
    const c = conectandose.get(id)
    return c ? encender(reloj.current.t - c.t0, TIRITA, 99) : 1
  }
  /** Cuánto luce una línea de algo que se despide: cada una, en su turno, parpadea y se apaga. Al conectarse, al revés. */
  const luz = (clave: string, ...ids: (string | undefined | null)[]): number => {
    if (!despidiendose.size && !conectandose.size) return 1
    let l = 1
    for (const id of ids) {
      const c = id ? conectandose.get(id) : undefined
      if (c) {
        let k = c.lineas.get(clave)
        if (k === undefined) {
          k = c.lineas.size
          c.lineas.set(clave, k)
        }
        l = Math.min(l, encender(reloj.current.t - (c.t0 + TIRITA + k * pasoCon(c)), PARPADEO, k + c.t0 * 3.1))
      }
    }
    for (const id of ids) {
      const d = id ? despidiendose.get(id) : undefined
      if (!d) continue
      let k = d.lineas.get(clave)
      if (k === undefined) {
        k = d.lineas.size
        d.lineas.set(clave, k)
      }
      l = Math.min(l, parpadeo((reloj.current.t - (d.t0 + k * pasoDe(d))) / d.lento, PARPADEO, k + d.t0 * 3.1))
    }
    return l
  }
  const luzDe = luz
  /** El estilo de algo con su luz: sin transición mientras parpadea, o el parpadeo se suavizaría. */
  const conLuz = <T extends React.CSSProperties>(estilo: T, l: number, prop: 'opacity' | 'strokeOpacity' = 'opacity'): T =>
    l >= 1 ? estilo : { ...estilo, [prop]: Number(estilo[prop] ?? 1) * l, transition: 'none' }

  // La red, en la escena de ahora: dónde está cada nota y qué se pinta encima.
  const todasEnEscena = new Map(esc.ideas.map((n) => [n.id, n]))
  // Grafo más legible (16/12: «si los absorbe, solo saldrán dentro de su menú»): las notas de un
  // nexo no se pintan en el lienzo, ni al entrar en él; se ven en su panel («Sale de») y en su tarjeta.
  const enEscena = new Map([...todasEnEscena].filter(([, n]) => !n.nexo))
  const nexosEnEscena = new Map(esc.nexos.map((n) => [n.id, n]))
  // El hueco de cada nexo suelto y de cada nexo mayor (19/12): ahí va su hexágono, con sitio para su nombre.
  const huecosEnEscena = new Map(esc.huecos.map((h) => [h.id, h]))
  /** Dónde está el hexágono de un nexo que pliega sus notas (sujeto, si tiene el ratón encima). */
  const sitioNexo = (id: string): Punto | null => {
    const n = nexosEnEscena.get(id)
    return n ? sujetar(id, n, sujetas.current, camara.current) : null
  }
  // Los hilos no cambian de forma al moverse sus notas (14/12, él: «ondulan
  // constantemente»): el arco lo guían los centros de sus temas, no las notas.
  const temasEnEscena = new Map(esc.temas.map((t) => [t.id, t]))
  const ramasEnEscena = new Map(esc.ramas.map((r) => [r.id, r]))
  // Las de una rama, guiadas por el centro de su rama; las de un nexo, por el de su nexo.
  const guia = (n: IdeaEnEscena): Punto =>
    n.rama ? (ramasEnEscena.get(n.rama)?.fijo ?? n) : n.nexo ? (nexosEnEscena.get(n.nexo)?.fijo ?? n) : n.temas.length ? (temasEnEscena.get(n.temas[0])?.fijo ?? n) : n
  const radioSol = 150 * esc.solEscala
  // Los nexos absorbidos por su todo (19/12, él: «el super nexo debería poder absorber a los otros nexos»):
  // no se dibujan; se leen en el panel del todo.
  const absorbidos = new Map((galaxia.sintesis ?? []).filter((c) => c.uniones && c.plegada).flatMap((c) => c.uniones!.map((u) => [u, c.id] as const)))
  absorbidosRef.current = absorbidos
  /** Una punta de un hilo: la nota, si se ve; si está plegada, el hexágono de su nexo (si su nexo está absorbido, no se ve). */
  const punta = (id: string): { p: Punto; guia: Punto; clave: string; o: number } | null => {
    const n = enEscena.get(id)
    if (n) return { p: n, guia: guia(n), clave: id, o: n.o }
    const t = todasEnEscena.get(id)
    if (t?.nexo && absorbidos.has(t.nexo)) return null
    // Recién absorbida, su nexo aún está en su hueco (22/12): el hilo sale de ahí.
    const hueco = t?.nexo && !nexosEnEscena.has(t.nexo) ? huecosEnEscena.get(t.nexo) : undefined
    const sitio = t?.nexo ? (sitioNexo(t.nexo) ?? (hueco ? sujetar(t.nexo, hueco, sujetas.current, camara.current) : null)) : null
    return t?.nexo && sitio ? { p: sitio, guia: nexosEnEscena.get(t.nexo)?.fijo ?? hueco!.fijo, clave: t.nexo, o: t.o } : null
  }
  const hilosVistos = new Set<string>()
  const hilosPintados = (galaxia.hilos ?? []).flatMap((h) => {
    const a = punta(h.a)
    const b = punta(h.b)
    // Dentro de un mismo nexo plegado no se ve; de una nota plegada a otra de fuera, sale de su hexágono (una vez por pareja).
    if (!a || !b || a.clave === b.clave) return []
    const clave = [a.clave, b.clave].sort().join('|')
    if (hilosVistos.has(clave)) return []
    hilosVistos.add(clave)
    const activo = sel === h.a || sel === h.b
    const { d } = curvaFija(a.p, b.p, a.guia, b.guia, esc.sol, radioSol, clave)
    // Se apagan con sus notas (al elegir un tema o al buscar), y brillan si su nota está abierta.
    // Con una síntesis abierta, casi apagados: manda la síntesis (14/12, pedido por él).
    // Con una nota abierta, igual: solo destacan las suyas (15/12, él: «pinchar en cualquier nodo»).
    const op = activo ? 0.75 : sel || abierta ? 0.04 : 0.24 * Math.min(a.o, b.o)
    return [{ clave, d, activo, op, a: h.a, b: h.b, ca: a.clave, cb: b.clave }]
  })
  // Lo que no debe tapar una síntesis: las notas y los
  // nombres de los temas (16 px por encima de su centro; 8 px por letra, más o menos).
  const estorbos: Caja[] = [
    ...enEscena.values(),
    ...esc.temas.map((t) => ({ x: t.x, y: t.y - 16 * lupa, rx: (t.nombre.length * 4.1 + 6) * lupa, ry: 8 * lupa })),
    ...esc.ramas.map((r) => ({ x: r.x, y: r.y - 14 * lupa, rx: (r.nombre.length * 3.6 + 6) * lupa, ry: 7 * lupa }))
  ]
  // Las síntesis, junto al tema de la mayoría de sus notas, por fuera del cúmulo:
  // no saltan ni pisan nada (antes buscaban hueco entre las notas, y daban brincos).
  // La casa de una nota: su rama, si va en una; si no, su tema.
  const casaNota = (n: IdeaEnEscena): string | undefined => n.rama ?? n.temas[0]
  const sitioCasa = (id: string): { x: number; y: number; radio: number; fijo: Punto } | undefined => ramasEnEscena.get(id) ?? temasEnEscena.get(id)
  const casaDe = (s: Sintesis): string | null => {
    const cuenta = new Map<string, number>()
    for (const id of s.de) {
      const n = enEscena.get(id)
      const t = n && casaNota(n)
      if (t) cuenta.set(t, (cuenta.get(t) ?? 0) + 1)
    }
    let mejor: string | null = null
    for (const t of [...esc.ramas.map((r) => r.id), ...esc.temas.map((x) => x.id)]) if ((cuenta.get(t) ?? 0) > (mejor ? cuenta.get(mejor)! : 0)) mejor = t
    return mejor
  }
  const listaSintesis = [...(galaxia.sintesis ?? [])]
    .filter((s) => !s.uniones)
    .sort((x, y) => (x.fecha < y.fecha ? -1 : x.fecha > y.fecha ? 1 : x.id < y.id ? -1 : 1))
  const casas = new Map(listaSintesis.map((s) => [s.id, casaDe(s)]))
  // Los nexos conectados por una línea dorada con el hexágono en el que se está.
  const conectadosAlHex = new Set(
    subfoco?.tipo === 'hex' ? (galaxia.enlaces ?? []).flatMap((e) => (e.a === subfoco.id ? [e.b] : e.b === subfoco.id ? [e.a] : [])) : []
  )
  // Lo de cada nexo que solo depende de los datos, una vez por galaxia y no en cada fotograma (18/12).
  const datosNexo = useMemo(() => new Map((galaxia.sintesis ?? []).map((s) => [s.id, { hecho: nexoHecho(s, galaxia.ideas), avance: avanceDe(s) }])), [galaxia])
  /** De qué nexo mayor es pieza cada nexo. */
  const mayorDe = new Map((galaxia.sintesis ?? []).filter((c) => c.uniones).flatMap((c) => c.uniones!.map((u) => [u, c.id] as const)))
  /** Lo plegado de verdad (22/12): con lo recién absorbido aún en su sitio, la escena no lo sabe. */
  const plegadosDeVerdad = new Map((absorbidasFuera.current.size ? nexosPlegados(galaxia) : []).map((n) => [n.id, n]))
  const sintesisPintadas = listaSintesis.flatMap((s) => {
    // Las que se ven en el lienzo: las plegadas en él, nunca (solo en su panel).
    const notas = s.de.map((id) => enEscena.get(id)).filter((n) => !!n)
    const plegado = nexosEnEscena.get(s.id)
    const casa = plegado ? null : casas.get(s.id)
    const tema = casa ? sitioCasa(casa) : undefined
    const hueco = huecosEnEscena.get(s.id)
    let sitio: Punto
    if (plegado) {
      // Con sus notas plegadas, en el centro de su cúmulo: en el sitio de una rama de su categoría.
      sitio = plegado
    } else if (hueco) {
      // Con ellas sueltas, en su hueco (19/12): el mismo sitio, con aire para su nombre.
      sitio = hueco
    } else if (tema) {
      const mismas = listaSintesis.filter((x) => casas.get(x.id) === casa && !nexosEnEscena.has(x.id))
      sitio = sitioJuntoATema(tema, tema.radio, esc.sol, mismas.indexOf(s), mismas.length, 34 * lupa)
    } else {
      sitio = sitioSintesis(notas, esc.sol, estorbos, acortar(s.titulo, 26).length * 7.2 + 8) ?? { x: esc.sol.x - 140, y: esc.sol.y - 100 }
    }
    // Sus líneas, de puntos dorados: las de su tema, casi rectas; las que van a
    // otro tema, guiadas por los dos temas, como los hilos.
    sitio = sujetar(s.id, sitio, sujetas.current, camara.current)
    // Absorbiendo o soltando: el hexágono va de donde estaba a su sitio nuevo, creciendo o encogiendo.
    const anim = absorciones.current[s.id]
    const pa = anim ? suave((reloj.current.t - anim.t0) / anim.dura) : 1
    if (anim && pa < 1) sitio = { x: anim.desde.x + (sitio.x - anim.desde.x) * pa, y: anim.desde.y + (sitio.y - anim.desde.y) * pa }
    // Al soltarlo su nexo mayor (19/12, él: «no veo que los nexos salgan del supernexo»): sale de donde se
    // ve el nexo mayor, que, abierto, se queda quieto mientras la red gira.
    const suMayor = mayorDe.get(s.id)
    const am = suMayor ? absorciones.current[suMayor] : undefined
    // Arranca despacio, para que se vea que salen de él (con «suave» se iban de golpe).
    const qm = am && !am.plegar ? suaveCamara(Math.min(1, Math.max(0, (reloj.current.t - am.t0) / am.dura))) : 1
    if (am && qm < 1) sitio = { x: am.desde.x + (sitio.x - am.desde.x) * qm, y: am.desde.y + (sitio.y - am.desde.y) * qm }
    // Con sus notas plegadas, los puntos dorados van del hexágono a cada categoría de la que salieron
    // (16/12: «seguir viendo la línea discontinua dorada de unión del nexo con la categoría»).
    const deCategorias = plegado ? [...new Set(plegado.notas.flatMap((id) => todasEnEscena.get(id)?.temas ?? []))] : []
    const curvas = plegado
      ? deCategorias.flatMap((t) => {
          const c = temasEnEscena.get(t)
          return c ? [{ d: curvaFija(sitio, c, plegado.fijo, c.fijo, esc.sol, radioSol, `${s.id}|${t}`, 0.06).d, nota: '' }] : []
        })
      : notas.map((n) => {
          const g = guia(n!)
          const propia = !tema || casaNota(n!) === casa
          return { d: curvaFija(sitio, n!, propia ? g : tema.fijo, g, esc.sol, radioSol, `${s.id}|${n!.id}`, 0.06).d, nota: n!.id }
        })
    // Dentro de un hexágono, los demás se apagan, salvo los suyos: los que junta (si es
    // un nexo de nexos) y los conectados con él por una línea dorada (16/12, él).
    const enHex =
      subfoco?.tipo === 'hex'
        ? subfoco.id === s.id || piezasDe(galaxia.sintesis?.find((x) => x.id === subfoco.id) ?? {}).includes(s.id) || conectadosAlHex.has(s.id)
        : null
    // Con un tema elegido, se apaga si no tiene ahí ninguna nota (vistas o plegadas).
    const o = enHex !== null ? (enHex ? 1 : 0.2) : foco ? (s.de.some((id) => (todasEnEscena.get(id)?.o ?? 0) > 0.5) ? 1 : 0.25) : 1
    // El nombre, al lado del hexágono y hacia fuera del tema: debajo pisaba las notas.
    // En su hueco, debajo: el aire entre huecos cuenta con el nombre centrado (19/12).
    const fuera: 'izquierda' | 'derecha' | 'abajo' = tema && !hueco ? (sitio.x >= tema.x ? 'derecha' : 'izquierda') : 'abajo'
    // Cuántas guarda plegadas: el hexágono crece con ellas y lleva el número (recién absorbidas, aún en su hueco).
    const guarda = plegado?.notas.length ?? plegadosDeVerdad.get(s.id)?.notas.length ?? 0
    // Crece con lo que guarda plegado (16/12): poco a poco, sin pisar su cúmulo.
    const tamFinal = guarda > 0 ? 1 + Math.min(0.9, Math.sqrt(guarda) * 0.2) : 1
    const tam = anim && pa < 1 ? anim.tam + (tamFinal - anim.tam) * pa : tamFinal
    // El número cuenta a la vez (16/12): al absorber, sube con cada nodo que entra; al soltar, baja.
    const cuenta =
      anim && pa < 1
        ? anim.plegar
          ? guarda - anim.fantasmas.filter((_, k) => reloj.current.t - anim.t0 - k * ABSORBER_PASO < ABSORBER).length
          : Math.round(anim.cuenta * (1 - pa))
        : guarda
    // Al entrar en uno plegado (sus notas no están en el lienzo), la cámara se acerca a él y lo deja en el
    // centro de lo que queda libre. El aire va en medidas del lienzo, no de la pantalla: así el zoom es
    // siempre el mismo, se esté cerca o lejos (16/12: «¿por qué no se hace zoom en los nexos al pinchar?»).
    const aire = 50 * camara.current.z
    const marco: Punto[] = plegado ? [{ x: sitio.x - aire, y: sitio.y - aire * 0.5 }, { x: sitio.x + aire, y: sitio.y + aire * 0.5 }] : []
    return [{ id: s.id, titulo: s.titulo, notas: s.de, ...sitio, curvas, fijada: !!s.fijada, bloqueada: !!s.bloqueada, abierta: abierta === s.id, o, fuera, guarda, cuenta, tam, marco, app: usarClaude && !!s.app && !s.proyecto && !datosNexo.get(s.id)?.hecho, proyecto: (usarClaude || !!s.proyecto?.terminado) && !!s.proyecto, terminado: !!s.proyecto?.terminado || !!datosNexo.get(s.id)?.hecho, avance: datosNexo.get(s.id)?.avance ?? avanceDe(s) }]
  })
  // Las que se ven: las absorbidas por su todo, no (sí cuentan para colocar el todo).
  const sintesisVisibles = sintesisPintadas.filter((s) => !absorbidos.has(s.id))
  hexPintados.current = new Map(sintesisVisibles.map((s) => [s.id, { x: s.x, y: s.y, tam: s.tam, guarda: s.cuenta }]))
  // Las líneas doradas entre uniones que tienen que ver (15/12), con su porqué en medio.
  const hexDe = new Map(sintesisPintadas.map((s) => [s.id, s]))
  const cumbres = (galaxia.sintesis ?? []).filter((s) => s.uniones)
  const enlacesPintados =
    modo === 'galaxia' && entreNexos
      ? (galaxia.enlaces ?? []).flatMap((e) => {
          const a = hexDe.get(e.a)
          const b = hexDe.get(e.b)
          if (!a || !b || absorbidos.has(e.a) || absorbidos.has(e.b)) return []
          const suyo = abierta === e.a || abierta === e.b || cumbres.some((c) => c.id === abierta && piezasDe(c).includes(e.a) && piezasDe(c).includes(e.b))
          const op = suyo ? 0.95 : abierta || sel ? 0.08 : 0.55 * Math.min(a.o, b.o)
          // Sin el porqué encima (16/12, él): se lee en el panel, en «Conectado con».
          return [{ clave: `${e.a}|${e.b}`, x1: a.x, y1: a.y, x2: b.x, y2: b.y, op, suyo }]
        })
      : []
  // Las uniones de uniones: más grandes, por fuera de las suyas, unidas a ellas con puntos dorados.
  const cumbresPintadas =
    modo === 'galaxia'
      ? cumbres.flatMap((s) => {
          // Todas sus piezas, también sus hijos en espera (19/12, «Ciclo de vida del nexo»): cuelgan de él a la vista.
          const hijas = piezasDe(s).map((id) => hexDe.get(id)).filter((h) => !!h)
          if (hijas.length < 2) return []
          const cx = hijas.reduce((t, h) => t + h!.x, 0) / hijas.length
          const cy = hijas.reduce((t, h) => t + h!.y, 0) / hijas.length
          const dx = cx - esc.sol.x
          const dy = cy - esc.sol.y
          const l = Math.hypot(dx, dy) || 1
          // En su hueco de la red (19/12), por fuera de sus piezas; sin hueco, por fuera de ellas como antes.
          const hueco = huecosEnEscena.get(s.id)
          const fuera = s.plegada ? 0 : 90 * lupa
          const sitio = sujetar(s.id, hueco ?? { x: cx + (dx / l) * fuera, y: cy + (dy / l) * fuera }, sujetas.current, camara.current)
          // El nexo de nexos del que forma parte el hexágono abierto no se apaga: es de los suyos.
          const o = subfoco?.tipo === 'hex' && subfoco.id !== s.id && !piezasDe(s).includes(subfoco.id) ? 0.2 : Math.max(...hijas.map((h) => h!.o))
          const marco = hijas.map((h) => ({ x: h!.x, y: h!.y }))
          // Plegado, solo entran las absorbidas: los hijos en espera siguen fuera, unidos a él.
          const enEspera = (s.espera ?? []).map((id) => hexDe.get(id)).filter((h) => !!h).map((h) => ({ x: h!.x, y: h!.y }))
          // Quién es cada una, para apagar sus líneas una a una al borrar (20/12).
          const idsHijas = s.plegada ? (s.espera ?? []).filter((id) => hexDe.has(id)) : hijas.map((h) => h!.id)
          // Acabado: todas sus piezas concluidas o con todo hecho (19/12). Un todo no se desarrolla: sin «</>».
          const acabado = todoAcabado(s, galaxia)
          // El número cuenta a la vez (19/12): sube con cada nexo que entra y, al soltarlos, baja.
          const anim = absorciones.current[s.id]
          const pa = anim ? suave((reloj.current.t - anim.t0) / anim.dura) : 1
          const dentro = s.plegada ? hijas.length - enEspera.length : 0
          const guarda =
            anim && pa < 1
              ? anim.plegar
                ? anim.fantasmas.filter((f, k) => f.hex && reloj.current.t - anim.t0 - k * ABSORBER_PASO >= ABSORBER).length
                : Math.round(anim.cuenta * (1 - pa))
              : dentro
          // Absorbido, sus puntos dorados van a su categoría, como los de un nexo con sus nodos dentro.
          const casa = hueco ? temasEnEscena.get(hueco.tema) : undefined
          const alTema = s.plegada && hueco && casa ? curvaFija(sitio, casa, hueco.fijo, casa.fijo, esc.sol, radioSol, `${s.id}|${hueco.tema}`, 0.06).d : null
          return [{ id: s.id, titulo: s.titulo, ...sitio, hijas: s.plegada ? enEspera : marco, idsHijas, marco, guarda, alTema, acabado, abierta: abierta === s.id, o, app: false, proyecto: usarClaude && !!s.proyecto, fijada: !!s.fijada, bloqueada: !!s.bloqueada }]
        })
      : []
  cumbresSitios.current = new Map(cumbresPintadas.map((c): [string, Punto] => [c.id, { x: c.x, y: c.y }]))
  // Dónde va el nombre de cada hexágono (19/12, él: legible a cualquier distancia): debajo, a un lado o
  // encima, donde no pise otro nombre ni otro hexágono; si no cabe, donde estaba (nunca se esconde).
  // Medido en pantalla: los nombres no encogen al alejarte y las distancias sí.
  const rotulos = (() => {
    const caja = (x: number, y: number, rx: number, ry: number): Required<Caja> => ({ x, y, rx, ry })
    const fijos: Required<Caja>[] = [
      ...esc.temas.map((t) => caja(t.x, t.y - 20 * lupa, (t.nombre.length * 8.1 * lupa) / 2, 7 * lupa)),
      ...esc.ramas.map((r) => caja(r.x, r.y - 17.5 * lupa, (r.nombre.length * 6.4 * lupa) / 2, 6 * lupa)),
      // Lo que ocupa cada hexágono con su anillo (16 y 30): sin pisar el sitio de su propio nombre.
      ...sintesisVisibles.map((h) => caja(h.x, h.y, 16 * h.tam * lupa, 16 * h.tam * lupa)),
      ...cumbresPintadas.map((c) => caja(c.x, c.y, 32 * lupa, 32 * lupa))
    ]
    const blandos: Caja[] = [...enEscena.values()].map((n) => ({ x: n.x, y: n.y, rx: 8 * lupa, ry: 8 * lupa }))
    const sitiosHex = (x: number, y: number, ancho: number, alto: number, lado: number, baja: number): Required<Caja>[] => [
      caja(x, y + baja * lupa, ancho / 2, alto / 2),
      caja(x + lado * lupa + ancho / 2, y, ancho / 2, alto / 2),
      caja(x - lado * lupa - ancho / 2, y, ancho / 2, alto / 2),
      caja(x, y - baja * lupa, ancho / 2, alto / 2)
    ]
    const lista = [
      ...cumbresPintadas.map((c) => ({ id: c.id, abierta: c.abierta, sitios: sitiosHex(c.x, c.y, acortar(c.titulo, 26).length * 8.3 * lupa, 12 * lupa, 40, 40) })),
      ...sintesisVisibles.map((h) => ({ id: h.id, abierta: h.abierta, sitios: sitiosHex(h.x, h.y, acortar(h.titulo, 26).length * 7.2 * lupa, 10 * lupa, 19 * h.tam, 22.5 * h.tam) }))
    ].sort((a, b) => Number(b.abierta) - Number(a.abierta))
    const hecho = colocarRotulos(
      lista.map((r) => ({ id: r.id, sitios: r.sitios, siempre: r.abierta, antes: rotulosAntes.current.get(r.id) })),
      fijos,
      blandos,
      { ancho: ANCHO, alto: ALTO }
    )
    rotulosAntes.current = hecho
    return hecho
  })()
  /** Cómo se pinta el nombre según su sitio: 0 debajo, 1 a la derecha, 2 a la izquierda, 3 encima. */
  const rotuloEn = (id: string, lado: number, baja: number): { x: number; y: number; ancla: 'middle' | 'start' | 'end'; o: number } => {
    const k = rotulos.get(id) ?? 0
    if (k === 1) return { x: lado, y: 4, ancla: 'start', o: 1 }
    if (k === 2) return { x: -lado, y: 4, ancla: 'end', o: 1 }
    if (k === 3) return { x: 0, y: -baja + 3.5, ancla: 'middle', o: 1 }
    return { x: 0, y: baja + 3.5, ancla: 'middle', o: 1 }
  }
  sitiosDeshacer.current = new Map<string, SitioDeshacer>([
    ...[...enEscena.values()].map((n): [string, SitioDeshacer] => [n.id, { x: n.x, y: n.y, r: n.r * lupa, color: n.gris ? '#b8b8c0' : n.color, forma: 'punto', escala: lupa }]),
    ...sintesisVisibles.map((x): [string, SitioDeshacer] => [x.id, { x: x.x, y: x.y, r: 22 * x.tam * lupa, color: ORO, forma: 'nexo', escala: x.tam * lupa }]),
    ...cumbresPintadas.map((x): [string, SitioDeshacer] => [x.id, { x: x.x, y: x.y, r: 30 * lupa, color: ORO, forma: 'supernexo', escala: lupa }]),
    ...esc.temas.map((x): [string, SitioDeshacer] => [x.id, { x: x.x, y: x.y, r: 9 * lupa, color: x.color, forma: 'categoria', escala: lupa }]),
    ...esc.ramas.map((x): [string, SitioDeshacer] => [x.id, { x: x.x, y: x.y, r: 9 * lupa, color: x.color, forma: 'categoria', escala: lupa }])
  ])
  // Lo que se despide sigue a la red mientras está en ella: se deshace donde esté.
  for (const d of despedidas.current) {
    const aqui = sitiosDeshacer.current.get(d.id)
    if (aqui) Object.assign(d, { x: aqui.x, y: aqui.y, r: aqui.r, escala: aqui.escala })
  }
  sitiosNodos.current = new Map<string, Punto>([...[...enEscena.values()].map((n): [string, Punto] => [n.id, { x: n.x, y: n.y }]), ...sintesisVisibles.map((s): [string, Punto] => [s.id, { x: s.x, y: s.y }]), ...cumbresPintadas.map((s): [string, Punto] => [s.id, { x: s.x, y: s.y }])])
  // Lo que propone Claude brota de su nota: con la nota abierta, con sus textos;
  // si no, solo unos puntitos tenues que dicen «aquí hay ideas esperando».
  const propuestasSel = sel ? (galaxia.propuestas?.[sel] ?? []) : []
  const pensandoSel = !!ramas && ramas.origen === sel && ramas.cargando
  const origenRamas = sel && (propuestasSel.length > 0 || pensandoSel) ? enEscena.get(sel) : undefined
  const ramasPintadas =
    origenRamas && modo === 'galaxia'
      ? {
          origen: origenRamas as Punto,
          color: origenRamas.gris ? '#b8b8c0' : origenRamas.color,
          cargando: pensandoSel,
          puntos: pensandoSel ? [] : abanico(origenRamas, propuestasSel.length, esc.sol).map((p, k) => ({ ...p, texto: propuestasSel[k].texto }))
        }
      : null
  const brotes =
    modo === 'galaxia'
      ? Object.entries(galaxia.propuestas ?? {}).flatMap(([id, lista]) => {
          const n = id === sel ? undefined : enEscena.get(id)
          if (!n || lista.length === 0) return []
          const color = n.gris ? '#b8b8c0' : n.color
          return abanico(n, lista.length, esc.sol, 16).map((p, k) => ({ clave: `${id}-${k}`, x: p.x, y: p.y, color, o: n.o }))
        })
      : []

  /**
   * Borrar una idea: su estrella sale disparada hacia fuera de la galaxia, con
   * estela, y se apaga. Sin animaciones, se borra sin más. La tarjeta pasa a
   * la siguiente de su tema, si queda alguna.
   */
  const borrarIdea = async (id: string): Promise<void> => {
    if (galaxia.ideas.find((i) => i.id === id)?.bloqueada) throw new Error(t('Este nodo está bloqueado: desbloquéalo para borrarlo.'))
    sonar('borrar')
    // Solo si se borra el que se lee, la tarjeta pasa al siguiente (19/12: borrar otro con el clic derecho la movía).
    if (id === sel) {
      const i = hermanas.findIndex((x) => x.id === id)
      setSel(i >= 0 && hermanas.length > 1 ? hermanas[(i + 1) % hermanas.length].id : null)
    }
    // Se despide en la red y, cuando ya no se ve, se borra.
    await despedir([id])
    await window.brain.ideas.borrar(id)
  }

  /**
   * El zoom que llena la pantalla con lo que hay alrededor de `centro` (15/12,
   * él: «quiero el zoom a full»): todo cabe a lo ancho (`libre`, sin el panel)
   * y a lo alto, con sitio para los rótulos, hasta el zoom máximo. Se mide en
   * el plano (la red va tumbada), así que no cambia mientras gira.
   */
  const zoomQueLlena = (centro: Punto, pts: { x: number; y: number; r?: number }[], libre: number = ANCHO): number => {
    let d = 24
    for (const p of pts) d = Math.max(d, Math.hypot(p.x - centro.x, ((p.y - centro.y) * PX) / PY) + (p.r ?? 0) + 16)
    const z = Math.min((libre / 2 - 110) / d, (ALTO / 2 - 100) / ((d * PY) / PX))
    return Math.min(ZOOM_MAX, Math.max(1, z / zoomBase.current))
  }

  /** Cuánto acercarse al entrar en un tema: que llene la pantalla, con sus notas y sus ramas. */
  const zoomParaEntrar = (id: string): number => {
    const g = estado.current.galaxia
    const e = escena({ galaxia: disp(g), reloj: { ...reloj.current, abiertos: {} }, foco: id, camara: { x: CX, y: CY, z: 1 }, llegadas: {} })
    const t = e.temas.find((x) => x.id === id)
    if (!t) return ZOOM_ENTRAR
    const suyas = e.ideas.filter((n) => n.temas.length === 1 && n.temas[0] === id)
    return zoomQueLlena(t, [...suyas, ...e.ramas.filter((r) => r.tema === id).map((r) => ({ x: r.x, y: r.y, r: r.radio }))])
  }

  /** Elegir un tema: la cámara va hacia él y se acerca. Sin tema, vuelve a toda la galaxia. */
  const enfocar = useCallback(
    (id: string | null) => {
      zoomEntrada.current = id ? zoomParaEntrar(id) : ZOOM_ENTRAR
      vista.current = { z: id ? zoomEntrada.current : 1, ox: 0, oy: 0 }
      viajeCamara.current = { desde: { ...camara.current }, t0: performance.now() }
      // Salir de un hexágono hacia una categoría o la red cierra su panel.
      if (estado.current.subfoco?.tipo === 'hex') setAbierta(null)
      estado.current.foco = id
      estado.current.subfoco = null
      setFoco(id)
      setSubfoco(null)
      repintar()
    },
    [repintar]
  )

  enfocarRef.current = enfocar

  /** Llevar la cámara a un sitio del lienzo sin cámara con un zoom, de viaje. */
  const viajarA = (z: number, temaId: string | null, sub: Subfoco, ox = 0): void => {
    vista.current = { z, ox, oy: 0 }
    viajeCamara.current = { desde: { ...camara.current }, t0: performance.now() }
    if (estado.current.subfoco?.tipo === 'hex' && sub?.tipo !== 'hex') setAbierta(null)
    estado.current.foco = temaId
    estado.current.subfoco = sub
    setFoco(temaId)
    setSubfoco(sub)
    repintar()
  }

  /**
   * Entrar en una subcategoría (rama): la cámara la encuadra a ella sola, con
   * sus notas abiertas, y lo demás de su categoría se apaga (15/12, él).
   */
  const enfocarRama = useCallback(
    (temaId: string, ramaId: string) => {
      const g = estado.current.galaxia
      const e = escena({ galaxia: disp(g), reloj: { ...reloj.current, abiertos: {} }, foco: temaId, camara: { x: CX, y: CY, z: 1 }, llegadas: {}, zoomRelativo: ZOOM_ENTRAR })
      const r = e.ramas.find((x) => x.id === ramaId)
      if (!r) return enfocar(temaId)
      const z = zoomQueLlena(r, [{ x: r.x, y: r.y, r: r.radio }, ...e.ideas.filter((n) => n.rama === ramaId)])
      zoomEntrada.current = z
      viajarA(z, temaId, { tipo: 'rama', id: ramaId })
    },
    [enfocar] // eslint-disable-line react-hooks/exhaustive-deps
  )

  /**
   * Entrar en un hexágono: la cámara encuadra el hexágono y sus notas, aunque
   * sean de varias categorías (o sus uniones, si es una unión de uniones).
   */
  const enfocarHex = (id: string, sitio: Punto, notas: string[], extra: Punto[] = [], seguir?: { tema: string; rama?: string }): void => {
    const g = estado.current.galaxia
    // El panel del hexágono ocupa la derecha (420 px y sus márgenes): se encuadra en lo que queda libre.
    const escala = lienzo.current?.getScreenCTM()?.a || 1
    const panel = window.innerWidth >= 760 ? 468 / escala : 0
    const libre = ANCHO - panel
    const fijos = [sitio, ...extra].map((p) => sinCamara(p, camara.current))
    const e = escena({ galaxia: disp(g), reloj: { ...reloj.current, abiertos: {} }, foco: null, camara: { x: CX, y: CY, z: 1 }, llegadas: {} })
    const pts = [...fijos, ...e.ideas.filter((n) => notas.includes(n.id)).map((n) => ({ x: n.x, y: n.y }))]
    const xs = pts.map((p) => p.x)
    const ys = pts.map((p) => p.y)
    const ancla = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 }
    const z = zoomQueLlena(ancla, [...pts, ...fijos.map((p) => ({ ...p, r: 30 }))], libre)
    if (estado.current.subfoco?.tipo !== 'hex') antesDelHex.current = { foco: estado.current.foco, subfoco: estado.current.subfoco, vista: { ...vista.current }, ze: zoomEntrada.current }
    zoomEntrada.current = z
    const base = seguir ? (seguir.rama ? anclaRama(g, seguir.tema, seguir.rama, reloj.current, zoomDeAire()) : anclaTema(g, seguir.tema, reloj.current)) : null
    const sigue = seguir && base ? { ...seguir, dx: ancla.x - base.x, dy: ancla.y - base.y } : undefined
    viajarA(z, estado.current.foco, { tipo: 'hex', id, ancla, notas, sigue }, panel / 2 / (z * zoomBase.current))
  }

  // Al cerrar el hexágono en el que se había entrado (por donde sea), la cámara vuelve a donde estaba.
  // Leer un nexo que está dentro de él no es salir (19/12, él: «poder ver lo que hay dentro de los
  // nexos desde el menú del supernexo»): la cámara se queda en el nexo mayor.
  useEffect(() => {
    const s = estado.current.subfoco
    if (s?.tipo !== 'hex' || abierta === s.id) return
    if (abierta && absorbidosRef.current.get(abierta) === s.id) return
    const a = antesDelHex.current
    antesDelHex.current = null
    if (!a) enfocar(estado.current.foco)
    else {
      // Justo donde se estaba antes de entrar: el mismo nivel, el mismo zoom y el mismo encuadre.
      zoomEntrada.current = a.ze
      viajarA(a.vista.z, a.foco, a.subfoco, a.vista.ox)
      vista.current = { ...a.vista }
    }
    // Otro nexo abierto sin entrar en él (desde la lista o un aviso): salir del de antes no cierra su panel (19/12).
    if (abierta) setAbierta(abierta)
  }, [abierta, enfocar])

  // Si la categoría o la subcategoría en la que se está desaparece (juntada, vaciada, borrada), se sube un nivel
  // (19/12: antes la cámara se quedaba muy cerca de la calavera, o todo apagado y la tarjeta vacía).
  const ramasVivas = esc.ramas.map((r) => r.id).join('|')
  useEffect(() => {
    if (foco && !galaxia.temas.some((t) => t.id === foco)) return enfocar(null)
    if (subfoco?.tipo !== 'rama') {
      ramaVista.current = null
      return
    }
    const r = esc.ramas.find((x) => x.id === subfoco.id)
    if (r) {
      ramaVista.current = { id: r.id, sub: r.sub, notas: r.notas }
      return
    }
    // Su id es el de su nota más antigua: si esa nota se va (borrada, hecha y oculta, a un nexo), la misma
    // subcategoría sigue con otro id (19/12: te sacaba de ella). Se sigue a la que hereda su nombre o sus notas.
    const a = ramaVista.current
    const heredera = a?.id === subfoco.id ? esc.ramas.find((x) => x.tema === foco && ((!!a.sub && x.sub === a.sub) || x.notas.some((n) => a.notas.includes(n)))) : undefined
    if (!heredera) return enfocar(foco)
    estado.current.subfoco = { tipo: 'rama', id: heredera.id }
    setSubfoco({ tipo: 'rama', id: heredera.id })
  }, [galaxia, foco, subfoco, ramasVivas, enfocar]) // eslint-disable-line react-hooks/exhaustive-deps

  /** Pulsar una categoría o una rama: entrar en ella o, si ya se está dentro, subir un nivel. */
  // Un solo clic entra y enseña su información: el nodo que estuviera abierto se cierra,
  // para que la tarjeta pase a los nodos de la categoría o subcategoría (15/12, él).
  const pulsarTema = (temaId: string): void => {
    setDespejada(false)
    // Despejada, pulsar la misma categoría vuelve a enseñar su tarjeta en vez de salir de ella.
    if (foco === temaId && !subfoco && despejada) return
    if (foco === temaId && !subfoco) return alejar()
    setSel(null)
    enfocar(temaId)
  }
  const pulsarRama = (temaId: string, ramaId: string): void => {
    setDespejada(false)
    if (subfoco?.tipo === 'rama' && subfoco.id === ramaId && despejada) return
    if (subfoco?.tipo === 'rama' && subfoco.id === ramaId) return alejar()
    setSel(null)
    enfocarRama(temaId, ramaId)
  }
  /** Si ya se está dentro de esa categoría o rama (para decir «Alejar» en vez de «Acercar»). */
  const estaDentro = (temaId: string, ramaId?: string): boolean => (ramaId ? subfoco?.tipo === 'rama' && subfoco.id === ramaId : foco === temaId && !subfoco)
  /** Las notas de una unión de uniones: las de las uniones que junta. */
  const notasDeCumbre = (id: string): string[] => {
    const s = galaxia.sintesis?.find((x) => x.id === id)
    const hijas = s?.uniones ? piezasDe(s) : []
    return [...new Set((galaxia.sintesis ?? []).filter((x) => hijas.includes(x.id)).flatMap((x) => x.de))]
  }
  /** Pulsar un hexágono: entrar en él y abrir su panel; pulsarlo otra vez, salir. */
  const pulsarHex = (id: string, sitio: Punto, notas: string[], extra: Punto[] = []): void => {
    setSel(null)
    if (abierta === id) return setAbierta(null)
    enfocarHex(id, sitio, notas, extra)
    setAbierta(id)
  }

  /** Acercar o alejar dejando quieto lo que hay bajo el punto `p` del lienzo. */
  const zoom = useCallback(
    (factor: number, p: Punto = { x: CX, y: CY }) => {
      const o = objetivo()
      const z = limitarZoom(o.z * factor)
      // El punto del mundo que está bajo `p` tiene que seguir bajo `p` después.
      const wx = o.x + (p.x - CX) / o.z
      const wy = o.y + (p.y - CY) / o.z
      const ancla = { x: o.x - vista.current.ox, y: o.y - vista.current.oy }
      vista.current = { z: z / zoomBase.current, ox: wx - (p.x - CX) / z - ancla.x, oy: wy - (p.y - CY) / z - ancla.y }
      viajeCamara.current = null
      repintar()
    },
    [objetivo, repintar]
  )

  // Con la red entera a la vista, si un rótulo se sale por los lados (ventanas estrechas), se aleja lo
  // justo. Se mide al cambiar la red o la ventana, en unas pocas pasadas: los rótulos no encogen con el zoom.
  useEffect(() => {
    if (modo !== 'galaxia' || foco) return
    let vueltas = 0
    let reloj = 0
    const medir = (): void => {
      const svg = lienzo.current
      const v = vista.current
      if (!svg || estado.current.foco || v.z !== 1 || v.ox !== 0 || v.oy !== 0) return
      if (viajeCamara.current) {
        reloj = window.setTimeout(medir, 400)
        return
      }
      const r = svg.getBoundingClientRect()
      const esc = Math.min(r.width / ANCHO, r.height / ALTO)
      const x0 = r.left + (r.width - ANCHO * esc) / 2
      let izq = Infinity
      let der = -Infinity
      svg.querySelectorAll('.rotulo-tema:not(.hueco), .rotulo-subtema, .rotulo-sintesis, circle.punto').forEach((el) => {
        const b = el.getBoundingClientRect()
        if (!b.width) return
        izq = Math.min(izq, (b.left - x0) / esc)
        der = Math.max(der, (b.right - x0) / esc)
      })
      if (!Number.isFinite(izq)) return
      const f = (ANCHO / 2 - 16 / esc) / Math.max(CX - izq, der - CX)
      const z = camara.current.z
      if (f < 0.99 || (f > 1.04 && z < base)) setTope(z * f)
      if (++vueltas < 3) reloj = window.setTimeout(medir, 900)
    }
    reloj = window.setTimeout(medir, 700)
    return () => window.clearTimeout(reloj)
  }, [galaxia, base, lupa, modo, foco])

  /** Encuadrar: vuelta a la galaxia entera, también desde dentro de un tema (lo sale). */
  const encuadrar = useCallback(() => enfocar(null), [enfocar])

  /**
   * Alejar por niveles (15/12, él: «por fases, por jerarquía»): de la nota (o
   * la unión) abierta a su categoría, y de la categoría a toda la red, con la
   * calavera en el centro.
   */
  const alejar = useCallback(() => {
    const { galaxia: g, foco: f, subfoco: s } = estado.current
    if (sel) {
      // De la nota, a lo que la contiene: su rama o su categoría (si no se estaba ya dentro).
      const tema = g.ideas.find((i) => i.id === sel)?.temas[0]
      const rama = ultimaEscena.current?.ideas.find((n) => n.id === sel)?.rama
      setSel(null)
      if (tema && !f && !s) {
        if (rama) enfocarRama(tema, rama)
        else enfocar(tema)
      }
      return
    }
    // Del hexágono, a donde se estaba (el efecto de `abierta` mueve la cámara).
    if (abierta) return setAbierta(null)
    if (s?.tipo === 'rama') return enfocar(f)
    enfocar(null)
  }, [sel, abierta, enfocar, enfocarRama])

  /** Del ratón a las coordenadas del lienzo de 1280 × 800. */
  const aLienzo = (e: { clientX: number; clientY: number }): Punto | null => {
    const m = lienzo.current?.getScreenCTM()
    if (!m) return null
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse())
    return { x: p.x, y: p.y }
  }

  const alMover = (e: React.PointerEvent<SVGSVGElement>): void => {
    const p = aLienzo(e)
    puntero.current = p
    // Encima de una nota, un hexágono, una categoría o una subcategoría: se para su grupo entero (ver gruposDe), no
    // se clava el nodo en la pantalla (15/12, él: la línea se estiraba y volvía deslizándose).
    bajoRaton.current = arrastre.current?.movido ? null : ((e.target as Element).closest?.('[data-nodo]')?.getAttribute('data-nodo') ?? null)
    const a = arrastre.current
    if (a && p) {
      const dx = p.x - a.x
      const dy = p.y - a.y
      if (!a.movido && Math.hypot(dx, dy) > 4) {
        a.movido = true
        setArrastrando(true)
      }
      if (a.movido) {
        const z = vista.current.z * zoomBase.current
        vista.current = { ...vista.current, ox: a.ox - dx / z, oy: a.oy - dy / z }
        viajeCamara.current = null
        if (quieto.current) repintar()
      }
    }
  }

  const alPulsar = (e: React.PointerEvent<SVGSVGElement>): void => {
    if (e.button !== 0 || (e.target as Element).closest('.pinchable')) return
    const p = aLienzo(e)
    if (!p) return
    arrastre.current = { ...p, ox: vista.current.ox, oy: vista.current.oy, movido: false }
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  const alSoltar = (): void => {
    // Un clic en un hueco (sin arrastrar) cierra la nota abierta, salvo que se esté editando.
    // Eligiendo notas para unir, un clic en un hueco no cierra nada.
    if (arrastre.current && !arrastre.current.movido && !document.querySelector('.tarjeta textarea, .sintesis textarea')) {
      // Sin nada abierto, dentro de una categoría o subcategoría: un nivel más lejos (16/12: «a su vez debe
      // devolverme a una vista más alejada»).
      if (!sel && !abierta && foco) alejar()
      setSel(null)
      setAbierta(null)
      // Y la información de la categoría fuera: nada marcado, pantalla despejada (16/12).
      setDespejada(true)
    }
    arrastre.current = null
    setArrastrando(false)
  }

  const alRodar = (e: React.WheelEvent<SVGSVGElement>): void => {
    const p = aLienzo(e)
    if (!p) return
    const lineas = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 800 : 1
    zoom(Math.exp(-e.deltaY * lineas * 0.0015), p)
  }

  // En qué nexo va plegada cada nota (las que no, no están).
  const textoDeNodo = useMemo(() => new Map(galaxia.ideas.map((i) => [i.id, i.texto])), [galaxia])
  const nexoDeNota = useMemo(() => new Map(nexosPlegados(galaxia).flatMap((n) => n.notas.map((id): [string, string] => [id, n.id]))), [galaxia])
  // ── Historial atrás / adelante (16/12; de sus notas: «historial atrás/adelante al nexo o nodo previo») ──
  // Cada sitio por el que se pasa: la red, una categoría, una subcategoría, un nexo abierto o un nodo
  // abierto. Pasar de un nodo a otro dentro del mismo sitio (con ‹ ›) no apila: sustituye.
  type Lugar = { foco: string | null; rama: string | null; hex: string | null; sel: string | null }
  const lugarAhora: Lugar = abierta ? { foco: null, rama: null, hex: abierta, sel: null } : { foco, rama: subfoco?.tipo === 'rama' ? subfoco.id : null, hex: null, sel }
  const claveLugar = (l: Lugar): string => `${l.foco}|${l.rama}|${l.hex}|${l.sel}`
  const [, setVersionHistorial] = useState(0)
  const historial = useRef<{ lista: Lugar[]; pos: number; yendo: Lugar | null; hasta: number }>({ lista: [], pos: -1, yendo: null, hasta: 0 })
  useEffect(() => {
    const h = historial.current
    // Volviendo por el historial: no se apila nada hasta llegar (o pasado un momento, si no se llega).
    if (h.yendo) {
      if (claveLugar(h.yendo) === claveLugar(lugarAhora) || performance.now() > h.hasta) h.yendo = null
      return
    }
    const ultimo = h.lista[h.pos]
    if (ultimo && claveLugar(ultimo) === claveLugar(lugarAhora)) return
    const deLado = ultimo && ultimo.sel && lugarAhora.sel && ultimo.foco === lugarAhora.foco && ultimo.rama === lugarAhora.rama && !ultimo.hex && !lugarAhora.hex
    h.lista = h.lista.slice(0, deLado ? h.pos : h.pos + 1)
    h.lista.push(lugarAhora)
    if (h.lista.length > 100) h.lista.shift()
    h.pos = h.lista.length - 1
    setVersionHistorial((v) => v + 1)
  }, [claveLugar(lugarAhora)]) // eslint-disable-line react-hooks/exhaustive-deps
  const puedeAtras = historial.current.pos > 0
  const puedeAdelante = historial.current.pos < historial.current.lista.length - 1
  const irPorHistorial = (paso: number): void => {
    const h = historial.current
    // Se salta lo que ya no está (19/12: un nodo o un nexo borrado dejaba todo apagado y sin panel).
    const sigue = (x: (typeof h.lista)[number]): boolean =>
      (!x.hex || !!galaxia.sintesis?.some((s) => s.id === x.hex)) && (!x.sel || galaxia.ideas.some((i) => i.id === x.sel)) && (!x.foco || galaxia.temas.some((t) => t.id === x.foco))
    let k = h.pos + paso
    while (h.lista[k] && !sigue(h.lista[k])) k += paso
    const l = h.lista[k]
    if (!l) return
    h.pos = k
    h.yendo = l
    h.hasta = performance.now() + 800
    setVersionHistorial((v) => v + 1)
    setDespejada(false)
    if (l.hex) {
      const x = sintesisPintadas.find((y) => y.id === l.hex)
      const c = cumbresPintadas.find((y) => y.id === l.hex)
      setSel(null)
      if (x) enfocarHex(x.id, x, x.notas, x.marco)
      else if (c) enfocarHex(c.id, c, notasDeCumbre(c.id), c.hijas)
      setAbierta(l.hex)
      return
    }
    // Fuera de un nexo: a su sitio, sin que el cierre del nexo devuelva la cámara a donde estaba antes.
    antesDelHex.current = null
    if (l.rama && l.foco) enfocarRama(l.foco, l.rama)
    else enfocar(l.foco)
    setAbierta(null)
    setSel(l.sel)
  }
  const historialAlDia = useRef(irPorHistorial)
  historialAlDia.current = irPorHistorial
  // Alt+← / Alt+→ y los botones de atrás/adelante del ratón, como en un navegador.
  useEffect(() => {
    // Escribiendo, no (19/12): cambiar de nodo a media edición perdía lo escrito.
    const escribiendoAlgo = (): boolean => {
      const a = document.activeElement as HTMLElement | null
      return !!a && (a.tagName === 'TEXTAREA' || a.tagName === 'INPUT' || a.isContentEditable)
    }
    const tecla = (e: KeyboardEvent): void => {
      if (!e.altKey || e.ctrlKey || e.metaKey || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') || escribiendoAlgo()) return
      e.preventDefault()
      historialAlDia.current(e.key === 'ArrowLeft' ? -1 : 1)
    }
    const raton = (e: MouseEvent): void => {
      if ((e.button !== 3 && e.button !== 4) || escribiendoAlgo()) return
      e.preventDefault()
      historialAlDia.current(e.button === 3 ? -1 : 1)
    }
    window.addEventListener('keydown', tecla)
    window.addEventListener('mouseup', raton)
    return () => {
      window.removeEventListener('keydown', tecla)
      window.removeEventListener('mouseup', raton)
    }
  }, [])

  /** Ir a un nexo como al pulsar su hexágono: la cámara va a él, con zoom, y se abre su menú. */
  /** El nexo que Claude sugiere absorber, si hay alguno (uno cada vez). */
  // Ir a un nodo del mapa (desde el buscador o el historial), con zoom, como pincharlo en el lienzo.
  const irAIdea = (id: string): void => {
    setDespejada(false)
    // Plegada en un nexo: se abre el nexo, con su carrusel en ella.
    const suNexo = nexoDeNota.get(id)
    if (suNexo) {
      setEmpezarEn(id)
      return irANexo(suNexo)
    }
    // En una subcategoría: a ella; si no, a su categoría.
    const idea = galaxia.ideas.find((i) => i.id === id)
    const rama = ramaDeNota.get(id)
    const tema = idea ? temaDeNavegacion(idea, foco) : null
    setAbierta(null)
    if (rama && tema && rama.startsWith(`${tema}/`)) enfocarRama(tema, rama)
    else if (tema) enfocar(tema)
    setSel(id)
  }
  const irANexo = (id: string): void => {
    setSel(null)
    if (abierta === id) return
    const h = sintesisPintadas.find((x) => x.id === id)
    const c = cumbresPintadas.find((x) => x.id === id)
    // Una pieza absorbida por su todo no está en el lienzo: se entra en su supernexo y se lee su panel (19/12:
    // antes, desde otro nexo, el panel se abría y se cerraba al momento).
    const mayor = absorbidos.get(id)
    if (mayor) {
      const m = cumbresPintadas.find((x) => x.id === mayor)
      const s = estado.current.subfoco
      if (m && !(s?.tipo === 'hex' && s.id === mayor)) pulsarHex(mayor, m, notasDeCumbre(mayor), m.marco)
      setAbierta(id)
      return
    }
    if (h) pulsarHex(id, h, h.notas, h.marco)
    else if (c) pulsarHex(id, c, notasDeCumbre(id), c.marco)
    else setAbierta(id)
  }

  // La tarjeta: las ideas de su mismo tema, para pasar de una a otra.
  const ideaSel = galaxia.ideas.find((i) => i.id === sel) ?? null
  // Dentro de una categoría o subcategoría (no en un hexágono, que tiene su panel): sus nodos en la tarjeta (15/12, él):
  // primero los de la categoría misma y luego cada subcategoría, con su nombre, y los suyos.
  const grupoTarjeta = (() => {
    if (modo !== 'galaxia' || !foco || subfoco?.tipo === 'hex' || despejada) return null
    const tema = galaxia.temas.find((t) => t.id === foco)
    if (!tema) return null
    const enRama = new Map(esc.ideas.filter((n) => n.rama).map((n) => [n.id, n.rama!]))
    // Las absorbidas por un nexo no salen en su categoría (16/12: «aquí ya no tiene sentido ver todos los
    // nodos absorbidos por el nexo en la categoría»): se ven en el panel de su nexo.
    const nodosDe = (filtro: (id: string) => boolean): NodoDeGrupo[] =>
      galaxia.ideas
        .filter((i) => i.temas.includes(foco) && !nexoDeNota.has(i.id) && filtro(i.id))
        .sort((a, b) => -ordenPorFecha(a, b))
        .map((i) => ({ id: i.id, texto: galaxia.titulos?.[i.id] ?? (i.texto || t('Nodo de voz')), hecha: !!i.hecha, completo: i.texto, fecha: i.fecha }))
    if (subfoco?.tipo === 'rama') {
      const rama = esc.ramas.find((r) => r.id === subfoco.id)
      return { nombre: rama?.nombre ?? tema.nombre, color: tema.color, nodos: nodosDe((id) => enRama.get(id) === subfoco.id), secciones: [], padre: { id: tema.id, nombre: tema.nombre } }
    }
    const secciones = esc.ramas
      .filter((r) => r.tema === foco)
      .map((r) => ({ id: r.id, nombre: r.nombre, nodos: nodosDe((id) => enRama.get(id) === r.id) }))
      .filter((x) => x.nodos.length > 0)
      .sort((a, b) => a.nombre.localeCompare(b.nombre, locale()))
    const conRama = new Set(secciones.map((x) => x.id))
    return { nombre: tema.nombre, color: tema.color, nodos: nodosDe((id) => !conRama.has(enRama.get(id) ?? '')), secciones }
  })()
  // Leyendo una categoría (18/12, él: «ver nodos desde una categoría pierde todos los controles»): su nodo,
  // con la tarjeta entera, como al pincharlo; ‹ › pasan por los de la categoría.
  // Los suyos y, detrás, los de cada subcategoría (23/12, él: «poder ver las notas de una subcategoría desde una
  // categoría, para eso se crean dentro de ella»): con todos en subcategorías, la tarjeta salía vacía.
  const listaLector = !ideaSel && grupoTarjeta ? [...grupoTarjeta.nodos, ...grupoTarjeta.secciones.flatMap((x) => x.nodos)] : []
  const idLector = listaLector.find((n) => n.id === leyendoCat)?.id ?? listaLector[0]?.id
  // El que se lee se fija (18/12): si no, era «el primero de la lista» y, al entrar una nota nueva en la
  // categoría, la tarjeta saltaba a ella y se perdía lo que se estuviera escribiendo.
  useEffect(() => {
    if (idLector && idLector !== leyendoCat) setLeyendoCat(idLector)
  }, [idLector, leyendoCat])
  const ideaLector = idLector ? (galaxia.ideas.find((i) => i.id === idLector) ?? null) : null
  const posLector = ideaLector ? listaLector.findIndex((n) => n.id === ideaLector.id) : -1
  const ideaVista = ideaSel ?? ideaLector
  /** El nexo del que es el nodo que se lee, para decirlo en su tarjeta (19/12). */
  const nexoDeVista = ideaVista ? (galaxia.sintesis ?? []).find((x) => !x.uniones && x.de.includes(ideaVista.id)) : undefined
  // Con «Ocultar los hechos», el que se marca como hecho se queda mientras se lee (se puede deshacer) y, al
  // dejar de leerlo, se apaga poco a poco antes de irse (19/12, él: «que se apague poco a poco en vez de esfumarse»).
  const idVista = ideaVista?.id ?? null
  useEffect(() => {
    const antes = vistaId.current
    vistaId.current = idVista
    if (!antes || antes === idVista || !ocultar.current || !cruda.current?.ideas.some((i) => i.id === antes && i.hecha)) return
    // Las de un nexo no se ocultan (19/12: se apagaban y volvían de golpe).
    if (cruda.current.sintesis?.some((s) => !s.uniones && s.de.includes(antes))) return
    apagando.current.set(antes, performance.now())
    pintarRef.current()
    setTimeout(() => pintarRef.current(), APAGAR_HECHA_MS + 50)
  }, [idVista])
  const propuestasVista = ideaVista ? (galaxia.propuestas?.[ideaVista.id] ?? []) : []
  const pensandoVista = !!ramas && !!ideaVista && ramas.origen === ideaVista.id && ramas.cargando
  // El nodo que se lee brilla en la galaxia, como en el carrusel de antes.
  useEffect(() => {
    // Con el panel de un nexo abierto, brilla el de su carrusel, no el de la categoría (19/12).
    if (!ideaLector || abierta) return
    setEncendida(ideaLector.id)
    return () => setEncendida(null)
    // También al cerrar un nexo o cambiar de selección (18/12): lo apagaba otro efecto y no volvía a brillar.
  }, [ideaLector?.id, sel, abierta]) // eslint-disable-line react-hooks/exhaustive-deps
  // En qué subcategoría (rama) está cada nota del lienzo; la clave cambia solo si cambian las ramas.
  const ramaDeNota = new Map(esc.ideas.filter((n) => n.rama).map((n) => [n.id, n.rama!]))
  const claveRamas = [...ramaDeNota].map(([n, r]) => `${n}:${r}`).join(',')
  const hermanas = useMemo(() => {
    if (!ideaSel) return []
    // Una absorbida pasa por las de su nexo; las demás, por las de su tema que no están en ninguno (16/12).
    const suNexo = nexoDeNota.get(ideaSel.id)
    if (suNexo) return galaxia.ideas.filter((i) => nexoDeNota.get(i.id) === suNexo).sort(fijadasPrimero)
    // Cada saco por su lado (16/12: «pulsar en una nota me deja ver esa nota y las de la misma categoría, no
    // las de las subcategorías»): la de una subcategoría pasa por las suyas; la de la categoría, por las sueltas.
    const suRama = ramaDeNota.get(ideaSel.id)
    if (suRama) return galaxia.ideas.filter((i) => ramaDeNota.get(i.id) === suRama).sort(fijadasPrimero)
    const tema = temaDeNavegacion(ideaSel, foco)
    return galaxia.ideas.filter((i) => !nexoDeNota.has(i.id) && !ramaDeNota.has(i.id) && (tema ? i.temas.includes(tema) : i.temas.length === 0)).sort(fijadasPrimero)
  }, [galaxia, ideaSel, foco, nexoDeNota, claveRamas]) // eslint-disable-line react-hooks/exhaustive-deps
  const posicion = ideaSel ? hermanas.findIndex((i) => i.id === ideaSel.id) : -1
  // La nota a la que se parece (si aún existe), con su primer tema.
  const otra = ideaSel?.parecida ? galaxia.ideas.find((i) => i.id === ideaSel.parecida) : undefined
  const parecida = otra ? { id: otra.id, tema: galaxia.temas.find((t) => t.id === otra.temas[0])?.nombre ?? null } : null
  // Siempre la misma función, con lo último por una referencia (18/12): como `listaLector` es una lista
  // nueva en cada fotograma, los atajos de teclado se volvían a apuntar ~30 veces por segundo.
  const paraPasar = useRef({ hermanas, posicion, ideaSel, posLector, listaLector })
  paraPasar.current = { hermanas, posicion, ideaSel, posLector, listaLector }
  const pasar = useCallback((paso: number) => {
    const { hermanas, posicion, ideaSel, posLector, listaLector } = paraPasar.current
    if (!ideaSel && posLector >= 0) {
      if (listaLector.length > 1) setLeyendoCat(listaLector[(posLector + paso + listaLector.length) % listaLector.length].id)
      return
    }
    if (posicion < 0 || hermanas.length < 2) return
    setSel(hermanas[(posicion + paso + hermanas.length) % hermanas.length].id)
  }, [])
  // El nodo elegido brilla en la galaxia, como al leer una categoría (20/12, él): al pasar con las flechas
  // («usar las flechas debe iluminar los elementos») y al pincharlo. Va después del efecto que apaga al cambiar
  // de selección; con el panel de un nexo abierto, brilla el de su carrusel.
  useEffect(() => {
    if (!sel || abierta) return
    setEncendida(sel)
  }, [sel, abierta])

  const elegirIdea = useCallback(
    (id: string) => {
      const idea = estado.current.galaxia.ideas.find((i) => i.id === id)
      if (!idea) return
      setSel(id)
      const tema = temaDeNavegacion(idea, estado.current.foco)
      if (tema) enfocar(tema)
    },
    [enfocar]
  )

  /** «Acercar» en el menú de un nodo: a su subcategoría si está en una (19/12: iba solo a la categoría). */
  const acercarANodo = (id: string): void => {
    const idea = galaxia.ideas.find((i) => i.id === id)
    const tema = idea && temaDeNavegacion(idea, foco)
    if (!tema) return elegirIdea(id)
    const e = escena({ galaxia: disp(galaxia), reloj: { ...reloj.current, abiertos: {} }, foco: tema, camara: { x: CX, y: CY, z: 1 }, llegadas: {}, zoomRelativo: ZOOM_ENTRAR })
    const rama = e.ideas.find((n) => n.id === id)?.rama
    setSel(id)
    if (rama) enfocarRama(tema, rama)
    else enfocar(tema)
  }

  // Al cambiar el tamaño de la ventana (FancyZones, maximizar…), la cámara va sola al zoom nuevo.
  useEffect(() => {
    const cambiar = (): void => {
      setMedidas((m) => {
        const n = medidas(window.innerWidth, window.innerHeight)
        return n.lupa === m.lupa && n.base === m.base ? m : n
      })
      repintar()
    }
    window.addEventListener('resize', cambiar)
    return () => window.removeEventListener('resize', cambiar)
  }, [repintar])

  // Mientras falte Claude Code: se vuelve a mirar al volver a la ventana y cada medio minuto
  // (con la bienvenida abierta lo mira ella, más a menudo). Cuando aparece, se clasifica lo pendiente.
  const claudeListo = !!claude?.encontrado && !!claude.sesion
  const faltaClaude = usarClaude && !!claude && !claudeListo
  useEffect(() => {
    if (!faltaClaude || bienvenida) return
    const mirar = (): void => {
      window.brain.claude.estado().then(setClaude, () => undefined)
    }
    const reloj = setInterval(mirar, 30_000)
    window.addEventListener('focus', mirar)
    return () => {
      clearInterval(reloj)
      window.removeEventListener('focus', mirar)
    }
  }, [faltaClaude, bienvenida])
  const antesListo = useRef<boolean | null>(null)
  useEffect(() => {
    if (claude === null) return
    if (antesListo.current === false && claudeListo && usarClaude) window.brain.clasificar.empezar().catch(() => undefined)
    antesListo.current = claudeListo
  }, [claude, claudeListo, usarClaude])
  const cerrarBienvenida = useCallback((): void => {
    setBienvenida(false)
    window.brain.ajustes.verBienvenida().catch(() => undefined)
  }, [])
  // Apaga Claude; el tutorial sigue con la ventana siguiente (Google Calendar, Telegram).
  const sinClaude = useCallback((): void => {
    window.brain.ajustes.ponerUsarClaude(false).catch(() => undefined)
  }, [])

  // Atajos de la galaxia; no cuando se escribe en un cuadro de texto.
  useEffect(() => {
    const tecla = (e: KeyboardEvent): void => {
      // Con la bienvenida delante, la red de detrás no se mueve; Esc la cierra (19/12: solo funcionaba con el foco dentro).
      if (bienvenida) {
        if (e.key === 'Escape') {
          e.preventDefault()
          cerrarBienvenida()
        }
        return
      }
      if ((e.ctrlKey && e.key.toLowerCase() === 'f') || (e.key === '/' && !escribiendo(e))) {
        e.preventDefault()
        buscador.current?.focus()
        buscador.current?.select()
        return
      }
      if (escribiendo(e) || e.ctrlKey || e.altKey || e.metaKey) return
      if (e.key === '+' || e.key === '=') zoom(PASO_ZOOM)
      else if (e.key === '-') alejar()
      else if (e.key === '0') encuadrar()
      else if (e.key === 'ArrowRight') pasar(1)
      else if (e.key === 'ArrowLeft') pasar(-1)
      else if (e.key === 'Escape') {
        if (ajustes) setAjustes(false)
        else if (manual) setManual(false)
        else if (papelera) setPapelera(false)
        else if (abierta) setAbierta(null)
        else if (sel) setSel(null)
        else if (verHistorial) cerrarHistorial()
        else if (modo === 'lista') setModo('galaxia')
        else if (estado.current.foco || estado.current.subfoco) alejar()
      } else return
      e.preventDefault()
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [zoom, alejar, encuadrar, pasar, enfocar, sel, ajustes, manual, papelera, verHistorial, cerrarHistorial, modo, ramas, abierta, bienvenida, cerrarBienvenida])

  // El menú de una categoría se cierra con un clic fuera, Esc o la rueda.
  useEffect(() => {
    if (!menuTema) return
    const cerrar = (): void => {
      setMenuTema(null)
      setErrorMenu(null)
    }
    const fuera = (e: MouseEvent): void => {
      if (!menu.current?.contains(e.target as Node)) cerrar()
    }
    const tecla = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      e.preventDefault()
      cerrar()
    }
    document.addEventListener('mousedown', fuera)
    window.addEventListener('keydown', tecla, true)
    window.addEventListener('wheel', cerrar, { passive: true })
    return () => {
      document.removeEventListener('mousedown', fuera)
      window.removeEventListener('keydown', tecla, true)
      window.removeEventListener('wheel', cerrar)
    }
  }, [menuTema !== null]) // eslint-disable-line react-hooks/exhaustive-deps

  const abrirMenuTema = (id: string, x: number, y: number, rama?: string): void => {
    setErrorMenu(null)
    setMenuTema({ id, x: Math.min(x, window.innerWidth - 280), y: Math.min(y, window.innerHeight - 150), confirmar: false, ...(rama ? { rama } : {}) })
  }
  /** El clic derecho en un nodo o un hexágono: su menú, con Acercar y Borrar. */
  const abrirMenuCosa = (e: React.MouseEvent, tipo: 'nodo' | 'hex', id: string, abrir: () => void): void => {
    e.preventDefault()
    e.stopPropagation()
    setErrorMenu(null)
    setMenuTema({ id, x: Math.min(e.clientX, window.innerWidth - 280), y: Math.min(e.clientY, window.innerHeight - 150), confirmar: false, cosa: { tipo, abrir } })
  }
  /** El simbolito del centro de una categoría o rama: abre su menú junto a él. */
  const abrirMenuDesde = (e: React.MouseEvent | React.KeyboardEvent, id: string, rama?: string): void => {
    e.stopPropagation()
    const r = (e.currentTarget as Element).getBoundingClientRect()
    abrirMenuTema(id, r.right + 6, r.top + r.height / 2, rama)
  }
  /** Un fallo al borrar con el menú ya cerrado: sale como aviso, arriba. */
  const falloAlBorrar = (e: unknown): void => setClas({ fase: 'error', mensaje: e instanceof Error ? e.message : String(e) })

  const borrarSubtema = async (temaId: string, rama: RamaEnEscena): Promise<void> => {
    setMenuTema(null)
    try {
      await despedir([rama.id])
      await window.brain.temas.borrarSubtema(temaId, rama.sub, rama.notas)
    } catch (e) {
      falloAlBorrar(e)
    }
  }

  /** Los nexos que se quedan sin ningún nodo si se van estos: se borran con ellos. */
  const nexosQueSeVan = (notas: string[]): string[] => {
    const van = new Set(notas)
    return (galaxia.sintesis ?? []).filter((x) => x.de.length > 0 && x.de.every((n) => van.has(n))).map((x) => x.id)
  }

  /**
   * Que se despidan en la red (20/12): sus líneas se apagan una a una, parpadean y se deshacen donde están.
   * Se resuelve cuando ya no se ven, para borrarlos entonces. Lo que no está a la vista (o con la red quieta
   * o en la lista) no espera. Lo que sigue por bloqueado no se despide.
   */
  const despedir = (ids: string[], escalon = 0.14, calma = false, retraso = 0, lento = 1): Promise<void> => {
    if (!calma) for (const id of ids) despedidosAMano.current.set(id, performance.now())
    if (quieto.current || estado.current.modo === 'lista') return Promise.resolve()
    const t = reloj.current.t
    // Al ocultar (calma), a destiempo: cada cosa un poco antes o después de su turno.
    let at = t + retraso
    const turnos = ids.map((_, k) => (calma ? ((at += k === 0 ? 0 : escalon * (0.4 + Math.random() * 1.2)), at) : t + k * escalon))
    const esperas = ids.flatMap((id, k) => {
      const sitio = sitiosDeshacer.current.get(id)
      // Al ocultar (calma), lo bloqueado también se va: solo es vista.
      if (!sitio || despedidas.current.some((d) => d.id === id) || (!calma && galaxia.sintesis?.some((x) => x.id === id && x.bloqueada))) return []
      return [
        new Promise<void>((listo) => {
          despedidas.current.push({ id, ...sitio, t0: turnos[k], lineas: new Map(), motas: null, listo, hecho: false, calma, lento })
          // Por si la red deja de pintarse (la ventana escondida): que el borrado no se quede esperando.
          setTimeout(listo, 9000 * lento + (turnos[k] - t) * 1000)
        })
      ]
    })
    return Promise.all(esperas).then(() => undefined)
  }

  despedirRef.current = despedir

  const borrarNodosDeRama = async (temaId: string, subId: string, notas: string[]): Promise<void> => {
    setMenuTema(null)
    const seVan = galaxia.ideas.filter((i) => notas.includes(i.id) && i.temas.length === 1 && !i.bloqueada).map((i) => i.id)
    if (sel && seVan.includes(sel)) setSel(null)
    // Con algún nodo bloqueado, la subcategoría sigue con él: solo se despide lo que se va.
    const queda = galaxia.ideas.some((i) => notas.includes(i.id) && i.bloqueada)
    try {
      await despedir([...seVan, ...nexosQueSeVan(seVan), ...(queda ? [] : esc.ramas.filter((r) => r.tema === temaId && r.sub === subId).map((r) => r.id))])
      await window.brain.temas.borrarNodosDeRama(temaId, subId, notas)
    } catch (e) {
      falloAlBorrar(e)
    }
  }

  const borrarTema = async (id: string): Promise<void> => {
    setMenuTema(null)
    const seVan = galaxia.ideas.filter((i) => i.temas.length === 1 && i.temas[0] === id && !i.bloqueada).map((i) => i.id)
    if (sel && seVan.includes(sel)) setSel(null)
    // Una categoría con nodos bloqueados sigue solo con ellos: entonces ella no se despide, solo lo que se va.
    const queda = galaxia.ideas.some((i) => i.temas.includes(id) && i.bloqueada)
    try {
      await despedir([...seVan, ...nexosQueSeVan(seVan), ...(queda ? [] : [...esc.ramas.filter((r) => r.tema === id).map((r) => r.id), id])])
      await window.brain.temas.borrar(id)
      if (estado.current.foco === id) enfocar(null)
    } catch (e) {
      falloAlBorrar(e)
    }
  }

  const temaFoco = galaxia.temas.find((x) => x.id === foco)
  const ramaFoco = subfoco?.tipo === 'rama' ? esc.ramas.find((r) => r.id === subfoco.id) : undefined
  const sintesisAbierta = abierta ? (galaxia.sintesis?.find((s) => s.id === abierta) ?? null) : null

  return (
    <div className="galaxia">
      <svg
        ref={lienzo}
        className={arrastrando ? 'arrastrando' : undefined}
        viewBox={`0 0 ${ANCHO} ${ALTO}`}
        preserveAspectRatio="xMidYMid meet"
        role="group"
        aria-label={t('Red de nodos')}
        onPointerMove={alMover}
        onPointerDown={alPulsar}
        onPointerUp={alSoltar}
        onPointerCancel={alSoltar}
        onPointerLeave={() => {
          puntero.current = null
          bajoRaton.current = null
        }}
        onWheel={alRodar}
      >
        {/* El brillo de los nodos (16/12: «demasiado grande y plano; un glow coqueto»): un degradado por
            color, intenso en el centro y que se apaga enseguida. */}
        <defs>
          {[...new Set([...galaxia.temas.map((t) => t.color), '#5d5d66'])].map((c) => (
            <radialGradient key={c} id={brilloDe(c)}>
              <stop offset="0" stopColor={c} stopOpacity={0.85} />
              <stop offset="0.22" stopColor={c} stopOpacity={0.5} />
              <stop offset="0.5" stopColor={c} stopOpacity={0.16} />
              <stop offset="1" stopColor={c} stopOpacity={0} />
            </radialGradient>
          ))}
        </defs>
        <g aria-hidden="true" transform={esc.polvo}>
          <g transform={giroPolvo(esc.giro)}>
            <Polvo />
          </g>
        </g>

        {/* Los círculos de las categorías alrededor de la calavera (15/12): se abren hacia fuera al llenarse. */}
        {modo === 'galaxia' && (
          <g aria-hidden="true" style={{ pointerEvents: 'none' }}>
            {esc.circulos.map((c, i) => (
              <ellipse key={i} cx={esc.sol.x} cy={esc.sol.y} rx={c.rx} ry={c.ry} fill="none" stroke="#d8d8e0" strokeOpacity={0.12} />
            ))}
          </g>
        )}

        {/* Cada línea, por su categoría y no por su puesto (22/12): al ocultar una, la siguiente heredaba la apagada y parpadeaba. */}
        {esc.rayos.map((r) => (
          <line key={r.tema} x1={r.x1} y1={r.y1} x2={r.x2} y2={r.y2} stroke={r.color} strokeWidth="1.2" style={conLuz({ strokeOpacity: abierta || sel ? r.op * 0.15 : r.op, transition: 'stroke-opacity .6s ease' }, luz(`rayo:${r.tema}`, r.tema), 'strokeOpacity')} />
        ))}

        <g
          className="pinchable"
          role="button"
          tabIndex={0}
          aria-label={t('Encuadrar toda la red')}
          onClick={encuadrar}
          onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && encuadrar()}
          transform={`translate(${esc.sol.x.toFixed(1)} ${esc.sol.y.toFixed(1)}) scale(${esc.solEscala.toFixed(3)})`}
        >
          {/* Sin rótulo al pasar el ratón (lo pidió él): los créditos de la calavera van en el README. */}
          {/* Recortada con la mandíbula entera (19/12, él: «se corta por debajo»): el mismo tamaño y sitio que antes, con más borde. */}
          <image href={calavera} x={-87.64} y={-89.29} width={175.27} height={178.57} style={{ mixBlendMode: 'screen' }} />
        </g>

        {/* Las ramas: de cada categoría a sus subcategorías con bastantes notas (15/12). */}
        {esc.ramas.map((r) => {
          const mx = (r.desde.x + r.x) / 2 + (r.desde.y - r.y) * 0.12
          const my = (r.desde.y + r.y) / 2 + (r.x - r.desde.x) * 0.12
          return (
            <path
              key={r.id}
              d={`M${r.desde.x.toFixed(1)} ${r.desde.y.toFixed(1)} Q${mx.toFixed(1)} ${my.toFixed(1)} ${r.x.toFixed(1)} ${r.y.toFixed(1)}`}
              fill="none"
              stroke={r.color}
              strokeWidth={1.5}
              aria-hidden="true"
              style={conLuz({ strokeOpacity: (abierta || sel ? 0.12 : 0.5) * r.o, transition: 'stroke-opacity .6s ease' }, luz(`rama:${r.id}`, r.id, r.tema), 'strokeOpacity')}
            />
          )
        })}
        {esc.ramas.map((r) => (
          <g
            key={r.id}
            className="pinchable"
            role="button"
            tabIndex={0}
            aria-label={estaDentro(r.tema, r.id) ? t('Salir de {nombre}', { nombre: r.nombre }) : t('Acercar a {nombre}', { nombre: r.nombre })}
            data-nodo={`tema:${r.tema}`}
            onClick={() => pulsarRama(r.tema, r.id)}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && pulsarRama(r.tema, r.id)}
            transform={`translate(${r.x.toFixed(1)} ${r.y.toFixed(1)}) scale(${lupa.toFixed(3)})`}
            style={{ opacity: r.o, transition: 'opacity .6s ease' }}
          >
            <circle r={22} fill="#ffffff" fillOpacity={0} />
          </g>
        ))}

        {esc.lineas.filter((l) => !l.idea || enEscena.has(l.idea)).map((l) => (
          <line key={`${l.idea}|${l.tema}`} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} stroke={l.color} strokeWidth="1" style={conLuz({ strokeOpacity: abierta || (sel && l.idea !== sel) ? l.op * 0.12 : l.op, transition: 'stroke-opacity .6s ease' }, luz(`linea:${l.idea}`, l.idea), 'strokeOpacity')} />
        ))}

        {/* La red: los hilos entre notas, curvos y punteados, por encima de las rectas de los temas. */}
        {modo === 'galaxia' &&
          entreNexos &&
          hilosPintados.map((h) => {
            // Con el ratón en uno de «Unido a», su hilo con el nodo de la tarjeta se enciende (18/12, él).
            // Por sus puntas: la de una nota plegada es su hexágono, que lleva una sola línea por pareja.
            const ce = hiloEncendido ? punta(hiloEncendido)?.clave : undefined
            const cv = ideaVista ? punta(ideaVista.id)?.clave : undefined
            const luz = !!ce && !!cv && ((h.ca === ce && h.cb === cv) || (h.cb === ce && h.ca === cv))
            return (
              <path
                key={h.clave}
                d={h.d}
                fill="none"
                stroke={luz ? '#ffffff' : '#e6e6ea'}
                strokeWidth={luz ? 2.2 : h.activo ? 1.3 : 1}
                strokeDasharray="3 4"
                strokeLinecap="round"
                className={luz ? 'hilo-encendido' : undefined}
                style={conLuz({ strokeOpacity: luz ? 1 : h.op, transition: 'stroke-opacity .25s ease, stroke-width .25s ease' }, luzDe(h.clave, h.a, h.b, h.ca, h.cb), 'strokeOpacity')}
                aria-hidden="true"
              />
            )
          })}
        {modo === 'galaxia' &&
          entreNexos &&
          sintesisVisibles.map((s) =>
            s.curvas.map(({ d, nota }, k) => (
              <path
                key={`${s.id}-${k}`}
                d={d}
                fill="none"
                stroke={ORO}
                strokeWidth={2}
                strokeDasharray="0 5"
                strokeLinecap="round"
                style={conLuz({ strokeOpacity: s.abierta ? 0.9 : abierta ? 0.06 : sel ? (nota === sel ? 0.7 : 0.06) : 0.35, transition: 'stroke-opacity .4s ease' }, luz(`${s.id}-${k}`, s.id, nota), 'strokeOpacity')}
                aria-hidden="true"
              />
            ))
          )}

        {esc.temas.map((x) => (
          <g
            key={x.id}
            className="pinchable"
            role="button"
            tabIndex={0}
            aria-label={foco === x.id ? t('Volver a toda la red') : t('Acercar a {nombre}', { nombre: x.nombre })}
            aria-haspopup="menu"
            data-nodo={`tema:${x.id}`}
            onClick={() => pulsarTema(x.id)}
            onContextMenu={(e) => {
              e.preventDefault()
              abrirMenuTema(x.id, e.clientX, e.clientY)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') pulsarTema(x.id)
              else if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
                e.preventDefault()
                const r = e.currentTarget.getBoundingClientRect()
                abrirMenuTema(x.id, r.left + r.width / 2, r.top + r.height / 2)
              }
            }}
            style={{ opacity: x.o, transition: 'opacity .6s ease' }}
          >
            <g transform={`translate(${x.x.toFixed(1)} ${x.y.toFixed(1)}) scale(${lupa.toFixed(3)})`}>
              <circle r={30} fill="#ffffff" fillOpacity={0} />
              {/* Invisible: para que el nombre se siga pudiendo pulsar; el que se ve va encima de las notas. */}
              <text y={-16} fill="transparent" textAnchor="middle" className="rotulo-tema hueco" aria-hidden="true">
                {x.nombre.toLocaleUpperCase('es-ES')}
              </text>
            </g>
          </g>
        ))}

        {esc.ideas.filter((n) => enEscena.has(n.id)).map((n, i) => (
          <g
            key={n.id}
            className="pinchable"
            data-nodo={n.id}
            role="button"
            tabIndex={0}
            aria-label={textoDeNodo.get(n.id) || t('Nodo de voz')}
            transform={`translate(${n.x.toFixed(1)} ${n.y.toFixed(1)}) scale(${lupa.toFixed(3)})`}
            onClick={() => pulsarNota(n.id)}
            onContextMenu={(e) => abrirMenuCosa(e, 'nodo', n.id, () => acercarANodo(n.id))}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && pulsarNota(n.id)}
            style={conLuz({ opacity: encendida === n.id || hiloEncendido === n.id ? 1 : n.o, transition: 'opacity .6s ease' }, vida(n.id))}
          >
            {(encendida === n.id || hiloEncendido === n.id) && (
              <g className="encendida" aria-hidden="true">
                <circle r={24} fill={`url(#${brilloDe(n.color)})`} opacity={0.8} />
                <circle r={10} fill="none" stroke={n.color} strokeOpacity={0.8} strokeWidth={1.1} />
              </g>
            )}
            {!n.hecha && <circle r={n.fijada ? 15 : 12} fill={`url(#${brilloDe(n.color)})`} style={{ opacity: n.fijada ? 1 : 0.75, transition: 'opacity 1s ease' }} />}
            {/* Para pinchar: el mismo tamaño que tenía el halo de antes, sin verse. */}
            <circle r={14} fill="#ffffff" fillOpacity={0} />
            <circle
              className="punto"
              r={n.fijada ? n.r + 1.5 : n.r}
              fill={n.color}
              style={{ animation: n.hecha ? undefined : `tw 4.5s ease-in-out ${((i * 0.7) % 4.5).toFixed(1)}s infinite`, transition: 'fill 1s ease' }}
            />
            {/* Fijado (19/12, «Chincheta que protege»): un anillo dorado, para verlo de un vistazo (sin chincheta en el nodo, él). */}
            {n.fijada && <circle className="marca-fijada" r={n.r + 5} fill="none" stroke={DORADO_FIJADA} strokeWidth={1.4} aria-hidden="true" />}
            {/* Bloqueado (19/12): un candado pequeño arriba a la izquierda, por fuera del anillo del pin; a la derecha
                van el ✓ de hecho y la marca de voz, que lo tapaban. */}
            {n.bloqueada && (
              <g className="marca-bloqueada" aria-hidden="true" transform={`translate(${(-iconoAparte(n)).toFixed(1)} ${(-iconoAparte(n)).toFixed(1)}) scale(0.36) translate(-12 -14)`}>
                <path d={ARCO_CANDADO} fill="none" stroke="#d4d4da" strokeWidth={2.6} strokeLinecap="round" />
                <path d={CUERPO_CANDADO} fill="#d4d4da" stroke="#0b0b0d" strokeWidth={1.4} />
              </g>
            )}
            {/* Con un aviso por saltar (19/12, «Recordatorios por voz»): un reloj abajo a la izquierda, como el
                candado arriba. Solo es una marca; la fecha se cambia en la tarjeta. */}
            {n.alarma && (
              <g className="marca-alarma" aria-hidden="true" transform={`translate(${(-iconoAparte(n)).toFixed(1)} ${iconoAparte(n).toFixed(1)}) scale(0.8) translate(-5.5 -6.2)`}>
                <path d={ESFERA_RELOJ} fill="#d4d4da" stroke="#0b0b0d" strokeWidth={0.9} />
                <path d={AGUJAS_RELOJ} fill="none" stroke="#0b0b0d" strokeWidth={1.2} strokeLinecap="round" strokeLinejoin="round" />
              </g>
            )}
            {sel === n.id && <circle r={n.fijada ? n.r + 8.5 : 9} fill="none" stroke="#e6e6ea" strokeWidth={1.2} />}
          </g>
        ))}
        {/* El circulito del centro de cada categoría y rama, donde se cruzan sus líneas: un clic acerca (o, ya dentro, aleja); el derecho abre su menú. */}
        {[...esc.temas.map((x) => ({ clave: x.id, tema: x.id, rama: undefined as string | undefined, nombre: x.nombre, color: x.color, x: x.x, y: x.y, o: x.o, r: 4 })), ...esc.ramas.map((r) => ({ clave: r.id, tema: r.tema, rama: r.id, nombre: r.nombre, color: r.color, x: r.x, y: r.y, o: r.o, r: 3.5 }))].map((m) => (
          <g
            key={`menu-${m.clave}`}
            className="pinchable simbolito"
            role="button"
            tabIndex={0}
            aria-label={estaDentro(m.tema, m.rama) ? t('Salir de {nombre}', { nombre: m.nombre }) : t('Acercar a {nombre}', { nombre: m.nombre })}
            aria-haspopup="menu"
            data-nodo={`tema:${m.tema}`}
            onClick={(e) => {
              e.stopPropagation()
              if (m.rama) pulsarRama(m.tema, m.rama)
              else pulsarTema(m.tema)
            }}
            onContextMenu={(e) => {
              e.preventDefault()
              abrirMenuDesde(e, m.tema, m.rama)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                if (m.rama) pulsarRama(m.tema, m.rama)
                else pulsarTema(m.tema)
              } else if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
                e.preventDefault()
                abrirMenuDesde(e, m.tema, m.rama)
              }
            }}
            transform={`translate(${m.x.toFixed(1)} ${m.y.toFixed(1)}) scale(${lupa.toFixed(3)})`}
            style={conLuz({ opacity: m.o, transition: 'opacity .6s ease' }, vida(m.clave))}
          >
            <circle r={14} fill="#ffffff" fillOpacity={0} />
            {m.clave === sitioEncendido && (
              <g className="encendida" aria-hidden="true">
                <circle r={18} fill={m.color} fillOpacity={0.18} />
                <circle r={9} fill="none" stroke={m.color} strokeWidth={1.4} />
              </g>
            )}
            <circle r={m.r} fill="#0b0b0d" stroke={m.color} strokeOpacity={0.75} strokeWidth={1.2} />
          </g>
        ))}
        {/* El check de las hechas, aparte: el punto está apagado, el check no. Debajo de los nombres y los hexágonos (19/12, él: «que no tapen nada»). */}
        {esc.ideas
          .filter((n) => n.hecha && enEscena.has(n.id))
          .map((n) => (
            <g key={n.id} aria-hidden="true" transform={`translate(${(n.x + iconoAparte(n) * lupa).toFixed(1)} ${(n.y - iconoAparte(n) * lupa).toFixed(1)}) scale(${lupa.toFixed(3)})`} style={{ opacity: Math.min(1, n.o / APAGADA) }}>
              <g className="check-hecha">
                <path d="M-3.6 0.1 -1.1 2.6 3.7 -2.5" stroke={VERDE_HECHA} strokeWidth={1.9} fill="none" strokeLinecap="round" strokeLinejoin="round" />
              </g>
            </g>
          ))}
        {/* Los nombres de los temas, encima de sus notas: que ninguna los tape al girar. */}
        <g aria-hidden="true" style={{ pointerEvents: 'none' }}>
          {esc.temas.map((x) => (
            <text
              key={x.id}
              transform={`translate(${x.x.toFixed(1)} ${x.y.toFixed(1)}) scale(${lupa.toFixed(3)})`}
              y={-16}
              fill={x.color}
              textAnchor="middle"
              className="rotulo-tema"
              style={conLuz({ opacity: x.o, transition: 'opacity .6s ease' }, vida(x.id))}
            >
              {x.nombre.toLocaleUpperCase('es-ES')}
            </text>
          ))}
          {esc.ramas.map((r) => (
            <text
              key={r.id}
              transform={`translate(${r.x.toFixed(1)} ${r.y.toFixed(1)}) scale(${lupa.toFixed(3)})`}
              y={-14}
              fill={r.color}
              textAnchor="middle"
              className="rotulo-subtema"
              style={conLuz({ opacity: r.o, transition: 'opacity .6s ease' }, conectandose.has(r.tema) ? vida(r.tema) : vida(r.id))}
            >
              {enFrase(r.nombre)}
            </text>
          ))}
        </g>
        {/* Ideas esperando en otras notas: puntitos tenues alrededor. */}
        {brotes.map((b) => (
          <circle key={b.clave} cx={b.x} cy={b.y} r={1.8 * lupa} fill={b.color} style={{ opacity: 0.55 * Math.min(1, b.o) }} aria-hidden="true" />
        ))}
        {/* Las ideas que propone Claude: brotan de su nota, tenues, hasta que se aceptan. */}
        {ramasPintadas && (
          <g aria-hidden="true">
            {ramasPintadas.cargando && <circle className="pensando-anillo" cx={ramasPintadas.origen.x} cy={ramasPintadas.origen.y} r={16 * lupa} fill="none" stroke={ramasPintadas.color} strokeWidth={1.2} />}
            {ramasPintadas.puntos.map((p, k) => (
              <g key={k} className="rama">
                <line x1={ramasPintadas.origen.x} y1={ramasPintadas.origen.y} x2={p.x} y2={p.y} stroke={ramasPintadas.color} strokeOpacity={0.5} strokeDasharray="2 4" />
                <g transform={`translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) scale(${lupa.toFixed(3)})`}>
                  <circle r={5.5} fill="#0b0b0d" stroke={ramasPintadas.color} strokeOpacity={0.85} strokeDasharray="2 2" />
                  <text x={p.x >= ramasPintadas.origen.x ? 11 : -11} y={4} textAnchor={p.x >= ramasPintadas.origen.x ? 'start' : 'end'} className="rotulo-rama">
                    {acortar(p.texto)}
                  </text>
                </g>
              </g>
            ))}
          </g>
        )}
        {/* Las líneas doradas entre uniones, y las de cada unión de uniones a las suyas. */}
        {entreNexos &&
          cumbresPintadas.map((c) =>
            c.hijas.map((h, k) => (
              <line
                key={`${c.id}-${k}`}
                x1={c.x}
                y1={c.y}
                x2={h.x}
                y2={h.y}
                stroke={ORO}
                strokeWidth={2}
                strokeDasharray="0 5"
                strokeLinecap="round"
                aria-hidden="true"
                style={conLuz({ strokeOpacity: c.abierta ? 0.9 : abierta || sel ? 0.06 : 0.45 * c.o, transition: 'stroke-opacity .4s ease' }, luz(`${c.id}-${k}`, c.id, c.idsHijas[k]), 'strokeOpacity')}
              />
            ))
          )}
        {entreNexos &&
          cumbresPintadas.map(
            (c) =>
              c.alTema && (
                <path
                  key={`${c.id}-tema`}
                  d={c.alTema}
                  fill="none"
                  stroke={ORO}
                  strokeWidth={2}
                  strokeDasharray="0 5"
                  strokeLinecap="round"
                  aria-hidden="true"
                  style={conLuz({ strokeOpacity: c.abierta ? 0.9 : abierta || sel ? 0.06 : 0.35 * c.o, transition: 'stroke-opacity .4s ease' }, luz(`${c.id}-tema`, c.id), 'strokeOpacity')}
                />
              )
          )}
        {enlacesPintados.map((e) => (
          <line key={e.clave} aria-hidden="true" x1={e.x1} y1={e.y1} x2={e.x2} y2={e.y2} stroke={ORO} strokeWidth={1.5} style={conLuz({ opacity: e.op, transition: 'opacity .4s ease' }, luz(e.clave, ...e.clave.split('|')))} />
        ))}
        {cumbresPintadas.map((s) => (
          <g
            key={s.id}
            className="pinchable"
            data-nodo={s.id}
            role="button"
            tabIndex={0}
            aria-label={s.guarda > 0 ? tn(s.guarda, 'Supernexo: {titulo}, {n} nexo dentro', 'Supernexo: {titulo}, {n} nexos dentro', { titulo: s.titulo }) : t('Supernexo: {titulo}', { titulo: s.titulo })}
            onClick={() => pulsarHex(s.id, s, notasDeCumbre(s.id), s.marco)}
            onContextMenu={(e) => abrirMenuCosa(e, 'hex', s.id, () => pulsarHex(s.id, s, notasDeCumbre(s.id), s.marco))}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && pulsarHex(s.id, s, notasDeCumbre(s.id), s.marco)}
            transform={`translate(${s.x.toFixed(1)} ${s.y.toFixed(1)}) scale(${lupa.toFixed(3)})`}
            style={conLuz({ opacity: s.o, transition: 'opacity .6s ease' }, vida(s.id))}
          >
            <circle r={34} fill={ORO} fillOpacity={s.abierta ? 0.2 : s.fijada ? 0.18 : 0.12} />
            <circle r={24} fill="none" stroke={ORO} strokeOpacity={0.6} strokeWidth={1.2} strokeDasharray="3 4" />
            {/* Fijado y bloqueado (20/12, él: «no veo feedback en la red»), como un nexo: el anillo dorado por fuera y el
                candado arriba a la izquierda, frente a su ✓. Antes el supernexo no los pintaba. */}
            {s.fijada && <circle className="marca-fijada" r={36} fill="none" stroke={DORADO_FIJADA} strokeWidth={1.6} aria-hidden="true" />}
            {s.bloqueada && (
              <g className="marca-bloqueada" aria-hidden="true" transform="translate(-22 -22)">
                <circle r={8} fill="#0b0b0d" stroke="#d4d4da" strokeOpacity={0.7} />
                <g transform="scale(0.42) translate(-12 -13)">
                  <path d={ARCO_CANDADO} fill="none" stroke="#d4d4da" strokeWidth={2.6} strokeLinecap="round" />
                  <path d={CUERPO_CANDADO} fill="#d4d4da" />
                </g>
              </g>
            )}
            <polygon points={HEXAGONO} fill={ORO} transform={s.abierta ? 'scale(1.75)' : 'scale(1.5)'} />
            {s.proyecto && <circle className="anillo-proyecto" r={30} fill="none" stroke={ORO} strokeOpacity={0.75} strokeWidth={1.3} strokeDasharray="4 4" />}
            {/* Cuántos nexos guarda dentro, absorbidos (19/12). */}
            {s.guarda > 0 && (
              <text key={s.guarda} y={5} textAnchor="middle" className="cuenta-nexo cuenta-todo late" aria-hidden="true">
                {s.guarda}
              </text>
            )}
            {/* Acabado: todas sus piezas lo están (19/12). */}
            {s.acabado && (
              <g className="marca-terminado" transform="translate(22 -22)" aria-hidden="true">
                <circle r={7} fill="#0b0b0d" stroke={ORO} strokeOpacity={0.7} />
                <path d="M-3 0.2 l2 2 3.6 -4" fill="none" stroke={ORO} strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" />
              </g>
            )}
            {s.app && (
              <g className="marca-app" transform="translate(22 -22)" aria-hidden="true">
                <rect x={-11} y={-7} width={22} height={14} rx={4} fill="#0b0b0d" stroke={ORO} strokeOpacity={0.7} />
                <path d="M-4.5 -2.6 l-3 2.6 3 2.6 M4.5 -2.6 l3 2.6 -3 2.6 M1.3 -4 l-2.6 8" strokeWidth={1.2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
              </g>
            )}
            {(() => {
              const r = rotuloEn(s.id, 40, 40)
              return (
                <text x={r.x} y={r.y} textAnchor={r.ancla} className="rotulo-sintesis rotulo-cumbre" style={{ opacity: r.o, transition: 'opacity .3s ease' }}>
                  {acortar(s.titulo, 26).toLocaleUpperCase('es-ES')}
                </text>
              )
            })()}
          </g>
        ))}
        {/* Absorbiendo (16/12): los nodos vuelan uno tras otro hacia su hexágono, cada vez más deprisa, y se apagan al entrar. */}
        {modo === 'galaxia' &&
          Object.entries(absorciones.current).flatMap(([id, a]) => {
            const hex = hexDe.get(id) ?? cumbresSitios.current.get(id)
            if (!a.plegar || !hex) return []
            return a.fantasmas.flatMap((f, k) => {
              const q = Math.min(1, Math.max(0, (reloj.current.t - a.t0 - k * ABSORBER_PASO) / ABSORBER))
              if (q >= 1) return []
              const e = q * q * q
              const x = f.x + (hex.x - f.x) * e
              const y = f.y + (hex.y - f.y) * e
              return [
                <g key={`absorbe-${f.id}`} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${(lupa * (1 - 0.7 * e)).toFixed(3)})`} opacity={1 - e * 0.85} aria-hidden="true" pointerEvents="none">
                  {f.hex ? (
                    <>
                      <circle r={22 * f.r} fill={ORO} fillOpacity={0.1} />
                      <polygon points={HEXAGONO} fill={ORO} transform={`scale(${f.r.toFixed(3)})`} />
                    </>
                  ) : (
                    <>
                      <circle r={14} fill={f.color} fillOpacity={0.1} />
                      <circle r={f.r} fill={f.color} />
                    </>
                  )}
                </g>
              ]
            })
          })}
        {/* Las síntesis: un hexágono dorado entre las notas de las que salen. */}
        {modo === 'galaxia' &&
          sintesisVisibles.map((s) => {
            const tam = s.tam
            return (
              <g
                key={s.id}
                className="pinchable"
                data-nodo={s.id}
                role="button"
                tabIndex={0}
                aria-label={s.guarda > 0 ? tn(s.guarda, 'Nexo: {titulo}, {n} nodo dentro', 'Nexo: {titulo}, {n} nodos dentro', { titulo: s.titulo }) : t('Nexo: {titulo}', { titulo: s.titulo })}
                onClick={() => pulsarHex(s.id, s, s.notas, s.marco)}
                onContextMenu={(e) => abrirMenuCosa(e, 'hex', s.id, () => pulsarHex(s.id, s, s.notas, s.marco))}
                onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && pulsarHex(s.id, s, s.notas, s.marco)}
                transform={`translate(${s.x.toFixed(1)} ${s.y.toFixed(1)}) scale(${lupa.toFixed(3)})`}
                style={conLuz({ opacity: s.o, transition: 'opacity .6s ease' }, vida(s.id))}
              >
                <circle r={22 * tam} fill={ORO} fillOpacity={s.abierta ? 0.18 : s.fijada ? 0.16 : 0.1} />
                <polygon points={HEXAGONO} fill={ORO} transform={`scale(${((s.abierta ? 1.2 : 1) * tam).toFixed(3)})`} />
                {/* Fijado (20/12, él), como un nodo: brilla más y lleva el anillo dorado, por fuera del de su desarrollo. */}
                {s.fijada && <circle className="marca-fijada" r={21 * tam} fill="none" stroke={DORADO_FIJADA} strokeWidth={1.6} aria-hidden="true" />}
                {/* Bloqueado (20/12, él): el candado arriba a la izquierda, frente al ✓ de concluido. */}
                {s.bloqueada && (
                  // En su círculo, como la ✓ de enfrente (20/12, él: «no veo feedback»): suelto se perdía en el brillo.
                  <g className="marca-bloqueada" aria-hidden="true" transform={`translate(${(-15 * tam).toFixed(1)} ${(-15 * tam).toFixed(1)})`}>
                    <circle r={7} fill="#0b0b0d" stroke="#d4d4da" strokeOpacity={0.7} />
                    <g transform="scale(0.36) translate(-12 -13)">
                      <path d={ARCO_CANDADO} fill="none" stroke="#d4d4da" strokeWidth={2.6} strokeLinecap="round" />
                      <path d={CUERPO_CANDADO} fill="#d4d4da" />
                    </g>
                  </g>
                )}
                {/* Cuántos nodos guarda dentro, para no olvidar lo que hay. */}
                {s.cuenta > 0 && (
                  <text key={s.cuenta} y={3.6} textAnchor="middle" className="cuenta-nexo late" aria-hidden="true">
                    {s.cuenta}
                  </text>
                )}
                {/* Una app que se puede desarrollar lleva su «</>»; una con proyecto, un anillo que gira. */}
                {/* Terminado (16/12): el anillo deja de girar y se cierra, con un ✓. */}
                {s.proyecto && !s.terminado && <circle className="anillo-proyecto" r={16 * tam} fill="none" stroke={ORO} strokeOpacity={0.75} strokeWidth={1.3} strokeDasharray="4 4" />}
                {/* Sus hitos (17/12): encima del anillo, un arco que se llena según las partes hechas. */}
                {s.proyecto && !s.terminado && s.avance > 0 && (
                  <circle className="avance-proyecto" r={16 * tam} fill="none" stroke={ORO} strokeWidth={2.6} strokeLinecap="round" pathLength={100} strokeDasharray={`${(s.avance * 100).toFixed(1)} 100`} transform="rotate(-90)" />
                )}
                {s.terminado && (
                  <>
                    <circle r={16 * tam} fill="none" stroke={ORO} strokeOpacity={0.75} strokeWidth={1.3} />
                    <g className="marca-terminado" transform={`translate(${(15 * tam).toFixed(1)} ${(-15 * tam).toFixed(1)})`} aria-hidden="true">
                      <circle r={7} fill="#0b0b0d" stroke={ORO} strokeOpacity={0.7} />
                      <path d="M-3 0.2 l2 2 3.6 -4" fill="none" stroke={ORO} strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" />
                    </g>
                  </>
                )}
                {s.app && (
                  <g className="marca-app" transform={`translate(${(15 * tam).toFixed(1)} ${(-15 * tam).toFixed(1)})`} aria-hidden="true">
                    <rect x={-11} y={-7} width={22} height={14} rx={4} fill="#0b0b0d" stroke={ORO} strokeOpacity={0.7} />
                    <path d="M-4.5 -2.6 l-3 2.6 3 2.6 M4.5 -2.6 l3 2.6 -3 2.6 M1.3 -4 l-2.6 8" strokeWidth={1.2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
                  </g>
                )}
                {(() => {
                  const r = rotuloEn(s.id, 17 * tam, 22.5 * tam)
                  return (
                <text x={r.x} y={r.y} textAnchor={r.ancla} className="rotulo-sintesis" style={{ opacity: r.o, transition: 'opacity .3s ease' }}>
                  {acortar(s.titulo, 26).toLocaleUpperCase('es-ES')}
                </text>
                  )
                })()}
              </g>
            )
          })}
        {/* El icono de las notas de voz: a la derecha del punto, o a la izquierda si ya lleva el check. */}
        {esc.ideas
          .filter((n) => n.voz && enEscena.has(n.id))
          .map((n) => (
            <g
              key={n.id}
              aria-hidden="true"
              // Hecho y bloqueado: arriba a la izquierda está el candado, así que va abajo (19/12; ahí no hay reloj, que un hecho no avisa).
              transform={`translate(${(n.x + (n.hecha ? -1 : 1) * iconoAparte(n) * lupa).toFixed(1)} ${(n.y + (n.hecha && n.bloqueada ? 1 : -1) * iconoAparte(n) * lupa).toFixed(1)}) scale(${lupa.toFixed(3)})`}
              style={{ opacity: Math.min(1, n.o / (n.hecha ? APAGADA : 1)) }}
            >
              <circle r={7.5} fill="#0b0b0d" fillOpacity={0.85} />
              <path d="M-5 0h0M-2.5 -2.5v5M0 -4.5v9M2.5 -2v4M5 -0.5v1" stroke={n.gris ? '#b8b8c0' : n.color} strokeWidth={1.4} strokeLinecap="round" />
            </g>
          ))}
        {despedidas.current.map((d) => {
          // Hasta que se deshace, solo parpadea (en su sitio, con la red): aquí no hay nada que pintar.
          const u = reloj.current.t - seDeshace(d)
          if (u < 0 || d.calma) return null
          d.motas ??= motasDe(d)
          // El petardazo: un fogonazo que no crece y trozos que saltan y caen.
          const fogonazo = Math.max(0, 1 - u / 0.18)
          return (
            <g key={d.id} aria-hidden="true" transform={`translate(${d.x.toFixed(1)} ${d.y.toFixed(1)})`}>
              {fogonazo > 0 && <circle r={d.r + 6} fill="#ffffff" opacity={0.85 * fogonazo} />}
              {d.motas.map((m, k) => {
                const t = u - m.retraso
                const vive = PETARDO * m.fase
                if (t <= 0 || t >= vive) return null
                const x = m.x0 + m.vx * t
                const y = m.y0 + m.vy * t + 0.5 * 420 * t * t
                const o = 1 - Math.pow(t / vive, 2)
                return <rect key={k} x={(x - m.r / 2).toFixed(1)} y={(y - m.r / 2).toFixed(1)} width={m.r} height={m.r} fill={m.color} opacity={o} />
              })}
            </g>
          )
        })}
      </svg>

      <header className="barra">
        <div className={temaFoco ? 'marca con-tema' : 'marca'}>
          <Logo />
          <span className="nombre-app">
            BRAIN II
            <span className="version-app">v{__VERSION__}</span>
          </span>
          {temaFoco && (
            <>
              <span className="barra-sep">/</span>
              <span className="tema-foco">{temaFoco.nombre.toLocaleUpperCase('es-ES')}</span>
              {ramaFoco && (
                <>
                  <span className="barra-sep">/</span>
                  <span className="tema-foco">{ramaFoco.nombre.toLocaleUpperCase('es-ES')}</span>
                </>
              )}
              <button type="button" className="enlace" title={t('Toda la red')} onClick={() => enfocar(null)}>
                ←<span className="largo"> {t('Toda la red')}</span>
              </button>
            </>
          )}
        </div>
        <div className="acciones">
          <Actualizacion />
          {usarClaude && claudeListo && (
            <MedidorUso
              alAbrir={() => {
                setPapelera(false)
                setAjustes(true)
              }}
            />
          )}
          <Buscador
            ref={buscador}
            galaxia={galaxia}
            consulta={consulta}
            alCambiar={setConsulta}
            // Elegir en el buscador lleva al sitio, con zoom, como pincharlo en el lienzo (16/12).
            alElegirTema={(id, sub) => {
              setConsulta('')
              setSel(null)
              setAbierta(null)
              setDespejada(false)
              // Una subcategoría, a ella (19/12: iba solo a su categoría).
              const rama = sub ? escena({ galaxia: disp(galaxia), reloj: { ...reloj.current, abiertos: {} }, foco: id, camara: { x: CX, y: CY, z: 1 }, llegadas: {}, zoomRelativo: ZOOM_ENTRAR }).ramas.find((r) => r.sub === sub) : undefined
              if (rama) enfocarRama(id, rama.id)
              else enfocar(id)
            }}
            alElegirIdea={(id) => {
              setConsulta('')
              irAIdea(id)
            }}
            alElegirUnion={(id) => {
              setConsulta('')
              setDespejada(false)
              irANexo(id)
            }}
          />
          <Mostrar galaxia={cruda.current ?? galaxia} ocultas={categoriasOcultas} />
          <button
            type="button"
            className={modo === 'lista' ? 'rueda abierta' : 'rueda'}
            title={modo === 'lista' ? t('Ver la red') : t('Ver la lista')}
            aria-label={modo === 'lista' ? t('Ver la red') : t('Ver como lista')}
            aria-pressed={modo === 'lista'}
            onClick={() => setModo((v) => (v === 'lista' ? 'galaxia' : 'lista'))}
          >
            {modo === 'lista' ? (
              <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                <circle cx="8" cy="8" r="1.6" fill="currentColor" />
                <circle cx="3.2" cy="4" r="1.1" fill="currentColor" />
                <circle cx="12.6" cy="3.6" r="1.1" fill="currentColor" />
                <circle cx="12" cy="12.4" r="1.1" fill="currentColor" />
                <circle cx="3.6" cy="12" r="1.1" fill="currentColor" />
                <path d="M8 8 3.2 4M8 8l4.6-4.4M8 8l4 4.4M8 8l-4.4 4" stroke="currentColor" strokeWidth=".9" strokeOpacity=".6" />
              </svg>
            ) : (
              <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                <path d="M5.5 3.5h8M5.5 8h8M5.5 12.5h8" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" />
                <circle cx="2.6" cy="3.5" r="1" fill="currentColor" />
                <circle cx="2.6" cy="8" r="1" fill="currentColor" />
                <circle cx="2.6" cy="12.5" r="1" fill="currentColor" />
              </svg>
            )}
          </button>
          <button
            type="button"
            className={verHistorial ? 'rueda boton-historial abierta' : 'rueda boton-historial'}
            title={verHistorial ? t('Ocultar el historial') : t('Historial')}
            aria-label={t('Historial')}
            aria-expanded={verHistorial}
            onClick={() => (verHistorial ? cerrarHistorial() : setHistorial(true))}
          >
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
              <path d="M2.6 8a5.4 5.4 0 1 0 1.6-3.8M2.4 2.2v2.4h2.4M8 5v3.2l2.1 1.4" fill="none" stroke="currentColor" strokeWidth="1.15" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          <button
            type="button"
            className={papelera ? 'rueda boton-papelera abierta' : 'rueda boton-papelera'}
            title={t('Papelera')}
            aria-label={t('Papelera')}
            aria-expanded={papelera}
            onClick={() => {
              setAjustes(false)
              setManual(false)
              setPapelera((p) => !p)
            }}
          >
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
              <path d="M2.5 4h11M6.2 4V2.4h3.6V4M3.8 4l.8 9.6h6.8l.8-9.6M6.6 6.6v4.8M9.4 6.6v4.8" fill="none" stroke="currentColor" strokeWidth="1.15" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          <button
            type="button"
            className={manual ? 'rueda boton-manual abierta' : 'rueda boton-manual'}
            title={t('Cómo funciona')}
            aria-label={t('Cómo funciona BRAIN II')}
            aria-expanded={manual}
            onClick={() => {
              setAjustes(false)
              setPapelera(false)
              setManual((m) => !m)
            }}
          >
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
              <circle cx="8" cy="8" r="6.4" fill="none" stroke="currentColor" strokeWidth="1.15" />
              <path d="M8 7.2v4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
              <circle cx="8" cy="4.9" r=".85" fill="currentColor" />
            </svg>
          </button>
          <button type="button" className={ajustes ? 'rueda abierta' : 'rueda'} title={t('Ajustes')} aria-label={t('Ajustes')} aria-expanded={ajustes} onClick={() => {
              setPapelera(false)
              setManual(false)
              setAjustes((a) => !a)
            }}>
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
              <path d="M6.72 2.86L6.87 0.89L9.13 0.89L9.28 2.86A5.3 5.3 0 0 1 10.73 3.46L10.73 3.46L12.23 2.18L13.82 3.77L12.54 5.27A5.3 5.3 0 0 1 13.14 6.72L13.14 6.72L15.11 6.87L15.11 9.13L13.14 9.28A5.3 5.3 0 0 1 12.54 10.73L12.54 10.73L13.82 12.23L12.23 13.82L10.73 12.54A5.3 5.3 0 0 1 9.28 13.14L9.28 13.14L9.13 15.11L6.87 15.11L6.72 13.14A5.3 5.3 0 0 1 5.27 12.54L5.27 12.54L3.77 13.82L2.18 12.23L3.46 10.73A5.3 5.3 0 0 1 2.86 9.28L2.86 9.28L0.89 9.13L0.89 6.87L2.86 6.72A5.3 5.3 0 0 1 3.46 5.27L3.46 5.27L2.18 3.77L3.77 2.18L5.27 3.46A5.3 5.3 0 0 1 6.72 2.86Z" fill="none" stroke="currentColor" strokeWidth="1.15" strokeLinejoin="round" />
              <circle cx="8" cy="8" r="2.2" fill="none" stroke="currentColor" strokeWidth="1.15" />
            </svg>
          </button>
        </div>
      </header>

      {ajustes && (
        <Ajustes
          usarClaude={usarClaude}
          ocultarHechas={ocultarHechas}
          alCerrar={cerrarAjustes}
          alTutorial={() => {
            setAjustes(false)
            setInicioTutorial('claude')
            setBienvenida(true)
          }}
        />
      )}
      {bienvenida && <Bienvenida estado={claude} alEstado={setClaude} inicio={inicioTutorial} alCerrar={cerrarBienvenida} alSinClaude={sinClaude} />}
      {papelera && <Papelera alCerrar={cerrarPapelera} />}
      {manual && <Manual alCerrar={cerrarManual} />}
      {verHistorial && (
        <Historial
          galaxia={galaxia}
          enNexo={nexoDeNota}
          tandaVista={tandaVista?.fecha ?? null}
          alElegirIdea={(id) => {
            setTandaVista(null)
            irAIdea(id)
          }}
          alElegirTanda={(fecha, ids) => {
            if (!fecha) return setTandaVista(null)
            setTandaVista({ fecha, ids: new Set(ids) })
            setSel(null)
            setAbierta(null)
            setDespejada(false)
            // Toda de una categoría: a ella; si no, a la vista de todo el mapa.
            const suyas = galaxia.ideas.filter((i) => ids.includes(i.id))
            const tema = suyas[0]?.temas[0]
            enfocar(tema && suyas.every((i) => i.temas[0] === tema) ? tema : null)
          }}
          alElegirNexo={(id) => {
            setTandaVista(null)
            setDespejada(false)
            if (galaxia.sintesis?.some((s) => s.id === id)) irANexo(id)
          }}
          alCerrar={cerrarHistorial}
        />
      )}

      {menuTema &&
        (() => {
          if (menuTema.cosa) {
            const { tipo, abrir } = menuTema.cosa
            const idea = tipo === 'nodo' ? galaxia.ideas.find((i) => i.id === menuTema.id) : undefined
            const union = tipo === 'hex' ? galaxia.sintesis?.find((x) => x.id === menuTema.id) : undefined
            if (!idea && !union) return null
            const titulo = idea ? (galaxia.titulos?.[idea.id] ?? (idea.texto || t('Nodo de voz'))) : union!.titulo
            const color = idea ? (galaxia.temas.find((t) => t.id === idea.temas[0])?.color ?? '#b8b8c0') : ORO
            const dentro = idea ? sel === idea.id : abierta === union!.id
            const borrar = async (): Promise<void> => {
              // Lo bloqueado se dice en el menú; lo demás lo cierra y se despide en la red.
              if (idea?.bloqueada || union?.bloqueada) return setErrorMenu(idea ? t('Este nodo está bloqueado: desbloquéalo para borrarlo.') : t('Este nexo está bloqueado: desbloquéalo para borrarlo.'))
              setMenuTema(null)
              try {
                if (idea) await borrarIdea(idea.id)
                else {
                  if (abierta === union!.id) setAbierta(null)
                  await despedir([union!.id])
                  await window.brain.red.borrarSintesis(union!.id)
                }
              } catch (e) {
                falloAlBorrar(e)
              }
            }
            return (
              <div className="menu-tema" ref={menu} role="menu" aria-label={idea ? t('Nodo {titulo}', { titulo }) : t('Nexo {titulo}', { titulo })} style={{ left: menuTema.x, top: menuTema.y }}>
                <div className="menu-titulo" style={{ color }}>
                  {acortar(titulo, 30).toLocaleUpperCase('es-ES')}
                </div>
                {!menuTema.confirmar && (
                  <button
                    type="button"
                    role="menuitem"
                    autoFocus
                    onClick={() => {
                      setMenuTema(null)
                      if (dentro) alejar()
                      else abrir()
                    }}
                  >
                    {dentro ? t('Alejar') : t('Acercar')}
                  </button>
                )}
                {idea && !menuTema.confirmar && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={async () => {
                      try {
                        await window.brain.ideas.bloquear(idea.id, !idea.bloqueada)
                        setMenuTema(null)
                      } catch (e) {
                        setErrorMenu(e instanceof Error ? e.message : String(e))
                      }
                    }}
                  >
                    {idea.bloqueada ? t('Desbloquear') : t('Bloquear')}
                  </button>
                )}
                {/* Hecho y de un nexo con el desarrollo concluido (20/12, él): no se borra. */}
                {idea?.hecha && (galaxia.sintesis ?? []).some((s) => !s.uniones && !!s.proyecto?.terminado && s.de.includes(idea.id)) ? (
                  <button type="button" role="menuitem" disabled title={t('Su nexo está concluido')}>
                    {t('Nexo concluido: no se borra')}
                  </button>
                ) : idea?.bloqueada ? (
                  <button type="button" role="menuitem" disabled title={t('Desbloquéalo para poder borrarlo')}>
                    {t('Bloqueado: no se borra')}
                  </button>
                ) : (
                  <button
                    type="button"
                    role="menuitem"
                    autoFocus={menuTema.confirmar}
                    className={menuTema.confirmar ? 'peligro' : undefined}
                    onClick={() => (menuTema.confirmar ? void borrar() : setMenuTema({ ...menuTema, confirmar: true }))}
                  >
                    {menuTema.confirmar ? t('¿Seguro? Va a la papelera') : idea ? t('Borrar nodo') : t('Borrar nexo')}
                  </button>
                )}
                {errorMenu && <div className="menu-nota aviso">{errorMenu}</div>}
              </div>
            )
          }
          const tema = galaxia.temas.find((t) => t.id === menuTema.id)
          if (!tema) return null
          if (menuTema.rama) {
            const rama = esc.ramas.find((r) => r.id === menuTema.rama)
            if (!rama) return null
            return (
              <div className="menu-tema" ref={menu} role="menu" aria-label={t('Rama {nombre}', { nombre: rama.nombre })} style={{ left: menuTema.x, top: menuTema.y }}>
                <div className="menu-titulo" style={{ color: tema.color }}>
                  {rama.nombre.toLocaleUpperCase('es-ES')} <span className="menu-de">{t('· en {tema}', { tema: tema.nombre })}</span>
                </div>
                {!menuTema.confirmar && (
                  <button
                    type="button"
                    role="menuitem"
                    autoFocus
                    onClick={() => {
                      setMenuTema(null)
                      pulsarRama(tema.id, rama.id)
                    }}
                  >
                    {estaDentro(tema.id, rama.id) ? t('Alejar') : t('Acercar')}
                  </button>
                )}
                {!menuTema.confirmar && <div className="menu-raya" role="separator" />}
                {!menuTema.confirmar && (
                  <button
                    type="button"
                    role="menuitem"
                    title={rama.sub ? t('Sus nodos se quedan en {tema}, sin esta subcategoría', { tema: tema.nombre }) : t('Sus nodos vuelven al centro de {tema}', { tema: tema.nombre })}
                    onClick={() => void borrarSubtema(tema.id, rama)}
                  >
                    {rama.sub ? t('Quitar subcategoría') : t('Devolver a {tema}', { tema: tema.nombre })}
                  </button>
                )}
                {/* Borrar con sus nodos (19/12, él): los que se ven en esta rama, sean de la subcategoría que sean; los de sus nexos se quedan. */}
                {rama.sub &&
                  (() => {
                    const sub = rama.sub
                    const suyas = galaxia.ideas.filter((i) => rama.notas.includes(i.id) && i.temas.includes(tema.id))
                    const { solo, compartidas, bloqueadas } = cuentaAlBorrar(suyas)
                    return (
                      <>
                        <button
                          type="button"
                          role="menuitem"
                          autoFocus={menuTema.confirmar}
                          className="peligro"
                          title={menuTema.confirmar ? undefined : t('Los nodos de esta rama van a la papelera (24 h); los de sus nexos se quedan')}
                          onClick={() => (menuTema.confirmar ? void borrarNodosDeRama(tema.id, sub, suyas.map((i) => i.id)) : setMenuTema({ ...menuTema, confirmar: true }))}
                        >
                          {menuTema.confirmar ? seguroAPapelera(solo) : t('Borrar con sus nodos')}
                        </button>
                        {menuTema.confirmar && compartidas > 0 && (
                          <div className="menu-nota">
                            {tn(compartidas, 'Un nodo que también está en otra categoría se queda en esa.', '{n} nodos que también están en otra categoría se quedan en esa.')}
                          </div>
                        )}
                        {menuTema.confirmar && bloqueadas > 0 && <div className="menu-nota salvadas">{seSalvan(bloqueadas, tema.nombre, true)}</div>}
                      </>
                    )
                  })()}
                {errorMenu && <div className="menu-nota aviso">{errorMenu}</div>}
              </div>
            )
          }
          const { solo, compartidas, bloqueadas } = cuentaAlBorrar(galaxia.ideas.filter((i) => i.temas.includes(tema.id)))
          return (
            <div className="menu-tema" ref={menu} role="menu" aria-label={t('Categoría {nombre}', { nombre: tema.nombre })} style={{ left: menuTema.x, top: menuTema.y }}>
              <div className="menu-titulo" style={{ color: tema.color }}>
                {tema.nombre.toLocaleUpperCase('es-ES')}
              </div>
              {!menuTema.confirmar && (
                <button
                  type="button"
                  role="menuitem"
                  autoFocus
                  onClick={() => {
                    setMenuTema(null)
                    pulsarTema(tema.id)
                  }}
                >
                  {estaDentro(tema.id) ? t('Alejar') : t('Acercar')}
                </button>
              )}
              <button
                type="button"
                role="menuitem"
                autoFocus={menuTema.confirmar}
                className={menuTema.confirmar ? 'peligro' : undefined}
                onClick={() => (menuTema.confirmar ? void borrarTema(tema.id) : setMenuTema({ ...menuTema, confirmar: true }))}
              >
                {menuTema.confirmar ? seguroAPapelera(solo) : t('Borrar categoría')}
              </button>
              {menuTema.confirmar && compartidas > 0 && (
                <div className="menu-nota">
                  {tn(compartidas, 'Un nodo que también está en otra categoría se queda en esa.', '{n} nodos que también están en otra categoría se quedan en esa.')}
                </div>
              )}
              {menuTema.confirmar && bloqueadas > 0 && <div className="menu-nota salvadas">{seSalvan(bloqueadas, tema.nombre, false)}</div>}
              {errorMenu && <div className="menu-nota aviso">{errorMenu}</div>}
            </div>
          )
        })()}

      <div className="clasificar" onMouseEnter={() => setAvisoQuieto(true)} onMouseLeave={() => setAvisoQuieto(false)}>
        {usarClaude && !faltaClaude && clas.fase === 'quieto' && !clas.aviso && (galaxia.descartadas ?? 0) > 0 && (
          // Como los demás avisos, y con su sí o no (20/12, él): «No» no lo vuelve a ofrecer por esos nexos borrados.
          <MiniAviso
            tipo="nexo"
            icono={<IconoAviso tipo="nexo" />}
            rotulo={galaxia.descartadas === 1 ? t('Nexo borrado') : t('Nexos borrados')}
            titulo={galaxia.descartadas === 1 ? t('¿Crear otro nexo?') : t('¿Crear otros nexos?')}
            extra={galaxia.descartadas === 1 ? undefined : String(galaxia.descartadas)}
            pista={t('Otro nexo con los nodos que quedan, sin repetir los borrados')}
          >
            <div className="aviso-botones">
              <button type="button" className="accion" onClick={() => window.brain.red.noPensarOtras().catch((e: unknown) => setClas({ fase: 'error', mensaje: e instanceof Error ? e.message : String(e) }))}>
                {t('No')}
              </button>
              <button type="button" className="accion principal" onClick={() => window.brain.red.pensarOtras().catch((e: unknown) => setClas({ fase: 'error', mensaje: e instanceof Error ? e.message : String(e) }))}>
                {t('Crear')}
              </button>
            </div>
          </MiniAviso>
        )}
        {faltaClaude && clas.fase !== 'clasificando' ? (
          // Sin Claude Code: en vez del error de cada vez, un recordatorio que abre el tutorial.
          <button type="button" className="enlace falta-claude" onClick={() => {
            setInicioTutorial('claude')
            setBienvenida(true)
          }}>
            {t('Sin Claude Code la red no crece · Instalarlo')}
          </button>
        ) : usarClaude && textoEstado(clas) ? (
          <Actividad clas={clas} cuenta={cuentaAvisos(clas, avisosVistos.current)} />
        ) : usarClaude && repaso ? (
          // Sin otra cosa que contar, el repaso al arrancar: mientras Claude lee el código.
          <Actividad clas={{ fase: 'clasificando', cuantas: 0, que: repaso }} />
        ) : (
          <Actividad clas={{ fase: 'quieto' }} />
        )}
      </div>

      {modo === 'lista' && <Lista
          galaxia={galaxia}
          consulta={consulta}
          sel={sel}
          abierta={abierta}
          alElegir={(id) => {
            setAbierta(null)
            setSel(id)
          }}
          alElegirUnion={(id) => {
            setSel(null)
            setAbierta(id)
          }}
        />}

      <div className="zoom" role="group" aria-label={t('Zoom')} hidden={modo === 'lista'}>
        {/* Atrás y adelante por los sitios visitados (16/12). Ocultos de momento (16/12: «no quiero estos
            controles aquí»); siguen Alt+← → y los botones laterales del ratón. */}
        <div className="historial" role="group" aria-label={t('Historial')} hidden>
          <button type="button" title={t('Atrás (Alt+←)')} aria-label={t('Atrás')} disabled={!puedeAtras} onClick={() => irPorHistorial(-1)}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M15 18l-6-6 6-6" />
            </svg>
          </button>
          <button type="button" title={t('Adelante (Alt+→)')} aria-label={t('Adelante')} disabled={!puedeAdelante} onClick={() => irPorHistorial(1)}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M9 18l6-6-6-6" />
            </svg>
          </button>
        </div>
        <button type="button" title={t('Acercar (+)')} aria-label={t('Acercar')} onClick={() => zoom(PASO_ZOOM)}>
          +
        </button>
        <button type="button" title={t('Alejar un nivel (−)')} aria-label={t('Alejar un nivel')} onClick={alejar}>
          −
        </button>
        <button type="button" title={t('Encuadrar (0)')} aria-label={t('Encuadrar')} onClick={encuadrar}>
          <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
            <path d="M1 5V1h4M9 1h4v4M13 9v4H9M5 13H1V9" stroke="currentColor" fill="none" strokeWidth="1.3" />
          </svg>
        </button>
        <button
          type="button"
          className={entreNexos ? 'lineas-nexos' : 'lineas-nexos apagado'}
          title={entreNexos ? t('Ocultar hilos y líneas de los nexos') : t('Ver hilos y líneas de los nexos')}
          aria-label={t('Hilos y líneas de los nexos')}
          aria-pressed={entreNexos}
          onClick={cambiarEntreNexos}
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
            <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
            {!entreNexos && <path d="M3 3l18 18" />}
          </svg>
        </button>
      </div>

      <Atajo cual="nota" nombre={t('Nuevo nodo')} para={t('Apuntar un nodo')} alPulsar={() => void window.brain.captura.abrir()} />

      {sintesisAbierta && (
        <PanelSintesis
          sintesis={sintesisAbierta}
          alBorrarse={(id) => despedir([id])}
          galaxia={galaxia}
          usarClaude={usarClaude}
          alVerUnion={irANexo}
          ideasDe={(id) => {
            const propuestas = galaxia.propuestas?.[id] ?? []
            const suyas = !!ramas && ramas.origen === id
            return {
              ramas: propuestas.length > 0 || suyas ? { propuestas: suyas && ramas.cargando ? [] : propuestas, cargando: suyas && ramas.cargando, error: suyas ? ramas.error : null } : null,
              alPedirIdeas: () => void expandir(id, []),
              alOtras: () => void expandir(id, [...(suyas ? ramas.vistas : []), ...propuestas.map((p) => p.texto)]),
              alAceptar: (p) => aceptar(id, p),
              alDescartar: (p) => void window.brain.red.descartar(id, p.texto),
              alCerrarRamas: () => {
                void window.brain.red.descartar(id, null)
                setRamas(null)
              }
            }
          }}
          foco={foco}
          empezarEn={empezarEn}
          alEncenderSitio={setSitioEncendido}
          alEncender={setEncendida}
          nodosDeCategoria={(t) => {
            const enRama = new Set(esc.ideas.filter((n) => n.rama).map((n) => n.id))
            return galaxia.ideas.filter((i) => i.temas.includes(t) && !nexoDeNota.has(i.id) && !enRama.has(i.id)).map((i) => i.id)
          }}
          subcategoriasDe={(t) => esc.ramas.filter((r) => r.tema === t).map((r) => ({ id: r.id, nombre: r.nombre, nodos: esc.ideas.filter((n) => n.rama === r.id).map((n) => n.id) }))}
          alMirar={(t, nodos, ramaId) => {
            temaQuieto.current = t
            // Sin cerrar el panel (16/12: «si elijo categoría no me saques del menú del nexo, solo llévame
            // hasta ella»): la cámara encuadra la categoría y sus nodos, o vuelve al nexo; los suyos, resaltados.
            const h = sintesisPintadas.find((x) => x.id === sintesisAbierta.id)
            const c = (ramaId ? esc.ramas.find((r) => r.id === ramaId) : undefined) ?? (t ? temasEnEscena.get(t) : undefined)
            if (!h) return
            // Zoom en la categoría: se encuadran solo ella y sus nodos (el hexágono no tira del encuadre).
            if (c && t) enfocarHex(h.id, { x: c.x, y: c.y }, nodos, [], { tema: t, rama: ramaId })
            else enfocarHex(h.id, h, h.notas, h.marco)
          }}
          alCerrar={() => setAbierta(null)}
        />
      )}

      {!sintesisAbierta && (
        <Tarjeta
          idea={ideaVista}
          titulo={ideaVista ? galaxia.titulos?.[ideaVista.id] : undefined}
          temas={galaxia.temas}
          hayIdeas={galaxia.ideas.length > 0}
          posicion={ideaSel ? posicion : posLector}
          total={ideaSel ? hermanas.length : listaLector.length}
          enCategoria={!ideaSel && !!ideaLector}
          alPasar={pasar}
          ocultaHechas={ocultarHechas && !!ideaVista && !(galaxia.sintesis ?? []).some((s) => !s.uniones && s.de.includes(ideaVista.id))}
          alBorrar={borrarIdea}
          parecida={parecida}
          // Desde «Unido a» (o «Ver» de una parecida), la cámara va también a ese nodo o a su nexo (18/12, él).
          alVer={(id) => {
            setHiloEncendido(null)
            if (modo === 'galaxia') irAIdea(id)
            else setSel(id)
          }}
          alEncender={setEncendida}
          alEncenderHilo={setHiloEncendido}
          alEncenderRama={setSitioEncendido}
          grupo={grupoTarjeta}
          enRama={ideaVista ? esc.ramas.find((r) => r.id === ramaDeNota.get(ideaVista.id)) : undefined}
          alIrCategoria={(t) => {
            setSel(null)
            enfocar(t)
          }}
          alIrSubcategoria={(r) => {
            if (!foco) return
            setSel(null)
            setDespejada(false)
            enfocarRama(foco, r)
          }}
          // Desde la cabecera de la tarjeta, a la subcategoría del nodo, se lea desde donde se lea (20/12): su rama se
          // busca en la escena de su categoría, como al entrar en ella.
          alIrSubDelNodo={(t, nodo) => {
            const g = estado.current.galaxia
            const e = escena({ galaxia: disp(g), reloj: { ...reloj.current, abiertos: {} }, foco: t, camara: { x: CX, y: CY, z: 1 }, llegadas: {}, zoomRelativo: ZOOM_ENTRAR })
            const r = e.ideas.find((n) => n.id === nodo)?.rama
            setSel(null)
            setDespejada(false)
            if (r) enfocarRama(t, r)
            else enfocar(t)
          }}
          red={{
            ...(nexoDeVista ? { nexo: { id: nexoDeVista.id, titulo: nexoDeVista.titulo, concluido: !!nexoDeVista.proyecto?.terminado, resumen: galaxia.resumenes?.[`s:${nexoDeVista.id}`] }, alNexo: irANexo } : {}),
            hilos: ideaVista
              ? hilosDe(galaxia, ideaVista.id).map((h) => {
                  const otra = galaxia.ideas.find((i) => i.id === h.otra)!
                  // Con su título corto, si es larga: entera, sin «…» (14/12).
                  // Si está plegada en un nexo, se dice en cuál: su línea va a ese hexágono (18/12).
                  // Si es el mismo nexo que el de este nodo, no hace falta: ya sale arriba.
                  const suNexo = nexoDeNota.get(otra.id)
                  const enNexo = suNexo && suNexo !== nexoDeVista?.id ? galaxia.sintesis?.find((s) => s.id === suNexo)?.titulo : undefined
                  return { otra: { ...otra, texto: galaxia.titulos?.[otra.id] ?? otra.texto }, motivo: h.motivo, rama: h.rama, deAqui: h.deAqui, resumen: galaxia.resumenes?.[otra.id], color: galaxia.temas.find((t) => t.id === otra.temas[0])?.color ?? '#5d5d66', ...(enNexo ? { enNexo } : {}) }
                })
              : [],
            usarClaude,
            ramas:
              ideaVista && (propuestasVista.length > 0 || (ramas && ramas.origen === ideaVista.id))
                ? { propuestas: pensandoVista ? [] : propuestasVista, cargando: pensandoVista, error: ramas && ramas.origen === ideaVista.id ? ramas.error : null }
                : null,
            alPedirIdeas: () => ideaVista && void expandir(ideaVista.id, []),
            alOtras: () => ideaVista && void expandir(ideaVista.id, [...(ramas && ramas.origen === ideaVista.id ? ramas.vistas : []), ...propuestasVista.map((p) => p.texto)]),
            alAceptar: async (p) => {
              if (ideaVista) await aceptar(ideaVista.id, p)
            },
            alDescartar: (p) => ideaVista && void window.brain.red.descartar(ideaVista.id, p.texto),
            alCerrarRamas: () => {
              if (ideaVista) void window.brain.red.descartar(ideaVista.id, null)
              setRamas(null)
            }
          }}
        />
      )}
    </div>
  )
}

function escribiendo(e: KeyboardEvent): boolean {
  const el = e.target as HTMLElement | null
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)
}
