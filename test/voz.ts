import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Almacen } from '../src/main/almacen'
import { type Lanzador } from '../src/main/clasificar'
import { aWav, haySonido, limpiarTranscripcion, partirEnNotas, recortarNota } from '../src/shared/voz'
import { acortar, entradaImagen, juntar, promptJuntar, interpretarNota, promptAcortar, promptResumen, resumir } from '../src/main/resumir'
import { mensajeNexo, partirMensaje } from '../src/shared/telegram'
import { esNombreAdjunto, esPeligroso, nombreAdjunto, tipoImagen } from '../src/shared/adjuntos'
import { carpeta, cierto, igual, lanza, prueba } from './ayudas'

export async function pruebasVoz(): Promise<void> {
  console.log('Voz')
  await prueba('el WAV sale con su cabecera y sus muestras', () => {
    const wav = aWav([new Int16Array([1, -2]), new Int16Array([300])])
    const v = new DataView(wav.buffer)
    igual(String.fromCharCode(...wav.slice(0, 4)), 'RIFF')
    igual([v.getUint32(24, true), v.getUint16(22, true), v.getUint16(34, true), v.getUint32(40, true)], [16000, 1, 16, 6])
    igual([v.getInt16(44, true), v.getInt16(46, true), v.getInt16(48, true)], [1, -2, 300])
    igual(wav.length, 50)
  })
  await prueba('el silencio no cuenta como sonido; una voz, sí', () => {
    const silencio = new Int16Array(16000).map(() => Math.round((Math.random() - 0.5) * 60))
    igual(haySonido([silencio]), false)
    const voz = new Int16Array(3200).map((_, i) => Math.round(Math.sin(i / 8) * 4000))
    igual(haySonido([silencio, voz]), true)
  })
  await prueba('la transcripción, en una línea y sin anotaciones', () => {
    igual(limpiarTranscripcion(' [Música]\n Hola, esto es\r\n una idea.  \n\n'), 'Hola, esto es una idea.')
    igual(limpiarTranscripcion('[BLANK_AUDIO]\n'), '')
  })
  await prueba('si Claude se pasa de 140, se corta por una palabra', () => {
    igual(recortarNota('  «Idea corta»  '), 'Idea corta')
    {
      // Sin Claude, lo dicho entero en trozos (19/12): nada se pierde y ninguno pasa de 140.
      const dicho = 'Llamar a mi madre el domingo por lo de la cena. ' + 'Apuntar que hay que revisar el coche en el taller de la calle Aragón el martes por la tarde. '.repeat(3) + 'Y comprar café.'
      const trozos = partirEnNotas(dicho)
      cierto(trozos.length > 1 && trozos.every((t) => t.length <= 140 && t.length > 0), 'trozos de una nota')
      igual(trozos.join(' ').replace(/\s+/g, ' '), dicho.replace(/\s+/g, ' ').trim(), 'con todo lo dicho')
      igual(partirEnNotas('  corto  '), ['corto'])
      igual(partirEnNotas(''), [])
    }
    const larga = 'palabra '.repeat(30)
    const r = recortarNota(larga)
    cierto(r.length <= 140 && r.endsWith('…') && !r.includes('  '), `mal cortada: ${r}`)
  })
  await prueba('resumir: la transcripción por la entrada y la nota de vuelta', async () => {
    let entrada = ''
    let opciones: string[] = []
    const falso: Lanzador = async (_exe, args, e) => {
      opciones = args
      entrada = e
      return JSON.stringify({ is_error: false, structured_output: { nota: 'Añadir notas de voz a BRAIN II con su propio atajo' } })
    }
    const nota = await resumir('vale pues eso, notas de voz', carpeta, falso, 'claude.exe')
    igual(nota, 'Añadir notas de voz a BRAIN II con su propio atajo')
    cierto(entrada === promptResumen('vale pues eso, notas de voz') && entrada.includes('140'), 'el prompt no va por la entrada')
    cierto(opciones.includes('--json-schema') && opciones.includes('sonnet'), 'faltan opciones')
    await lanza(() => interpretarNota(JSON.stringify({ is_error: false, structured_output: { nota: '  ' } })), /no ha devuelto/)
  })
  await prueba('si la nota pasa de 140, Claude la acorta; cortar es lo último', async () => {
    const larga = 'Una idea muy larga que no cabe '.repeat(6).trim()
    const entradas: string[] = []
    const respuestas = [larga, 'Una idea larga, ya resumida']
    const falso: Lanzador = async (_exe, _args, e) => {
      entradas.push(e)
      return JSON.stringify({ is_error: false, structured_output: { nota: respuestas[entradas.length - 1] } })
    }
    igual(await resumir('lo que sea', carpeta, falso, 'claude.exe'), 'Una idea larga, ya resumida')
    igual(entradas[1], promptAcortar(larga), 'no le pide acortarla:')
    const terca: Lanzador = async () => JSON.stringify({ is_error: false, structured_output: { nota: larga } })
    const r = await resumir('lo que sea', carpeta, terca, 'claude.exe')
    cierto(r.length <= 140, `se pasa: ${r.length}`)
  })
  await prueba('Telegram: «#Tema#» y «Recordatorio» no cuentan para los 140', () => {
    igual(partirMensaje('  Comprar café de Brasil '), { delante: '', cuerpo: 'Comprar café de Brasil' })
    igual(partirMensaje('#Cocina/Pan# Probar masa madre'), { delante: '#Cocina/Pan# ', cuerpo: 'Probar masa madre' })
    igual(partirMensaje('Recordatorio, dentista el martes a las 10'), { delante: 'Recordatorio ', cuerpo: 'Dentista el martes a las 10' })
  })
  await prueba('Telegram: un mensaje largo lo acorta Claude, con otra vuelta si se pasa', async () => {
    const larga = 'Una idea escrita en el móvil que no cabe '.repeat(5).trim()
    const entradas: string[] = []
    const respuestas = [larga, 'Una idea del móvil, ya acortada']
    const falso: Lanzador = async (_exe, _args, e) => {
      entradas.push(e)
      return JSON.stringify({ is_error: false, structured_output: { nota: respuestas[entradas.length - 1] } })
    }
    igual(await acortar(larga, carpeta, falso, 'claude.exe'), 'Una idea del móvil, ya acortada')
    igual(entradas, [promptAcortar(larga), promptAcortar(larga)], 'no le pide acortarla:')
    const terca: Lanzador = async () => JSON.stringify({ is_error: false, structured_output: { nota: larga } })
    cierto((await acortar(larga, carpeta, terca, 'claude.exe')).length <= 140, 'se pasa')
    await lanza(() => acortar(larga, carpeta, async () => { throw new Error('sin red') }, 'claude.exe'), /sin red/)
  })
  await prueba('Telegram: el mensaje de un nexo nuevo lleva resumen y siguiente paso, sin Markdown', () => {
    const texto = '**Qué sale.** Un huerto pequeño en la terraza; lo que sobre, en **conservas**.\n\n**Orden.**\n- Plantar\n- Regar\n\n**Por decidir.**\n- ¿Qué plantar?\n\n**Siguiente paso.** Mirar qué se planta en marzo.'
    igual(
      mensajeNexo({ titulo: 'Huerto en la terraza', texto, nodos: 10 }),
      'Nexo nuevo: Huerto en la terraza\nJunta 10 nodos\n\nUn huerto pequeño en la terraza; lo que sobre, en conservas.\n\nSiguiente paso: Mirar qué se planta en marzo.'
    )
    igual(mensajeNexo({ titulo: 'Ciclo del café', texto: '', nodos: 2, deNexos: true, app: true }), 'Supernexo: Ciclo del café\nJunta 2 nexos · se puede desarrollar')
  })
  await prueba('adjuntos: nombres seguros, imágenes y ejecutables', () => {
    igual(nombreAdjunto('C:\\fotos\\Café en Málaga?.JPG'), 'Cafe en Malaga-.jpg')
    igual(nombreAdjunto('../../etc/passwd'), 'passwd')
    igual(nombreAdjunto('...'), 'archivo')
    cierto(esNombreAdjunto(nombreAdjunto('Factura luz (dic).pdf')), 'no lo relee')
    cierto(!esNombreAdjunto('../x.pdf') && !esNombreAdjunto('a/b.pdf'), 'deja pasar rutas')
    igual([tipoImagen('a.JPG'), tipoImagen('b.webp'), tipoImagen('c.pdf')], ['image/jpeg', 'image/webp', null])
    cierto(esPeligroso('setup.exe') && esPeligroso('x.PS1') && !esPeligroso('factura.pdf'), 'ejecutables')
    cierto(['ayuda.chm', 'disco.iso', 'consola.msc', 'macro.docm', 'pagina.html', 'sin-extension', 'viejo.doc'].every(esPeligroso), 'lo que no está en la lista de seguros no se abre con un clic')
    cierto(!esPeligroso('foto.JPG') && !esPeligroso('nota.docx') && !esPeligroso('audio.m4a'), 'lo de la lista sí')
    igual(nombreAdjunto('factura.exe.'), 'factura.exe', 'sin puntos al final (Windows los quita)')
  })
  await prueba('adjuntos: van con el nodo a la papelera y vuelven con él', () => {
    const al = new Almacen(join(carpeta, 'adjuntos'))
    const n = al.guardar('Factura de la luz', new Date('2026-12-16T10:00:00Z'))
    al.adjuntar(n.id, 'factura.pdf', new Uint8Array([1, 2, 3]))
    const con = al.adjuntar(n.id, 'factura.pdf', new Uint8Array([4]))
    igual(con.adjuntos, ['factura.pdf', 'factura-2.pdf'])
    igual([...readFileSync(al.rutaAdjunto(n.id, 'factura-2.pdf'))], [4])
    // Se leen igual al volver a abrir el almacén.
    igual(new Almacen(join(carpeta, 'adjuntos')).galaxia().ideas.find((i) => i.id === n.id)?.adjuntos, ['factura.pdf', 'factura-2.pdf'])
    al.borrar(n.id)
    cierto(!existsSync(join(carpeta, 'adjuntos', 'ideas', 'adjuntos', n.id)), 'se quedan fuera de la papelera')
    al.recuperar([n.id])
    igual([...readFileSync(al.rutaAdjunto(n.id, 'factura.pdf'))], [1, 2, 3])
    // Al juntar dos nodos, los adjuntos pasan al que queda.
    const otra = al.guardar('Pagar la luz', new Date('2026-12-16T10:05:00Z'))
    al.pasarAdjuntos(n.id, otra.id)
    igual(al.galaxia().ideas.find((i) => i.id === otra.id)?.adjuntos, ['factura.pdf', 'factura-2.pdf'])
    igual(al.galaxia().ideas.find((i) => i.id === n.id)?.adjuntos, undefined)
    lanza(() => al.rutaAdjunto(otra.id, '../../ajustes.json'), /ya no está/)
  })
  await prueba('una imagen a Claude va en el JSON de la entrada, con su texto', () => {
    const linea = JSON.parse(entradaImagen(new Uint8Array([255, 216]), 'image/jpeg')) as { message: { content: { type: string; source?: { data: string; media_type: string } }[] } }
    igual(linea.message.content.map((c) => c.type), ['image', 'text'])
    igual(linea.message.content[0].source, { type: 'base64', media_type: 'image/jpeg', data: '/9g=' } as never)
  })
  await prueba('juntar dos parecidas: las dos van en el prompt y vuelve una de 140', async () => {
    let entrada = ''
    const falso: Lanzador = async (_exe, _args, e) => {
      entrada = e
      return JSON.stringify({ is_error: false, structured_output: { nota: 'Volver a MUJI: guantes, calzoncillos y abrigo' } })
    }
    igual(await juntar('Volver a MUJI a por ropa', 'En MUJI: guantes, calzoncillos y abrigo', carpeta, falso, 'claude.exe'), 'Volver a MUJI: guantes, calzoncillos y abrigo')
    igual(entrada, promptJuntar('Volver a MUJI a por ropa', 'En MUJI: guantes, calzoncillos y abrigo'))
    const larga = 'Una nota junta que se pasa de largo '.repeat(6).trim()
    const terca: Lanzador = async () => JSON.stringify({ is_error: false, structured_output: { nota: larga } })
    cierto((await juntar('a', 'b', carpeta, terca, 'claude.exe')).length <= 140, 'se pasa')
  })
}
