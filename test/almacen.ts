import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { Almacen, aArchivo, deArchivo } from '../src/main/almacen'
import { construirPrompt } from '../src/main/clasificar'
import { nuevoCodigo, traeCodigo } from '../src/shared/telegram'
import { esMasVieja } from '../src/shared/version'
import type { Galaxia, Idea } from '../src/shared/tipos'
import { errorLegible, limitePara } from '../src/main/clasificar'
import { sintesisAArchivo, sintesisDeArchivo } from '../src/main/almacen'
import { carpeta, cierto, igual, lanza, prueba } from './ayudas'

export async function pruebasAlmacen(): Promise<void> {
  console.log('Almacén')
  await prueba('archivo de ida y vuelta', () => {
    const idea: Idea = { id: 'x', texto: 'Hola\n\n---\nmundo: sí', fecha: '2026-12-13T10:00:00.000Z', temas: ['a', 'b'], subtemas: { a: 'sub-a' } }
    igual(deArchivo('x', aArchivo(idea), ''), idea)
  })
  await prueba('lo que una versión más nueva escribió en la cabecera se conserva al reescribir', () => {
    const nota = deArchivo('x', '---\nfecha: 2026-12-13T10:00:00.000Z\ntemas: a\nvisual: 2026-12-18T07:28:46.294Z\nalgo-nuevo: 3\n---\nHola\n', '')
    igual(nota.ajenas, ['visual: 2026-12-18T07:28:46.294Z', 'algo-nuevo: 3'])
    cierto(aArchivo({ ...nota, hecha: true }).includes('visual: 2026-12-18T07:28:46.294Z\nalgo-nuevo: 3\n'), 'la nota las vuelve a escribir')
    const nexo = sintesisDeArchivo('n', '---\nfecha: 2026-12-13T10:00:00.000Z\ntitulo: T\nde: a, b\nvisual: 2026-12-18T07:28:46.294Z\n---\nTexto\n')!
    igual(nexo.ajenas, ['visual: 2026-12-18T07:28:46.294Z'])
    igual(sintesisDeArchivo('n', sintesisAArchivo({ ...nexo, plegada: true }))!.ajenas, ['visual: 2026-12-18T07:28:46.294Z'], 'el nexo también')
    igual(deArchivo('x', aArchivo({ id: 'x', texto: 't', fecha: '2026-12-13T10:00:00.000Z', temas: [], subtemas: {}, hecha: true }), '').ajenas, undefined, 'sin ajenas, nada')
  })
  await prueba('claude: más tiempo con más esfuerzo', () => {
    igual([limitePara(['-p']), limitePara(['--effort', 'high']), limitePara(['--effort', 'xhigh']), limitePara(['--effort', 'max'])], [180_000, 180_000, 360_000, 540_000])
    igual(errorLegible("error: unknown option '--effort'"), 'Tu Claude Code es antiguo para BRAIN II: actualízalo con «claude update» en la terminal.')
  })
  await prueba('versiones: una más vieja no abre los datos', () => {
    cierto(esMasVieja('0.62.0', '0.63.0') && esMasVieja('0.9.9', '0.10.0') && esMasVieja('0.63.0', '1.0.0'), 'más viejas')
    cierto(!esMasVieja('0.63.0', '0.63.0') && !esMasVieja('0.64.0', '0.63.9') && !esMasVieja('0.63.0', 'basura'), 'iguales, más nuevas o raras, no')
  })
  await prueba('telegram: solo vincula el chat que manda el código', () => {
    const codigo = nuevoCodigo(() => 0.0421)
    igual(codigo, '042100')
    cierto(traeCodigo('/start 042100', codigo) && traeCodigo('042100', codigo) && traeCodigo(' /start@MiBot 042100 ', codigo), 'con el código')
    cierto(!traeCodigo('/start', codigo) && !traeCodigo('hola', codigo) && !traeCodigo('/start 042101', codigo), 'sin él, no')
  })
  await prueba('archivo sin cabecera: todo es texto', () => {
    igual(deArchivo('y', '\uFEFFsolo texto\r\n', 'F'), { id: 'y', texto: 'solo texto', fecha: 'F', temas: [], subtemas: {} })
  })

  const almacen = new Almacen(carpeta)
  const a = almacen.guardar('  Un juego de zombis en interiores  ', new Date(2026, 11, 13, 19, 12, 45))
  const b = almacen.guardar('Probar café de Colombia con chocolate')
  const c = almacen.guardar('Una app de café para juegos')

  await prueba('guardar escribe un archivo por idea', () => {
    igual(readdirSync(join(carpeta, 'ideas')).filter((n) => n.endsWith('.md')).length, 3)
    cierto(a.id.startsWith('20261213-191245-'), `id raro: ${a.id}`)
    igual(a.texto, 'Un juego de zombis en interiores')
    igual(almacen.sinClasificar().length, 3)
  })
  await prueba('no guarda ideas vacías', () => lanza(() => almacen.guardar('   \n  '), /vací[ao]/))
  await prueba('como mucho 140 caracteres, como un tuit del Twitter original', async () => {
    await lanza(() => almacen.guardar('x'.repeat(141)), /140/)
    const justa = almacen.guardar('y'.repeat(140))
    almacen.borrar(justa.id)
  })

  await prueba('aplicar crea temas y reutiliza los que ya hay, sin tildes ni mayúsculas', () => {
    const hechas = almacen.aplicar([
      { id: a.id, temas: [{ tema: 'Juegos', subtema: 'zombis' }] },
      { id: b.id, temas: [{ tema: 'café', subtema: 'Orígenes' }] },
      { id: c.id, temas: [{ tema: 'Cafe', subtema: 'origenes' }, { tema: 'JUEGOS', subtema: 'Juegos' }, { tema: 'apps', subtema: '' }] },
      { id: 'no-existe', temas: [{ tema: 'Otro', subtema: '' }] }
    ])
    igual(hechas, 3)
    const g = almacen.galaxia()
    igual(g.temas.map((t) => t.nombre), ['Juegos', 'Café'])
    igual(g.ideas.find((i) => i.id === c.id)?.temas, ['cafe', 'juegos'], 'como mucho dos temas:')
    igual(g.temas.map((t) => t.subtemas.map((s) => s.nombre)), [['Zombis'], ['Orígenes']], 'subtemas reutilizados:')
    igual(g.ideas.find((i) => i.id === c.id)?.subtemas, { cafe: 'origenes' }, 'un subtema igual que su tema no cuenta:')
    cierto(readFileSync(join(carpeta, 'ideas', `${c.id}.md`), 'utf8').includes('temas: cafe/origenes, juegos'), 'archivo sin subtema')
    igual(new Set(g.temas.map((t) => t.color)).size, 2, 'colores distintos:')
  })
  await prueba('una idea ya clasificada no se vuelve a tocar', () => {
    igual(almacen.aplicar([{ id: a.id, temas: [{ tema: 'Otro', subtema: '' }] }]), 0)
  })
  await prueba('al reabrir se lee lo mismo', () => {
    const otra = new Almacen(carpeta)
    const orden = (g: Galaxia): Galaxia => ({ ...g, ideas: [...g.ideas].sort((x, y) => (x.id < y.id ? -1 : 1)) })
    igual(orden(otra.galaxia()), orden(almacen.galaxia()))
  })
  await prueba('editar cambia el texto y conserva los temas', () => {
    const e = almacen.editar(b.id, 'Café de Brasil, poca acidez')
    igual(e.temas, ['cafe'])
    cierto(readFileSync(join(carpeta, 'ideas', `${b.id}.md`), 'utf8').includes('poca acidez'), 'no se ha escrito')
  })
  await prueba('borrar quita el archivo y el tema que se queda vacío', () => {
    almacen.borrar(a.id)
    almacen.borrar(c.id)
    igual(almacen.galaxia().temas.map((t) => t.id), ['cafe'])
    igual(almacen.galaxia().temas[0].subtemas.length, 1, 'el subtema con ideas se queda:')
    igual(readdirSync(join(carpeta, 'ideas')).length, 1)
    igual((JSON.parse(readFileSync(join(carpeta, 'temas.json'), 'utf8')) as unknown[]).length, 1)
  })
  await prueba('reclasificar la deja en su tema hasta que llega el nuevo, y quita el viejo si se vacía', () => {
    const d = almacen.guardar('Una idea que cambia de tema')
    almacen.aplicar([{ id: d.id, temas: [{ tema: 'Pasajero', subtema: 'Uno' }] }])
    const marcada = almacen.reclasificar(d.id)
    igual(marcada.temas.length, 1, 'se queda en su tema:')
    igual(almacen.sinClasificar().some((i) => i.id === d.id), true, 'Claude Code la vuelve a leer:')
    igual(deArchivo(d.id, aArchivo(marcada), '').reclasificar, true, 'la marca sobrevive al archivo:')
    igual(almacen.aplicar([{ id: d.id, temas: [{ tema: 'Destino', subtema: 'Dos' }] }]), 1)
    const ya = almacen.galaxia().ideas.find((i) => i.id === d.id)!
    igual(ya.reclasificar, undefined)
    igual(almacen.galaxia().temas.some((t) => t.nombre === 'Pasajero'), false, 'el tema viejo, vacío, se va:')
    igual(almacen.galaxia().temas.some((t) => t.nombre === 'Destino'), true)
    almacen.borrar(d.id)
  })
  await prueba('«#Tema/Subtema#» al principio la manda directa, sin la etiqueta en el texto', () => {
    const n = almacen.guardar('#BRAIN II/Audio# Añadir notas a través de audio')
    igual(n.texto, 'Añadir notas a través de audio')
    const tema = almacen.galaxia().temas.find((t) => t.id === n.temas[0])!
    igual([tema.nombre, tema.subtemas.find((s) => s.id === n.subtemas[tema.id])?.nombre], ['BRAIN II', 'Audio'])
    igual(n.soloSubtema, undefined)
    igual(almacen.sinClasificar().some((i) => i.id === n.id), false, 'no espera a Claude Code:')
    const otra = almacen.guardar('#brain ii# Otra para el mismo tema')
    igual(otra.temas, [tema.id], 'reutiliza el tema aunque cambien mayúsculas:')
    almacen.borrar(n.id)
    almacen.borrar(otra.id)
  })
  await prueba('«#Tema#» sin subtema: va a su tema y Claude Code solo le pone el subtema', () => {
    const n = almacen.guardar('#Música# Aprender acordes de jazz')
    igual(n.soloSubtema, true)
    igual(deArchivo(n.id, aArchivo(n), '').soloSubtema, true, 'la marca sobrevive al archivo:')
    cierto(almacen.sinClasificar().some((i) => i.id === n.id), 'Claude Code no la ve')
    const g = almacen.galaxia()
    cierto(construirPrompt(g.temas, [n]).includes('"tema":"Música"'), 'el prompt no lleva su tema')
    // Aunque Claude Code diga otro tema, se queda en el suyo.
    igual(almacen.aplicar([{ id: n.id, temas: [{ tema: 'Otra cosa', subtema: 'Jazz' }] }]), 1)
    const ya = almacen.galaxia().ideas.find((i) => i.id === n.id)!
    const musica = almacen.galaxia().temas.find((t) => t.nombre === 'Música')!
    igual(ya.temas, [musica.id])
    igual(musica.subtemas.find((s) => s.id === ya.subtemas[musica.id])?.nombre, 'Jazz')
    igual(ya.soloSubtema, undefined)
    igual(almacen.galaxia().temas.some((t) => t.nombre === 'Otra cosa'), false, 'no crea el tema que dijo:')
    almacen.borrar(n.id)
  })
  await prueba('una etiqueta sin texto detrás no se guarda ni crea el tema', async () => {
    await lanza(() => almacen.guardar('#Vacía# '), /vací[ao]/)
    igual(almacen.galaxia().temas.some((t) => t.nombre === 'Vacía'), false)
  })
  await prueba('dos temas no comparten color: ni al crearse ni si ya venían repetidos', () => {
    const cuantos = almacen.galaxia().temas.length
    const nuevas = Array.from({ length: 13 }, (_, k) => almacen.guardar(`Idea de color ${k}`))
    almacen.aplicar(nuevas.map((n, k) => ({ id: n.id, temas: [{ tema: `Color ${k}`, subtema: '' }] })))
    const colores = almacen.galaxia().temas.map((t) => t.color)
    igual(colores.length, cuantos + 13)
    igual(new Set(colores).size, colores.length, 'repetidos al crearse:')
    const json = JSON.parse(readFileSync(join(carpeta, 'temas.json'), 'utf8')) as { color: string }[]
    json[2].color = json[0].color
    json[5].color = json[1].color
    writeFileSync(join(carpeta, 'temas.json'), JSON.stringify(json))
    const otra = new Almacen(carpeta)
    const tras = otra.galaxia().temas.map((t) => t.color)
    igual(new Set(tras).size, tras.length, 'repetidos tras reabrir:')
    igual(tras[0], json[0].color, 'el primero conserva el suyo:')
    for (const n of nuevas) otra.borrar(n.id)
  })
  await prueba('un temas.json roto no tumba la app y las ideas vuelven a estar sin clasificar', () => {
    writeFileSync(join(carpeta, 'temas.json'), '{roto')
    const otra = new Almacen(carpeta)
    igual(otra.galaxia().temas, [])
    igual(otra.sinClasificar().length, 1)
    const apartado = readdirSync(carpeta).find((n) => n.startsWith('temas.json.roto-'))
    cierto(!!apartado && readFileSync(join(carpeta, apartado), 'utf8') === '{roto', 'el roto se aparta entero, no se escribe encima')
  })
}
