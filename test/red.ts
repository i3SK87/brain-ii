import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Almacen, aArchivo, deArchivo } from '../src/main/almacen'
import { buscarClaude, construirPrompt, interpretar, type Lanzador } from '../src/main/clasificar'
import { avisoNodosNuevos } from '../src/shared/red'
import { leerAviso } from '../src/shared/avisoCorto'
import { promptNodosVoz, promptResumen, resumirEnNodos, resumirVoz } from '../src/main/resumir'
import { DICE_HORA } from '../src/shared/recordatorios'
import type { Galaxia, Idea } from '../src/shared/tipos'
import { textoAlDia } from '../src/shared/recordatorios'
import { bloques, curva, curvaFija, grupos, hilosDe, ramas, sitioJuntoATema, sitioSintesis, trozos, vecinas } from '../src/shared/red'
import { buscarHilos, expandir, interpretarAbsorber, mirarAbsorber, promptAbsorber, interpretarApps, interpretarExpandir, interpretarHilos, interpretarTitulos, interpretarUnir, mirarApps, promptApps, promptExpandir, promptHilos, promptTitulos, promptUnir, titular, unir } from '../src/main/red'
import { AlmacenAjustes } from '../src/main/ajustes'
import { argumentosClaude, leerUso, modeloPara, ponerModelos } from '../src/main/modelos'
import { errorLegible, leerSalida } from '../src/main/clasificar'
import { escritorioDeArranque } from '../src/main/escritorio'
import { terminalesLinux } from '../src/main/desarrollar'
import { PRIMER_ENCARGO, abrirClaude, appPropuesta, archivosDelProyecto, argumentosTerminal, carpetaDeApp, carpetaPropuesta, nombreDeCarpeta, prepararProyecto } from '../src/main/desarrollar'
import { rematar, sintesisAArchivo, sintesisDeArchivo, soloCorrige } from '../src/main/almacen'
import { sucesos, tandas } from '../src/shared/historial'
import { ACEPTADA, conLoSuyo, lineaDecidida, mismaPregunta, puntosDe } from '../src/shared/apartados'
import { leerHechas } from '../src/shared/hitos'
import { avanceDelOrden, decisionesPerdidas, conOrden, cuentaHitos, hitosAMarkdown, hitosAlDia, hitosDelPlan, hitosEnOrden, hitosSueltos, leerHitos, puntosDelOrden } from '../src/shared/hitos'
import { corregir, interpretarCorregir, promptCorregir } from '../src/main/red'
import { cambiosPendientes, eventoDeRecordatorio, eventosDeseados, idDeEvento, minutosDeAviso } from '../src/shared/calendario'
import { carpeta, cierto, igual, lanza, prueba } from './ayudas'

/** Un nexo sin mirar el orden de sus claves (20/12): nace absorbido, y al leerlo `plegada` sale detrás de lo demás. */
const porClaves = (o: object): object => Object.fromEntries(Object.entries(o).sort(([k1], [k2]) => (k1 < k2 ? -1 : 1)))

export async function pruebasRed(): Promise<void> {
  console.log('Red de pensamientos')
  const otra = join(carpeta, 'red')
  const al = new Almacen(otra)
  const grifo = al.guardar('Cambiar el grifo del baño')
  const alicatado = al.guardar('Quitar el alicatado de la cocina')
  const pan = al.guardar('Comprar pan')
  await prueba('los hilos se guardan sin repetir, en cualquier orden, y solo entre notas que existen', () => {
    igual(al.ponerHilos([{ a: alicatado.id, b: grifo.id, motivo: '  el mismo   fontanero puede hacer las dos ' }]), 1)
    igual(al.ponerHilos([{ a: grifo.id, b: alicatado.id, motivo: 'otra vez' }, { a: pan.id, b: pan.id, motivo: 'consigo' }, { a: pan.id, b: 'no-existe', motivo: 'x' }]), 0)
    const g = new Almacen(otra).galaxia()
    igual(g.hilos, [{ a: alicatado.id, b: grifo.id, motivo: 'el mismo fontanero puede hacer las dos' }])
    igual(hilosDe(g, grifo.id).map((h) => [h.otra, h.motivo]), [[alicatado.id, 'el mismo fontanero puede hacer las dos']])
    igual(vecinas(g, grifo.id), [grifo.id, alicatado.id])
  })
  await prueba('aceptar una idea propuesta la apunta sin clasificar y unida a la suya, como rama', () => {
    const nueva = al.aceptarPropuesta(grifo.id, 'Pedir presupuesto al fontanero', 'siguiente paso')
    igual(nueva.temas, [])
    const h = new Almacen(otra).galaxia().hilos!.find((x) => x.b === nueva.id)!
    igual([h.a, h.motivo, h.rama], [grifo.id, 'propuesta de Claude: siguiente paso', true])
    lanza(() => al.aceptarPropuesta('no-existe', 'Algo', 'x'), /ya no existe/)
  })
  await prueba('una síntesis se guarda, se lee, se cambia y pierde las notas que se borran', () => {
    lanza(() => al.crearSintesis('Solo una', 'x', [pan.id]), /al menos dos/)
    const s = al.crearSintesis('Reforma de la casa', '**Orden.** Primero la cocina.\n\n- Albañil\n- Fontanero', [alicatado.id, grifo.id, pan.id, 'fantasma'])
    igual(s.de, [alicatado.id, grifo.id, pan.id])
    const leida = new Almacen(otra).galaxia().sintesis!.find((x) => x.id === s.id)!
    igual([leida.titulo, leida.texto, leida.de], [s.titulo, s.texto, s.de])
    igual(al.cambiarSintesis(s.id, '  Reforma  ', 'Otro texto').titulo, 'Reforma')
    al.borrar(pan.id)
    const tras = new Almacen(otra).galaxia()
    igual(tras.sintesis!.find((x) => x.id === s.id)!.de, [alicatado.id, grifo.id])
    al.borrar(grifo.id)
    igual(new Almacen(otra).galaxia().hilos, [], 'los hilos del grifo siguen:')
    al.borrarSintesis(s.id)
    igual(new Almacen(otra).galaxia().sintesis, [])
  })
  await prueba('el archivo de una síntesis va y vuelve igual', () => {
    const s = { id: 'x', titulo: 'Título: con dos puntos', texto: 'Uno\n\n- dos', fecha: '2026-12-14T10:00:00.000Z', de: ['a-1', 'b-2'] }
    igual(sintesisDeArchivo('x', sintesisAArchivo(s)), s)
    igual(sintesisDeArchivo('x', 'sin cabecera'), null)
  })
  await prueba('los hilos de una nota que no se puede leer al arrancar no se pierden al guardar la red', () => {
    const dir = mkdtempSync(join(tmpdir(), 'brain-ii-ilegible-'))
    try {
      const al = new Almacen(dir)
      const x = al.guardar('Uno')
      const y = al.guardar('Dos')
      const z = al.guardar('Tres')
      al.ponerHilos([{ a: x.id, b: y.id, motivo: 'm' }])
      // Que no se pueda leer: en su sitio, una carpeta con su nombre (como un archivo bloqueado).
      const ruta = join(dir, 'ideas', `${y.id}.md`)
      const texto = readFileSync(ruta, 'utf8')
      rmSync(ruta)
      mkdirSync(ruta)
      const otra = new Almacen(dir)
      igual(otra.galaxia().hilos, [], 'no se enseña')
      otra.ponerHilos([{ a: x.id, b: z.id, motivo: 'otro' }])
      rmSync(ruta, { recursive: true })
      writeFileSync(ruta, texto, 'utf8')
      igual(new Almacen(dir).galaxia().hilos!.length, 2, 'vuelve cuando se puede leer')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
  await prueba('un hilos.json roto no impide arrancar', () => {
    writeFileSync(join(otra, 'hilos.json'), '{roto', 'utf8')
    const nueva = new Almacen(otra)
    igual(nueva.galaxia().hilos, [])
    cierto(!nueva.redTejida, 'apartado el roto, la red se vuelve a tejer entera (no se guardan solo los hilos nuevos encima)')
  })

  await prueba('la curva de un hilo pasa por sus dos notas y su rótulo cae cerca del medio', () => {
    const c = curva({ x: 0, y: 0 }, { x: 100, y: 0 })
    cierto(c.d.startsWith('M0.0 0.0 Q') && c.d.endsWith('100.0 0.0'), c.d)
    igual([Math.round(c.medio.x), Math.round(c.medio.y)], [50, 9])
  })
  await prueba('un hilo que pasaría por la calavera se arquea por el otro lado, lejos de ella', () => {
    const sol = { x: 640, y: 400 }
    const arriba = curva({ x: 500, y: 350 }, { x: 780, y: 350 }, 0.18, sol)
    cierto(arriba.medio.y < 350 - 60, `pasa cerca: ${arriba.medio.y}`)
    const abajo = curva({ x: 780, y: 450 }, { x: 500, y: 450 }, 0.18, sol)
    cierto(abajo.medio.y > 450 + 60, `pasa cerca: ${abajo.medio.y}`)
    // Lejos de la calavera, la curva suave de siempre.
    const lejos = curva({ x: 0, y: 0 }, { x: 100, y: 0 }, 0.18, sol)
    igual(Math.round(Math.abs(lejos.medio.y)), 9)
  })
  await prueba('un hilo no cambia de forma mientras sus notas giran: lo guían sus temas', () => {
    const sol = { x: 640, y: 400 }
    const ta = { x: 300, y: 380 }
    const tb = { x: 980, y: 380 }
    // Dos temas a los lados con la calavera en medio: el arco va siempre por el mismo lado
    // y con la misma fuerza, aunque las notas den vueltas alrededor de sus temas.
    const fuerzas = new Set<string>()
    for (let g = 0; g < 360; g += 15) {
      const r = (g * Math.PI) / 180
      const a = { x: ta.x + Math.cos(r) * 50, y: ta.y + Math.sin(r) * 50 }
      const b = { x: tb.x + Math.cos(r) * 50, y: tb.y + Math.sin(r) * 50 }
      const c = curvaFija(a, b, ta, tb, sol, 150, 'x|y')
      const mx = (a.x + b.x) / 2
      const my = (a.y + b.y) / 2
      const largo = Math.hypot(b.x - a.x, b.y - a.y)
      // La calavera queda por debajo de la recta: el arco, por arriba.
      cierto(c.medio.y < my, `cambia de lado a ${g}°`)
      fuerzas.add((Math.hypot(c.control.x - mx, c.control.y - my) / largo).toFixed(4))
    }
    igual(fuerzas.size, 1)
    // Dos notas del mismo tema: arco suave, siempre hacia el mismo lado para el mismo hilo.
    const t = { x: 300, y: 300 }
    const uno = curvaFija({ x: 260, y: 300 }, { x: 340, y: 300 }, t, t, sol, 150, 'p|q')
    const otro = curvaFija({ x: 300, y: 260 }, { x: 300, y: 340 }, t, t, sol, 150, 'p|q')
    igual(Math.round(Math.abs(uno.medio.y - 300)), 7)
    igual(Math.sign(uno.control.y - 300), Math.sign(-(otro.control.x - 300)))
  })
  await prueba('una síntesis va junto a su tema, por fuera de su cúmulo y lejos de la calavera', () => {
    const sol = { x: 640, y: 400 }
    const p = sitioJuntoATema({ x: 940, y: 400 }, 60, sol, 0, 1)
    igual([Math.round(p.x), Math.round(p.y)], [1034, 400])
    // Dos en el mismo tema: a la misma distancia, separadas.
    const a = sitioJuntoATema({ x: 940, y: 400 }, 60, sol, 0, 2)
    const b = sitioJuntoATema({ x: 940, y: 400 }, 60, sol, 1, 2)
    igual(Math.round(Math.hypot(a.x - 940, a.y - 400)), 94)
    cierto(Math.hypot(a.x - b.x, a.y - b.y) > 40, 'se pisan')
  })
  await prueba('las ideas propuestas brotan hacia fuera de la calavera, a la misma distancia', () => {
    const sol = { x: 640, y: 400 }
    const ps = ramas({ x: 840, y: 400 }, 4, sol)
    igual(ps.length, 4)
    for (const p of ps) {
      cierto(p.x > 840, 'brota hacia la calavera')
      igual(Math.round(Math.hypot(p.x - 840, p.y - 400)), 95)
    }
    igual(ramas({ x: 0, y: 0 }, 0, sol), [])
  })
  await prueba('una síntesis va en medio de sus notas, pero nunca encima de la calavera', () => {
    const sol = { x: 640, y: 400 }
    igual(sitioSintesis([{ x: 100, y: 100 }, { x: 300, y: 100 }], sol), { x: 200, y: 100 })
    const p = sitioSintesis([{ x: 540, y: 400 }, { x: 740, y: 400 }], sol)!
    igual(Math.round(Math.hypot(p.x - sol.x, p.y - sol.y)), 170)
    igual(sitioSintesis([], sol), null)
    const libre = sitioSintesis([{ x: 100, y: 100 }, { x: 300, y: 100 }], sol, [{ x: 205, y: 100 }])!
    cierto(Math.hypot(libre.x - 205, libre.y - 100) >= 20, `sigue encima de la nota: ${JSON.stringify(libre)}`)
  })
  await prueba('el Markdown sencillo de las síntesis: negritas, párrafos y listas', () => {
    igual(trozos('**Orden.** Primero'), [{ texto: 'Orden.', negrita: true }, { texto: ' Primero', negrita: false }])
    const b = bloques('**Orden.** Uno\ndos\n\n- a\n* b\n1. c\n## Título\nfin')
    igual(b.map((x) => x.tipo), ['parrafo', 'lista', 'parrafo'])
    igual(b[1].tipo === 'lista' ? b[1].elementos.length : 0, 3)
    igual(b[2].tipo === 'parrafo' ? b[2].trozos[0] : null, { texto: 'Título', negrita: true })
  })

  const nuevas = [{ id: 'n1', texto: 'Quitar el alicatado de la cocina', tema: 'Obras' }]
  const guardadas = [
    { id: 'g1', texto: 'Cambiar el grifo del baño', tema: 'Reformas' },
    { id: 'g2', texto: 'Comprar pan', tema: 'Compras' }
  ]
  await prueba('al buscar hilos se le enseñan las notas de todos los temas, y las reglas', () => {
    const p = promptHilos(nuevas, guardadas)
    cierto(p.includes('Comprar pan') && p.includes('Reformas'), 'faltan notas de otros temas')
    cierto(p.includes('No basta con ser del mismo tema'), 'falta la regla del mismo tema')
  })
  await prueba('de los hilos de Claude solo quedan los de ids reales, sin repetir y como mucho tres por nota', () => {
    const salida = JSON.stringify({
      is_error: false,
      structured_output: {
        hilos: [
          { id: 'n1', con: 'g1', motivo: ' el mismo fontanero ' },
          { id: 'g1', con: 'n1', motivo: 'al revés' },
          { id: 'n1', con: 'g1', motivo: 'repetido' },
          { id: 'n1', con: 'n1', motivo: 'consigo' },
          { id: 'n1', con: 'g9', motivo: 'inventado' },
          { id: 'n1', con: 'g2', motivo: '' }
        ]
      }
    })
    igual(interpretarHilos(salida, nuevas, guardadas), [{ a: 'n1', b: 'g1', motivo: 'el mismo fontanero' }])
  })
  await prueba('buscar hilos va con Haiku y sin herramientas; sin nada que comparar, ni se llama', async () => {
    let args: string[] = []
    const falso: Lanzador = async (_e, a) => {
      args = a
      return JSON.stringify({ is_error: false, structured_output: { hilos: [] } })
    }
    igual(await buscarHilos(nuevas, guardadas, join(carpeta, 'claude'), falso, 'claude.exe'), [])
    igual([args[args.indexOf('--model') + 1], args[args.indexOf('--tools') + 1]], ['haiku', ''])
    let llamado = false
    await buscarHilos(nuevas, [], join(carpeta, 'claude'), async () => ((llamado = true), ''), 'claude.exe')
    igual(llamado, false)
  })
  await prueba('expandir va con Sonnet, no repite lo ya propuesto y deja las ideas en 140', async () => {
    const p = promptExpandir({ id: 'a', texto: 'Regar el limonero', tema: 'Terraza' }, [{ id: 'b', texto: 'Macetas grandes' }], ['Riego por goteo'])
    cierto(p.includes('Macetas grandes') && p.includes('Riego por goteo') && p.includes('Terraza'), 'falta contexto')
    let modelo = ''
    const larga = 'x'.repeat(200)
    const falso: Lanzador = async (_e, a) => {
      modelo = a[a.indexOf('--model') + 1]
      return JSON.stringify({
        is_error: false,
        structured_output: { ideas: [{ texto: 'Riego por goteo', motivo: 'Variante' }, { texto: '«Abono en primavera»', motivo: '' }, { texto: larga, motivo: 'idea nueva' }, { texto: 'abono en primavera', motivo: 'x' }] }
      })
    }
    const ideas = await expandir({ id: 'a', texto: 'Regar el limonero' }, [], ['Riego por goteo'], join(carpeta, 'claude'), falso, 'claude.exe')
    igual(modelo, 'sonnet')
    igual(ideas.map((i) => i.motivo), ['idea nueva', 'idea nueva'])
    igual(ideas[0].texto, 'Abono en primavera')
    cierto(ideas[1].texto.length <= 140, 'se pasa de 140')
    await lanza(() => interpretarExpandir(JSON.stringify({ is_error: false, structured_output: { ideas: [{ texto: 'Riego por goteo', motivo: 'x' }] } }), ['riego por goteo']), /nada nuevo/)
  })
  await prueba('unir pide orden y decisiones, sin «Siguiente paso» y sin inventar datos', async () => {
    const p = promptUnir([{ id: 'a', texto: 'Quitar el alicatado', tema: 'Obras' }, { id: 'b', texto: 'Cambiar el grifo' }])
    cierto(p.includes('**Por decidir.**') && p.includes('No pongas «Siguiente paso»') && p.includes('No te inventes'), 'faltan reglas')
    cierto(promptUnir(nuevas, { anterior: { titulo: 'Antes', texto: 'v1' } }).includes('otra distinta'), 'rehacer no pide otra versión')
    const conRechazo = promptUnir(nuevas, { rechazadas: [{ titulo: 'Reforma exprés', texto: 'Todo en un fin de semana' }] })
    cierto(conRechazo.includes('no le convencieron') && conRechazo.includes('Reforma exprés'), 'no dice qué uniones se borraron')
    cierto(!promptUnir(nuevas).includes('no le convencieron'), 'sin rechazadas no las menciona')
    const falso: Lanzador = async () => JSON.stringify({ is_error: false, structured_output: { titulo: ' «Reforma de la casa» ', texto: '**Orden.** Cocina.\r\n' } })
    igual(await unir([...nuevas, ...guardadas], join(carpeta, 'claude'), undefined, falso, 'claude.exe'), { titulo: 'Reforma de la casa', texto: '**Orden.** Cocina.', app: false })
    cierto(p.includes('«app»: true solo si') && p.includes('un viaje'), 'no pide decir si es una app')
    igual(interpretarUnir(JSON.stringify({ is_error: false, structured_output: { titulo: 'Diario de cafés', texto: 'x', app: true } })).app, true)
    await lanza(() => unir(nuevas, join(carpeta, 'claude'), undefined, falso, 'claude.exe'), /al menos dos/)
    await lanza(() => interpretarUnir(JSON.stringify({ is_error: false, structured_output: { titulo: '', texto: 'x' } })), /no ha devuelto/)
  })
  await prueba('editar con «#Tema#» la lleva a esa categoría; la que se queda vacía desaparece (16/12)', async () => {
    const a = new Almacen(join(carpeta, 'editar-etiqueta'))
    const n = a.guardar('#Escritura/Gramática# la mejora de gramática necesita mejoras')
    a.guardar('#BRAIN II# Nexos que absorben nodos')
    const g0 = a.galaxia()
    igual(g0.temas.map((t) => t.nombre).sort(), ['BRAIN II', 'Escritura'])
    const editada = a.editar(n.id, '#BRAIN II/Corrección# La mejora de gramática de BRAIN II necesita mejoras')
    const g = a.galaxia()
    const brain = g.temas.find((t) => t.nombre === 'BRAIN II')!
    igual(editada.texto, 'La mejora de gramática de BRAIN II necesita mejoras', 'la etiqueta no se guarda en el texto')
    igual(editada.temas, [brain.id])
    igual(brain.subtemas.find((x) => x.id === editada.subtemas[brain.id])?.nombre, 'Corrección')
    igual(g.temas.map((t) => t.nombre), ['BRAIN II'], 'Escritura, sin nodos, desaparece')
    await lanza(() => a.editar(n.id, '#BRAIN II#  '), /Falta el texto/)
  })
  await prueba('corregir: puntuación, tildes y mayúsculas, sin reescribir (16/12)', async () => {
    // Solo corregir: tildes, mayúsculas, signos y espacios valen; reescribir, no.
    cierto(soloCorrige('aver si mañana compro pan', 'A ver si mañana compro pan.'), 'espacios y punto')
    cierto(soloCorrige('q tal esta la abuela', '¿Qué tal está la abuela?'), 'una letra y signos')
    cierto(soloCorrige('comprar gta vi en muji', 'Comprar GTA VI en MUJI'), 'mayúsculas')
    cierto(!soloCorrige('comprar pan', 'Hay que ir a por pan mañana.'), 'reescrita')
    cierto(!soloCorrige('idea para una app de cafés', 'Idea para un juego de cafés'), 'otra palabra')
    cierto(promptCorregir([{ id: 'a', texto: 'hola' }]).includes('Solo corriges') && promptCorregir([{ id: 'a', texto: 'hola' }]).includes('"hola"'), 'el encargo')
    const salida = JSON.stringify({ is_error: false, structured_output: { notas: [{ id: 'a', texto: ' Hola.\r\n' }, { id: 'a', texto: 'Otra' }, { id: 'z', texto: 'x' }, { id: 'b', texto: '' }] } })
    igual(interpretarCorregir(salida, [{ id: 'a' }, { id: 'b' }]), [{ id: 'a', texto: 'Hola.' }])
    igual(await corregir([], join(carpeta, 'claude')), [], 'sin notas no llama')
    // En el almacén: se repasan todas una vez, las nuevas primero; lo escrito a mano se respeta.
    const a = new Almacen(join(carpeta, 'corregir'))
    const vieja = a.guardar('q tal esta la abuela', new Date('2026-12-01T10:00:00Z'))
    const nueva = a.guardar('comprar pan', new Date('2026-12-02T10:00:00Z'))
    const otra = a.guardar('ir al cine', new Date('2026-12-03T10:00:00Z'))
    igual(a.porCorregir().map((i) => i.id), [otra.id, nueva.id, vieja.id], 'todas, las nuevas primero')
    const n = a.corregir([
      { id: vieja.id, de: vieja.texto, texto: '¿Qué tal está la abuela?' },
      { id: nueva.id, de: nueva.texto, texto: 'Hay que ir a por pan mañana.' },
      { id: otra.id, de: 'texto de antes', texto: 'Ir al cine' }
    ])
    igual(n, 1, 'solo la que solo corrige')
    const leidas = new Almacen(join(carpeta, 'corregir')).galaxia().ideas
    igual(leidas.find((i) => i.id === vieja.id)?.texto, '¿Qué tal está la abuela?')
    igual(leidas.find((i) => i.id === nueva.id)?.texto, 'comprar pan', 'la reescrita no se pone')
    igual(new Almacen(join(carpeta, 'corregir')).porCorregir().map((i) => i.id), [otra.id], 'la que cambió mientras, otra vez; las demás, vistas')
    a.editar(otra.id, 'ir al cine con Ana')
    igual(a.porCorregir().map((i) => i.id), [otra.id], 'editada, se corrige otra vez (17/12)')
    // El historial (17/12): en tandas, del más nuevo al más antiguo; se corta con un hueco o al cambiar de sitio.
    const nodoEn = (id: string, min: number, origen?: 'telegram' | 'claude', audio?: string): Idea => ({ id, texto: id, fecha: new Date(Date.UTC(2026, 11, 17, 10, min)).toISOString(), temas: [], subtemas: {}, ...(origen ? { origen } : {}), ...(audio ? { audio } : {}) })
    igual(
      tandas([nodoEn('a', 0), nodoEn('b', 2), nodoEn('c', 4), nodoEn('d', 20), nodoEn('e', 21, 'telegram'), nodoEn('f', 22, 'telegram'), nodoEn('g', 23, undefined, 'g.webm')]).map((x) => [x.origen, x.ideas.map((i) => i.id).join('')]),
      [['voz', 'g'], ['telegram', 'fe'], ['mano', 'd'], ['mano', 'cba']]
    )
    igual(deArchivo('x', aArchivo({ ...nodoEn('x', 0), origen: 'telegram' }), '').origen, 'telegram', 'el origen se guarda')
    igual(
      sucesos({ ideas: [], temas: [], hilos: [], sintesis: [{ id: 'n', titulo: 'N', texto: 'x', fecha: '2026-12-10T00:00:00Z', de: [], proyecto: { carpeta: 'C:/n', desde: '2026-12-11T00:00:00Z', terminado: '2026-12-12T00:00:00Z' } }] }).map((x) => x.tipo),
      ['concluido', 'desarrollo', 'nexo'],
      'los sucesos de un nexo, del más nuevo al más antiguo'
    )
    // Mayúscula al principio y punto al final, siempre.
    igual(rematar('comprar pan'), 'Comprar pan.')
    igual(rematar('¿qué tal está la abuela?'), '¿Qué tal está la abuela?')
    igual(rematar('iPhone nuevo para mamá'), 'iPhone nuevo para mamá.')
    igual(rematar('mira esto https://ejemplo.com/a'), 'Mira esto https://ejemplo.com/a')
    igual(rematar('qué ganas 🎉'), 'Qué ganas 🎉')
    igual(rematar('«hola»'), '«Hola».')
    igual(rematar('Ya está.'), 'Ya está.')
    igual(rematar('Lista: pan, leche…'), 'Lista: pan, leche…')
    igual(a.corregir([{ id: otra.id, de: 'ir al cine con Ana', texto: 'ir al cine con Ana' }]), 1, 'aunque Claude la devuelva igual')
    igual(a.galaxia().ideas.find((i) => i.id === otra.id)?.texto, 'Ir al cine con Ana.')
  })
  await prueba('APPCEPTION: qué uniones se pueden desarrollar, y su proyecto', async () => {
    // Las uniones de antes: Claude dice sí o no, solo de las que existen y una vez.
    const uniones = [{ id: 'u1', titulo: 'Diario de cafés', texto: 'Una app' }, { id: 'u2', titulo: 'Viaje a Japón', texto: 'Un viaje' }]
    cierto(promptApps(uniones).includes('Diario de cafés') && promptApps(uniones).includes('«app»: true solo si'), 'el encargo de mirar apps')
    const salida = JSON.stringify({ is_error: false, structured_output: { uniones: [{ id: 'u1', app: true }, { id: 'u2', app: false }, { id: 'u1', app: false }, { id: 'otra', app: true }, { id: 'u3', app: 'sí' }] } })
    igual(interpretarApps(salida, uniones), [{ id: 'u1', app: true }, { id: 'u2', app: false }])
    igual(await mirarApps([], join(carpeta, 'claude')), [], 'sin uniones no llama')
    // En el almacén: se guarda, se lee y se marca una vez; el proyecto, con su carpeta (con «:»).
    const a = new Almacen(join(carpeta, 'appception'))
    const [x, y] = ['Apuntar cafés', 'Puntuar acidez'].map((t) => a.guardar(t))
    const vieja = a.crearSintesis('Diario de cafés', 'Plan', [x.id, y.id])
    const nueva = a.crearSintesis('Otra', 'Plan', [x.id, y.id], new Date(), true, false)
    igual(a.porMarcarApp().map((s) => s.id), [vieja.id], 'solo la que no lo dice')
    igual(a.marcarApps([{ id: vieja.id, app: true }, { id: nueva.id, app: true }]), 1, 'la que ya lo decía no cambia')
    const conProyecto = a.ponerProyecto(vieja.id, 'C:\\Users\\yo\\Projects\\diario-de-cafes', new Date('2026-12-15T10:00:00Z'))
    const leida = new Almacen(join(carpeta, 'appception')).galaxia().sintesis!.find((s) => s.id === vieja.id)!
    igual([leida.app, leida.proyecto], [true, { carpeta: 'C:\\Users\\yo\\Projects\\diario-de-cafes', desde: '2026-12-15T10:00:00.000Z' }])
    igual(porClaves(sintesisDeArchivo(conProyecto.id, sintesisAArchivo(conProyecto))!), porClaves(conProyecto), 'el archivo va y vuelve igual')
    igual(a.rehacerSintesis(vieja.id, 'Diario de cafés', 'Otro plan', undefined, false).app, true, 'con proyecto sigue siendo app')
    // Terminado (16/12): se guarda, va y vuelve en el archivo, sobrevive a rehacerlo y se puede reabrir.
    const terminada = a.terminarProyecto(vieja.id, true, new Date('2026-12-16T20:00:00Z'))
    igual(terminada.proyecto, { carpeta: 'C:\\Users\\yo\\Projects\\diario-de-cafes', desde: '2026-12-15T10:00:00.000Z', terminado: '2026-12-16T20:00:00.000Z' })
    igual(porClaves(sintesisDeArchivo(terminada.id, sintesisAArchivo(terminada))!), porClaves(terminada), 'terminado: el archivo va y vuelve igual')
    igual(new Almacen(join(carpeta, 'appception')).galaxia().sintesis!.find((s) => s.id === vieja.id)!.proyecto?.terminado, '2026-12-16T20:00:00.000Z')
    igual(a.rehacerSintesis(vieja.id, 'Diario de cafés', 'Plan otra vez', undefined, false).proyecto?.terminado, '2026-12-16T20:00:00.000Z', 'rehecho, sigue terminado')
    igual(terminada.plegada, true, 'concluido, se pliega solo')
    // ¿Absorber? (16/12): Claude mira los desplegados una vez por grupo; «Ahora no» lo calla hasta que el grupo cambie.
    // Desde el 20/12 nacen absorbidos y lo suelto se absorbe solo: esto solo queda para uno que siga suelto.
    a.plegarNexo(nueva.id, false)
    igual(a.porMirarAbsorber().map((s) => s.id), [nueva.id], 'el plegado no se mira')
    igual(a.marcarAbsorber([{ id: nueva.id, absorber: true, motivo: 'ya es una idea redonda' }, { id: vieja.id, absorber: true, motivo: 'x' }]), 1, 'el plegado no se marca')
    const sugerida = new Almacen(join(carpeta, 'appception')).galaxia().sintesis!.find((s) => s.id === nueva.id)!
    igual(sugerida.absorber, 'ya es una idea redonda', 'el porqué va y vuelve en el archivo')
    igual(porClaves(sintesisDeArchivo(sugerida.id, sintesisAArchivo(sugerida))!), porClaves(sugerida), 'absorber: el archivo va y vuelve igual')
    igual(a.porMirarAbsorber(), [], 'mirado, no se vuelve a mirar')
    a.noAbsorber(nueva.id)
    igual(a.galaxia().sintesis!.find((s) => s.id === nueva.id)!.absorber, undefined, '«Ahora no» quita el aviso')
    igual(a.porMirarAbsorber(), [], 'y no vuelve a preguntar con el mismo grupo')
    a.marcarAbsorber([{ id: nueva.id, absorber: true, motivo: 'ocupa media categoría' }])
    igual(a.plegarNexo(nueva.id, true).absorber, undefined, 'absorbido, el aviso se va')
    a.plegarNexo(nueva.id, false)
    const conOtra = a.rehacerSintesis(nueva.id, 'Otra', 'Plan', [x.id, y.id, a.guardar('Moler fino').id], false)
    igual(a.porMirarAbsorber().map((s) => s.id), [conOtra.id], 'con el grupo cambiado, se vuelve a mirar')
    const nexos = [{ id: 'n1', titulo: 'Diario de cafés', nodos: [{ texto: 'Apuntar cafés', hecho: false, fecha: '2026-12-01' }], enSuCategoria: 9 }, { id: 'n2', titulo: 'Viaje', nodos: [], enSuCategoria: 3 }]
    cierto(promptAbsorber(nexos, 40).includes('Diario de cafés') && promptAbsorber(nexos, 40).includes('No hay números fijos'), 'el encargo de mirar si absorber')
    const salidaAbs = JSON.stringify({ is_error: false, structured_output: { nexos: [{ id: 'n1', absorber: true, motivo: ' ya es una idea redonda. ' }, { id: 'n2', absorber: true, motivo: '' }, { id: 'n1', absorber: false, motivo: '' }, { id: 'otro', absorber: true, motivo: 'x' }] } })
    igual(interpretarAbsorber(salidaAbs, nexos), [{ id: 'n1', absorber: true, motivo: 'ya es una idea redonda' }, { id: 'n2', absorber: false, motivo: '' }], 'sin porqué no hay aviso')
    igual(await mirarAbsorber([], 10, join(carpeta, 'claude')), [], 'sin nexos no llama')
    igual(sintesisDeArchivo(terminada.id, sintesisAArchivo(terminada))?.plegada, true, 'plegada: va y vuelve en el archivo')
    igual(a.plegarNexo(vieja.id, false).plegada, undefined, 'se despliega a mano')
    igual(a.plegarNexo(vieja.id, true).plegada, true, 'y se vuelve a plegar')
    // Reanudado, sigue con sus nodos dentro (20/12, él: los nexos absorben siempre).
    igual(a.terminarProyecto(vieja.id, false).plegada, true, 'reanudado, sigue absorbido')
    a.terminarProyecto(vieja.id, true)
    igual(a.terminarProyecto(vieja.id, false).proyecto, { carpeta: 'C:\\Users\\yo\\Projects\\diario-de-cafes', desde: '2026-12-15T10:00:00.000Z' }, 'reabierto')
    a.quitarProyecto(vieja.id)
    // Dar por hecho un nexo sin desarrollo (18/12): sus nodos, hechos; plegado y sin nada por decidir; y se reabre.
    const viaje = a.crearSintesis('Viaje', '**Orden.**\n- Ir\n\n**Por decidir.**\n- ¿En tren?', [x.id, y.id])
    const hecho = a.darPorHecho(viaje.id, true)
    igual([hecho.plegada, hecho.texto.includes('Por decidir'), a.galaxia().ideas.filter((i) => [x.id, y.id].includes(i.id)).every((i) => i.hecha)], [true, false, true])
    const reabierto = a.darPorHecho(viaje.id, false)
    igual([reabierto.plegada, a.galaxia().ideas.some((i) => [x.id, y.id].includes(i.id) && i.hecha)], [true, false], 'reabierto, sus nodos pendientes y siguen dentro')
    lanza(() => a.darPorHecho(conProyecto.id, true), /desarrollo/)
    igual(a.galaxia().sintesis!.find((s) => s.id === vieja.id)!.proyecto, undefined)
    // La carpeta: en Projects, sin tildes, y con número si ya existe.
    igual(nombreDeCarpeta('Diario de cafés'), 'diario-de-cafes')
    igual(nombreDeCarpeta('¿¡!?'), 'proyecto')
    const raiz = join(carpeta, 'Projects')
    igual(carpetaPropuesta('Diario de cafés', raiz, (r) => r === join(raiz, 'diario-de-cafes')), join(raiz, 'diario-de-cafes-2'))
    // Los archivos: CLAUDE.md con las reglas; el plan y las notas con sus hilos.
    const archivos = archivosDelProyecto('Diario de cafés', '**Orden.** Ficha.', [{ texto: 'Apuntar cafés', tema: 'Café', hilos: [{ con: 'Puntuar acidez', motivo: 'la ficha' }] }])
    cierto(archivos.claude.includes('español de España') && archivos.claude.includes('No crees repositorios') && archivos.claude.includes('brain-ii/plan.md'), 'faltan reglas en CLAUDE.md')
    igual(archivos.notas, '# Notas de «Diario de cafés»\n\n- Apuntar cafés _(Café)_\n  - unida a «Puntuar acidez»: la ficha\n')
    cierto(archivos.plan.startsWith('# Diario de cafés\n\n> ') && archivos.plan.includes('decisiones.md') && archivos.plan.endsWith('\n\n**Orden.** Ficha.\n'), 'el plan, con el aviso de dónde van las decisiones')
    const dir = join(raiz, 'diario-de-cafes')
    lanza(() => prepararProyecto('Projects\\relativa', archivos, true), /ruta entera/)
    igual(prepararProyecto(dir, archivos, true), dir)
    cierto(existsSync(join(dir, 'CLAUDE.md')) && existsSync(join(dir, 'brain-ii', 'notas.md')), 'no ha escrito la carpeta')
    lanza(() => prepararProyecto(dir, archivos, true), /ya existe y tiene cosas/)
    writeFileSync(join(dir, 'CLAUDE.md'), 'mío')
    prepararProyecto(dir, { ...archivos, plan: 'nuevo' }, false)
    igual([readFileSync(join(dir, 'CLAUDE.md'), 'utf8'), readFileSync(join(dir, 'brain-ii', 'plan.md'), 'utf8')], ['mío', 'nuevo'], 'al abrir: el plan al día y su CLAUDE.md intacto')
    lanza(() => prepararProyecto(join(raiz, 'no-esta'), archivos, false), /ya no está/)
    // Dónde se programa (22/12): en la app que ya existe, si su categoría se llama como ella; si no, en la carpeta nueva.
    igual(appPropuesta(['BRAIN II', 'Café', 'BRAIN II', undefined], raiz, (r) => r === join(raiz, 'brain-ii')), join(raiz, 'brain-ii'))
    igual([appPropuesta(['Café'], raiz, () => false), appPropuesta([undefined], raiz, () => true)], ['', ''], 'sin carpeta o sin categoría, es algo nuevo')
    igual([carpetaDeApp(' ', dir), carpetaDeApp(dir, join(raiz, 'nueva'))], [null, dir])
    lanza(() => carpetaDeApp(join(raiz, 'no-esta'), dir), /No encuentro la carpeta de la app/)
    lanza(() => carpetaDeApp(dir, dir), /no puede ser la de la app/)
    cierto(archivos.claude.includes('Es algo nuevo') && archivosDelProyecto('X', 'x', [], dir).claude.includes(`Su código está en \`${dir}\``), 'el CLAUDE.md dice dónde se programa')
    cierto(archivos.claude.includes('escribe `brain-ii/ficha.md`') && PRIMER_ENCARGO.includes('brain-ii/ficha.md') && archivos.claude.includes('en qué parte del «Orden» se hace cada cosa'), 'primero, la ficha, con cada cosa en su parte')
    // El terminal: Windows Terminal en la carpeta; si no está, Claude Code en su propia consola.
    cierto(!PRIMER_ENCARGO.includes(';'), 'un «;» partiría la orden de Windows Terminal')
    igual(argumentosTerminal(dir, 'C:\\claude.exe', true), ['-w', 'new', '-d', dir, 'C:\\claude.exe', PRIMER_ENCARGO])
    igual(argumentosTerminal(dir, 'C:\\claude.exe', false).slice(-1), ['--continue'])
    const lanzados: string[] = []
    await abrirClaude(dir, 'C:\\claude.exe', true, async (programa, args, cwd) => {
      lanzados.push(`${programa} ${args.length} ${cwd === dir}`)
      if (programa === 'wt.exe') throw new Error('ENOENT')
    }, 'win32')
    igual(lanzados, ['wt.exe 6 true', 'C:\\claude.exe 1 true'])
    await lanza(() => abrirClaude(dir, null, true, async () => undefined), /No encuentro Claude Code/)
  })
  await prueba('hitos: salen del «Orden» del plan, los marca Claude Code en hitos.md y BRAIN II los lee', async () => {
    const plan = [
      '**Idea central.** Un contenedor.',
      '',
      '**Orden.**',
      '- Entrada y salida seguras: sacar un nodo no lo borra.',
      '- Mover nodos de un nexo a otro conservando memoria y enlaces.',
      '- 1. Fusión de dos nexos solo si antes se propone. El resultante tiene un título.',
      '- **Navegación**: historial atrás/adelante.',
      '',
      '**Por decidir.**',
      '- ¿Una pregunta?'
    ].join('\n')
    igual(hitosDelPlan(plan), ['Entrada y salida seguras', 'Mover nodos de un nexo a otro conservando memoria y enlaces', 'Fusión de dos nexos solo si antes se propone', 'Navegación'])
    igual(hitosDelPlan('**Orden.** Marca las tiendas. Ordénalas por camino.\n\n**Por decidir.**\n- ¿Algo?'), ['Marca las tiendas', 'Ordénalas por camino'], 'un «Orden» en párrafo: sus frases')
    igual(hitosDelPlan('**Qué es.** Algo.'), [], 'sin «Orden», ninguno')
    const largo = 'Separar los audios largos en varios nodos por cambio de tema o por pausas, no por minutos ni por el número de palabras'
    igual(hitosDelPlan(`**Orden.**\n- ${largo}.`), [largo], 'uno largo, entero (22/12)')
    const md = hitosAMarkdown('Nexo', ['Uno', 'Dos'])
    cierto(md.includes('- [ ] Uno\n- [ ] Dos') && md.includes('[x]'), 'el archivo nuevo, sin marcar y con cómo marcarlo')
    igual(leerHitos(md).map((h) => h.estado), ['pendiente', 'pendiente'])
    const leidos = leerHitos('# H\n\n- [x] Uno — 16-12-2026\n- [X] Dos\n- [-] ~~Tres~~ (descartado)\n- [ ] Cuatro\n- [x] Uno\nTexto suelto\n')
    igual(leidos, [{ texto: 'Uno', estado: 'hecho', dia: '2026-12-16' }, { texto: 'Dos', estado: 'hecho' }, { texto: 'Tres', estado: 'descartado' }, { texto: 'Cuatro', estado: 'pendiente' }])
    const ahora = new Date(2026, 11, 17, 18, 30)
    const hitos = hitosAlDia(leidos, undefined, ahora)
    igual(hitos.map((h) => h.fecha), [new Date('2026-12-16T12:00:00').toISOString(), ahora.toISOString(), undefined, undefined], 'otro día, a mediodía; sin fecha, la de ahora')
    igual(hitosAlDia(leerHitos('- [x] Dos — 17-12-2026'), [{ texto: 'Dos', estado: 'hecho', fecha: '2026-12-17T09:00:00.000Z' }], new Date())[0].fecha, '2026-12-17T09:00:00.000Z', 'uno ya visto conserva su fecha')
    igual(cuentaHitos(hitos), { hechos: 3, total: 4 }, 'los descartados cuentan como resueltos')
    const alReves = hitosAlDia(leerHitos('- [x] Cinco — 12-18-2026\n- [x] Seis — 2026-02-30'), undefined, ahora)
    igual(alReves.map((h) => h.fecha), [ahora.toISOString(), ahora.toISOString()], 'una fecha imposible no rompe nada: cuenta como sin fecha')
    // En el «Orden» (17/12): cada hito, en el punto que más palabras suyas tiene; aguanta acortarlos o partir un punto.
    const puntos = [
      'Entrada y salida seguras: sacar un nodo no lo borra.',
      'Mover nodos de un nexo a otro conservando memoria y enlaces.',
      'Absorción de nodos dentro del nexo.',
      'Fusión de dos nexos solo si antes se propone.',
      'Navegación: historial atrás/adelante al nexo o nodo previo, y cámara/zoom que sigue al nodo recién creado.',
      'Enlaces externos tras una búsqueda web.'
    ]
    const marcas = hitosEnOrden(puntos, [
      { texto: 'Entrada y salida seguras', estado: 'hecho' },
      { texto: 'Mover nodos de un nexo a otro', estado: 'hecho' },
      { texto: 'Absorción de nodos dentro del nexo', estado: 'pendiente' },
      { texto: 'Fusión de dos nexos', estado: 'descartado' },
      { texto: 'Historial atrás/adelante al nexo o nodo previo', estado: 'hecho' },
      { texto: 'La cámara sigue al nodo recién creado', estado: 'pendiente' },
      { texto: 'Algo que no está en el plan', estado: 'hecho' }
    ])
    igual(marcas.map((m) => m?.estado ?? null), ['hecho', 'hecho', 'pendiente', 'descartado', 'parcial', null])
    igual(marcas[4]?.hitos.length, 2, 'un punto partido en dos hitos')
    // Los que no casan con ningún punto no se pierden (19/12): el menú del nexo los enseña aparte.
    const reescrito = ['Detectar la fecha al dictar y crear la alarma.', 'Avisar si la fecha no se entiende.']
    const deAntes = [
      { texto: 'Icono de alarma en el nodo', estado: 'hecho' as const, fecha: '2026-12-19T08:00:00.000Z' },
      { texto: 'Separar audios largos', estado: 'hecho' as const },
      { texto: 'Detectar la fecha al dictar', estado: 'pendiente' as const }
    ]
    igual(hitosSueltos(reescrito, deAntes).map((h) => h.texto), ['Icono de alarma en el nodo', 'Separar audios largos'], 'los que el «Orden» nuevo ya no nombra')
    igual(hitosSueltos([], deAntes).length, 3, 'sin «Orden» en lista, todos')
    igual(hitosSueltos(reescrito, undefined), [])
    // Manda el «Orden» (17/12): cuentan sus puntos; un hito que ya no está en él no cuenta.
    const texto = '**Qué es.** Algo.\n\n**Orden.**\n- Entrada y salida seguras: sin perder nada.\n- **Navegación**: historial atrás/adelante.\n\n**Por decidir.**\n- ¿Una?'
    igual(puntosDelOrden(texto), ['Entrada y salida seguras: sin perder nada.', '**Navegación**: historial atrás/adelante.'])
    igual(avanceDelOrden(texto, [{ texto: 'Entrada y salida seguras', estado: 'hecho' }, { texto: 'Historial atrás/adelante', estado: 'hecho' }, { texto: 'La cámara sigue al nodo recién creado', estado: 'pendiente' }]), { hechos: 2, total: 2 }, 'el que se quitó del «Orden» ya no cuenta')
    igual(avanceDelOrden('**Orden.** Un párrafo.', [{ texto: 'Uno', estado: 'hecho' }, { texto: 'Dos', estado: 'pendiente' }]), { hechos: 1, total: 2 }, 'sin lista, cuentan los hitos')
    igual(conOrden(texto, ['Uno', 'Dos']), '**Qué es.** Algo.\n\n**Orden.**\n- Uno\n- Dos\n\n**Por decidir.**\n- ¿Una?')
    igual(conOrden(texto, []), '**Qué es.** Algo.\n\n**Por decidir.**\n- ¿Una?', 'sin puntos, se quita')
    igual(conOrden('**Qué es.** Algo.\n\n**Por decidir.**\n- ¿Una?', ['Uno']), '**Qué es.** Algo.\n\n**Orden.**\n- Uno\n\n**Por decidir.**\n- ¿Una?', 'sin «Orden», tras el primer párrafo')
    igual(conOrden('**Orden.** Un solo día. Marca las tiendas.\n\n**Fin.** x', ['Marcar tiendas']), '**Orden.**\n- Marcar tiendas\n\n**Fin.** x', 'un «Orden» en párrafo pasa a lista')
    // En el almacén: se leen del hitos.md del proyecto, van y vuelven en el archivo del nexo y sobreviven a concluirlo.
    const dir = mkdtempSync(join(tmpdir(), 'hitos-'))
    const proyecto = join(dir, 'proyecto')
    mkdirSync(join(proyecto, 'brain-ii'), { recursive: true })
    const a = new Almacen(join(dir, 'datos'))
    const [x, y] = ['Apuntar cafés', 'Puntuar acidez'].map((t) => a.guardar(t))
    const s = a.crearSintesis('Diario de cafés', plan, [x.id, y.id])
    a.ponerProyecto(s.id, proyecto)
    igual(a.sincronizarHitos(), false, 'sin hitos.md, nada')
    writeFileSync(join(proyecto, 'brain-ii', 'hitos.md'), '- [x] Entrada y salida seguras — 16-12-2026\n- [ ] Mover nodos\n- [-] Fusión\n')
    igual(a.sincronizarHitos(ahora), true)
    igual(a.sincronizarHitos(ahora), false, 'sin cambios en el archivo, no se vuelve a leer')
    const conHitos = a.galaxia().sintesis!.find((z) => z.id === s.id)!
    igual(conHitos.proyecto?.hitos?.map((h) => h.estado), ['hecho', 'pendiente', 'descartado'])
    igual(porClaves(sintesisDeArchivo(conHitos.id, sintesisAArchivo(conHitos))!), porClaves(conHitos), 'con hitos: el archivo va y vuelve igual')
    igual(new Almacen(join(dir, 'datos')).galaxia().sintesis!.find((z) => z.id === s.id)!.proyecto?.hitos, conHitos.proyecto?.hitos)
    igual(a.terminarProyecto(s.id, true).proyecto?.hitos, conHitos.proyecto?.hitos, 'concluido, los conserva')
    igual(sucesos({ ideas: [], temas: [], sintesis: [a.galaxia().sintesis!.find((z) => z.id === s.id)!] }).filter((z) => z.tipo === 'hito').map((z) => [z.titulo, z.nexo]), [['Entrada y salida seguras', 'Diario de cafés']], 'en el historial, los hechos')
    // Al crear el proyecto: hitos.md con su «Orden»; al abrirlo otra vez, no se pisa.
    const archivos = archivosDelProyecto('Diario de cafés', plan, [])
    cierto(archivos.hitos.includes('- [ ] Entrada y salida seguras') && archivos.claude.includes('brain-ii/hitos.md'), 'hitos.md y su regla en CLAUDE.md')
    const otro = join(dir, 'otro')
    prepararProyecto(otro, archivos, true)
    writeFileSync(join(otro, 'brain-ii', 'hitos.md'), '- [x] Mío')
    prepararProyecto(otro, archivos, false)
    igual(readFileSync(join(otro, 'brain-ii', 'hitos.md'), 'utf8'), '- [x] Mío', 'al abrir, hitos.md no se pisa')
    cierto(existsSync(join(otro, 'brain-ii', 'hechas.md')) && archivos.claude.includes('brain-ii/hechas.md'), 'hechas.md y su regla')
    // Las decisiones (22/12): en su archivo, que nunca se pisa; las que ya estaban en el plan, rescatadas una vez.
    const rutaDec = join(otro, 'brain-ii', 'decisiones.md')
    const rutaPlan = join(otro, 'brain-ii', 'plan.md')
    cierto(existsSync(rutaDec) && archivos.claude.includes('brain-ii/decisiones.md'), 'decisiones.md y su regla')
    writeFileSync(rutaDec, '- Mía')
    prepararProyecto(otro, archivos, false)
    igual(readFileSync(rutaDec, 'utf8'), '- Mía', 'al abrir, decisiones.md no se pisa')
    rmSync(rutaDec)
    writeFileSync(rutaPlan, '# X\r\n\r\n**Decidido.**\r\n- De la app.\r\n- El borde es dorado (19-12-2026).\r\n')
    prepararProyecto(otro, archivosDelProyecto('X', '**Qué es.** Algo.\n\n**Decidido.**\n- De la app.', []), false)
    const rescatadas = readFileSync(rutaDec, 'utf8')
    cierto(rescatadas.includes('\n- El borde es dorado (19-12-2026).\n') && !rescatadas.includes('De la app'), 'un proyecto de antes: lo decidido en su plan pasa a decisiones.md')
    cierto(!readFileSync(rutaPlan, 'utf8').includes('dorado'), 'y el plan se pone al día')
    igual(decisionesPerdidas('**Qué es.** Algo.', ''), [], 'sin decisiones, nada que rescatar')
    cierto(archivosDelProyecto('X', plan, [{ id: '20261217-110120-29ae', texto: 'Hitos', hilos: [] }]).notas.includes('`20261217-110120-29ae`'), 'notas.md lleva el id de cada nota')
    // Las notas que Claude Code deja hechas: BRAIN II las marca una vez; desmarcadas a mano, se quedan así.
    igual(leerHechas('# Notas\n- 20261217-110120-29ae — Hitos\n- 20261217-110120-29ae otra vez\n20261216-090324-017e'), ['20261217-110120-29ae', '20261216-090324-017e'])
    const d = new Almacen(join(dir, 'datos4'))
    const [h1, h2, ajena] = ['Uno', 'Dos', 'De fuera'].map((t) => d.guardar(t))
    const nx = d.crearSintesis('Nexo', plan, [h1.id, h2.id])
    d.ponerProyecto(nx.id, otro)
    writeFileSync(join(otro, 'brain-ii', 'hechas.md'), `- ${h1.id} — Uno\n- 20990101-000000-zzzz — no existe\n- ${ajena.id} — de otro sitio\n`)
    igual(d.sincronizarHitos(), true)
    igual([d.galaxia().ideas.find((i) => i.id === h1.id)?.hecha, d.galaxia().ideas.find((i) => i.id === h2.id)?.hecha], [true, undefined], 'la apuntada, hecha; un id que no existe no rompe nada')
    igual(d.galaxia().ideas.find((i) => i.id === ajena.id)?.hecha, undefined, 'una que no es de su nexo no se marca (19/12)')
    d.marcarHecha(h1.id, false)
    writeFileSync(join(otro, 'brain-ii', 'hechas.md'), `- ${h1.id} — Uno\n- ${h2.id} — Dos\n`)
    d.sincronizarHitos()
    const vistas = new Almacen(join(dir, 'datos4')).galaxia().ideas
    igual([vistas.find((i) => i.id === h1.id)?.hecha, vistas.find((i) => i.id === h2.id)?.hecha], [undefined, true], 'la desmarcada a mano se queda desmarcada; la nueva, hecha')
    // Fijar el «Orden» a mano: se queda al rehacerlo Claude, va y vuelve en el archivo, y no con el desarrollo concluido.
    const b = new Almacen(join(dir, 'datos2'))
    const [p, q] = ['Uno', 'Dos'].map((t) => b.guardar(t))
    const n = b.crearSintesis('Nexo', texto, [p.id, q.id], new Date(), true)
    const fijado = b.fijarOrden(n.id, ['Entrada y salida seguras', '  ', 'Mover   nodos'])
    igual([fijado.orden, puntosDelOrden(fijado.texto)], [['Entrada y salida seguras', 'Mover nodos'], ['Entrada y salida seguras', 'Mover nodos']])
    igual(porClaves(sintesisDeArchivo(fijado.id, sintesisAArchivo(fijado))!), porClaves(fijado), 'con «Orden» fijado: el archivo va y vuelve igual')
    const rehecho = b.rehacerSintesis(n.id, 'Nexo', '**Qué es.** Otro.\n\n**Orden.**\n- Otra cosa\n\n**Siguiente paso.** Algo.', undefined, true)
    igual(puntosDelOrden(rehecho.texto), ['Entrada y salida seguras', 'Mover nodos'], 'Claude lo rehace y el «Orden» se queda')
    cierto(rehecho.texto.startsWith('**Qué es.** Otro.') && !rehecho.texto.includes('Siguiente paso'), 'lo demás sí cambia, y sin «Siguiente paso»')
    const vacio = b.fijarOrden(n.id, [])
    igual([vacio.orden, sintesisDeArchivo(vacio.id, sintesisAArchivo(vacio))?.orden], [[], []], 'quitado entero, también se recuerda')
    b.ponerProyecto(n.id, proyecto)
    b.terminarProyecto(n.id, true)
    lanza(() => b.fijarOrden(n.id, ['x']), /concluido/)
    // Retocado a mano antes (con proyecto): al cargar, su «Orden» de ahora queda fijado.
    const c = new Almacen(join(dir, 'datos3'))
    const [r1, r2] = ['Uno', 'Dos'].map((t) => c.guardar(t))
    const viejo = c.crearSintesis('Viejo', 'x', [r1.id, r2.id], new Date(), true)
    c.ponerProyecto(viejo.id, proyecto)
    c.cambiarSintesis(viejo.id, 'Viejo', texto)
    igual(new Almacen(join(dir, 'datos3')).galaxia().sintesis!.find((z) => z.id === viejo.id)!.orden, puntosDelOrden(texto))
    cierto(promptUnir([{ id: 'a', texto: 'a' }, { id: 'b', texto: 'b' }], { orden: ['Uno'] }).includes('["Uno"]') && promptUnir([{ id: 'a', texto: 'a' }], {}).includes('siempre como lista'), 'el encargo lleva el «Orden» fijado')
    rmSync(dir, { recursive: true, force: true })
  })
  await prueba('«Por decidir»: responder sin crear nodos, quitar preguntas, y que Claude lo respete al reescribir', async () => {
    const texto = '**Qué es.** Algo.\n\n**Orden.**\n- Uno\n\n**Por decidir.**\n- ¿Puede una categoría tener más de un nexo?\n- ¿Cuánto dura la papelera?\n- ¿Sonidos?\n\n**Siguiente paso.** Algo.'
    cierto(mismaPregunta('¿Puede una categoría tener más de un nexo?', '¿Una categoría puede tener varios nexos?'), 'la misma pregunta con otras palabras')
    cierto(!mismaPregunta('¿Cuánto dura la papelera?', '¿Puede una categoría tener más de un nexo?'), 'preguntas distintas')
    const dir = mkdtempSync(join(tmpdir(), 'decidir-'))
    const a = new Almacen(dir)
    const [x, y] = ['Uno', 'Dos'].map((t) => a.guardar(t))
    const n = a.crearSintesis('Nexo', texto, [x.id, y.id], new Date(), true)
    const r = a.responder(n.id, '¿Puede una categoría tener más de un nexo?', 'Sí, uno por subcategoría.', new Date('2026-12-17T22:00:00Z'))
    igual(puntosDe(r.texto, 'Por decidir'), ['¿Cuánto dura la papelera?', '¿Sonidos?'], 'la respondida sale de «Por decidir»')
    igual(puntosDe(r.texto, 'Decidido'), ['¿Puede una categoría tener más de un nexo? — Sí, uno por subcategoría.'])
    cierto(r.texto.indexOf('**Decidido.**') < r.texto.indexOf('**Por decidir.**'), '«Decidido» va antes de «Por decidir»')
    const q = a.quitarPregunta(n.id, '¿Sonidos?')
    igual(puntosDe(q.texto, 'Por decidir'), ['¿Cuánto dura la papelera?'])
    // Sin contar el orden de las claves: el archivo las lee en su orden, no en el que se fueron añadiendo.
    const enOrden = (o: object): object => Object.fromEntries(Object.entries(o).sort(([k1], [k2]) => (k1 < k2 ? -1 : 1)))
    igual(enOrden(sintesisDeArchivo(q.id, sintesisAArchivo(q))!), enOrden(q), 'respuestas y quitadas: el archivo va y vuelve igual')
    // Una sola reescritura (19/12): lo respondido queda «por reescribir» hasta que Claude lo rehace.
    cierto(r.porReescribir === true && q.porReescribir === true, 'respondida, queda por reescribir')
    cierto(sintesisAArchivo(q).includes('por-reescribir: sí'), 'y se guarda en su archivo')
    // Claude lo reescribe y vuelve a preguntar lo mismo con otras palabras: no se cuela.
    const rehecho = a.rehacerSintesis(n.id, 'Nexo', '**Qué es.** Otro.\n\n**Orden.**\n- Uno\n\n**Por decidir.**\n- ¿Una categoría puede tener varios nexos?\n- ¿Habrá sonidos?\n- ¿Algo nuevo de verdad?\n\n**Siguiente paso.** Otro.', undefined, true)
    igual(puntosDe(rehecho.texto, 'Por decidir'), ['¿Algo nuevo de verdad?'], 'ni la respondida ni la quitada vuelven')
    igual(puntosDe(rehecho.texto, 'Decidido').length, 1, 'y lo decidido sigue ahí')
    cierto(!rehecho.porReescribir, 'reescrito, ya no queda nada por reescribir')
    igual(conLoSuyo('**Por decidir.** ¿Una en párrafo?', { quitadas: ['x'] }), '**Por decidir.** ¿Una en párrafo?', 'un «Por decidir» en párrafo no se toca')
    cierto(promptUnir([{ id: 'a', texto: 'a' }, { id: 'b', texto: 'b' }], { decididas: [{ pregunta: '¿P?', respuesta: 'R' }], quitadas: ['¿Q?'] }).includes('Ya ha decidido esto') , 'el encargo lleva lo decidido y lo quitado')
    const sinPreguntas = promptUnir([{ id: 'a', texto: 'a' }, { id: 'b', texto: 'b' }])
    cierto(sinPreguntas.includes('no le hagas preguntas') && !sinPreguntas.includes('preguntas abiertas'), 'el nexo: Claude decide, no pregunta')
    const ideas = promptExpandir({ id: 'h', texto: 'Huerto en la terraza' }, [], [])
    cierto(!ideas.includes('preguntas que le conviene') && ideas.includes('Ninguna pregunta') && !ideas.includes('«pregunta»'), 'las ideas de un nodo: ninguna pregunta')
    igual(lineaDecidida({ pregunta: 'Lo sacado va a la papelera', respuesta: ACEPTADA }), 'Lo sacado va a la papelera', 'un «Sí» deja la decisión tal cual')
    igual(lineaDecidida({ pregunta: 'Lo sacado va a la papelera', respuesta: 'Lo sacado se borra' }), 'Lo sacado se borra', 'cambiada, la suya sustituye a la de Claude')
    igual(lineaDecidida({ pregunta: '¿Foto o texto?', respuesta: 'Texto' }), '¿Foto o texto? — Texto', 'una pregunta de antes, con su respuesta')
    {
      const g: Galaxia = {
        temas: [
          { id: 't', nombre: 'Trabajo', color: '#fff', subtemas: [{ id: 's', nombre: 'Clientes' }] },
          { id: 'c', nombre: 'Casa', color: '#fff', subtemas: [] }
        ],
        ideas: [
          { id: 'a', texto: 'Llamar a Marta por el presupuesto de la web nueva del bar', fecha: '', temas: ['t'], subtemas: { t: 's' }, hilos: [] },
          { id: 'b', texto: 'Pintar el salón', fecha: '', temas: ['c'], subtemas: {}, hilos: [] },
          { id: 'z', texto: 'Sin clasificar', fecha: '', temas: [], subtemas: {}, hilos: [] }
        ]
      } as unknown as Galaxia
      igual(leerAviso(avisoNodosNuevos(g, ['a'])!), { tipo: 'red', rotulo: 'Nodo nuevo', titulo: 'Llamar a Marta por el presupuesto de la web nueva del bar', destino: 'Trabajo / Clientes' })
      igual(leerAviso(avisoNodosNuevos(g, ['a', 'b', 'z'])!), { tipo: 'red', rotulo: 'Nodos nuevos', titulo: '2 nodos', destino: 'Trabajo y Casa' })
      igual(leerAviso('Una frase de antes.'), { tipo: 'red', rotulo: 'Aviso', titulo: 'Una frase de antes.' }, 'una frase suelta sale tal cual')
      igual(avisoNodosNuevos(g, ['z']), null, 'sin clasificar, nada')
    }
    {
      // Al concluir, las pendientes salen del nexo; las hechas se quedan (17/12).
      const c = new Almacen(join(dir, 'concluir'))
      const [h1, h2, h3] = ['Hecha una', 'Hecha dos', 'Pendiente'].map((t) => c.guardar(t))
      c.marcarHecha(h1.id, true)
      c.marcarHecha(h2.id, true)
      const nx = c.crearSintesis('Nexo', '**Orden.**\n- Uno', [h1.id, h2.id, h3.id])
      c.ponerProyecto(nx.id, join(dir, 'concluir-carpeta'))
      igual(c.terminarProyecto(nx.id, true).de, [h1.id, h2.id], 'la pendiente sale')
      const sinMarcar = c.crearSintesis('Otro', '**Orden.**\n- Uno', [c.guardar('a').id, c.guardar('b').id])
      c.ponerProyecto(sinMarcar.id, join(dir, 'concluir-carpeta2'))
      igual(c.terminarProyecto(sinMarcar.id, true).de.length, 2, 'sin ninguna hecha, se quedan todas')
    }
    const conAvance = promptUnir([{ id: 'a', texto: 'a' }], { orden: ['Uno'], hechos: ['Uno'], descartados: ['La fusión'] })
    cierto(conAvance.includes('Ya está hecho: ["Uno"]') && conAvance.includes('no hacer esto') && conAvance.includes('no forma parte del plan'), 'el encargo lleva lo hecho, lo descartado y que lo de fuera del «Orden» no entra')
    lanza(() => a.responder(n.id, '¿Cuánto dura la papelera?', '  '), /Falta la respuesta/)
    rmSync(dir, { recursive: true, force: true })
  })
  await prueba('un audio que dice varias cosas, un nodo por idea (19/12)', async () => {
    const responde = (nodos: unknown): Lanzador => async () => JSON.stringify({ is_error: false, structured_output: { nodos } })
    igual(await resumirEnNodos('lo que sea', carpeta, responde([{ nota: ' «Comprar pan.» ', cita: false }, { nota: 'Dentista el 30 a las 19:00.', cita: true }]), 'claude.exe'), [{ nota: 'Comprar pan.', cita: false }, { nota: 'Dentista el 30 a las 19:00.', cita: true }])
    igual(await resumirEnNodos('una sola idea', carpeta, responde([{ nota: 'Una idea.', cita: false }]), 'claude.exe'), [{ nota: 'Una idea.', cita: false }], 'una idea, un nodo')
    igual((await resumirEnNodos('x', carpeta, responde([{ nota: '', cita: false }, { nota: 'Algo.' }]), 'claude.exe')), [{ nota: 'Algo.', cita: false }], 'el vacío se salta')
    igual((await resumirEnNodos('x', carpeta, responde(Array.from({ length: 12 }, (_, k) => ({ nota: `N${k}.`, cita: false }))), 'claude.exe')).length, 8, 'ocho como mucho')
    let vueltas = 0
    const larga: Lanzador = async () => (++vueltas === 1 ? JSON.stringify({ is_error: false, structured_output: { nodos: [{ nota: 'x'.repeat(200), cita: false }, { nota: 'Corta.', cita: false }] } }) : JSON.stringify({ is_error: false, structured_output: { nota: 'Ya acortada.' } }))
    igual((await resumirEnNodos('x', carpeta, larga, 'claude.exe')).map((n) => n.nota), ['Ya acortada.', 'Corta.'], 'la que se pasa, se acorta')
    await lanza(() => resumirEnNodos('x', carpeta, responde([]), 'claude.exe'), /no ha devuelto/)
    const p = promptNodosVoz('hola')
    cierto(p.includes('Uno por cada idea distinta') && p.includes('un solo nodo') && p.includes('«cita»'), 'por ideas, no por longitud, y con la regla de las citas')
  })
  await prueba('citas sin decir «Recordatorio»: por voz lo dice Claude al resumir; escritas, al clasificar', async () => {
    const dice = (cita: boolean): Lanzador => async () => JSON.stringify({ is_error: false, structured_output: { nota: 'Dentista el día 30 a las 19:00.', cita } })
    igual(await resumirVoz('tengo dentista el día 30 a las 7 de la tarde', carpeta, dice(true), 'claude.exe'), { nota: 'Dentista el día 30 a las 19:00.', cita: true })
    igual((await resumirVoz('lo que sea', carpeta, async () => JSON.stringify({ is_error: false, structured_output: { nota: 'Algo.' } }), 'claude.exe')).cita, false, 'sin decirlo, no es cita')
    cierto(promptResumen('x').includes('«cita»') && construirPrompt([], []).includes('«cita»'), 'la regla, al resumir y al clasificar')
    cierto(DICE_HORA.test('partido el domingo a las 4') && DICE_HORA.test('dentista el 30, 19:00') && !DICE_HORA.test('las compras, el sábado'), 'sin Claude: que diga la hora')
    igual(interpretar(JSON.stringify({ is_error: false, structured_output: { asignaciones: [{ id: 'a', cita: true, temas: [{ tema: 'Recordatorios', subtema: 'Deporte' }] }, { id: 'b', cita: false, temas: [{ tema: 'Compras', subtema: '' }] }], cambios: [] } })).asignaciones.map((x) => x.cita), [true, undefined])
    // Al clasificar: una cita con fecha pasa a Recordatorios con su cita y un aviso a esa hora; sin fecha, se queda donde dijo.
    const dir = mkdtempSync(join(tmpdir(), 'citas-'))
    const a = new Almacen(dir)
    const ahora = new Date()
    // Pasado mañana, para que la cita quede siempre a más de una hora (con «el domingo», fallaba los domingos de 15:00 a 16:00).
    const dia = (ahora.getDay() + 2) % 7
    const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
    const partido = a.guardar(`Partido de fútbol el ${DIAS[dia]} a las 4.`, ahora)
    const idea = a.guardar('Montar un club de lectura.', ahora)
    a.aplicar([
      { id: partido.id, cita: true, temas: [{ tema: 'Deportes', subtema: 'Fútbol' }] },
      { id: idea.id, cita: true, temas: [{ tema: 'Ocio', subtema: 'Lectura' }] }
    ])
    const g = a.galaxia()
    const p = g.ideas.find((i) => i.id === partido.id)!
    igual(g.temas.find((t) => t.id === p.temas[0])?.nombre, 'Recordatorios')
    igual(g.temas.find((t) => t.id === p.temas[0])?.subtemas.find((s) => s.id === p.subtemas[p.temas[0]])?.nombre, 'Fútbol', 'con el subtema que dio Claude')
    cierto(!!p.evento && new Date(p.evento).getDay() === dia && new Date(p.evento).getHours() === 16, `la cita, el ${DIAS[dia]} a las 16: ${p.evento}`)
    igual(p.aviso, new Date(Date.parse(p.evento!) - 3_600_000).toISOString(), 'sin elegir, una hora antes')
    const i = g.ideas.find((x) => x.id === idea.id)!
    igual([g.temas.find((t) => t.id === i.temas[0])?.nombre, i.evento], ['Ocio', undefined], 'sin fecha no es recordatorio')
    rmSync(dir, { recursive: true, force: true })
  })
  await prueba('modelos: cada tarea con el suyo, en las llamadas y guardado en los ajustes', async () => {
    const args = argumentosClaude('haiku', { type: 'object' })
    cierto(args.includes('--strict-mcp-config'), 'sin los conectores del usuario')
    igual(args[args.indexOf('--output-format') + 1], 'stream-json')
    cierto(args.includes('--verbose'), 'stream-json en -p pide --verbose')
    igual([modeloPara('ordenar'), modeloPara('pensar')], ['haiku', 'sonnet'], 'por defecto')
    const vistos: string[] = []
    const falso: Lanzador = async (_e, a) => {
      vistos.push(a[a.indexOf('--model') + 1])
      return JSON.stringify({ type: 'result', is_error: false, structured_output: { titulo: 'T', texto: 'X', app: false, propuestas: [] } })
    }
    ponerModelos({ ordenar: 'opus', pensar: 'fable' })
    await titular([{ id: 'a', texto: 'una nota bastante larga para que haga falta un título corto' }], carpeta, falso, 'claude.exe').catch(() => undefined)
    await unir([{ id: 'a', texto: 'uno' }, { id: 'b', texto: 'dos' }, { id: 'c', texto: 'tres' }], carpeta, {}, falso, 'claude.exe').catch(() => undefined)
    igual(vistos, ['opus', 'fable'], 'ordenar y pensar, cada uno el suyo')
    ponerModelos({ ordenar: 'nada' as never })
    igual(modeloPara('ordenar'), 'opus', 'un modelo que no existe no cambia nada')
    ponerModelos({ ordenar: 'haiku', pensar: 'sonnet' })
    const dir = join(carpeta, 'ajustes-modelos')
    mkdirSync(dir, { recursive: true })
    new AlmacenAjustes(dir).poner({ modeloPensar: 'opus' })
    igual([new AlmacenAjustes(dir).get().modeloOrdenar, new AlmacenAjustes(dir).get().modeloPensar], ['haiku', 'opus'])
    writeFileSync(join(dir, 'ajustes.json'), JSON.stringify({ modeloOrdenar: 'gpt', modeloPensar: 7 }))
    igual([new AlmacenAjustes(dir).get().modeloOrdenar, new AlmacenAjustes(dir).get().modeloPensar], ['haiku', 'sonnet'], 'basura en el archivo: los de siempre')
  })

  await prueba('uso: se lee del aviso de stream-json, y el resultado sigue saliendo', () => {
    const salida = [
      JSON.stringify({ type: 'system', subtype: 'init' }),
      JSON.stringify({ type: 'assistant', message: {} }),
      JSON.stringify({ type: 'rate_limit_event', rate_limit_info: { status: 'allowed', rateLimitType: 'five_hour', unifiedWindows: { five_hour: { utilization: 0.71, resetsAt: 1797332400 }, seven_day: { utilization: 0.45, resetsAt: 1797850800 } } } }),
      JSON.stringify({ type: 'result', is_error: false, structured_output: { n: 42 } })
    ].join('\n')
    igual(leerUso(salida, 5), { visto: 5, cincoHoras: { uso: 0.71, renueva: 1797332400000 }, semanal: { uso: 0.45, renueva: 1797850800000 } })
    igual(leerSalida(salida), { n: 42 }, 'la línea del resultado, aunque no sea la última con llaves')
    const sola = JSON.stringify({ type: 'rate_limit_event', rate_limit_info: { rateLimitType: 'seven_day', utilization: 1.4, resetsAt: 10 } })
    igual(leerUso(sola, 1), { visto: 1, semanal: { uso: 1, renueva: 10000 } }, 'sin unifiedWindows, la que diga; nunca más del 100 %')
    igual(leerUso(JSON.stringify({ type: 'result' }) + '\n{roto', 1), null, 'sin aviso, nada')
  })

  await prueba('un modelo que el plan no incluye se explica, sin decir «límite»', () => {
    igual(errorLegible('Fable 5.2 requires usage credits. Switch to another model'), 'Ese modelo no entra en tu plan: necesita créditos de uso aparte. Elige otro en Ajustes.')
    igual(errorLegible("You've hit your usage limit"), 'Has llegado al límite de uso de Claude. Prueba cuando se reinicie.')
  })

  await prueba('linux: Claude Code en ~/.local/bin aunque no esté en el PATH', () => {
    const casa = join(carpeta, 'casa-linux')
    mkdirSync(join(casa, '.local', 'bin'), { recursive: true })
    igual(buscarClaude({ HOME: casa, PATH: '' }, 'linux'), null, 'sin instalar, nada')
    writeFileSync(join(casa, '.local', 'bin', 'claude'), '')
    const hallado = buscarClaude({ HOME: casa, PATH: '' }, 'linux')
    cierto(hallado !== null && hallado.endsWith('.local/bin/claude'), `lo encuentra: ${hallado}`)
    // Relativa: una ruta de Windows lleva «C:» y el PATH de Linux se parte por los dos puntos.
    const enPath = 'out/test/bin-linux'
    mkdirSync(enPath, { recursive: true })
    writeFileSync(join(enPath, 'claude'), '')
    igual(buscarClaude({ HOME: casa, PATH: `/nada:${enPath}` }, 'linux'), `${enPath}/claude`, 'el del PATH va antes')
  })

  await prueba('linux: DESARROLLAR prueba terminales hasta dar con una', async () => {
    const probadas: string[] = []
    const lanzar = async (programa: string, args: string[]): Promise<void> => {
      probadas.push(programa)
      if (programa !== 'konsole') throw new Error('ENOENT')
      cierto(args.includes('--workdir') && args.includes('/home/yo/cafe') && args.includes('/home/yo/.local/bin/claude'), 'konsole con su carpeta y claude')
    }
    await abrirClaude('/home/yo/cafe', '/home/yo/.local/bin/claude', true, lanzar, 'linux')
    igual(probadas, ['ptyxis', 'gnome-terminal', 'kgx', 'konsole'])
    const t = terminalesLinux('/p', ['claude', 'hola mundo'], 'mi-term')
    igual(t[0], { programa: 'mi-term', args: ['-e', 'claude', 'hola mundo'] }, '$TERMINAL primero')
    igual(t.find((x) => x.programa === 'gnome-terminal')?.args, ['--working-directory=/p', '--', 'claude', 'hola mundo'], 'el encargo, un solo argumento')
    let error = ''
    await abrirClaude('/p', '/c', false, async () => Promise.reject(new Error('ENOENT')), 'linux').catch((e: Error) => (error = e.message))
    igual(error, 'No encuentro ninguna terminal para abrir Claude Code.')
  })

  await prueba('mac: encuentra Claude Code y lo abre en Terminal, con la carpeta y el encargo entre comillas', async () => {
    const casa = join(carpeta, 'casa-mac')
    mkdirSync(join(casa, '.local', 'bin'), { recursive: true })
    igual(buscarClaude({ HOME: casa, PATH: '' }, 'darwin'), null, 'sin instalar, nada')
    writeFileSync(join(casa, '.local', 'bin', 'claude'), '')
    cierto(!!buscarClaude({ HOME: casa, PATH: '' }, 'darwin')?.endsWith('.local/bin/claude'), 'donde lo deja su instalador')
    const lanzadas: Array<[string, string]> = []
    const lanzar = async (programa: string, args: string[]): Promise<void> => void lanzadas.push([programa, args.at(-1)!])
    await abrirClaude("/Users/yo/L'app", '/Users/yo/.local/bin/claude', false, lanzar, 'darwin')
    igual(lanzadas, [['osascript', `cd '/Users/yo/L'\\''app' && '/Users/yo/.local/bin/claude' '--continue'`]])
  })

  await prueba('linux: el arranque con el sistema, con la ruta entre comillas', () => {
    const d = escritorioDeArranque('/home/yo/Aplicaciones/BRAIN II.AppImage', '--bandeja')
    cierto(d.includes('Exec="/home/yo/Aplicaciones/BRAIN II.AppImage" --bandeja'), d)
    cierto(d.startsWith('[Desktop Entry]') && d.includes('Type=Application'), 'un .desktop')
    cierto(escritorioDeArranque('/a/"raro"$x', '--b').includes('Exec="/a/\\"raro\\"\\$x" --b'), 'escapa comillas y $')
  })

  await prueba('la bienvenida sale una vez: lo recuerdan los ajustes, también los de antes', () => {
    const dir = join(carpeta, 'ajustes-bienvenida')
    mkdirSync(dir, { recursive: true })
    igual(new AlmacenAjustes(dir).get().bienvenidaVista, false, 'la primera vez, sin ver')
    new AlmacenAjustes(dir).poner({ bienvenidaVista: true })
    igual(new AlmacenAjustes(dir).get().bienvenidaVista, true, 'vista, sobrevive al reinicio')
    const viejo = join(carpeta, 'ajustes-viejos')
    mkdirSync(viejo, { recursive: true })
    new AlmacenAjustes(viejo).poner({ usarClaude: false })
    const leidos = JSON.parse(readFileSync(join(viejo, 'ajustes.json'), 'utf8')) as Record<string, unknown>
    delete leidos.bienvenidaVista
    writeFileSync(join(viejo, 'ajustes.json'), JSON.stringify(leidos))
    igual([new AlmacenAjustes(viejo).get().bienvenidaVista, new AlmacenAjustes(viejo).get().usarClaude], [false, false], 'unos ajustes de antes no la tienen')
  })
  await prueba('los títulos cortos caben enteros: sin «…» y cortados por palabra si Claude se pasa', async () => {
    cierto(promptTitulos([{ id: 'a', texto: 'x' }]).includes('24 caracteres'), 'el prompt no dice el límite')
    cierto(promptUnir(nuevas).includes('24 caracteres'), 'el título de una síntesis no pide caber')
    const salida = (titulos: unknown): string => JSON.stringify({ is_error: false, structured_output: { titulos } })
    const t = interpretarTitulos(
      salida([
        { id: 'a', titulo: ' «Tutoriales de GDScript.» ' },
        { id: 'b', titulo: 'Configurar LazyVim como editor externo de Godot' },
        { id: 'c', titulo: 'Artifacts exportables a PDF' },
        { id: 'fantasma', titulo: 'No existe' },
        { id: 'a', titulo: 'Repetido' }
      ]),
      [{ id: 'a' }, { id: 'b' }, { id: 'c' }]
    )
    igual(t, [
      { id: 'a', titulo: 'Tutoriales de GDScript' },
      { id: 'b', titulo: 'Configurar LazyVim' },
      { id: 'c', titulo: 'Artifacts exportables' }
    ])
    for (const x of t) cierto(x.titulo.length <= 24, `se pasa: ${x.titulo}`)
    const falso: Lanzador = async () => salida([{ id: 'a', titulo: 'Atajos de LazyVim' }])
    igual(await titular([{ id: 'a', texto: 'Hacerme una chuleta propia con los atajos de LazyVim' }], join(carpeta, 'claude'), falso, 'claude.exe'), [{ id: 'a', titulo: 'Atajos de LazyVim' }])
    igual(await titular([], join(carpeta, 'claude'), falso, 'claude.exe'), [])
  })
  await prueba('todas las notas con texto guardan su título corto, que se rehace si cambia su texto', () => {
    const r2 = join(carpeta, 'red-titulos')
    const a = new Almacen(r2)
    const larga = a.guardar('Hacerme una chuleta propia con los atajos de LazyVim', new Date())
    const corta = a.guardar('Comprar bolso de Gucci.', new Date())
    igual(a.porTitular().map((i) => i.id), [larga.id, corta.id])
    a.ponerTitulos([{ id: larga.id, titulo: 'Atajos de LazyVim' }, { id: corta.id, titulo: 'Bolso de Gucci' }, { id: 'fantasma', titulo: 'x' }])
    igual(a.porTitular(), [])
    igual(new Almacen(r2).galaxia().titulos, { [larga.id]: 'Atajos de LazyVim', [corta.id]: 'Bolso de Gucci' })
    a.editar(larga.id, 'Hacerme una chuleta propia con los atajos de Vim y LazyVim')
    igual(a.galaxia().titulos, { [corta.id]: 'Bolso de Gucci' })
    igual(a.porTitular().map((i) => i.id), [larga.id])
    // Una síntesis con título largo se acorta sin contar como retocada a mano.
    const s = a.crearSintesis('De LazyVim a tu primer juego en Godot', 'x', [larga.id, corta.id], new Date(), true)
    igual(a.sintesisPorTitular().map((x) => x.id), [s.id])
    a.acortarTituloSintesis(s.id, 'De LazyVim a Godot')
    const despues = a.galaxia().sintesis!.find((x) => x.id === s.id)!
    igual([despues.titulo, !!despues.editada, !!despues.auto], ['De LazyVim a Godot', false, true])
    igual(a.sintesisPorTitular(), [])
  })
  await prueba('las propuestas esperan en su nota, sobreviven al reinicio y se van al aceptar, descartar o borrar', () => {
    const r2 = join(carpeta, 'red-propuestas')
    const a = new Almacen(r2)
    const n = a.guardar('Montar un huerto en la terraza')
    const otra2 = a.guardar('Comprar tierra')
    a.ponerPropuestas(n.id, [{ texto: 'Mirar cuántas horas de sol da', motivo: 'pregunta' }, { texto: 'Empezar por tomates', motivo: 'siguiente paso' }, { texto: 'Riego por goteo', motivo: 'idea nueva' }])
    igual(new Almacen(r2).galaxia().propuestas![n.id].length, 3)
    a.aceptarPropuesta(n.id, 'Empezar por tomates', 'siguiente paso')
    a.quitarPropuesta(n.id, 'Riego por goteo')
    igual(new Almacen(r2).galaxia().propuestas![n.id].map((p) => p.texto), ['Mirar cuántas horas de sol da'])
    a.quitarPropuesta(n.id, null)
    igual(new Almacen(r2).galaxia().propuestas![n.id], undefined)
    // Un nodo hecho no propone ideas (19/12): no se le ponen y las que tenía no se ven.
    a.ponerPropuestas(n.id, [{ texto: 'Abonar', motivo: 'idea nueva' }])
    a.marcarHecha(n.id, true)
    igual(new Almacen(r2).galaxia().propuestas![n.id], undefined, 'hecho: sus propuestas no se ven')
    a.ponerPropuestas(otra2.id, [{ texto: 'Sustrato', motivo: 'variante' }])
    a.marcarHecha(otra2.id, true)
    a.marcarHecha(n.id, false)
    a.quitarPropuesta(n.id, null)
    a.ponerPropuestas(otra2.id, [{ texto: 'Otra', motivo: 'variante' }])
    igual(new Almacen(r2).galaxia().propuestas, {}, 'a un hecho no se le ponen')
    a.marcarHecha(otra2.id, false)
    a.ponerPropuestas(otra2.id, [{ texto: 'Sustrato universal', motivo: 'variante' }])
    a.borrar(otra2.id)
    igual(new Almacen(r2).galaxia().propuestas, {})
    writeFileSync(join(r2, 'propuestas.json'), '{roto')
    igual(new Almacen(r2).galaxia().propuestas, {})
  })
  await prueba('una nota aceptada de Claude es rama: no se vuelve a expandir sola', () => {
    const r3 = join(carpeta, 'red-rama')
    const a = new Almacen(r3)
    const n = a.guardar('Aprender a hacer pan')
    const hija = a.aceptarPropuesta(n.id, 'Comprar masa madre', 'siguiente paso')
    igual([a.esRama(hija.id), a.esRama(n.id)], [true, false])
  })
  await prueba('la red se teje una vez: la marca sobrevive al reinicio', () => {
    const r4 = join(carpeta, 'red-tejida')
    const a = new Almacen(r4)
    igual(a.redTejida, false)
    a.marcarRedTejida()
    igual(new Almacen(r4).redTejida, true)
  })
  await prueba('una síntesis automática: retocada no se rehace, rehecha vuelve a rehacerse; borrada, su grupo no vuelve hasta crecer', () => {
    const r5 = join(carpeta, 'red-auto')
    const a = new Almacen(r5)
    const [x, y, z, w] = ['Uno', 'Dos', 'Tres', 'Cuatro'].map((t) => a.guardar(t))
    const s = a.crearSintesis('Auto', 'Texto', [x.id, y.id, z.id], new Date(), true)
    igual(new Almacen(r5).galaxia().sintesis![0].auto, true)
    igual(a.cambiarSintesis(s.id, 'Mía', 'A mano').editada, true)
    igual(new Almacen(r5).galaxia().sintesis![0].editada, true)
    const rehecha = a.rehacerSintesis(s.id, 'Otra', 'Nueva', [x.id, y.id, z.id, w.id])
    igual([rehecha.editada, rehecha.de.length, rehecha.auto], [undefined, 4, true])
    igual(a.cambiarSintesis(a.crearSintesis('Manual', 't', [x.id, y.id]).id, 'M', 't').editada, undefined)
    a.borrarSintesis(s.id)
    const b = new Almacen(r5)
    igual([b.grupoDescartado([x.id, y.id, z.id]), b.grupoDescartado([x.id, y.id, z.id, w.id]), b.grupoDescartado([x.id, y.id, a.guardar('Cinco').id])], [true, true, false])
  })
  await prueba('una unión borrada va a la papelera, Claude sabe que no convenció y no la repesca; recuperada, vuelve', () => {
    const r6 = join(carpeta, 'red-otra')
    const a = new Almacen(r6)
    const [x, y, z] = ['Huerto', 'Compost', 'Riego'].map((t) => a.guardar(t))
    a.ponerHilos([{ a: x.id, b: y.id, motivo: 'm' }, { a: y.id, b: z.id, motivo: 'm' }])
    const s = a.crearSintesis('Huerto urbano', 'Plan del huerto', [x.id, y.id, z.id], new Date(), true)
    igual(a.galaxia().descartadas, 0, 'con su unión, nada pendiente')
    a.borrarSintesis(s.id, new Date('2026-12-15T10:00:00Z'))
    igual(a.galaxia().sintesis!.length, 0, 'fuera de la red')
    igual(a.verPapelera().map((e) => [e.id, e.texto, !!e.union]), [[s.id, 'Huerto urbano', true]], 'en la papelera')
    igual(a.galaxia().descartadas, 1, 'su grupo espera otra unión')
    igual(a.rechazadasPara([x.id]), [{ titulo: 'Huerto urbano', texto: 'Plan del huerto' }], 'lo que no convenció, para no repetirlo')
    // Lo que queda sin lo de la papelera: con una nota menos ya no es grupo.
    const b = new Almacen(r6)
    igual([b.galaxia().descartadas, b.rechazadasPara([z.id]).length], [1, 1], 'y al volver a abrir')
    b.borrar(z.id)
    igual(b.galaxia().descartadas, 0, 'dos notas no son grupo')
    b.recuperar([z.id])
    // Recuperar la unión: vuelve a la red y deja de estar rechazada.
    igual(b.recuperar([s.id]), { ideas: [], uniones: 1, sinNotas: 0 })
    const g = b.galaxia()
    igual([g.sintesis!.map((u) => [u.id, u.de.length]), g.descartadas, b.rechazadasPara([x.id]).length, b.verPapelera().length], [[[s.id, 3]], 0, 0, 0])
    // Las de antes (solo una lista de notas) se siguen leyendo.
    writeFileSync(join(r6, 'uniones-descartadas.json'), JSON.stringify([[x.id, y.id, z.id]]))
    const c = new Almacen(r6)
    igual([c.grupoDescartado([x.id, y.id, z.id]), c.rechazadasPara([x.id]).length], [true, 0])
  })
  await prueba('los grupos: notas unidas por hilos, directa o indirectamente', () => {
    const ideas = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => ({ id, texto: id, fecha: '2026-12-01T00:00:00.000Z', temas: [], subtemas: {} }))
    const g: Galaxia = { ideas, temas: [], hilos: [{ a: 'a', b: 'b', motivo: 'x' }, { a: 'c', b: 'b', motivo: 'x' }, { a: 'd', b: 'e', motivo: 'x' }, { a: 'f', b: 'fantasma', motivo: 'x' }] }
    igual(grupos(g), [['a', 'b', 'c'], ['d', 'e']])
    igual(grupos({ ideas, temas: [] }), [])
  })
  await prueba('expandir: solo a mano, y siempre propone', () => {
    lanza(() => interpretarExpandir(JSON.stringify({ structured_output: { ideas: [] } })), /nada nuevo/)
    cierto(!/recado simple|lista vacía/.test(promptExpandir({ id: 'n', texto: 'Comprar pan' }, [], [])), 'sin el filtro de «da para más»')
  })

  await prueba('calendario: los recordatorios como eventos de Google', () => {
    const ahora = new Date('2026-12-15T10:00:00Z')
    const evento = '2026-12-17T17:30:00.000Z'
    const base = { fecha: ahora.toISOString(), temas: [], subtemas: {} }
    const ideas: Idea[] = [
      { ...base, id: '20261215-100000-6a6b', texto: 'Dentista', evento, aviso: '2026-12-16T17:30:00.000Z', avisoLuego: '2026-12-17T16:30:00.000Z' },
      { ...base, id: '20261215-100001-aaaa', texto: 'Sin aviso', evento },
      { ...base, id: '20261215-100002-bbbb', texto: 'Hecho', evento, hecha: true },
      { ...base, id: '20261215-100003-cccc', texto: 'Pasado', evento: '2026-12-14T10:00:00.000Z' },
      { ...base, id: '20261215-100004-dddd', texto: 'Solo avisa, no es recordatorio', aviso: evento }
    ]
    const deseados = eventosDeseados(ideas, ahora, 'Europe/Madrid')
    igual(deseados.map((e) => e.summary), ['Dentista', 'Sin aviso', 'Solo avisa, no es recordatorio'], 'los recordatorios y las notas con fecha, por venir y sin hacer')
    igual(deseados[2].reminders.overrides.map((o) => o.minutes), [0], 'una nota normal avisa al empezar')
    igual(deseados[2].start.dateTime, evento, 'a la hora de su aviso')
    igual(deseados[0].id, 'brain202612151000006a6b', 'id de la nota, sin guiones')
    cierto(/^[0-9a-v]{5,1024}$/.test(deseados[0].id) && /^[0-9a-v]+$/.test(idDeEvento('Nota rara_ñ')), 'ids que acepta Google')
    igual(deseados[0].reminders.overrides.map((o) => o.minutes), [1440, 60], 'los dos avisos')
    igual(deseados[1].reminders.overrides.length, 0, 'sin elegir, sin aviso')
    igual(deseados[0].start.dateTime, evento, 'empieza a la hora del recordatorio')
    igual(minutosDeAviso({ evento, aviso: '2026-12-17T16:30:00.000Z', avisada: true }), [], 'ya avisado, nada')
    const mismo = eventosDeseados(ideas, ahora, 'Europe/Madrid')[0].extendedProperties.private.firma
    igual(mismo, deseados[0].extendedProperties.private.firma, 'firma estable')
    const subidos = [
      { id: deseados[0].id, firma: deseados[0].extendedProperties.private.firma, inicio: Date.parse(evento) },
      { id: deseados[1].id, firma: 'vieja', inicio: Date.parse(evento) },
      { id: 'brainborrada', firma: 'x', inicio: Date.parse(evento) },
      { id: 'brainpasada', firma: 'x', inicio: Date.parse('2026-12-14T10:00:00Z') },
      { id: 'amano', firma: null, inicio: Date.parse(evento) }
    ]
    const c = cambiosPendientes(deseados, subidos, ahora)
    igual(c.crear.map((e) => e.id), [deseados[2].id], 'crea el que falta')
    igual(c.cambiar.map((e) => e.id), [deseados[1].id], 'cambia el de firma vieja')
    igual(c.borrar, ['brainborrada'], 'borra solo lo suyo y por venir')
    igual(cambiosPendientes(deseados, [], ahora).crear.length, 3, 'crea los que faltan')
  })

  await prueba('calendario: los nodos de un nexo a la misma hora van en un solo evento', () => {
    const ahora = new Date('2026-12-18T10:00:00Z')
    const sabado = '2026-12-19T08:00:00.000Z'
    const base = { fecha: ahora.toISOString(), temas: [], subtemas: {} }
    const ideas: Idea[] = [
      { ...base, id: '20261216-065302-bc59', texto: 'Victoria’s Secret el sábado', aviso: sabado },
      { ...base, id: '20261216-200315-bfcf', texto: 'Todas las compras, el sábado', aviso: sabado },
      { ...base, id: '20261216-200316-cccc', texto: 'Del nexo, pero a otra hora', aviso: '2026-12-19T16:00:00.000Z' },
      { ...base, id: '20261216-200317-dddd', texto: 'Suelto a la misma hora', aviso: sabado },
      { ...base, id: '20261216-200318-eeee', texto: 'Del nexo, pero hecho', aviso: sabado, hecha: true }
    ]
    const nexo = { id: '20261216-065608-e0f4', titulo: 'Sábado en Barcelona', de: ['20261216-065302-bc59', '20261216-200315-bfcf', '20261216-200316-cccc', '20261216-200318-eeee'] }
    const d = eventosDeseados(ideas, ahora, 'Europe/Madrid', [nexo])
    igual(d.map((e) => e.summary), ['Del nexo, pero a otra hora', 'Suelto a la misma hora', 'Sábado en Barcelona'], 'los dos del sábado, juntos con el nombre del nexo')
    const junto = d[2]
    igual(junto.start.dateTime, sabado, 'a su hora')
    igual(junto.reminders.overrides.map((o) => o.minutes), [0], 'un solo aviso, sin repetir')
    // Dichos desde el día del evento (19/12): es cuando suena en el móvil.
    cierto(junto.description.includes('• Victoria’s Secret hoy') && junto.description.includes('• Todas las compras, hoy'), `los nodos, en la descripción: ${junto.description}`)
    igual(eventoDeRecordatorio({ ...base, id: '20261216-200319-ffff', texto: 'Dentista pasado mañana a las 10', aviso: sabado }, 'Europe/Madrid').summary, 'Dentista hoy a las 10', 'el título, como se lee ese día')
    cierto(!junto.description.includes('pero hecho'), 'sin el hecho')
    cierto(/^[0-9a-v]{5,1024}$/.test(junto.id), 'id que acepta Google')
    igual(eventosDeseados(ideas, ahora, 'Europe/Madrid', [nexo])[2].extendedProperties.private.firma, junto.extendedProperties.private.firma, 'firma estable')
    igual(eventosDeseados(ideas, ahora, 'Europe/Madrid').length, 4, 'sin nexos, uno por nodo como antes')
    const viejos = ['20261216-065302-bc59', '20261216-200315-bfcf'].map((id) => ({ id: idDeEvento(id), firma: 'x', inicio: Date.parse(sabado) }))
    igual(cambiosPendientes(d, viejos, ahora).borrar.length, 2, 'los dos eventos sueltos de antes se borran')
    const otroNexo = { id: '20261217-000000-ffff', titulo: 'Otro', de: ['20261216-065302-bc59', '20261216-200317-dddd'] }
    const dos = eventosDeseados(ideas, ahora, 'Europe/Madrid', [nexo, otroNexo])
    igual(dos.map((e) => e.summary), ['Del nexo, pero a otra hora', 'Suelto a la misma hora', 'Sábado en Barcelona'], 'un nodo en dos nexos va solo con el primero')
  })

  await prueba('recordatorios: el día se lee desde hoy', () => {
    const ev = new Date(2026, 11, 15, 19, 30)
    const ayer = new Date(2026, 11, 14, 12, 0)
    const hoy = new Date(2026, 11, 15, 9, 0)
    igual(textoAlDia('Dentista mañana a las 19:30.', ev, ayer), 'Dentista mañana a las 19:30.', 'el mismo día que se apuntó')
    igual(textoAlDia('Dentista mañana a las 19:30.', ev, hoy), 'Dentista hoy a las 19:30.')
    igual(textoAlDia('Mañana dentista', ev, hoy), 'Hoy dentista', 'con su mayúscula')
    // El día de la semana con su número o su fecha detrás se queda como está (19/12: salía «mañana 4 a las 10»).
    const ene4 = new Date(2027, 0, 4, 10)
    igual(textoAlDia('Reunión el lunes 4 a las 10', ene4, new Date(2027, 0, 3, 9)), 'Reunión el lunes 4 a las 10')
    igual(textoAlDia('Reunión el lunes 4/1', ene4, new Date(2027, 0, 3, 9)), 'Reunión el lunes 4/1')
    igual(textoAlDia('Reunión el lunes a las 10', ene4, new Date(2027, 0, 3, 9)), 'Reunión mañana a las 10')
    igual(textoAlDia('Reunión el lunes 10 h', ene4, new Date(2027, 0, 3, 9)), 'Reunión mañana 10 h')
    igual(textoAlDia('Dentista mañana a las 19:30', ev, new Date(2026, 11, 16, 9)), 'Dentista ayer a las 19:30', 'ya pasado')
    igual(textoAlDia('Llamar el viernes por la mañana', new Date(2026, 11, 18, 9), new Date(2026, 11, 17, 8)), 'Llamar mañana por la mañana', '«la mañana» no se toca')
    igual(textoAlDia('Llamar el viernes', new Date(2026, 11, 18, 9), new Date(2026, 11, 14, 8)), 'Llamar el viernes', 'a 4 días, sigue siendo el viernes')
    igual(textoAlDia('Pagar dentro de 3 días', new Date(2026, 11, 18, 9), new Date(2026, 11, 17, 8)), 'Pagar mañana')
    igual(textoAlDia('Cita pasado mañana', new Date(2026, 11, 17, 9), new Date(2026, 11, 15, 8)), 'Cita pasado mañana')
    igual(textoAlDia('Cita pasado mañana', new Date(2026, 11, 17, 9), new Date(2026, 11, 16, 8)), 'Cita mañana')
    igual(textoAlDia('Recoger paquete esta tarde', new Date(2026, 11, 15, 17), new Date(2026, 11, 16, 8)), 'Recoger paquete ayer por la tarde')
    igual(textoAlDia('Sacar el pan en 2 horas', new Date(2026, 11, 15, 11, 5), new Date(2026, 11, 15, 10)), 'Sacar el pan a las 11:05')
    igual(textoAlDia('Revisión el 20 de diciembre', new Date(2026, 11, 20, 9), new Date(2026, 11, 20, 8)), 'Revisión el 20 de diciembre', 'una fecha entera se queda')
    igual(textoAlDia('Cita mañana', new Date(2026, 11, 30, 9), new Date(2026, 11, 15, 8)), 'Cita el 30 de diciembre')
  })

  await prueba('papelera: borrar, recuperar y vaciar a las 24 h', () => {
    const dir = mkdtempSync(join(tmpdir(), 'brain-ii-papelera-'))
    try {
      const al = new Almacen(dir)
      const uno = al.guardar('#Cocina/Postres# Tarta de queso')
      const dos = al.guardar('#Cocina# Pan de masa madre')
      const tres = al.guardar('#Viajes# Japón en primavera')
      const mixta = al.guardar('Receta para el viaje')
      al.aplicar([{ id: mixta.id, temas: [{ tema: 'Cocina', subtema: '' }, { tema: 'Viajes', subtema: '' }] }])
      al.ponerHilos([{ a: uno.id, b: tres.id, motivo: 'postre japonés' }])
      let n = 0
      al.alCambiarNota = () => n++
      const t0 = new Date('2026-12-15T10:00:00Z')
      al.borrar(tres.id, t0)
      cierto(n > 0, 'avisa del cambio (calendario)')
      igual(al.galaxia().ideas.some((i) => i.id === tres.id), false, 'fuera de la red')
      cierto(existsSync(join(dir, 'papelera', `${tres.id}.md`)) && !existsSync(join(dir, 'ideas', `${tres.id}.md`)), 'el archivo, en la papelera')
      igual(al.verPapelera().map((e) => e.id), [tres.id])
      // Sus hexágonos se van con ella; el de otra categoría, no.
      const v2 = al.guardar('#Viajes# Ryokan en Kioto')
      const v3 = al.guardar('#Viajes# Rail pass')
      const reposteria = al.crearSintesis('Repostería', 'Postres y pan', [uno.id, dos.id])
      const japon = al.crearSintesis('Japón', 'El viaje', [mixta.id, v2.id, v3.id])
      // Borrar Cocina: las dos suyas a la papelera; la mixta se queda en Viajes.
      const cocina = al.galaxia().temas.find((t) => t.nombre === 'Cocina')!.id
      igual(al.borrarTema(cocina, t0), 2, 'dos notas a la papelera')
      const g = al.galaxia()
      igual(g.sintesis!.map((x) => x.id), [japon.id], 'el hexágono de Cocina, fuera')
      cierto(!existsSync(join(dir, 'uniones', `${reposteria.id}.md`)), 'y su archivo')
      const enPapelera = al.verPapelera().find((e) => e.id === reposteria.id)
      igual([enPapelera?.texto, enPapelera?.categoria, enPapelera?.union?.de], ['Repostería', 'Cocina', [uno.id, dos.id]], 'el hexágono, a la papelera con su categoría y sus notas')
      igual(g.descartadas, 0, 'borrar una categoría no cuenta como unión rechazada')
      igual(g.temas.some((t) => t.id === cocina), false, 'la categoría, fuera')
      igual(g.ideas.find((i) => i.id === mixta.id)?.temas.map((t) => g.temas.find((x) => x.id === t)?.nombre), ['Viajes'], 'la mixta, en su otra categoría')
      igual(al.verPapelera().filter((e) => e.categoria === 'Cocina' && !e.union).length, 2, 'agrupadas por su categoría')
      // Recuperar: vuelve su categoría (con su subtema) y su hilo si la otra nota está.
      igual(al.recuperar([tres.id, uno.id]).ideas.length, 2)
      const g2 = al.galaxia()
      const tarta = g2.ideas.find((i) => i.id === uno.id)!
      const tCocina = g2.temas.find((t) => t.nombre === 'Cocina')!
      igual(tarta.temas, [tCocina.id], 'su categoría, creada otra vez')
      igual(tCocina.subtemas.find((s) => s.id === tarta.subtemas[tCocina.id])?.nombre, 'Postres', 'y su subtema')
      cierto(g2.hilos!.some((h) => [h.a, h.b].includes(uno.id) && [h.a, h.b].includes(tres.id)), 'su hilo vuelve')
      // El hexágono, solo con una de sus notas: se queda en la papelera.
      igual(al.recuperar([reposteria.id]), { ideas: [], uniones: 0, sinNotas: 1 })
      igual(al.verPapelera().map((e) => e.id).sort(), [dos.id, reposteria.id].sort())
      // Lo que no ha cumplido 24 h se queda; lo que sí, se va del todo.
      igual(al.vaciarCaducadas(new Date('2026-12-16T09:59:00Z')), 0)
      igual(al.vaciarCaducadas(new Date('2026-12-16T10:00:00Z')), 2)
      igual(existsSync(join(dir, 'papelera', `${dos.id}.md`)), false, 'borrada del todo')
      igual(new Almacen(dir).verPapelera().length, 0, 'y al volver a abrir')
      // Una nota recuperada vuelve a sus nexos (18/12); si el nexo se retiró por quedarse corto, vuelve con ella
      // (21/12, él: el mismo, no otro nuevo).
      const h1 = al.guardar('#Huerto# Tomates')
      const h2 = al.guardar('#Huerto# Riego por goteo')
      const h3 = al.guardar('#Huerto# Compost')
      const [h4, h5] = ['#Huerto# Semillero', '#Huerto# Abono'].map((t) => al.guardar(t))
      const huerto = al.crearSintesis('Huerto', 'El plan', [h1.id, h2.id, h3.id])
      const par = al.crearSintesis('Riego', 'Otro plan', [h4.id, h5.id])
      al.borrar(h1.id, t0)
      al.borrar(h4.id, t0)
      igual(al.galaxia().sintesis!.find((s) => s.id === huerto.id)?.de, [h2.id, h3.id], 'sale de su nexo')
      al.retirarUnion(par.id, t0)
      const vueltas = al.recuperar([h1.id, h4.id])
      igual([vueltas.ideas.length, vueltas.uniones, vueltas.sinNotas], [2, 1, 0], 'los dos nodos, y el nexo que se quedó corto sin uno de ellos')
      igual(al.galaxia().sintesis!.find((s) => s.id === huerto.id)?.de, [h2.id, h3.id, h1.id], 'vuelve a su nexo')
      igual(al.galaxia().sintesis!.find((s) => s.id === par.id)?.titulo, 'Riego', 'el mismo nexo, con su título')
      cierto(!al.verPapelera().some((e) => e.id === par.id), 'ya no está en la papelera')
      // Uno cuyos nodos ya están en otro nexo no vuelve con ellos (19/12: un nodo, en un solo nexo).
      const otro = al.crearSintesis('Otro', 'plan', [h2.id, h3.id, h5.id].filter((x) => !al.galaxia().sintesis!.some((s) => s.de.includes(x))).concat([al.guardar('#Huerto# A').id, al.guardar('#Huerto# B').id]))
      al.borrarSintesis(otro.id, t0)
      const robados = al.galaxia().sintesis!.find((s) => s.id === huerto.id)!.de
      al.crearSintesis('Ladrón', 'plan', otro.de)
      igual(al.recuperar([otro.id]).sinNotas, 1, 'sus nodos ya están en otro: no se recupera')
      igual(al.galaxia().sintesis!.find((s) => s.id === huerto.id)!.de, robados)
      igual(al.galaxia().sintesis!.find((s) => s.id === par.id)?.de.sort(), [h4.id, h5.id].sort())
      // Un recordatorio de ayer se da por hecho; el de hoy, no; una nota normal, tampoco.
      const dia = new Date(2026, 11, 15, 10)
      const ayer = al.guardar('Recordatorio cita ayer a las 19:00', dia)
      const hoyR = al.guardar('Recordatorio cita hoy a las 19:00', dia)
      const normal = al.guardar('Llamar a Juan hoy a las 19:00', dia)
      igual([ayer.evento, normal.evento, typeof normal.aviso], [undefined, undefined, 'string'], 'el de «ayer» no tiene cita')
      const conCita = al.guardar('Recordatorio dentista mañana a las 9', dia)
      igual(al.cerrarPasados(new Date(2026, 11, 16, 0, 5)), 1, 'solo el de la cita de ayer')
      const g3 = al.galaxia(new Date(2026, 11, 16, 0, 5))
      igual([g3.ideas.find((i) => i.id === hoyR.id)?.hecha, g3.ideas.find((i) => i.id === conCita.id)?.hecha, g3.ideas.find((i) => i.id === normal.id)?.hecha], [true, undefined, undefined])
      igual(g3.ideas.find((i) => i.id === normal.id)?.texto, 'Llamar a Juan ayer a las 19:00', 'una nota normal también se lee desde hoy')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
}
