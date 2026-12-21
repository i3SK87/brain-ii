import { useMemo, useState, type Ref } from 'react'
import type { Galaxia } from '@shared/tipos'
import { normalizar } from '@shared/galaxia'
import { piezasDe } from '@shared/red'
import { Hexagono } from './Hexagono'
import { t } from '@shared/i18n'

const MAX_IDEAS = 8

interface Resultado {
  clave: string
  tipo: 'tema' | 'union' | 'idea'
  /** El tema al que lleva (o el de la idea). */
  tema: string | null
  idea: string | null
  union?: string
  /** La subcategoría, si lleva a una. */
  sub?: string
  texto: string
  detalle: string
  color: string
}

interface Props {
  ref?: Ref<HTMLInputElement>
  galaxia: Galaxia
  consulta: string
  alCambiar: (q: string) => void
  alElegirTema: (id: string, sub?: string) => void
  alElegirIdea: (id: string) => void
  alElegirUnion: (id: string) => void
}

function minutos(segundos: number): string {
  const s = Math.max(0, Math.round(segundos))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** Un trozo del texto alrededor de lo encontrado, para que se vea por qué ha salido. */
function recorte(texto: string, q: string): string {
  const plano = texto.replace(/\s+/g, ' ')
  const i = normalizar(plano).indexOf(q)
  if (i < 0 || plano.length <= 70) return plano.length > 70 ? plano.slice(0, 69) + '…' : plano
  const desde = Math.max(0, i - 24)
  return (desde > 0 ? '…' : '') + plano.slice(desde, desde + 68) + (desde + 68 < plano.length ? '…' : '')
}

/** El buscador de la barra de arriba: temas, subtemas e ideas. Mientras se escribe, la galaxia apaga lo que no coincide. */
export function Buscador({ ref, galaxia, consulta, alCambiar, alElegirTema, alElegirIdea, alElegirUnion }: Props): React.JSX.Element {
  const [abierto, setAbierto] = useState(false)
  const [activo, setActivo] = useState(0)

  const resultados = useMemo<Resultado[]>(() => {
    const q = normalizar(consulta.trim())
    if (!q) return []
    const fuera: Resultado[] = []
    const cuantas = (tema: string, sub?: string): number =>
      galaxia.ideas.filter((i) => i.temas.includes(tema) && (!sub || i.subtemas[tema] === sub)).length
    for (const t of galaxia.temas) {
      if (normalizar(t.nombre).includes(q))
        fuera.push({ clave: `t:${t.id}`, tipo: 'tema', tema: t.id, idea: null, texto: t.nombre, detalle: `${cuantas(t.id)}`, color: t.color })
      for (const s of t.subtemas)
        if (normalizar(s.nombre).includes(q))
          fuera.push({ clave: `s:${t.id}/${s.id}`, tipo: 'tema', tema: t.id, sub: s.id, idea: null, texto: `${t.nombre} › ${s.nombre}`, detalle: `${cuantas(t.id, s.id)}`, color: t.color })
    }
    // Las uniones (15/12): por su título o por su plan; se abre su panel.
    for (const s of galaxia.sintesis ?? [])
      if (normalizar(s.titulo).includes(q) || normalizar(s.texto).includes(q))
        fuera.push({ clave: `u:${s.id}`, tipo: 'union', tema: null, idea: null, union: s.id, texto: s.titulo, detalle: s.uniones ? t('{n} nexos', { n: piezasDe(s).length }) : `${s.de.length}`, color: '' })
    const colores = new Map(galaxia.temas.map((t) => [t.id, t.color]))
    // Las notas de voz salen también por su categoría (las de solo audio no tienen texto en el que buscar).
    const porCategoria = (i: Galaxia['ideas'][number]): boolean =>
      !!i.audio &&
      i.temas.some((id) => {
        const t = galaxia.temas.find((x) => x.id === id)
        const s = t?.subtemas.find((x) => x.id === i.subtemas[id])
        return !!t && (normalizar(t.nombre).includes(q) || (!!s && normalizar(s.nombre).includes(q)))
      })
    const ideas = galaxia.ideas
      .filter((i) => normalizar(i.texto).includes(q) || porCategoria(i))
      .sort((a, b) => (a.fecha < b.fecha ? 1 : -1))
      .slice(0, MAX_IDEAS)
    for (const i of ideas)
      fuera.push({
        clave: `i:${i.id}`,
        tipo: 'idea',
        tema: i.temas[0] ?? null,
        idea: i.id,
        texto: i.texto ? recorte(i.texto, q) : t('Nodo de voz'),
        detalle: i.audio ? minutos(i.duracion ?? 0) : '',
        color: colores.get(i.temas[0]) ?? '#5d5d66'
      })
    return fuera
  }, [galaxia, consulta])

  const elegir = (r: Resultado | undefined): void => {
    if (!r) return
    setAbierto(false)
    if (r.union) alElegirUnion(r.union)
    else if (r.idea) alElegirIdea(r.idea)
    else if (r.tema) alElegirTema(r.tema, r.sub)
  }

  const temas = resultados.filter((r) => r.tipo === 'tema')
  const uniones = resultados.filter((r) => r.tipo === 'union')
  const ideas = resultados.filter((r) => r.tipo === 'idea')
  const fila = (r: Resultado): React.JSX.Element => {
    const i = resultados.indexOf(r)
    return (
      <li
        key={r.clave}
        id={`resultado-${i}`}
        role="option"
        aria-selected={i === activo}
        className={i === activo ? 'activo' : undefined}
        onMouseEnter={() => setActivo(i)}
        // Antes de que el cuadro pierda el foco y cierre la lista.
        onMouseDown={(e) => {
          e.preventDefault()
          elegir(r)
          // Elegido con el ratón, el foco sale del cuadro (19/12): si no, ←/→, +/− y el primer Esc no respondían.
          ;(document.activeElement as HTMLElement | null)?.blur()
        }}
      >
        {r.tipo === 'union' ? <Hexagono /> : <i style={{ background: r.color }} />}
        <span className="texto">{r.texto}</span>
        {r.detalle && <span className="detalle">{r.detalle}</span>}
      </li>
    )
  }

  const visible = abierto && consulta.trim() !== ''
  return (
    <div className="buscador">
      <svg width="13" height="13" viewBox="0 0 13 13" aria-hidden="true">
        <circle cx="5.5" cy="5.5" r="4.25" stroke="currentColor" fill="none" strokeWidth="1.3" />
        <path d="M8.7 8.7 12 12" stroke="currentColor" strokeWidth="1.3" />
      </svg>
      <input
        ref={ref}
        type="search"
        role="combobox"
        aria-label={t('Buscar nodos y categorías')}
        aria-expanded={visible}
        aria-controls="resultados"
        aria-activedescendant={visible && resultados.length ? `resultado-${activo}` : undefined}
        placeholder={t('Buscar')}
        value={consulta}
        spellCheck={false}
        onChange={(e) => {
          alCambiar(e.target.value)
          setActivo(0)
          setAbierto(true)
        }}
        onFocus={() => setAbierto(true)}
        onBlur={() => setAbierto(false)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault()
            setActivo((a) => Math.min(a + 1, resultados.length - 1))
          } else if (e.key === 'ArrowUp') {
            e.preventDefault()
            setActivo((a) => Math.max(a - 1, 0))
          } else if (e.key === 'Enter') {
            e.preventDefault()
            elegir(resultados[activo])
            e.currentTarget.blur()
          } else if (e.key === 'Escape') {
            e.preventDefault()
            alCambiar('')
            e.currentTarget.blur()
          }
        }}
      />
      {!consulta && <kbd className="tecla">Ctrl+F</kbd>}
      {visible && (
        <div className="resultados" id="resultados" role="listbox" aria-label={t('Resultados')}>
          {resultados.length === 0 && <p className="nada">{t('Nada con «{consulta}»', { consulta: consulta.trim() })}</p>}
          {temas.length > 0 && (
            <>
              <p className="grupo">{t('Categorías')}</p>
              <ul>{temas.map(fila)}</ul>
            </>
          )}
          {uniones.length > 0 && (
            <>
              <p className="grupo">{t('Nexos')}</p>
              <ul>{uniones.map(fila)}</ul>
            </>
          )}
          {ideas.length > 0 && (
            <>
              <p className="grupo">{t('Nodos')}</p>
              <ul>{ideas.map(fila)}</ul>
            </>
          )}
        </div>
      )}
    </div>
  )
}
