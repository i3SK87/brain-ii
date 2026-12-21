import { useEffect, useMemo, useRef, useState } from 'react'
import type { Tema } from '@shared/tipos'
import { normalizar } from '@shared/galaxia'
import { t } from '@shared/i18n'


interface Opcion {
  tema: string
  subtema: string
  color: string
  /** Una categoría que aún no existe: se crea al elegirla. */
  nueva?: boolean
}

/** Para comparar «BRAIN II / Audio» con «brain ii/au»: sin tildes, mayúsculas ni espacios junto a la barra. */
const comparable = (s: string): string => normalizar(s).replace(/\s*\/\s*/g, '/')

interface Props {
  temas: Tema[]
  alElegir: (tema: string, subtema: string) => void
  alCerrar: () => void
}

/**
 * Cambiar la categoría de una nota desde su chip: la misma lista que sale con
 * «#» al apuntar. Se escribe para filtrar, ↑/↓ y Enter (o un clic) para
 * elegir, Esc para dejarlo. Si lo escrito no existe, se ofrece crearlo:
 * «Tema» o «Tema/Subtema».
 */
export function ElegirCategoria({ temas, alElegir, alCerrar }: Props): React.JSX.Element {
  const [consulta, setConsulta] = useState('')
  const [activa, setActiva] = useState(0)
  /** La lista enseña cinco filas y baja con la rueda (15/12); con las flechas, la elegida se queda a la vista. */
  const lista = useRef<HTMLUListElement>(null)

  const opciones = useMemo<Opcion[]>(() => {
    const q = comparable(consulta.trim())
    const fuera: Opcion[] = []
    for (const t of temas) {
      if (comparable(t.nombre).includes(q)) fuera.push({ tema: t.nombre, subtema: '', color: t.color })
      for (const s of t.subtemas) if (comparable(`${t.nombre}/${s.nombre}`).includes(q)) fuera.push({ tema: t.nombre, subtema: s.nombre, color: t.color })
    }
    const [tema, ...resto] = consulta.split('/')
    const subtema = resto.join('/').trim()
    const exacta = fuera.some((o) => comparable(o.subtema ? `${o.tema}/${o.subtema}` : o.tema) === q)
    if (tema.trim() && !exacta) fuera.push({ tema: tema.trim(), subtema, color: '#5d5d66', nueva: true })
    return fuera
  }, [consulta, temas])

  const elegida = Math.min(activa, Math.max(0, opciones.length - 1))
  useEffect(() => {
    lista.current?.querySelector(`#opcion-${elegida}`)?.scrollIntoView({ block: 'nearest' })
  }, [elegida])
  const elegir = (o: Opcion): void => alElegir(o.tema, o.subtema)

  return (
    <div className="elegir">
      <input
        autoFocus
        type="text"
        spellCheck={false}
        placeholder={t('Categoría o Categoría/Subcategoría')}
        aria-label={t('Nueva categoría')}
        role="combobox"
        aria-controls="opciones-categoria"
        aria-expanded={opciones.length > 0}
        aria-activedescendant={opciones.length > 0 ? `opcion-${elegida}` : undefined}
        value={consulta}
        onChange={(e) => {
          setConsulta(e.target.value)
          setActiva(0)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault()
            alCerrar()
          } else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && opciones.length > 0) {
            e.preventDefault()
            const n = opciones.length
            setActiva((elegida + (e.key === 'ArrowDown' ? 1 : -1) + n) % n)
          } else if ((e.key === 'Enter' || e.key === 'Tab') && opciones.length > 0) {
            e.preventDefault()
            elegir(opciones[elegida])
          }
        }}
      />
      {opciones.length > 0 && (
        <ul ref={lista} id="opciones-categoria" className="categorias" role="listbox" aria-label={t('Categorías')}>
          {opciones.map((o, i) => {
            return (
              <li
                key={`${o.nueva ? '+' : ''}${o.tema}/${o.subtema}`}
                id={`opcion-${i}`}
                role="option"
                aria-selected={i === elegida}
                className={i === elegida ? 'activa' : undefined}
                onMouseEnter={() => setActiva(i)}
                // Antes de que el cuadro de texto pierda el foco.
                onMouseDown={(e) => {
                  e.preventDefault()
                  elegir(o)
                }}
              >
                <i style={{ background: o.color, color: o.color }} />
                {o.nueva && <span className="sub">{t('Nueva:')}</span>}
                {o.tema}
                {o.subtema && <span className="sub">/ {o.subtema}</span>}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
