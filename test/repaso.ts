import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { alRepasar, apuntarHechas, argumentosRepaso, carpetaBrainII, categoriasConCodigo, huellaDe, marcarHitos, MAX_NODOS_REPASO, MAX_REPASOS, promptNodos, promptRepaso, repasando, repasarDesarrollos, repasarNodos, type AvisoRepaso, type CategoriaConCodigo, type Desarrollo } from '../src/main/repaso'
import { Almacen } from '../src/main/almacen'
import type { Lanzador } from '../src/main/clasificar'
import { carpeta, cierto, igual, prueba } from './ayudas'

const RESULTADO = (hitos: string[], notas: string[]): string =>
  JSON.stringify({ type: 'result', is_error: false, structured_output: { hitos, notas } })

export async function pruebasRepaso(): Promise<void> {
  console.log('El repaso de los desarrollos al arrancar')
  const base = join(carpeta, 'repaso')
  const proyecto = (nombre: string): Desarrollo => {
    const dir = join(base, nombre)
    mkdirSync(join(dir, 'brain-ii'), { recursive: true })
    writeFileSync(join(dir, 'brain-ii', 'plan.md'), '# Plan\n')
    writeFileSync(join(dir, 'brain-ii', 'notas.md'), '# Notas\n\n- La primera `20261218-100000-aaaa`\n- La segunda, que pide dos cosas _(BRAIN II)_ `20261219-090000-bbbb`\n')
    writeFileSync(join(dir, 'brain-ii', 'hitos.md'), '# Hitos\n\n- [x] Uno — 18-12-2026\n- [ ] Dos\n- [ ] Tres\n')
    writeFileSync(join(dir, 'brain-ii', 'hechas.md'), '# Hechas\n\n- 20261218-100000-aaaa — Uno\n')
    writeFileSync(join(dir, 'app.ts'), 'export {}\n')
    return { id: `nexo-${nombre}`, titulo: nombre, carpeta: dir }
  }
  const huellas = join(base, 'repasos.json')

  await prueba('la huella cambia con el código, no con la carpeta brain-ii, node_modules ni los registros', () => {
    const d = proyecto('huella')
    const antes = huellaDe([d.carpeta])
    writeFileSync(join(d.carpeta, 'brain-ii', 'hitos.md'), '- [x] Dos\n')
    writeFileSync(join(d.carpeta, 'brain-ii', 'hechas.md'), '- 20261219-090000-bbbb\n')
    // Abrir el proyecto reescribe el plan y las notas (19/12: cada vez que se abría, se repasaba).
    writeFileSync(join(d.carpeta, 'brain-ii', 'plan.md'), '# Plan nuevo\n')
    writeFileSync(join(d.carpeta, 'brain-ii', 'notas.md'), '# Notas nuevas\n')
    for (const c of ['node_modules', '.venv', '__pycache__', 'logs']) {
      mkdirSync(join(d.carpeta, c), { recursive: true })
      writeFileSync(join(d.carpeta, c, 'x.js'), '1')
    }
    writeFileSync(join(d.carpeta, 'salida.log'), 'ruido')
    igual(huellaDe([d.carpeta]), antes, 'igual')
    writeFileSync(join(d.carpeta, 'nuevo.ts'), 'export const a = 1\n')
    cierto(huellaDe([d.carpeta]) !== antes, 'un archivo nuevo la cambia')
    // Una carpeta brain-ii más adentro sí es código.
    const con = huellaDe([d.carpeta])
    mkdirSync(join(d.carpeta, 'src', 'brain-ii'), { recursive: true })
    writeFileSync(join(d.carpeta, 'src', 'brain-ii', 'a.ts'), '1')
    cierto(huellaDe([d.carpeta]) !== con, 'solo se salta la de arriba')
  })

  await prueba('las marcas las pone BRAIN II: solo pendientes a hechas, sin tocar lo demás', () => {
    const hoy = new Date(2026, 11, 19)
    const hitos = '# Hitos\r\n\r\nTexto de arriba.\r\n- [x] Uno — 18-12-2026\r\n- [ ] Dos\r\n- [-] Tres\r\n- [ ] **Cuatro** con negrita\r\n- [ ] Dos\r\n'
    const r = marcarHitos(hitos, ['dos', 'Tres', 'Uno', 'Cuatro con negrita — 19-12-2026', 'Una inventada'], hoy)
    igual(r.n, 2)
    igual(r.md, '# Hitos\r\n\r\nTexto de arriba.\r\n- [x] Uno — 18-12-2026\r\n- [x] Dos — 19-12-2026\r\n- [-] Tres\r\n- [x] **Cuatro** con negrita — 19-12-2026\r\n- [ ] Dos\r\n')
    igual(marcarHitos(hitos, [], hoy), { md: hitos, n: 0 }, 'sin nada que marcar, igual')
    const notas = '- La primera `20261218-100000-aaaa`\n- La segunda, que pide dos cosas _(BRAIN II)_ `20261219-090000-bbbb`\n'
    const hechas = '# Hechas\n\n- 20261218-100000-aaaa — Uno\n'
    // La que ya estaba y la que no es de este proyecto no se apuntan.
    const h = apuntarHechas(hechas, 'P', ['20261218-100000-aaaa', '20261219-090000-bbbb', '20261201-000000-zzzz', '20261219-090000-bbbb'], notas)
    igual(h, { md: hechas + '- 20261219-090000-bbbb — La segunda, que pide dos cosas\n', n: 1 })
    igual(apuntarHechas(hechas, 'P', ['20261201-000000-zzzz'], notas), { md: hechas, n: 0 })
    const nuevo = apuntarHechas(null, 'P', ['20261219-090000-bbbb'], notas)
    cierto(nuevo.n === 1 && nuevo.md.startsWith('# Notas hechas de «P»') && nuevo.md.endsWith('- 20261219-090000-bbbb — La segunda, que pide dos cosas\n'), nuevo.md)
  })

  await prueba('Claude solo lee, en las dos carpetas: ni edita ni tiene terminal', () => {
    const a = argumentosRepaso('C:/Projects/brain-ii', 'sonnet', 'high')
    igual(a[a.indexOf('--tools') + 1], 'Read,Glob,Grep')
    cierto(!a.includes('--allowedTools') && !a.some((x) => /Edit|Write|Bash/.test(x)), 'sin permisos de escritura')
    // Sin esto correría en el modo de permisos de los ajustes del usuario.
    igual(a[a.indexOf('--permission-mode') + 1], 'default')
    igual(a[a.indexOf('--add-dir') + 1], 'C:/Projects/brain-ii')
    cierto(a.includes('--no-session-persistence') && a.includes('--strict-mcp-config'), 'sin guardar la sesión ni conectores')
    cierto(!argumentosRepaso(null).includes('--add-dir'), 'sin BRAIN II, solo el proyecto')
    const p = promptRepaso({ id: 'n', titulo: 'Recordatorios por voz', carpeta: 'C:/Projects/rec' }, 'C:/Projects/brain-ii', new Date(2026, 11, 19))
    cierto(p.includes('C:/Projects/brain-ii') && p.includes('Tú no editas nada') && p.includes('solo leer'), p)
  })

  await prueba('repasa lo que ha cambiado, una vez, y marca lo que dice Claude sin pisar lo escrito mientras', async () => {
    const bien = proyecto('bien')
    const nada = proyecto('nada')
    const llamadas: string[] = []
    // Lo que pasa se cuenta (19/12): cuál se repasa mientras Claude lee y, al acabar, lo marcado.
    const dicho: AvisoRepaso[] = []
    const mientras: (string | null)[] = []
    alRepasar((e) => dicho.push(e))
    const lanzar: Lanzador = async (_exe, _args, _entrada, cwd) => {
      llamadas.push(cwd)
      mientras.push(repasando())
      if (cwd !== bien.carpeta) return RESULTADO([], [])
      // Mientras Claude mira, otra sesión marca «Tres» y apunta una línea suya: se queda.
      const hitos = join(cwd, 'brain-ii', 'hitos.md')
      writeFileSync(hitos, readFileSync(hitos, 'utf8').replace('- [ ] Tres', '- [x] Tres — 19-12-2026'))
      return RESULTADO(['Dos', 'Uno'], ['20261219-090000-bbbb', '20261201-000000-zzzz'])
    }
    const o = { archivoHuellas: huellas, codigoBrain: null, exe: 'claude', lanzar, ahora: new Date(2026, 11, 20) }
    igual(await repasarDesarrollos([bien, nada], o), [bien.id, nada.id])
    igual(mientras, [bien.titulo, nada.titulo])
    igual(dicho, [
      { titulo: bien.titulo },
      { titulo: null, hecho: { titulo: bien.titulo, hitos: 1, notas: 1 } },
      { titulo: nada.titulo },
      { titulo: null, hecho: { titulo: nada.titulo, hitos: 0, notas: 0 } }
    ])
    igual(repasando(), null)
    alRepasar(null)
    igual(readFileSync(join(bien.carpeta, 'brain-ii', 'hitos.md'), 'utf8'), '# Hitos\n\n- [x] Uno — 18-12-2026\n- [x] Dos — 20-12-2026\n- [x] Tres — 19-12-2026\n')
    igual(readFileSync(join(bien.carpeta, 'brain-ii', 'hechas.md'), 'utf8'), '# Hechas\n\n- 20261218-100000-aaaa — Uno\n- 20261219-090000-bbbb — La segunda, que pide dos cosas\n')
    igual(readFileSync(join(nada.carpeta, 'brain-ii', 'hitos.md'), 'utf8'), '# Hitos\n\n- [x] Uno — 18-12-2026\n- [ ] Dos\n- [ ] Tres\n', 'sin nada que marcar, ni se escribe')
    // Sin cambios, no se repasa otra vez; con un cambio en el código, sí (solo ese).
    igual(await repasarDesarrollos([bien, nada], o), [])
    writeFileSync(join(bien.carpeta, 'app.ts'), 'export const b = 2\n')
    igual(await repasarDesarrollos([bien, nada], o), [bien.id])
    igual(llamadas.length, 3)
  })

  await prueba('si Claude falla o se corta, no se toca nada y se reintenta una vez más; sin Claude, nada', async () => {
    const d = proyecto('falla')
    const antes = readFileSync(join(d.carpeta, 'brain-ii', 'hitos.md'), 'utf8')
    let veces = 0
    const falla: Lanzador = async () => {
      veces++
      throw new Error('El repaso ha tardado demasiado.')
    }
    const o = { archivoHuellas: huellas, codigoBrain: null, exe: 'claude' as string | null, lanzar: falla }
    igual(await repasarDesarrollos([d], o), [])
    igual(await repasarDesarrollos([d], o), [])
    igual(veces, 2)
    // A la tercera con el mismo código ya no gasta (19/12); si el código cambia, se vuelve a intentar.
    igual(await repasarDesarrollos([d], o), [])
    igual(veces, 2)
    writeFileSync(join(d.carpeta, 'app.ts'), 'export const c = 3\n')
    igual(await repasarDesarrollos([d], o), [])
    igual(veces, 3)
    igual(readFileSync(join(d.carpeta, 'brain-ii', 'hitos.md'), 'utf8'), antes)
    // Una respuesta sin listas tampoco cuenta como repasado.
    const vacio: Lanzador = async () => JSON.stringify({ type: 'result', is_error: false })
    const e = proyecto('sin-listas')
    igual(await repasarDesarrollos([e], { ...o, lanzar: vacio }), [])
    igual(await repasarDesarrollos([d], { ...o, exe: null }), [])
    igual(veces, 3)
  })

  await prueba('como mucho unos pocos por arranque, una vez por carpeta, y se para si se apaga Claude', async () => {
    const muchos = Array.from({ length: MAX_REPASOS + 2 }, (_, i) => proyecto(`tope-${i}`))
    let veces = 0
    const lanzar: Lanzador = async () => (veces++, RESULTADO([], []))
    const o = { archivoHuellas: huellas, codigoBrain: null, exe: 'claude', lanzar }
    igual((await repasarDesarrollos(muchos, o)).length, MAX_REPASOS)
    igual((await repasarDesarrollos(muchos, o)).length, 2, 'el resto, en el siguiente arranque')
    igual(veces, MAX_REPASOS + 2)
    const a = proyecto('compartida')
    const b = { ...a, id: 'nexo-otro' }
    veces = 0
    igual(await repasarDesarrollos([a, b], o), [a.id])
    igual(await repasarDesarrollos([a, b], o), [], 'el segundo nexo queda repasado con el primero')
    igual(veces, 1)
    const c = proyecto('apagado-1')
    const e = proyecto('apagado-2')
    let sigue = true
    const apaga: Lanzador = async () => ((sigue = false), RESULTADO([], []))
    igual(await repasarDesarrollos([c, e], { ...o, lanzar: apaga, sigue: () => sigue }), [c.id])
  })

  await prueba('la carpeta de BRAIN II: la que tiene su package.json', () => {
    const otra = join(base, 'otra')
    const buena = join(base, 'brain-ii')
    mkdirSync(otra, { recursive: true })
    mkdirSync(buena, { recursive: true })
    writeFileSync(join(otra, 'package.json'), JSON.stringify({ name: 'otra-cosa' }))
    writeFileSync(join(buena, 'package.json'), JSON.stringify({ name: 'brain-ii' }))
    igual(carpetaBrainII([join(base, 'no-existe'), otra, buena]), buena)
    igual(carpetaBrainII([otra]), null)
  })

  // El repaso general (19/12, él: «la app tiene que saber si una cosa está hecha o no»).
  const HECHOS = (ids: unknown[]): string => JSON.stringify({ type: 'result', is_error: false, structured_output: { hechos: ids } })
  const codigo = (nombre: string): string => {
    const dir = join(base, nombre)
    mkdirSync(join(dir, 'src'), { recursive: true })
    writeFileSync(join(dir, 'src', 'app.ts'), 'export {}\n')
    return dir
  }

  await prueba('la categoría con código es la de BRAIN II, si su carpeta está en el equipo', () => {
    const temas = [
      { id: 'compras', nombre: 'Compras' },
      { id: 'brain-ii', nombre: 'BRAIN II' }
    ]
    igual(categoriasConCodigo(temas, 'C:/Projects/brain-ii'), [{ id: 'brain-ii', nombre: 'BRAIN II', carpeta: 'C:/Projects/brain-ii' }])
    igual(categoriasConCodigo([{ id: 'la-app', nombre: 'Brain-II' }], 'C:/x').map((c) => c.id), ['la-app'], 'por su nombre, aunque el id sea otro')
    igual(categoriasConCodigo(temas, null), [], 'sin el código en el equipo, ninguna')
    igual(categoriasConCodigo([temas[0]], 'C:/x'), [])
    const p = promptNodos({ nombre: 'BRAIN II' }, [{ id: '20261219-090812-dfcd', texto: 'Avisos que\n tapan menús' }])
    cierto(p.includes('- 20261219-090812-dfcd: Avisos que tapan menús') && p.includes('Si dudas, no lo pongas') && p.includes('solo leer'), p)
  })

  await prueba('repaso general: compara los pendientes con el código y dice los programados, solo de los preguntados', async () => {
    const dir = codigo('general')
    const archivo = join(base, 'repasos-general.json')
    const nodos = [
      { id: '20261219-090000-aaaa', texto: 'Que el aviso no tape los menús' },
      { id: '20261219-090100-bbbb', texto: 'Modo oscuro' },
      { id: '20261219-090200-cccc', texto: '   ' }
    ]
    const cat = (lista = nodos): CategoriaConCodigo => ({ id: 'brain-ii', nombre: 'BRAIN II', carpeta: dir, nodos: lista })
    const entradas: string[] = []
    const dicho: AvisoRepaso[] = []
    alRepasar((e) => dicho.push(e))
    let contesta: unknown[] = ['20261219-090000-aaaa', '20261201-000000-zzzz', 7, '20261219-090000-aaaa']
    const lanzar: Lanzador = async (_exe, args, entrada, cwd) => {
      entradas.push(entrada)
      igual(cwd, dir, 'en la carpeta del código')
      igual(args[args.indexOf('--tools') + 1], 'Read,Glob,Grep')
      cierto(args[args.indexOf('--json-schema') + 1].includes('"hechos"') && !args.includes('--add-dir'), 'su esquema, y sin más carpetas')
      igual(repasando(), 'BRAIN II')
      return HECHOS(contesta)
    }
    const o = { archivoHuellas: archivo, exe: 'claude', lanzar }
    igual(await repasarNodos([cat()], o), [{ categoria: 'brain-ii', nombre: 'BRAIN II', mirados: 2, hechos: ['20261219-090000-aaaa'] }])
    igual(dicho, [
      { titulo: 'BRAIN II', categoria: true },
      { titulo: null, programados: { categoria: 'brain-ii', nombre: 'BRAIN II', ids: ['20261219-090000-aaaa'] } }
    ])
    alRepasar(null)
    cierto(entradas[0].includes('090100-bbbb: Modo oscuro') && !entradas[0].includes('cccc'), 'los que tienen texto')
    // Con el mismo código y los mismos nodos, no se pregunta otra vez.
    contesta = []
    igual(await repasarNodos([cat()], o), [])
    igual(entradas.length, 1)
    // Uno apuntado después: con el mismo código, solo se pregunta por él.
    const nuevo = { id: '20261219-100000-dddd', texto: 'Un nodo nuevo' }
    igual((await repasarNodos([cat([nodos[1], nuevo])], o)).map((r) => r.mirados), [1])
    cierto(entradas[1].includes('dddd') && !entradas[1].includes('bbbb'), 'solo el nuevo')
    // Si el código cambia, todos los pendientes otra vez.
    writeFileSync(join(dir, 'src', 'otro.ts'), 'export const a = 1\n')
    igual((await repasarNodos([cat([nodos[1], nuevo])], o)).map((r) => r.mirados), [2])
    igual(entradas.length, 3)
    // Sin pendientes, sin Claude o con su carpeta borrada: nada.
    writeFileSync(join(dir, 'src', 'otro.ts'), 'export const a = 2\n')
    igual(await repasarNodos([cat([])], o), [])
    igual(await repasarNodos([cat()], { ...o, exe: null }), [])
    igual(await repasarNodos([{ ...cat(), carpeta: join(base, 'no-existe') }], o), [])
    igual(entradas.length, 3)
    // Muchos: un tope por vez, y el resto en el siguiente arranque.
    const muchos = Array.from({ length: MAX_NODOS_REPASO + 5 }, (_, i) => ({ id: `20261220-${String(100000 + i)}-aaaa`, texto: `Nodo ${i}` }))
    igual((await repasarNodos([cat(muchos)], o)).map((r) => r.mirados), [MAX_NODOS_REPASO])
    igual((await repasarNodos([cat(muchos)], o)).map((r) => r.mirados), [5])
  })

  await prueba('repaso general: si Claude falla, no se da nada por hecho y no se repite con lo mismo más de dos veces', async () => {
    const dir = codigo('general-falla')
    const archivo = join(base, 'repasos-general-falla.json')
    const cat: CategoriaConCodigo = { id: 'brain-ii', nombre: 'BRAIN II', carpeta: dir, nodos: [{ id: '20261219-090000-aaaa', texto: 'Algo' }] }
    let veces = 0
    const falla: Lanzador = async () => {
      veces++
      throw new Error('El repaso ha tardado demasiado.')
    }
    const o = { archivoHuellas: archivo, exe: 'claude', lanzar: falla }
    for (let i = 0; i < 3; i++) igual(await repasarNodos([cat], o), [])
    igual(veces, 2)
    // Una respuesta sin lista tampoco vale; y apagado Claude, ni se empieza.
    const vacio: Lanzador = async () => JSON.stringify({ type: 'result', is_error: false })
    writeFileSync(join(dir, 'src', 'app.ts'), 'export const b = 1\n')
    igual(await repasarNodos([cat], { ...o, lanzar: vacio }), [])
    igual(await repasarNodos([cat], { ...o, lanzar: async () => HECHOS([]), sigue: () => false }), [])
    igual(repasando(), null)
  })

  await prueba('repaso general: los programados se marcan una vez; el que se desmarca a mano no vuelve a preguntarse', () => {
    const al = new Almacen(join(base, 'almacen-general'))
    const a = al.guardar('Que el aviso no tape los menús')
    const b = al.guardar('Modo oscuro')
    const c = al.guardar('Comprar pan')
    const d = al.guardar('Algo ya hecho')
    al.aplicar([
      { id: a.id, temas: [{ tema: 'BRAIN II', subtema: '' }] },
      { id: b.id, temas: [{ tema: 'BRAIN II', subtema: '' }] },
      { id: c.id, temas: [{ tema: 'Compras', subtema: '' }] },
      { id: d.id, temas: [{ tema: 'BRAIN II', subtema: '' }] }
    ])
    al.marcarHecha(d.id, true)
    const tema = al.galaxia().temas.find((t) => t.nombre === 'BRAIN II')!.id
    igual(al.pendientesDe(tema).map((n) => n.id).sort(), [a.id, b.id].sort(), 'los pendientes de su categoría')
    igual(al.marcarProgramados([a.id, a.id, d.id, 'no-existe']), [a.id], 'solo el pendiente que existe')
    cierto(al.galaxia().ideas.find((i) => i.id === a.id)?.hecha === true, 'queda hecho')
    igual(al.pendientesDe(tema).map((n) => n.id), [b.id])
    // Él lo desmarca: se queda desmarcado, ni se vuelve a marcar ni se pregunta por él. También al reabrir.
    al.marcarHecha(a.id, false)
    igual(al.marcarProgramados([a.id]), [])
    igual(al.pendientesDe(tema).map((n) => n.id), [b.id])
    const otra = new Almacen(join(base, 'almacen-general'))
    igual(otra.pendientesDe(tema).map((n) => n.id), [b.id])
    cierto(!otra.galaxia().ideas.find((i) => i.id === a.id)?.hecha, 'sigue desmarcado')
  })
}
