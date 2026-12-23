import { Fragment, useEffect, useRef, useState } from 'react'
import { t } from '@shared/i18n'
import calavera from '../recursos/calavera.webp'

/**
 * El manual, bajo su botón de arriba (17/12, él: «un manual muy breve pero bien ilustrado: qué es un nodo,
 * un nexo, cómo se forman, qué son las líneas discontinuas, las categorías, las subcategorías, qué es
 * desarrollar… y un puntito de información para saber cómo hacer cosas»). Los trucos que antes salían
 * abajo, uno cada rato, están ahora en «Cómo se hace».
 */

const ORO = '#f0c674'
const AZUL = '#8ea8ff'
const AMBAR = '#f2b880'
const VIOLETA = '#c79bf2'
const VERDE = '#7fd1b9'
const ROSA = '#f29bb0'

/**
 * Un texto traducido con sus negritas (`**así**`) y sus piezas (`{orden}` → un elemento), para los
 * párrafos que mezclan texto y JSX: el orden de las palabras cambia de un idioma a otro, así que va
 * entero en una sola clave.
 */
export function Rico({ texto, piezas = {} }: { texto: string; piezas?: Record<string, React.ReactNode> }): React.JSX.Element {
  const conPiezas = (s: string): React.ReactNode[] =>
    s.split(/\{(\w+)\}/).map((x, i) => (i % 2 ? <Fragment key={i}>{piezas[x] ?? `{${x}}`}</Fragment> : x))
  return <>{texto.split('**').map((s, k) => (k % 2 ? <b key={k}>{conPiezas(s)}</b> : <Fragment key={k}>{conPiezas(s)}</Fragment>))}</>
}

function hex(r: number): string {
  return [0, 60, 120, 180, 240, 300].map((g) => `${(r * Math.sin((g * Math.PI) / 180)).toFixed(2)},${(-r * Math.cos((g * Math.PI) / 180)).toFixed(2)}`).join(' ')
}

/** El lienzo de cada dibujo: el fondo de la red. */
function Lienzo({ alto = 120, children, etiqueta }: { alto?: number; children: React.ReactNode; etiqueta: string }): React.JSX.Element {
  return (
    <svg className="dibujo" viewBox={`0 0 320 ${alto}`} role="img" aria-label={etiqueta}>
      <rect width="320" height={alto} rx="8" fill="#0b0b0d" />
      {children}
    </svg>
  )
}

function Nodo({ x, y, color, texto, abajo = true }: { x: number; y: number; color: string; texto?: string; abajo?: boolean }): React.JSX.Element {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r="9" fill={color} fillOpacity=".12" />
      <circle r="4" fill={color} />
      {texto && (
        <text y={abajo ? 19 : -13} textAnchor="middle" className="rotulo">
          {texto}
        </text>
      )}
    </g>
  )
}

function Hexagono({ x, y, r = 11, texto, cuantos }: { x: number; y: number; r?: number; texto?: string; cuantos?: number }): React.JSX.Element {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r={r * 2.2} fill={ORO} fillOpacity=".1" />
      <polygon points={hex(r)} fill={ORO} />
      {cuantos !== undefined && (
        <text y="3.5" textAnchor="middle" className="cifra">
          {cuantos}
        </text>
      )}
      {texto && (
        <text y={r + 20} textAnchor="middle" className="rotulo oro">
          {texto}
        </text>
      )}
    </g>
  )
}

function DibujoNodo(): React.JSX.Element {
  return (
    <Lienzo etiqueta={t('Una nota escrita se convierte en un nodo')}>
      <rect x="14" y="38" width="158" height="30" rx="7" fill="#131316" stroke="#2f2f36" />
      <text x="24" y="57" className="rotulo claro">
        {t('Dentista el 30 a las 7')}
      </text>
      <text x="14" y="88" className="rotulo">
        {t('escrita · por voz · Telegram')}
      </text>
      <path d="M180 53 H222" stroke="#8a8a93" strokeDasharray="3 4" markerEnd="url(#flecha)" />
      <defs>
        <marker id="flecha" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M0 0 8 4 0 8Z" fill="#8a8a93" />
        </marker>
      </defs>
      <Nodo x={262} y={53} color={ROSA} texto={t('Dentista el 30…')} />
    </Lienzo>
  )
}

function DibujoCategorias(): React.JSX.Element {
  return (
    <Lienzo alto={140} etiqueta={t('La calavera en el centro, las categorías alrededor y una subcategoría como rama')}>
      <line x1="58" y1="70" x2="150" y2="38" stroke={AZUL} strokeOpacity=".6" strokeWidth="1.2" />
      <line x1="58" y1="70" x2="140" y2="108" stroke={AMBAR} strokeOpacity=".6" strokeWidth="1.2" />
      <image href={calavera} x="25.02" y="37.94" width="65.72" height="66.83" style={{ mixBlendMode: 'screen' }} />
      {/* Trabajo y sus nodos */}
      {[
        [186, 22],
        [196, 50],
        [176, 64]
      ].map(([x, y], i) => (
        <line key={i} x1="150" y1="38" x2={x} y2={y} stroke={AZUL} strokeOpacity=".45" />
      ))}
      <circle cx="150" cy="38" r="6" fill={AZUL} />
      <text x="150" y="20" textAnchor="middle" className="rotulo azul">
        {t('TRABAJO')}
      </text>
      {[
        [186, 22],
        [196, 50],
        [176, 64]
      ].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="2.6" fill={AZUL} />
      ))}
      {/* La rama: una subcategoría */}
      <path d="M150 38 Q230 4 268 40" fill="none" stroke={AZUL} strokeOpacity=".55" strokeWidth="1.5" />
      <circle cx="268" cy="40" r="4.5" fill="none" stroke={AZUL} strokeWidth="1.4" />
      <text x="268" y="62" textAnchor="middle" className="rotulo azul">
        {t('Clientes')}
      </text>
      {[
        [292, 28],
        [298, 48]
      ].map(([x, y], i) => (
        <g key={i}>
          <line x1="268" y1="40" x2={x} y2={y} stroke={AZUL} strokeOpacity=".45" />
          <circle cx={x} cy={y} r="2.6" fill={AZUL} />
        </g>
      ))}
      {/* Casa y sus nodos */}
      {[
        [178, 98],
        [170, 126],
        [196, 118]
      ].map(([x, y], i) => (
        <g key={i}>
          <line x1="140" y1="108" x2={x} y2={y} stroke={AMBAR} strokeOpacity=".45" />
          <circle cx={x} cy={y} r="2.6" fill={AMBAR} />
        </g>
      ))}
      <circle cx="140" cy="108" r="6" fill={AMBAR} />
      <text x="122" y="132" textAnchor="middle" className="rotulo ambar">
        {t('CASA')}
      </text>
    </Lienzo>
  )
}

function DibujoNexo(): React.JSX.Element {
  const nodos: Array<[number, number, string]> = [
    [40, 30, VERDE],
    [30, 86, AMBAR],
    [92, 106, VERDE],
    [104, 20, ROSA]
  ]
  return (
    <Lienzo alto={130} etiqueta={t('Cuatro nodos unidos por líneas doradas punteadas a un hexágono: un nexo')}>
      {nodos.map(([x, y], i) => (
        <path key={i} d={`M${x} ${y} Q${(x + 220) / 2} ${(y + 62) / 2 - 18} 220 62`} fill="none" stroke={ORO} strokeWidth="2" strokeDasharray="0 5" strokeLinecap="round" strokeOpacity=".6" />
      ))}
      <path d="M40 30 C70 50, 60 70, 30 86" fill="none" stroke="#e6e6ea" strokeOpacity=".5" strokeDasharray="3 4" />
      {nodos.map(([x, y, c], i) => (
        <Nodo key={i} x={x} y={y} color={c} />
      ))}
      <Hexagono x={220} y={62} texto={t('SÁBADO EN BARCELONA')} cuantos={4} />
    </Lienzo>
  )
}

function DibujoCumbre(): React.JSX.Element {
  return (
    <Lienzo alto={130} etiqueta={t('Tres nexos, piezas de un mismo todo, y el supernexo que los junta')}>
      <line x1="60" y1="96" x2="160" y2="96" stroke={ORO} strokeWidth="1.5" />
      {[60, 160, 260].map((x) => (
        <line key={x} x1="160" y1="36" x2={x} y2="96" stroke={ORO} strokeWidth="2" strokeDasharray="0 5" strokeLinecap="round" strokeOpacity=".7" />
      ))}
      <Hexagono x={60} y={96} r={8} />
      <Hexagono x={160} y={96} r={8} />
      <Hexagono x={260} y={96} r={8} />
      <g transform="translate(160 36)">
        <circle r="30" fill={ORO} fillOpacity=".1" />
        <circle r="21" fill="none" stroke={ORO} strokeOpacity=".6" strokeWidth="1.2" strokeDasharray="3 4" />
        <polygon points={hex(13)} fill={ORO} />
      </g>
      <text x="160" y="122" textAnchor="middle" className="rotulo oro">
        {t('SUS NEXOS')}
      </text>
      <text x="200" y="30" className="rotulo oro">
        {t('SUPERNEXO')}
      </text>
    </Lienzo>
  )
}

function DibujoDesarrollar(): React.JSX.Element {
  return (
    <Lienzo alto={130} etiqueta={t('Un nexo con la marca de app, el anillo de desarrollo y un arco de avance, y la terminal de Claude Code')}>
      <g transform="translate(86 62)">
        <circle r="34" fill={ORO} fillOpacity=".08" />
        <circle r="26" fill="none" stroke={ORO} strokeOpacity=".75" strokeWidth="1.3" strokeDasharray="4 4" />
        <circle r="26" fill="none" stroke={ORO} strokeWidth="3" strokeLinecap="round" pathLength={100} strokeDasharray="60 100" transform="rotate(-90)" />
        <polygon points={hex(11)} fill={ORO} />
        <g transform="translate(24 -26)">
          <rect x="-11" y="-7" width="22" height="14" rx="4" fill="#0b0b0d" stroke={ORO} strokeOpacity=".7" />
          <path d="M-4.5 -2.6 l-3 2.6 3 2.6 M4.5 -2.6 l3 2.6 -3 2.6 M1.3 -4 l-2.6 8" stroke={ORO} strokeWidth="1.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      </g>
      <text x="86" y="116" textAnchor="middle" className="rotulo oro">
        {t('3 de 5 partes hechas')}
      </text>
      <path d="M140 62 H186" stroke="#8a8a93" strokeDasharray="3 4" markerEnd="url(#flecha2)" />
      <defs>
        <marker id="flecha2" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M0 0 8 4 0 8Z" fill="#8a8a93" />
        </marker>
      </defs>
      <rect x="194" y="34" width="112" height="56" rx="7" fill="#131316" stroke="#2f2f36" />
      <text x="204" y="54" className="rotulo claro">
        Claude Code
      </text>
      <text x="204" y="74" className="rotulo oro">
        {t('> plan.md, hitos')}
      </text>
    </Lienzo>
  )
}

/** Las líneas del lienzo, una a una (función: el texto, en el idioma de la app). */
const lineas = (): Array<{ dibujo: React.JSX.Element; texto: React.ReactNode }> => [
  {
    dibujo: (
      <>
        <line x1="6" y1="10" x2="50" y2="10" stroke={AZUL} strokeOpacity=".7" />
        <circle cx="6" cy="10" r="3.5" fill={AZUL} />
        <circle cx="50" cy="10" r="2.3" fill={AZUL} />
      </>
    ),
    texto: t('Recta, fina y de color: un nodo y su categoría.')
  },
  {
    dibujo: <path d="M6 14 Q28 0 50 12" fill="none" stroke="#e6e6ea" strokeOpacity=".75" strokeDasharray="3 4" strokeLinecap="round" />,
    texto: <Rico texto={t('**Discontinua blanca**: un hilo. Claude ve que esos dos nodos tienen que ver.')} />
  },
  {
    dibujo: <path d="M6 12 Q28 2 50 10" fill="none" stroke={ORO} strokeWidth="2" strokeDasharray="0 5" strokeLinecap="round" />,
    texto: t('Punteada dorada: de un nexo a sus nodos (o a sus nexos).')
  },
  {
    dibujo: <line x1="6" y1="10" x2="50" y2="10" stroke={ORO} strokeWidth="1.5" />,
    texto: t('Dorada continua: dos nexos que tienen que ver entre sí.')
  },
  {
    dibujo: (
      <>
        <line x1="8" y1="12" x2="44" y2="6" stroke={VIOLETA} strokeOpacity=".5" strokeDasharray="2 4" />
        <circle cx="8" cy="12" r="3.5" fill={VIOLETA} />
        <circle cx="46" cy="6" r="4.5" fill="#0b0b0d" stroke={VIOLETA} strokeDasharray="2 2" />
      </>
    ),
    texto: t('Círculos discontinuos junto a un nodo: las ideas que le has pedido a Claude y aún esperan.')
  },
  {
    dibujo: <ellipse cx="28" cy="10" rx="24" ry="7" fill="none" stroke="#d8d8e0" strokeOpacity=".4" strokeDasharray="2 6" />,
    texto: t('El óvalo discontinuo de fuera: el borde de la red.')
  }
]

/** «Cómo se hace»: los trucos que antes salían abajo, por temas (función: en el idioma de la app). */
const como = (): Array<{ titulo: string; cosas: string[] }> => [
  {
    titulo: t('Apuntar'),
    cosas: [
      t('«Nuevo nodo», abajo a la izquierda, abre el cuadro para apuntar; su atajo funciona desde cualquier programa.'),
      t('«Guardar y otro» deja el cuadro abierto: lo que apuntes así va a la red todo junto al cerrarlo.'),
      t('Los nodos de voz tienen su atajo en Ajustes y paran solos tras 3 segundos de silencio. Si en un audio dices varias cosas, sale un nodo por cada una.'),
      t('Empieza con «#Tema#» o «#Tema/Subtema#» para elegir tú su categoría.'),
      t('Una cita con su día («dentista el 30 a las 7») va sola a Recordatorios y te avisa una hora antes (a las 9:00 si no dice la hora).'),
      t('Con Google Calendar, en Ajustes, también te avisa el móvil.')
    ]
  },
  {
    titulo: t('Moverse'),
    cosas: [
      t('Rueda para el zoom y arrastrar para moverte. La calavera o la tecla 0 encuadran toda la red.'),
      t('Ctrl+F busca nodos y categorías.'),
      t('Con un nodo abierto, ← y → pasan por los demás de su grupo: los de su categoría, su subcategoría o su nexo.'),
      t('Alt+← y Alt+→ vuelven al nodo o nexo de antes.'),
      t('El ojo, junto al buscador, oculta categorías para ver solo unas. Lo oculto sigue vivo: Claude lo ordena y lo une igual.')
    ]
  },
  {
    titulo: t('Ordenar||organizar'),
    cosas: [
      t('La etiqueta de abajo de un nodo cambia su categoría.'),
      t('La chincheta fija un nodo, un nexo o un supernexo: lleva un anillo dorado, brilla más y sale el primero en la lista y al pasar de uno a otro.'),
      t('El candado bloquea un nodo, un nexo o un supernexo: no se borra de ninguna manera hasta que lo desbloqueas.'),
      t('Las marcas de un nodo: un reloj si tiene un aviso por saltar, un candado si está bloqueado y un ✓ si está hecho.'),
      t('Las de un nexo o un supernexo: el anillo dorado si está fijado, el candado si está bloqueado y una ✓ dorada si está concluido.'),
      t('El botón de plegar de arriba del panel grande lo recoge hasta su título y cierra también la tarjeta de su lado.'),
      t('La tarjeta de un nodo también se pliega con el botón de arriba: baja hasta quedarse en su título, y la de su lado se cierra. Plegada o no, sigue así al pasar a otros nodos.'),
      t('Borrar un nodo desde su tarjeta pide «¿Seguro?»: hay que pulsarlo dos veces.'),
      t('Clic derecho en una categoría, un nodo o un nexo para acercarte o borrarlo.'),
      t('Lo borrado pasa 24 h en la papelera, arriba a la derecha.'),
      t('Los recordatorios se marcan como hechos al día siguiente.')
    ]
  },
  {
    titulo: t('Con Claude'),
    cosas: [
      t('Mientras Claude trabaja, lo que hace sale arriba a la izquierda, bajo el logo.'),
      t('El icono naranja de arriba de un nodo, el que se abre en tres, le pide ideas a Claude para él, y gira mientras piensa. Solo cuando lo pulsas: si editas el nodo, las que tuviera se quitan y las vuelves a pedir tú.'),
      t('El texto de un nexo lo escribe Claude: si sus nodos cambian, pulsa la flecha naranja de arriba para que lo reescriba. Concluido, ya no se reescribe.'),
      t('Si hay algo que tengas que decidir tú, sale en «Por decidir»: dices «Sí» o «No», o pulsas «Cambiar» y lo escribes a tu manera.'),
      t('Un nexo guarda dentro de su hexágono los nodos completos, los que marcas como hechos o los que completa su desarrollo. Los demás siguen en la red, unidos a él por su línea. Te avisa cuando absorbe alguno, y los lees uno a uno en la tarjeta de su lado.'),
      t('Un supernexo absorbe sus nexos en cuanto están concluidos. Sus nexos se leen uno a uno en la tarjeta de su lado, «Dentro», y el icono de abrir lleva cada uno al panel grande.'),
      t('Un nexo sin concluir no entra en su supernexo: espera fuera, sigue recibiendo nodos y entra solo cuando lo concluyes. En su tarjeta lo marca un hexágono hueco delante del nombre del supernexo.'),
      t('Si un nexo no te convence, bórralo: arriba a la izquierda te pregunta si quieres crear otro con esos nodos. «No» no te lo vuelve a preguntar por ese nexo.'),
      t('Un nexo con «</>» es una app: DESARROLLAR la programa con Claude Code. Si ya la tienes hecha, «Concluir», a su lado, la da por terminada sin pasar por Claude Code.'),
      t('Por Telegram, un mensaje que empieza por «?» es una pregunta, no un nodo: Claude lee tu red y te contesta en el chat. Necesita BRAIN II abierta en el PC.')
    ]
  }
]

export function Manual({ alCerrar }: { alCerrar: () => void }): React.JSX.Element {
  const [pestana, setPestana] = useState<'que' | 'como'>('que')
  const panel = useRef<HTMLDivElement>(null)

  // Un clic fuera lo cierra (su botón se cuida solo: abre y cierra).
  useEffect(() => {
    const fuera = (e: MouseEvent): void => {
      const t = e.target as Element | null
      if (panel.current?.contains(t) || t?.closest('.boton-manual')) return
      alCerrar()
    }
    document.addEventListener('mousedown', fuera)
    return () => document.removeEventListener('mousedown', fuera)
  }, [alCerrar])

  return (
    <div className="ajustes manual" ref={panel} role="dialog" aria-label={t('Cómo funciona BRAIN II')}>
      <h2>
        {t('CÓMO FUNCIONA')}
        <button type="button" className="cerrar-ajustes" aria-label={t('Cerrar el manual')} onClick={alCerrar}>
          ×
        </button>
      </h2>
      <div className="pestanas" role="tablist">
        <button type="button" role="tab" aria-selected={pestana === 'que'} className={pestana === 'que' ? 'elegida' : undefined} onClick={() => setPestana('que')}>
          {t('Qué es cada cosa')}
        </button>
        <button type="button" role="tab" aria-selected={pestana === 'como'} className={pestana === 'como' ? 'elegida' : undefined} onClick={() => setPestana('como')}>
          {t('Cómo se hace')}
        </button>
      </div>

      {pestana === 'que' ? (
        <>
          <section>
            <h3>{t('Un nodo')}</h3>
            <DibujoNodo />
            <p>
              <Rico texto={t('Cada cosa que apuntas es un **nodo**: un punto con el color de su categoría. Lo creas escribiendo, por voz o desde Telegram, y Claude lo coloca solo.')} />
            </p>
          </section>
          <section>
            <h3>{t('Categorías y subcategorías')}</h3>
            <DibujoCategorias />
            <p>
              <Rico
                texto={t(
                  'Claude pone cada nodo en una **categoría**. Las categorías salen de la calavera del centro, cada una con su color. Cuando dentro de una categoría hay dos nodos o más que van de lo mismo, salen juntos como una **subcategoría**: una rama con sus propios nodos. Si solo hay uno, se queda en la categoría y su tarjeta dice cuál sería. Pulsa una para entrar en ella.'
                )}
              />
            </p>
          </section>
          <section>
            <h3>{t('Las líneas')}</h3>
            <ul className="leyenda">
              {lineas().map((l, i) => (
                <li key={i}>
                  <svg width="56" height="20" viewBox="0 0 56 20" aria-hidden="true">
                    {l.dibujo}
                  </svg>
                  <span>{l.texto}</span>
                </li>
              ))}
            </ul>
          </section>
          <section>
            <h3>{t('Un nexo')}</h3>
            <DibujoNexo />
            <p>
              <Rico
                texto={t(
                  'Cuando varios nodos tienen que ver, Claude los junta en un **nexo**: un hexágono dorado con lo que sale de ellos (un plan, un proyecto, una idea más grande). Se forman solos mientras la red crece; un nodo está en un solo nexo. Ábrelo para leer su plan, escrito de seguido, y si hay algo que tengas que decidir tú, sale en «Por decidir». Sus nodos entran en el hexágono cuando están completos, y la cifra dice cuántos guarda.'
                )}
              />
            </p>
          </section>
          <section>
            <h3>{t('Un supernexo')}</h3>
            <DibujoCumbre />
            <p>
              <Rico
                texto={t(
                  'Si dos nexos tienen que ver, una línea dorada los une. Y cuando tres o más son piezas de un mismo todo, sale un **supernexo** que lo describe. Absorbe a sus nexos como un nexo a sus nodos: primero cada uno recoge los suyos y luego él los recoge a todos; al soltarlos, salen de él. No se desarrolla: lo que se desarrolla son sus piezas. Solo entran en él las que ya están concluidas; las demás cuelgan de él **en espera**, a la vista y recibiendo nodos, y se fusionan solas (con un aviso arriba) cuando las concluyes. Si reanudas una, vuelve a esperar.'
                )}
              />
            </p>
          </section>
          <section>
            <h3>{t('Desarrollar')}</h3>
            <DibujoDesarrollar />
            <p>
              <Rico
                texto={t(
                  'Un nexo con **</>** es algo que se puede programar. **DESARROLLAR** le crea una carpeta con su plan y abre Claude Code en ella. Mientras dura, el hexágono lleva un anillo discontinuo y un arco que se llena con las partes hechas del «Orden». Lo que Claude Code programa se marca como hecho en el mapa. Cuando está todo, te propone darlo por concluido. Si ya está hecho, «Concluir» lo da por terminado sin desarrollarlo.'
                )}
              />
            </p>
          </section>
        </>
      ) : (
        como().map((g) => (
          <section key={g.titulo}>
            <h3>{g.titulo}</h3>
            <ul className="como">
              {g.cosas.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  )
}
