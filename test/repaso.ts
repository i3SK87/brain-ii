import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { argumentosRepaso, carpetaBrainII, huellaDe, promptRepaso, repasarDesarrollos, soloMarca, type Desarrollo } from '../src/main/repaso'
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
    writeFileSync(join(dir, 'brain-ii', 'hitos.md'), '# Hitos\n\n- [x] Uno — 18-12-2026\n- [ ] Dos\n- [ ] Tres\n')
    writeFileSync(join(dir, 'brain-ii', 'hechas.md'), '# Hechas\n\n- 20261218-100000-aaaa — Uno\n')
    writeFileSync(join(dir, 'app.ts'), 'export {}\n')
    return { id: `nexo-${nombre}`, titulo: nombre, carpeta: dir }
  }
  const huellas = join(base, 'repasos.json')

  await prueba('la huella cambia con el código, no con hitos.md, hechas.md ni node_modules', () => {
    const d = proyecto('huella')
    const antes = huellaDe([d.carpeta])
    writeFileSync(join(d.carpeta, 'brain-ii', 'hitos.md'), '- [x] Dos\n')
    writeFileSync(join(d.carpeta, 'brain-ii', 'hechas.md'), '- 20261219-090000-bbbb\n')
    mkdirSync(join(d.carpeta, 'node_modules'), { recursive: true })
    writeFileSync(join(d.carpeta, 'node_modules', 'x.js'), '1')
    igual(huellaDe([d.carpeta]), antes, 'igual')
    writeFileSync(join(d.carpeta, 'nuevo.ts'), 'export const a = 1\n')
    cierto(huellaDe([d.carpeta]) !== antes, 'un archivo nuevo la cambia')
  })

  await prueba('solo marca: añadir marcas sí; quitar, cambiar textos o borrar notas, no', () => {
    const hitos = '- [x] Uno — 18-12-2026\n- [ ] Dos\n- [-] Tres\n'
    const hechas = '- 20261218-100000-aaaa — Uno\n'
    igual(soloMarca(hitos, '- [x] Uno — 18-12-2026\n- [x] Dos — 19-12-2026\n- [-] Tres\n', hechas, hechas + '- 20261219-090000-bbbb — Dos\n'), true, 'marca')
    igual(soloMarca(hitos, '- [ ] Uno\n- [ ] Dos\n- [-] Tres\n', hechas, hechas), false, 'desmarca')
    igual(soloMarca(hitos, '- [x] Uno — 18-12-2026\n- [ ] Dos y algo más\n- [-] Tres\n', hechas, hechas), false, 'cambia un texto')
    igual(soloMarca(hitos, '- [x] Uno — 18-12-2026\n- [ ] Dos\n- [x] Tres\n', hechas, hechas), false, 'un descartado pasa a hecho')
    igual(soloMarca(hitos, hitos, hechas, '# Hechas\n'), false, 'borra una nota')
  })

  await prueba('Claude lee las dos carpetas y solo puede editar hitos.md y hechas.md', () => {
    const a = argumentosRepaso('C:/Projects/brain-ii', 'sonnet', 'high')
    igual(a[a.indexOf('--tools') + 1], 'Read,Glob,Grep,Edit')
    cierto(a.includes('Edit(./brain-ii/hitos.md)') && a.includes('Edit(./brain-ii/hechas.md)'), 'los dos archivos')
    igual(a[a.indexOf('--add-dir') + 1], 'C:/Projects/brain-ii')
    cierto(a.includes('--no-session-persistence'), 'sin guardar la sesión')
    cierto(!argumentosRepaso(null).includes('--add-dir'), 'sin BRAIN II, solo el proyecto')
    const p = promptRepaso({ id: 'n', titulo: 'Recordatorios por voz', carpeta: 'C:/Projects/rec' }, 'C:/Projects/brain-ii', new Date(2026, 11, 19))
    cierto(p.includes('C:/Projects/brain-ii') && p.includes('— 19-12-2026') && p.includes('no desmarques'), p)
  })

  await prueba('repasa lo que ha cambiado, una vez; si Claude quita marcas, vuelve a como estaba', async () => {
    const bien = proyecto('bien')
    const mal = proyecto('mal')
    const llamadas: string[] = []
    const lanzar: Lanzador = async (_exe, _args, _entrada, cwd) => {
      llamadas.push(cwd)
      const hitos = join(cwd, 'brain-ii', 'hitos.md')
      if (cwd === bien.carpeta) {
        writeFileSync(hitos, readFileSync(hitos, 'utf8').replace('- [ ] Dos', '- [x] Dos — 19-12-2026'))
        writeFileSync(join(cwd, 'brain-ii', 'hechas.md'), readFileSync(join(cwd, 'brain-ii', 'hechas.md'), 'utf8') + '- 20261219-090000-bbbb — Dos\n')
        return RESULTADO(['Dos'], ['20261219-090000-bbbb'])
      }
      writeFileSync(hitos, '- [ ] Uno\n')
      return RESULTADO([], [])
    }
    const o = { archivoHuellas: huellas, codigoBrain: null, exe: 'claude', lanzar }
    igual(await repasarDesarrollos([bien, mal], o), [bien.id, mal.id])
    cierto(readFileSync(join(bien.carpeta, 'brain-ii', 'hitos.md'), 'utf8').includes('- [x] Dos — 19-12-2026'), 'marcado')
    cierto(readFileSync(join(bien.carpeta, 'brain-ii', 'hechas.md'), 'utf8').includes('20261219-090000-bbbb'), 'nota apuntada')
    cierto(readFileSync(join(mal.carpeta, 'brain-ii', 'hitos.md'), 'utf8').includes('- [x] Uno — 18-12-2026'), 'restaurado')
    // Sin cambios, no se repasa otra vez; con un cambio en el código, sí (solo ese).
    igual(await repasarDesarrollos([bien, mal], o), [])
    writeFileSync(join(bien.carpeta, 'app.ts'), 'export const b = 2\n')
    igual(await repasarDesarrollos([bien, mal], o), [bien.id])
    igual(llamadas.length, 3)
  })

  await prueba('si Claude falla, se repasa en el próximo arranque; sin Claude, nada', async () => {
    const d = proyecto('falla')
    let veces = 0
    const falla: Lanzador = async () => {
      veces++
      throw new Error('sin conexión')
    }
    igual(await repasarDesarrollos([d], { archivoHuellas: huellas, codigoBrain: null, exe: 'claude', lanzar: falla }), [])
    igual(await repasarDesarrollos([d], { archivoHuellas: huellas, codigoBrain: null, exe: 'claude', lanzar: falla }), [])
    igual(veces, 2)
    igual(await repasarDesarrollos([d], { archivoHuellas: huellas, codigoBrain: null, exe: null, lanzar: falla }), [])
    igual(veces, 2)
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
