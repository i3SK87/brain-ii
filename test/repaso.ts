import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { alRepasar, apuntarHechas, argumentosRepaso, carpetaBrainII, huellaDe, marcarHitos, MAX_REPASOS, promptRepaso, repasando, repasarDesarrollos, type AvisoRepaso, type Desarrollo } from '../src/main/repaso'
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
}
