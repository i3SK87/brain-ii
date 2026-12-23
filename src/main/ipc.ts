import { BrowserWindow, ipcMain, shell } from 'electron'
import { conApartado, mismaPregunta, puntosDe } from '@shared/apartados'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { esPeligroso, tipoImagen } from '@shared/adjuntos'
import { homedir } from 'node:os'
import { join, parse } from 'node:path'
import type { Almacen } from './almacen'
import { MAX_POR_TEMA, buscarClaude, buscarParecidas, clasificar } from './clasificar'
import { avisarNovedades } from './avisos'
import type { Novedad } from '@shared/novedades'
import { alLeerUso, esEsfuerzo, esModelo, ponerEsfuerzos, ponerModelos } from './modelos'
import { descargarActualizacion, estadoActualizacion, instalarActualizacion } from './actualizaciones'
import { alEsconderCaptura, atajoNota, esconderCaptura, mostrarCaptura } from './captura'
import { alternarVoz, atajoVoz, cerrarAviso, descartarVoz, estadoVoz, falloVoz, recibirAudio } from './voz'
import { cancelarConexion, conectarCalendario, desconectarCalendario, estadoCalendario, sincronizarCalendario } from './calendario'
import { conectarTelegram, desconectarTelegram, estadoTelegram, mandarTelegram } from './telegram'
import { mensajeNexo } from '@shared/telegram'
import type { AlmacenAjustes } from './ajustes'
import type { AtajoGlobal } from './atajo'
import type { EstadoClasificar, Galaxia, Idea, Sintesis } from '@shared/tipos'
import { LOTE_PORQUES, LOTE_RESUMENES, MAX_CONTEXTO_HILOS, buscarHilos, nexoParaPorques, repasarPorques, resumir, comoNota, corregir, expandir, mirarAbsorber, mirarApps, mirarRamas, relacionarUniones, revisarHilos, titular, unir, unirUniones, buscarTodos, type Pieza, type NexoParaTodos } from './red'
import { juntar } from './resumir'
import { abrirClaude, appPropuesta, archivosDelProyecto, carpetaDeApp, carpetaPropuesta, prepararProyecto, type NotaDelProyecto } from './desarrollar'
import { ordenPorFecha } from '@shared/galaxia'
import { MIN_GRUPO, MIN_TODO, avisoNodosNuevos, hilosDe, piezasDe, planCumbres, planUniones, planVacio } from '@shared/red'
import { alRepasar, cerrarRepaso } from './repaso'
import { aviso } from '@shared/avisoCorto'
import { t, tn } from '@shared/i18n'

/** Notas que expande Claude sola, como mucho, en cada tanda. */
/** Textos por llamada al resumir títulos (las notas de antes se ponen al día en varias vueltas). */
const MAX_TITULAR = 60

/** Lo que tiene apuntado cerca una nota: lo unido por hilos y lo de su mismo tema (lo más nuevo). */
function cercaDe(g: Galaxia, idea: Idea): Idea[] {
  const unidas = new Set(hilosDe(g, idea.id).map((h) => h.otra))
  return g.ideas
    .filter((i) => i.id !== idea.id && i.texto.trim() && (unidas.has(i.id) || i.temas.some((t) => idea.temas.includes(t))))
    .sort((a, b) => ordenPorFecha(b, a))
    .slice(0, 40)
}
import { esEnlaceWeb, nexoHecho } from '@shared/vista'

/** Cada respuesta va en un sobre: así los errores llegan con su mensaje y no como «Error invoking remote method». */
function manejar(canal: string, fn: (...args: never[]) => unknown): void {
  ipcMain.handle(canal, async (_e, ...args) => {
    try {
      return { ok: true, data: await (fn as (...a: unknown[]) => unknown)(...args) }
    } catch (e) {
      console.error(`[${canal}]`, e)
      return { ok: false, error: e instanceof Error ? e.message : String(e) }
    }
  })
}

/** A todas las ventanas: la galaxia y el cuadro de apuntar. */
function avisarTodas(canal: string, dato?: unknown): void {
  for (const v of BrowserWindow.getAllWindows()) if (!v.isDestroyed()) v.webContents.send(canal, dato)
}

/** Lo que hay que llamar tras guardar una nota por otro camino (la de voz): la clasifica. */
export type TrasGuardar = () => void

/** Uniones como mucho que se le enseñan a Claude para buscar líneas doradas (las más nuevas). */
const MAX_RELACIONAR = 40

export function registrarIpc(
  almacen: Almacen,
  ajustes: AlmacenAjustes,
  carpetaClaude: string,
  alCambiarAtajo: () => void,
  /** La nota de un aviso pulsado con la galaxia cerrada, si la hay (y se olvida). */
  porAbrir: () => string | null
): TrasGuardar {

  let estado: EstadoClasificar = { fase: 'quieto' }
  /** Llegó otra nota mientras se clasificaba: al acabar, otra vuelta. */
  let otraVez = false
  /** Lo nuevo de la red en esta tanda: sale en un aviso de Windows cuando acaba. */
  const novedades: Novedad[] = []
  /**
   * Lo que pasa a medio camino y no tiene aviso propio (19/12, él: «mientras me avise de que ha
   * pasado»): un nexo de subcategoría que crece y cambia de nombre. Sale en el aviso de abajo con lo
   * demás de la tanda, al quedarse quieta la app.
   */
  const avisosSueltos: string[] = []
  const poner = (e: EstadoClasificar): void => {
    if (e.fase === 'quieto' && avisosSueltos.length > 0) {
      const sueltos = avisosSueltos.splice(0)
      e = { ...e, aviso: [...(e.aviso ? [e.aviso] : []), ...sueltos].join('\n') }
    }
    estado = e
    avisarTodas('clasificar:cambio', e)
    if (e.fase !== 'clasificando' && novedades.length > 0) {
      const lista = novedades.splice(0)
      if (ajustes.get().avisarRed) avisarNovedades(lista)
    }
  }
  /** Lo que se ha quedado con sus nodos fuera, dentro de su nexo, con su aviso (20/12, él: absorben siempre). */
  const absorberSolos = (): void => {
    const lista = almacen.absorberSolos().map((x) => aviso('nexo', t('Absorbido'), x.titulo, { extra: x.nexos ? tn(x.cuantos, '{n} nexo', '{n} nexos') : tn(x.cuantos, '{n} nodo', '{n} nodos') }))
    if (lista.length === 0) return
    if (estado.fase === 'quieto') poner({ fase: 'quieto', aviso: lista.join('\n') })
    else avisosSueltos.push(...lista)
  }
  const cambio = (): void => {
    absorberSolos()
    avisarTodas('galaxia:cambio')
  }
  // Los de antes, al arrancar.
  absorberSolos()
  /**
   * Un hijo en espera que madura se fusiona solo en su supernexo (19/12, «Ciclo de vida del nexo», él: «automática
   * con aviso»): se avisa abajo con su nombre. A media tanda, con lo demás, al acabar.
   */
  const avisarFusiones = (): void => {
    const lista = almacen.sacarFusiones().map((f) => aviso('nexo', t('Madurado'), f.nexo, { destino: f.supernexo }))
    if (lista.length === 0) return
    if (estado.fase === 'quieto') poner({ fase: 'quieto', aviso: lista.join('\n') })
    else avisosSueltos.push(...lista)
  }
  almacen.alFusionar = avisarFusiones
  // Las que se fusionaron al arrancar.
  avisarFusiones()
  /**
   * Los nodos hechos y sueltos unidos a un nexo cerrado entran en él (19/12, él: «se han quedado ahí solos en
   * la categoría… lo veo raro»), con su aviso. Se mira al arrancar y cada vez que algo se da por hecho, se
   * concluye, se recupera o gana hilos.
   */
  const recogerHechas = (): void => {
    const lista = almacen.recogerHechas()
    if (lista.length === 0) return
    cambio()
    const g = almacen.galaxia()
    const avisos = lista.map((x) => {
      const nota = g.titulos?.[x.nota] ?? g.ideas.find((i) => i.id === x.nota)?.texto ?? ''
      return aviso('hecho', t('Hecho'), nota, { destino: g.sintesis?.find((s) => s.id === x.nexo)?.titulo ?? '' })
    })
    if (estado.fase === 'quieto') poner({ fase: 'quieto', aviso: [...(estado.aviso ? [estado.aviso] : []), ...avisos].join('\n') })
    else avisosSueltos.push(...avisos)
  }
  try {
    recogerHechas()
  } catch (e) {
    console.error('[recoger hechas]', e)
  }

  // Los modelos elegidos, y el uso de la cuenta que cuenta cada llamada: se guarda y se avisa.
  ponerModelos({ ordenar: ajustes.get().modeloOrdenar, pensar: ajustes.get().modeloPensar })
  ponerEsfuerzos({ ordenar: ajustes.get().esfuerzoOrdenar, pensar: ajustes.get().esfuerzoPensar })
  alLeerUso((u) => {
    const antes = ajustes.get().uso
    // Lo que no trae esta llamada se queda como estaba.
    const uso = { ...antes, ...u }
    ajustes.poner({ uso })
    avisarTodas('claude:uso', uso)
  })

  /**
   * Junta en uno dos nodos que dicen casi lo mismo, sin preguntar (16/12: «que
   * lo haga Claude automático, sin decir nada»). Se queda el que ya estaba, con
   * el texto que escribe Claude y los adjuntos de los dos; el otro va a la papelera.
   */
  const juntarNodos = async (quedaId: string, vaId: string): Promise<void> => {
    const g = almacen.galaxia()
    const queda = g.ideas.find((i) => i.id === quedaId)
    const va = g.ideas.find((i) => i.id === vaId)
    if (!queda || !va || queda.id === va.id) return
    // Uno bloqueado no se va (19/12): se quedan marcados como parecidos, sin juntar.
    if (va.bloqueada) throw new Error(t('El que se iría está bloqueado.'))
    // Ni uno pendiente dentro de uno ya hecho (19/12): es una tarea nueva. Pasaba con los marcados de antes.
    if (queda.hecha && !va.hecha) throw new Error(t('El que se quedaría ya está hecho.'))
    const texto = await juntar(queda.texto, va.texto, carpetaClaude)
    // Si mientras Claude las juntaba se ha tocado alguna (editada, borrada), no se pisa (18/12): se quedan marcadas.
    const ahora = almacen.galaxia().ideas
    const sigue = (i: Idea): boolean => ahora.find((x) => x.id === i.id)?.texto === i.texto
    if (!sigue(queda) || !sigue(va)) throw new Error(t('Una de las dos ha cambiado mientras se juntaban.'))
    // Bloqueado mientras tanto (19/12): antes se juntaba a medias (texto y adjuntos) y luego no se podía borrar.
    if (ahora.find((x) => x.id === va.id)?.bloqueada) throw new Error(t('El que se iría se ha bloqueado.'))
    almacen.editar(queda.id, texto)
    almacen.pasarAdjuntos(va.id, queda.id)
    almacen.borrar(va.id)
  }

  /** Apagado en los ajustes a media vuelta (19/12): no se le pregunta nada más; antes la vuelta seguía minutos. */
  const encendido = (): boolean => ajustes.get().usarClaude

  /**
   * Tras clasificar: mira si alguna de las recién clasificadas repite una nota
   * que ya estaba, enseñándole a Claude solo las de sus mismos temas, y las
   * junta. Si juntarlas falla, se quedan marcadas como parecidas. Devuelve
   * cuántas se han juntado.
   */
  const repasarParecidas = async (ids: string[]): Promise<number> => {
    const g = almacen.galaxia()
    const nuevas = g.ideas.filter((i) => ids.includes(i.id) && i.texto.trim() && i.temas.length > 0)
    const temas = new Set(nuevas.flatMap((i) => i.temas))
    const existentes = [...temas].flatMap((t) =>
      g.ideas
        // Sin las hechas (19/12): «comprar café» otra vez es una tarea nueva, no la de la semana pasada; antes se
        // juntaba con la vieja hecha y la nueva iba a la papelera.
        .filter((i) => i.temas.includes(t) && !ids.includes(i.id) && i.texto.trim() && !i.hecha)
        .sort((a, b) => (a.fecha < b.fecha ? 1 : -1))
        .slice(0, MAX_POR_TEMA)
    )
    const unicas = [...new Map(existentes.map((i) => [i.id, i])).values()]
    const parejas = await buscarParecidas(nuevas, unicas, carpetaClaude)
    // También las marcadas de antes (de cuando había que juntarlas a mano).
    const g2 = almacen.galaxia()
    for (const i of g2.ideas) if (i.parecida && !parejas.some((p) => p.id === i.id)) parejas.push({ id: i.id, parecida: i.parecida })
    let juntadas = 0
    for (const p of parejas) {
      // Las de voz guardan su audio: esas solo se marcan.
      const va = almacen.galaxia().ideas.find((i) => i.id === p.id)
      if (!va || va.audio) {
        if (va) almacen.marcarParecida(p.id, p.parecida)
        continue
      }
      try {
        await juntarNodos(p.parecida, p.id)
        juntadas++
      } catch (e) {
        console.error('[juntar parecidas]', e)
        if (almacen.galaxia().ideas.some((i) => i.id === p.id)) almacen.marcarParecida(p.id, p.parecida)
      }
    }
    if (parejas.length > 0) cambio()
    return juntadas
  }

  /**
   * Tras clasificar: con qué otras notas, de cualquier tema, tienen que ver
   * las recién clasificadas. Se le enseñan a Claude las más recientes.
   * Devuelve cuántos hilos nuevos hay.
   */
  const tejer = async (ids: string[]): Promise<number> => {
    const g = almacen.galaxia()
    const nuevas = g.ideas.filter((i) => ids.includes(i.id) && i.texto.trim() && i.temas.length > 0)
    if (nuevas.length === 0) return 0
    // Los nodos de un nexo concluido o absorbido por un supernexo no reciben hilos nuevos (17/12, 19/12): ni se le enseñan a Claude.
    const congeladas = almacen.notasCongeladas()
    const guardadas = g.ideas
      .filter((i) => !ids.includes(i.id) && i.texto.trim() && !congeladas.has(i.id))
      .sort((a, b) => ordenPorFecha(b, a))
      .slice(0, MAX_CONTEXTO_HILOS)
    const hilos = await buscarHilos(
      nuevas.map((i) => comoNota(i, g)),
      guardadas.map((i) => comoNota(i, g)),
      carpetaClaude
    )
    const n = almacen.ponerHilos(hilos)
    if (n > 0) {
      cambio()
      recogerHechas()
    }
    return n
  }

  /**
   * Las uniones siguen a la red (planUniones): se rehacen las que han
   * cambiado, salen las que se han quedado sin grupo y los grupos sin unión
   * tienen una nueva. Con `otras` («Pensar otra unión»), también los grupos
   * cuya unión se borró, sabiendo cuáles no convencieron. Devuelve los avisos.
   */
  const ordenarUniones = async (otras = false): Promise<string[]> => {
    const avisos: string[] = []
    const plan = planUniones(almacen.galaxia(), (ids) => almacen.grupoDescartado(ids), otras)
    // A los que dijo que no a pensar otro (20/12), tampoco al pensar los demás.
    if (otras) plan.crear = plan.crear.filter((c) => !c.descartado || almacen.pideOtro(c.de))
    for (const id of plan.retirar) {
      const s = almacen.galaxia().sintesis?.find((x) => x.id === id)
      if (!s) continue
      almacen.retirarUnion(id)
      avisos.push(aviso('fuera', t('A la papelera'), s.titulo, { extra: t('sin nodos') }))
      cambio()
    }
    const notasDe = (g: Galaxia, de: string[]): Idea[] => de.map((id) => g.ideas.find((i) => i.id === id)).filter((i): i is Idea => !!i && !!i.texto.trim())
    for (const r of plan.rehacer) {
      const g = almacen.galaxia()
      const s = g.sintesis?.find((x) => x.id === r.id)
      const notas = notasDe(g, r.de)
      if (!s || notas.length < 2) continue
      if (!encendido()) break
      try {
        const sitio = almacen.sitioDe(notas.map((i) => i.id))
        const hecho = await unir(notas.map((i) => comoNota(i, g)), carpetaClaude, { rechazadas: almacen.rechazadasPara(r.de), ...loSuyo(s) })
        // Alguno ha entrado en otro nexo mientras Claude escribía (21/12): la vuelta siguiente lo mira con lo de ahora.
        if (almacen.sitioDe(notas.map((i) => i.id)) !== sitio) continue
        // Rehecha sola, también con su título nuevo (19/12, él: «si hay cambios se reconfigura»).
        // Con su marca de antes (o ninguna): si se edita un nodo suyo mientras Claude escribe, sigue desfasado (19/12).
        const nueva = almacen.rehacerSintesis(s.id, hecho.titulo, hecho.texto, notas.map((i) => i.id), hecho.app, s.desfasada ?? '', s)
        avisos.push(aviso('nexo', t('Rehecho'), nueva.titulo, { extra: tn(notas.length, '{n} nodo', '{n} nodos') }))
        cambio()
      } catch (e) {
        console.error('[rehacer unión]', e)
      }
    }
    for (const c of plan.crear) {
      const g = almacen.galaxia()
      const notas = notasDe(g, c.de)
      if (notas.length < MIN_GRUPO) continue
      if (!encendido()) break
      try {
        const sitio = almacen.sitioDe(notas.map((i) => i.id))
        const hecho = await unir(notas.map((i) => comoNota(i, g)), carpetaClaude, { rechazadas: almacen.rechazadasPara(c.de) })
        // Editado alguno mientras Claude escribía (19/12): no nace con el texto de antes; la vuelta siguiente lo hace.
        // Lo mismo si alguno ha entrado en otro nexo (21/12): si no, se quedaría en dos.
        if (notas.some((i) => textoAhora(i.id) !== i.texto) || almacen.sitioDe(notas.map((i) => i.id)) !== sitio) continue
        const nueva = almacen.crearSintesis(hecho.titulo, hecho.texto, notas.map((i) => i.id), new Date(), true, hecho.app)
        novedades.push({ tipo: 'union', id: nueva.id, titulo: nueva.titulo, app: hecho.app === true })
        mandarTelegram(mensajeNexo({ titulo: nueva.titulo, texto: hecho.texto, nodos: notas.length, app: hecho.app === true }))
        avisos.push(aviso('nexo', c.descartado ? t('Otro nexo') : t('Nexo nuevo'), hecho.titulo))
        cambio()
      } catch (e) {
        console.error('[unión nueva]', e)
      }
    }
    return avisos
  }

  /**
   * Lo de arriba, al final de la vuelta (19/12): las líneas doradas, los todos y los supernexos se piensan con
   * los nexos ya titulados y ampliados. Antes iban justo tras los nexos y la vuelta dejaba pendiente su propio
   * trabajo: la siguiente repetía las tres llamadas y el supernexo cambiaba de nombre sin motivo.
   */
  const cerrarVuelta = async (cuantas: number): Promise<string[]> => {
    if (!encendido()) return []
    poner({ fase: 'clasificando', cuantas, que: t('Uniendo nexos') })
    const avisos = await ordenarCumbres()
    // El título de un supernexo nuevo, si no cabe.
    if (encendido() && almacen.sintesisPorTitular().length > 0) await titularYa().catch((e: unknown) => console.error('[títulos]', e))
    return avisos
  }

  /** Lo que se le enseña a Claude de una unión de abajo. */
  const paraClaude = (s: Sintesis): { id: string; titulo: string; texto: string } => ({ id: s.id, titulo: s.titulo, texto: s.texto })
  /** Los porqués de las líneas doradas entre estas uniones, para la unión de arriba. */
  /** Lo que puso él en un nexo (17/12), para que Claude lo respete al reescribirlo. */
  const loSuyo = (s: Sintesis): { orden?: string[]; decididas?: Sintesis['decididas']; quitadas?: string[]; hechos?: string[]; descartados?: string[] } => {
    const hitos = s.proyecto?.hitos ?? []
    const de = (estado: string): string[] | undefined => (hitos.some((h) => h.estado === estado) ? hitos.filter((h) => h.estado === estado).map((h) => h.texto) : undefined)
    // Y las notas suyas ya hechas (17/12): que el «Orden» y «Por decidir» no propongan lo que ya está.
    const g = almacen.galaxia()
    const notasHechas = s.de.map((id) => g.ideas.find((i) => i.id === id)).filter((i) => !!i?.hecha && !!i.texto.trim()).map((i) => i!.texto.trim())
    const hechos = [...(de('hecho') ?? []), ...notasHechas]
    return { orden: s.orden, decididas: s.decididas, quitadas: s.quitadas, hechos: hechos.length > 0 ? hechos : undefined, descartados: de('descartado') }
  }
  /** Un nexo como pieza de un todo (19/12): con cómo va, para que el nexo mayor diga qué está hecho. */
  const comoPieza = (g: Galaxia, s: Sintesis): Pieza => ({
    titulo: s.titulo,
    texto: s.texto,
    estado: s.proyecto?.terminado ? 'concluido' : nexoHecho(s, g.ideas) ? 'todo hecho' : s.proyecto ? 'en desarrollo' : 'en idea'
  })
  /** Un nexo para buscar los todos (19/12): con la categoría de la mayoría de sus nodos. */
  const paraTodos = (g: Galaxia, s: Sintesis): NexoParaTodos => {
    const cuenta = new Map<string, number>()
    for (const id of s.de) for (const t of g.ideas.find((i) => i.id === id)?.temas.slice(0, 1) ?? []) cuenta.set(t, (cuenta.get(t) ?? 0) + 1)
    const tema = [...cuenta].sort((a, b) => b[1] - a[1])[0]?.[0]
    const categoria = g.temas.find((t) => t.id === tema)?.nombre
    return { id: s.id, titulo: s.titulo, texto: s.texto, ...(categoria ? { categoria } : {}) }
  }
  const motivosEntre = (g: Galaxia, uniones: string[]): string[] =>
    (g.enlaces ?? []).filter((e) => uniones.includes(e.a) && uniones.includes(e.b)).map((e) => e.motivo)

  /** Si las líneas doradas están pensadas con las uniones de ahora (si no, hay que volver a preguntar). */
  const enlacesAlDia = (): boolean => {
    const firma = almacen.firmaUniones(almacen.unionesBase().map((s) => s.id))
    return (almacen.firmaEnlaces() === firma || enlacesFallidos === firma) && (almacen.firmaTodos() === firma || todosFallidos === firma)
  }
  /** Igual con los todos (19/12). */
  let todosFallidos = ''
  /** Si preguntar por las líneas doradas falla, no se reintenta con las mismas uniones hasta el próximo arranque. */
  let enlacesFallidos = ''

  /**
   * Las uniones de uniones (15/12): Claude dice qué uniones tienen que ver
   * (líneas doradas), y cada grupo así unido tiene una unión mayor por encima,
   * que sigue a su grupo (planCumbres). Solo se pregunta si las uniones de
   * abajo han cambiado desde la última vez. Devuelve los avisos.
   */
  const ordenarCumbres = async (): Promise<string[]> => {
    const avisos: string[] = []
    if (!encendido()) return avisos
    const bases = almacen.unionesBase().sort((a, b) => (a.fecha < b.fecha ? 1 : -1))
    const firma = almacen.firmaUniones(bases.map((s) => s.id))
    // A Claude se le enseñan los más nuevos; lo de los que no ve se queda como estaba (19/12: con más de 40
    // nexos, el supernexo de los más antiguos iba a la papelera y sus líneas doradas se borraban).
    const enviados = bases.slice(0, MAX_RELACIONAR)
    const vistos = new Set(enviados.map((s) => s.id))
    if (bases.length < 2) {
      if (almacen.firmaEnlaces() !== firma) almacen.ponerEnlaces([], firma)
    } else if (almacen.firmaEnlaces() !== firma && enlacesFallidos !== firma) {
      try {
        const deAntes = almacen.galaxia().enlaces ?? []
        const antes = new Set(deAntes.map((e) => [e.a, e.b].sort().join('|')))
        const lista = await relacionarUniones(enviados.map(paraClaude), carpetaClaude)
        almacen.ponerEnlaces([...lista, ...deAntes.filter((e) => !vistos.has(e.a) || !vistos.has(e.b))], firma)
        const nuevos = lista.filter((e) => !antes.has([e.a, e.b].sort().join('|'))).length
        if (nuevos > 0) avisos.push(aviso('red', t('Red'), nuevos === 1 ? t('2 nexos conectados') : t('{n} conexiones entre nexos', { n: nuevos })))
        cambio()
      } catch (e) {
        // Sin reintentarlo en cada vuelta, y los todos siguen (19/12: cada disparo relanzaba la llamada).
        console.error('[enlaces entre uniones]', e)
        enlacesFallidos = firma
      }
    }
    // Los todos (19/12, él): qué nexos son piezas de un mismo todo. Aparte de las líneas.
    if (encendido() && almacen.firmaTodos() !== firma && todosFallidos !== firma) {
      try {
        const g = almacen.galaxia()
        // Sus piezas, absorbidas o en espera (19/12, «Ciclo de vida del nexo»).
        const actuales = (g.sintesis ?? []).filter((s) => s.uniones).map((s) => piezasDe(s))
        // Los que tienen alguna pieza que Claude no ve se quedan tal cual.
        const seQuedan = actuales.filter((t) => t.some((id) => !vistos.has(id)))
        const usados = new Set(seQuedan.flat())
        const nuevos = (await buscarTodos(enviados.map((s) => paraTodos(g, s)), carpetaClaude, actuales.filter((t) => !seQuedan.includes(t))))
          .map((t) => t.filter((id) => !usados.has(id)))
          .filter((t) => t.length >= MIN_TODO)
        almacen.ponerTodos([...seQuedan, ...nuevos], firma)
      } catch (e) {
        console.error('[todos]', e)
        todosFallidos = firma
        return avisos
      }
    }
    const plan = planCumbres(almacen.galaxia(), (u) => almacen.cumbreDescartada(u))
    for (const id of plan.retirar) {
      const s = almacen.galaxia().sintesis?.find((x) => x.id === id)
      if (!s) continue
      almacen.retirarUnion(id)
      avisos.push(aviso('fuera', t('A la papelera'), s.titulo, { extra: t('sin nexos') }))
      cambio()
    }
    const hijas = (g: Galaxia, ids: string[]): Sintesis[] => ids.map((id) => g.sintesis?.find((s) => s.id === id)).filter((s): s is Sintesis => !!s)
    const aRehacer = [...plan.rehacer, ...plan.iguales.filter((x) => almacen.firmaCumbre(x.id) !== almacen.firmaPiezas(x.uniones))]
    for (const r of aRehacer) {
      const g = almacen.galaxia()
      const s = g.sintesis?.find((x) => x.id === r.id)
      if (!s) continue
      if (!encendido()) break
      try {
        // Rehecha sola, también con su título nuevo, como las de abajo (19/12).
        const hecho = await unirUniones(hijas(g, r.uniones).map((x) => comoPieza(g, x)), motivosEntre(g, r.uniones), carpetaClaude, { rechazadas: almacen.rechazadasCumbre(r.uniones), ...loSuyo(s) })
        const nueva = almacen.rehacerCumbre(s.id, hecho.titulo, hecho.texto, r.uniones, false)
        avisos.push(aviso('nexo', t('Rehecho'), nueva.titulo, { extra: tn(r.uniones.length, '{n} nexo', '{n} nexos') }))
        cambio()
      } catch (e) {
        console.error('[rehacer unión de uniones]', e)
      }
    }
    for (const grupo of plan.crear) {
      const g = almacen.galaxia()
      if (!encendido()) break
      try {
        const hecho = await unirUniones(hijas(g, grupo).map((x) => comoPieza(g, x)), motivosEntre(g, grupo), carpetaClaude, { rechazadas: almacen.rechazadasCumbre(grupo) })
        const nueva = almacen.crearCumbre(hecho.titulo, hecho.texto, grupo, false)
        novedades.push({ tipo: 'union', id: nueva.id, titulo: nueva.titulo, app: false })
        mandarTelegram(mensajeNexo({ titulo: nueva.titulo, texto: nueva.texto, nodos: grupo.length, deNexos: true, app: false }))
        avisos.push(aviso('nexo', t('Supernexo'), hecho.titulo))
        cambio()
      } catch (e) {
        console.error('[unión de uniones]', e)
      }
    }
    return avisos
  }

  /**
   * Las notas que han cambiado (editadas o reclasificadas): Claude revisa sus
   * hilos con lo que dicen ahora (quita los que ya no valen y busca nuevos).
   * Sus ideas propuestas no se repiensan: las pide él otra vez (20/12). Devuelve los avisos.
   */
  /** El texto de una nota tal como está ahora (para saber si cambió mientras Claude trabajaba). */
  const textoAhora = (id: string): string | undefined => almacen.galaxia().ideas.find((i) => i.id === id)?.texto

  const revisarCambiadas = async (saltar = new Set<string>()): Promise<string[]> => {
    let quitados = 0
    let puestos = 0
    let fallos = 0
    for (const id of almacen.hilosPorRevisar()) {
      // Dos fallos seguidos (sin red, límite de uso): las demás, en la vuelta siguiente, en vez de fallar una a una.
      if (saltar.has(id) || fallos >= 2 || !encendido()) continue
      const g = almacen.galaxia()
      const idea = g.ideas.find((i) => i.id === id)
      if (!idea) continue
      const suyos = hilosDe(g, id).filter((h) => !h.rama)
      const conQuien = new Set(suyos.map((h) => h.otra))
      const actuales = suyos.flatMap((h) => {
        const otra = g.ideas.find((i) => i.id === h.otra)
        return otra ? [{ con: otra.id, texto: comoNota(otra, g).texto, motivo: h.motivo }] : []
      })
      const guardadas = g.ideas
        .filter((i) => i.id !== id && !conQuien.has(i.id) && i.texto.trim())
        .sort((a, b) => ordenPorFecha(b, a))
        .slice(0, MAX_CONTEXTO_HILOS)
        .map((i) => comoNota(i, g))
      try {
        const r = await revisarHilos(comoNota(idea, g), actuales, guardadas, carpetaClaude)
        const hecho = almacen.revisarHilos(id, r.siguen, r.nuevos)
        quitados += hecho.quitados
        puestos += hecho.puestos
        // Editado otra vez mientras Claude miraba (19/12): se queda por revisar, con el texto nuevo.
        if (textoAhora(id) === idea.texto) almacen.revisada(id)
        if (hecho.quitados + hecho.puestos > 0) cambio()
        if (hecho.puestos > 0) recogerHechas()
        fallos = 0
      } catch (e) {
        fallos++
        console.error('[revisar hilos]', e)
      }
    }
    const avisos: string[] = []
    if (puestos + quitados > 0)
      avisos.push(puestos > 0 ? aviso('red', t('Reajuste'), tn(puestos, '{n} hilo nuevo', '{n} hilos nuevos'), quitados > 0 ? { extra: t('{n} fuera', { n: quitados }) } : {}) : aviso('red', t('Reajuste'), tn(quitados, '{n} hilo quitado', '{n} hilos quitados')))
    return avisos
  }

  /**
   * Los títulos cortos: de las notas largas sin él (o cuyo texto cambió) y de las
   * síntesis cuyo título no cabe. Una sola llamada, como mucho MAX_TITULAR textos.
   */
  const hayQueTitular = (): boolean =>
    almacen.porTitular().length > 0 ||
    (!resumirFallido && almacen.porResumir().length > 0) ||
    almacen.sintesisPorTitular().length > 0 ||
    (!corregirFallido && almacen.porCorregir().length > 0) ||
    (!appsFallido && almacen.porMarcarApp().length > 0) ||
    (!absorberFallido && almacen.porMirarAbsorber().length > 0) ||
    (!ramasFallido && almacen.ramasPorMirar().length > 0)
  /**
   * Los miniresúmenes de nodos y nexos para «Unido a» (20/12, él: «preferiría un miniresumen de lo que va el
   * nodo o nexo»): los que faltan o cuyo texto cambió, por tandas, todos en esta vuelta. Si falla, hasta el
   * próximo arranque.
   */
  let resumirFallido = false
  const resumirSolos = async (): Promise<void> => {
    for (let vuelta = 0; vuelta < 10 && encendido(); vuelta++) {
      const lote = almacen.porResumir().slice(0, LOTE_RESUMENES)
      if (lote.length === 0) return
      const enviado = new Map(lote.map((t) => [t.id, t.texto]))
      const lista = await resumir(lote.map((t) => ({ id: t.id, titulo: t.titulo, texto: t.texto.slice(0, 1500) })), carpetaClaude)
      if (almacen.ponerResumenes(lista.map((x) => ({ ...x, de: enviado.get(x.id) ?? '' }))) === 0) return
      cambio()
    }
  }
  /** Las uniones de antes de la 0.28.0: si se pueden desarrollar. Si falla, no se reintenta hasta el próximo arranque. */
  let appsFallido = false
  const mirarAppsSolas = async (): Promise<void> => {
    const lista = almacen.porMarcarApp().slice(0, MAX_TITULAR)
    if (lista.length === 0) return
    const hecho = await mirarApps(lista.map((s) => ({ id: s.id, titulo: s.titulo, texto: s.texto })), carpetaClaude)
    for (const s of lista) if (hecho.some((h) => h.id === s.id && h.app)) novedades.push({ tipo: 'app', id: s.id, titulo: s.titulo })
    if (almacen.marcarApps(hecho) > 0) cambio()
  }
  /**
   * ¿Absorber? (16/12): Claude mira los nexos desplegados cuyo grupo ha cambiado y dice si es momento
   * de sugerirlo. Si falla, no se reintenta hasta el próximo arranque.
   */
  let absorberFallido = false
  const mirarAbsorberSolos = async (): Promise<void> => {
    const lista = almacen.porMirarAbsorber().slice(0, MAX_TITULAR)
    if (lista.length === 0) return
    const g = almacen.galaxia()
    const ideas = new Map(g.ideas.map((i) => [i.id, i]))
    const plegadas = new Set((g.sintesis ?? []).filter((s) => s.plegada && !s.uniones).flatMap((s) => s.de))
    const nexos = lista.map((s) => {
      const suyas = s.de.map((id) => ideas.get(id)).filter((i) => !!i)
      const tema = suyas[0]?.temas[0]
      return {
        id: s.id,
        titulo: s.titulo,
        nodos: suyas.map((i) => ({ texto: g.titulos?.[i!.id] ?? i!.texto ?? '', hecho: !!i!.hecha, fecha: i!.fecha.slice(0, 10) })),
        enSuCategoria: tema ? g.ideas.filter((i) => i.temas.includes(tema) && !plegadas.has(i.id)).length : suyas.length,
        ...(s.proyecto ? { proyecto: s.proyecto.terminado ? ('concluido' as const) : ('en marcha' as const) } : {})
      }
    })
    const hecho = await mirarAbsorber(nexos, g.ideas.length, carpetaClaude)
    almacen.marcarAbsorber(hecho)
    cambio()
  }
  /**
   * Corregir (16/12): ortografía, tildes, puntuación y mayúsculas de las notas nuevas o cambiadas y,
   * la primera vez, de todas, por tandas. Antes que los títulos, que salen del texto ya corregido.
   * Si falla, no se reintenta hasta el próximo arranque.
   */
  let corregirFallido = false
  const corregirSolas = async (): Promise<void> => {
    for (let tanda = 0; tanda < 10; tanda++) {
      const lista = almacen.porCorregir().slice(0, MAX_TITULAR)
      if (lista.length === 0) return
      const hecho = await corregir(lista.map((i) => ({ id: i.id, texto: i.texto })), carpetaClaude)
      const de = new Map(lista.map((i) => [i.id, i.texto]))
      // Las que Claude no devuelve se dan por vistas: no se piden otra vez.
      const n = almacen.corregir(lista.map((i) => ({ id: i.id, de: de.get(i.id)!, texto: hecho.find((h) => h.id === i.id)?.texto ?? i.texto })))
      if (n > 0) cambio()
    }
  }
  /** Los títulos y, de paso, qué uniones se pueden desarrollar y cuáles absorber. */
  const titularSolas = async (): Promise<void> => {
    if (!encendido()) return
    await corregirSolas().catch((e: unknown) => {
      corregirFallido = true
      console.error('[corregir]', e)
    })
    await titularYa()
    await resumirSolos().catch((e: unknown) => {
      resumirFallido = true
      console.error('[miniresúmenes]', e)
    })
    await mirarAppsSolas().catch((e: unknown) => {
      appsFallido = true
      console.error('[apps]', e)
    })
    await mirarAbsorberSolos().catch((e: unknown) => {
      absorberFallido = true
      console.error('[absorber]', e)
    })
    await mirarRamasSolas().catch((e: unknown) => {
      ramasFallido = true
      console.error('[nexos por subcategoría]', e)
    })
  }
  /**
   * Nexos por subcategoría (17/12): Claude mira las subcategorías con nodos sueltos y dice cuáles forman
   * un nexo (o entran en el que ya tienen). Nacen solos; un nodo que viene de otro nexo sale de él.
   * Si falla, no se reintenta hasta el próximo arranque.
   */
  let ramasFallido = false
  const mirarRamasSolas = async (): Promise<void> => {
    if (!encendido()) return
    const todas = almacen.ramasPorMirar()
    // Las de un nexo que él borró no vuelven a nacer mientras no crezcan (19/12), como los nexos por hilos.
    const borradas = todas.filter((r) => !r.nexo && almacen.grupoDescartado(r.nodos.map((n) => n.id)))
    if (borradas.length > 0) almacen.marcarRamasVistas(borradas.map((r) => r.rama))
    const lista = todas.filter((r) => !borradas.includes(r)).slice(0, 12)
    if (lista.length === 0) return
    const g = almacen.galaxia()
    const ideas = new Map(g.ideas.map((i) => [i.id, i]))
    const tituloDe = (id: string): string => g.titulos?.[id] ?? ideas.get(id)?.texto ?? ''
    const nexoTitulo = (id: string): string => g.sintesis?.find((s) => s.id === id)?.titulo ?? ''
    const respuesta = await mirarRamas(
      lista.map((r) => ({
        rama: r.rama,
        categoria: r.categoria,
        subcategoria: r.subcategoria,
        ...(r.nexo ? { nexo: { titulo: r.nexo.titulo, nodos: r.nexo.de.map(tituloDe) } } : {}),
        nodos: r.nodos.map((n) => ({ id: n.id, texto: ideas.get(n.id)?.texto ?? '', ...(n.enNexo ? { enNexo: nexoTitulo(n.enNexo) } : {}) }))
      })),
      carpetaClaude
    )
    const fallidas = new Set<string>()
    for (const x of respuesta) {
      const r = lista.find((y) => y.rama === x.rama)
      if (!r || x.nodos.length === 0 || (!r.nexo && x.nodos.length < MIN_GRUPO)) continue
      if (!r.nexo && almacen.grupoDescartado(x.nodos)) continue
      if (!encendido()) {
        fallidas.add(x.rama)
        continue
      }
      const ahora = almacen.galaxia()
      // El nexo como está ahora, no como estaba antes de preguntar (19/12): otra vuelta de este mismo bucle puede
      // haberle quitado un nodo.
      const nexo = r.nexo ? ahora.sintesis?.find((s) => s.id === r.nexo!.id) : undefined
      if (r.nexo && !nexo) continue
      const de = [...new Set([...(nexo?.de ?? []), ...x.nodos])]
      const notas = de.map((id) => ahora.ideas.find((i) => i.id === id)).filter((i): i is Idea => !!i && !!i.texto.trim())
      if (notas.length < 2) continue
      try {
        const sitio = almacen.sitioDe(notas.map((i) => i.id))
        const hecho = await unir(notas.map((i) => comoNota(i, ahora)), carpetaClaude, { rechazadas: almacen.rechazadasPara(de), ...(nexo ? loSuyo(nexo) : {}) })
        // Editado alguno mientras Claude escribía (19/12): no se queda con el texto de antes; se mira otra vez.
        if (!nexo && notas.some((i) => textoAhora(i.id) !== i.texto)) throw new Error('Un nodo ha cambiado mientras Claude escribía el nexo.')
        // Alguno ha entrado en otro nexo entretanto (21/12): uno concluido no lo suelta, y se quedaría en dos.
        if (almacen.sitioDe(notas.map((i) => i.id)) !== sitio) throw new Error('Un nodo ha cambiado de nexo mientras Claude escribía el nexo.')
        // Primero el nexo nuevo o ampliado y luego sacar sus nodos de donde estaban (19/12): si lo primero falla
        // (el nexo ha cambiado mientras), los nodos se quedan donde estaban en vez de quedarse sueltos.
        if (nexo) {
          const nueva = almacen.rehacerSintesis(nexo.id, hecho.titulo, hecho.texto, notas.map((i) => i.id), hecho.app, nexo.desfasada ?? '', nexo)
          almacen.sacarDeNexos(x.nodos, nexo.id)
          // Siempre (20/12): sus nodos nuevos entran en el hexágono y no se ven llegar.
          avisosSueltos.push(aviso('nexo', t('Ha crecido'), nueva.titulo, { extra: `+${tn(x.nodos.length, '{n} nodo', '{n} nodos')}` }))
        } else {
          const nueva = almacen.crearSintesis(hecho.titulo, hecho.texto, notas.map((i) => i.id), new Date(), true, hecho.app)
          almacen.sacarDeNexos(x.nodos, nueva.id)
          almacen.marcarRama(nueva.id, r.rama)
          novedades.push({ tipo: 'union', id: nueva.id, titulo: nueva.titulo, app: hecho.app === true })
          mandarTelegram(mensajeNexo({ titulo: nueva.titulo, texto: hecho.texto, nodos: notas.length, app: hecho.app === true }))
        }
        cambio()
      } catch (e) {
        // No se da por vista (19/12): la próxima vuelta lo intenta otra vez.
        fallidas.add(x.rama)
        console.error('[nexo de subcategoría]', e)
      }
    }
    almacen.marcarRamasVistas(lista.map((r) => r.rama).filter((r) => !fallidas.has(r)))
  }
  const titularYa = async (): Promise<void> => {
    const textos = [
      ...almacen.sintesisPorTitular().map((x) => ({ id: `s:${x.id}`, texto: x.titulo })),
      ...almacen.porTitular().map((i) => ({ id: i.id, texto: i.texto }))
    ].slice(0, MAX_TITULAR)
    if (textos.length === 0) return
    const lista = await titular(textos, carpetaClaude)
    const enviado = new Map(textos.map((t) => [t.id, t.texto]))
    almacen.ponerTitulos(lista.filter((x) => !x.id.startsWith('s:')).map((x) => ({ ...x, de: enviado.get(x.id) })))
    for (const x of lista) if (x.id.startsWith('s:')) almacen.acortarTituloSintesis(x.id.slice(2), x.titulo, enviado.get(x.id))
    cambio()
  }


  /** Si la red tiene algo que seguir: notas cambiadas por revisar o uniones que no van con sus grupos. */
  const hayQueReajustar = (): boolean =>
    almacen.hilosPorRevisar().length > 0 ||
    !planVacio(planUniones(almacen.galaxia(), (ids) => almacen.grupoDescartado(ids))) ||
    !enlacesAlDia() ||
    cumbresPorHacer()
  /** Si alguna unión de uniones tiene que salir, rehacerse o irse. */
  const cumbresPorHacer = (): boolean => {
    const p = planCumbres(almacen.galaxia(), (u) => almacen.cumbreDescartada(u))
    return p.crear.length + p.rehacer.length + p.retirar.length > 0 || p.iguales.some((x) => almacen.firmaCumbre(x.id) !== almacen.firmaPiezas(x.uniones))
  }

  /**
   * La red, tras clasificar unas notas: hilos y unir, todo solo. Las ideas que salen de un nodo
   * ya no: las pide él con el icono de la tarjeta (20/12). Devuelve los avisos.
   */
  const crecer = async (ids: string[]): Promise<string[]> => {
    const avisos: string[] = []
    poner({ fase: 'clasificando', cuantas: ids.length, que: t('Tejiendo la red') })
    // Las que ya estaban en la red (reclasificadas) no se tejen de cero: se revisan sus hilos.
    const revisar = new Set(almacen.hilosPorRevisar())
    // Apuntadas antes de tejer (19/12): si falla, o la app se cierra a media vuelta, se tejen en la siguiente.
    const nuevas = ids.filter((id) => !revisar.has(id))
    almacen.porTejer(nuevas)
    const hilos = !encendido()
      ? 0
      : await tejer(nuevas)
          .then((n) => {
            almacen.tejidas(nuevas)
            return n
          })
          .catch((e: unknown) => {
            console.error('[hilos]', e)
            return 0
          })
    if (hilos > 0) avisos.push(aviso('red', t('Red'), tn(hilos, '{n} hilo nuevo', '{n} hilos nuevos')))
    // Las que acaban de fallar no se reintentan una a una en esta misma vuelta.
    avisos.push(...(await revisarCambiadas(new Set(nuevas))))
    if (!encendido()) return avisos
    poner({ fase: 'clasificando', cuantas: ids.length, que: t('Buscando nexos') })
    avisos.push(...(await ordenarUniones()))
    poner({ fase: 'clasificando', cuantas: ids.length, que: t('Resumiendo títulos') })
    await titularSolas().catch((e: unknown) => console.error('[títulos]', e))
    // Con otra tanda esperando, lo de arriba se piensa al acabar la última.
    if (!otraVez) avisos.push(...(await cerrarVuelta(ids.length)))
    return avisos
  }

  /**
   * La primera vez (o al pasar a la versión con red automática), las notas que
   * ya había se tejen entre sí y se unen sus grupos. No se expanden: solo las
   * nuevas. Si falla, se reintenta en el próximo arranque.
   */
  let redInicialFallida = false
  /** Si resumir los títulos falla sin nada que clasificar, no se reintenta hasta el próximo arranque. */
  let titularFallido = false
  /** Si repasar los porqués falla, no se reintenta hasta el próximo arranque (como los títulos). */
  let porquesFallido = false
  /**
   * Los porqués de los hilos con nodos en nexos cerrados, al día (20/12, él): una tanda; lo que diga Claude se
   * pone y todos quedan vistos. Devuelve cuántos ha cambiado.
   */
  const porquesAlDia = async (): Promise<number> => {
    const lote = almacen.porquesPorRepasar().slice(0, LOTE_PORQUES)
    if (lote.length === 0) return 0
    const g = almacen.galaxia()
    const nexos = new Map(lote.flatMap((h) => h.nexos).map((s) => [s.id, s]))
    const nuevos = await repasarPorques(
      lote.map((h, n) => ({ n, a: comoNota(h.a, g), b: comoNota(h.b, g), motivo: h.motivo, nexos: h.nexos.map((s) => s.titulo) })),
      [...nexos.values()].map((s) => nexoParaPorques(s, g.sintesis ?? [])),
      carpetaClaude
    )
    const cambiados = almacen.ponerPorques(lote.map((h, n) => ({ a: h.a.id, b: h.b.id, antes: h.motivo, motivo: nuevos.get(n) ?? h.motivo })))
    if (cambiados > 0) cambio()
    return cambiados
  }
  // Lo que falló, se vuelve a intentar al cabo de una hora (19/12): la app pasa días abierta en la bandeja y
  // un fallo suelto (sin red, límite de uso) dejaba esas partes apagadas hasta reiniciarla.
  setInterval(() => {
    appsFallido = absorberFallido = corregirFallido = ramasFallido = titularFallido = redInicialFallida = false
    enlacesFallidos = todosFallidos = ''
  }, 60 * 60 * 1000).unref()
  const tejerInicial = async (): Promise<void> => {
    const g = almacen.galaxia()
    const ids = g.ideas
      .filter((i) => i.texto.trim() && i.temas.length > 0)
      .sort((a, b) => ordenPorFecha(b, a))
      .slice(0, MAX_CONTEXTO_HILOS)
      .map((i) => i.id)
    poner({ fase: 'clasificando', cuantas: ids.length, que: t('Tejiendo la red') })
    try {
      const hilos = ids.length >= 2 ? await tejer(ids) : 0
      poner({ fase: 'clasificando', cuantas: ids.length, que: t('Buscando nexos') })
      const avisos = await ordenarUniones()
      poner({ fase: 'clasificando', cuantas: ids.length, que: t('Resumiendo títulos') })
      await titularSolas().catch((e: unknown) => console.error('[títulos]', e))
      avisos.push(...(await cerrarVuelta(ids.length)))
      almacen.marcarRedTejida()
      if (hilos > 0) avisos.unshift(aviso('red', t('Red'), tn(hilos, '{n} hilo nuevo', '{n} hilos nuevos')))
      poner(avisos.length > 0 ? { fase: 'quieto', aviso: avisos.join('\n') } : { fase: 'quieto' })
    } catch (e) {
      redInicialFallida = true
      poner({ fase: 'error', mensaje: e instanceof Error ? e.message : String(e) })
      // Lo que llegue o esté por clasificar no se queda esperando (19/12).
      if (almacen.porClasificar().length > 0) otraVez = true
      seguirSiHace()
      return
    }
    empezar()
  }
  /** Si mientras se trabajaba llegó algo (`otraVez`), otra vuelta. */
  const seguirSiHace = (): void => {
    if (!otraVez) return
    otraVez = false
    empezar()
  }

  const conClaude = (): void => {
    if (!ajustes.get().usarClaude) throw new Error(t('Claude está apagado en los ajustes.'))
  }

  /** Cuántos nodos se clasifican como mucho en una llamada. */
  const LOTE_CLASIFICAR = 40
  /** Clasifica las pendientes, si hay, se usa Claude y no se está clasificando ya. */
  const empezar = (): boolean => {
    if (estado.fase === 'clasificando' || !ajustes.get().usarClaude) return false
    if (!almacen.redTejida && !redInicialFallida) {
      void tejerInicial()
      return true
    }
    // Por tandas (19/12): muchas de golpe (una cola larga de Telegram) no caben en una sola llamada.
    const todas = almacen.porClasificar()
    const pendientes = todas.slice(0, LOTE_CLASIFICAR)
    if (pendientes.length === 0 && hayQueReajustar()) {
      // Nada que clasificar, pero la red tiene que seguir a lo que ha cambiado: hilos y uniones.
      poner({ fase: 'clasificando', cuantas: 0, que: t('Reajustando la red') })
      void (async () => [...(await revisarCambiadas()), ...(await ordenarUniones())])()
        .then(async (avisos) => {
          await titularSolas().catch((e: unknown) => console.error('[títulos]', e))
          avisos.push(...(await cerrarVuelta(0)))
          poner(avisos.length > 0 ? { fase: 'quieto', aviso: avisos.join('\n') } : { fase: 'quieto' })
        })
        .catch((e: unknown) => poner({ fase: 'error', mensaje: e instanceof Error ? e.message : String(e) }))
        .finally(() => {
          if (otraVez) {
            otraVez = false
            empezar()
          }
        })
      return true
    }
    if (pendientes.length === 0 && !porquesFallido && almacen.porquesPorRepasar().length > 0) {
      // Nada que clasificar ni reajustar: los porqués que se han quedado viejos al cerrarse un nexo (20/12).
      poner({ fase: 'clasificando', cuantas: 0, que: t('Repasando los porqués') })
      let siguiente = false
      void porquesAlDia()
        .then((n) => {
          siguiente = true
          poner(n > 0 ? { fase: 'quieto', aviso: aviso('red', t('Al día'), t('Los porqués de los hilos'), { extra: tn(n, '{n} cambiado', '{n} cambiados') }) } : { fase: 'quieto' })
        })
        .catch((e: unknown) => {
          porquesFallido = true
          console.error('[porqués]', e)
          poner({ fase: 'quieto' })
        })
        // Otra tanda si quedan, o lo que viene detrás (títulos).
        .finally(() => {
          const otra = otraVez
          otraVez = false
          if (siguiente || otra) empezar()
        })
      return true
    }
    if (pendientes.length === 0) {
      // Nada que clasificar, pero quizá títulos por resumir (las notas de antes de la 0.22.0).
      if (titularFallido || !hayQueTitular()) return false
      poner({ fase: 'clasificando', cuantas: 0, que: t('Resumiendo títulos') })
      void titularSolas()
        .catch((e: unknown) => {
          titularFallido = true
          console.error('[títulos]', e)
        })
        .finally(() => {
          poner({ fase: 'quieto' })
          if (otraVez) {
            otraVez = false
            empezar()
          }
        })
      return true
    }
    poner({ fase: 'clasificando', cuantas: pendientes.length })
    // No se espera: el progreso llega por `clasificar:cambio` y `galaxia:cambio`.
    void clasificar(almacen.galaxia().temas, pendientes, carpetaClaude)
      .then(async ({ asignaciones, cambios }) => {
        // Primero se juntan y renombran los temas: las asignaciones pueden usar ya el nombre nuevo.
        const juntados = almacen.juntar(cambios)
        const hechas = almacen.aplicar(asignaciones)
        cambio()
        // Sin ninguna clasificada: error solo si siguen ahí sin clasificar (19/12: si se borraron o se les puso
        // categoría a mano mientras tanto, no hay nada que decir).
        const sinHacer = new Set(almacen.porClasificar().map((p) => p.id))
        if (hechas === 0) return poner(pendientes.some((p) => sinHacer.has(p.id)) ? { fase: 'error', mensaje: t('Claude Code no ha clasificado ningún nodo.') } : { fase: 'quieto' })
        if (todas.length > pendientes.length) otraVez = true
        const avisos = [
          ...juntados.map((j) => (j.antes.length === 1 ? aviso('red', t('Renombrada'), j.antes[0], { destino: j.final }) : aviso('red', t('Juntadas'), j.antes.join(' + '), { destino: j.final })))
        ]
        await repasarParecidas(pendientes.map((p) => p.id)).catch((e: unknown) => {
          console.error('[parecidas]', e)
          return 0
        })
        avisos.push(...(await crecer(pendientes.map((p) => p.id))))
        // El de los nodos nuevos, ya con su título corto (20/12: sin él salía el texto entero), el primero.
        const nuevos = avisoNodosNuevos(almacen.galaxia(), pendientes.map((p) => p.id))
        if (nuevos) avisos.unshift(nuevos)
        poner(avisos.length > 0 ? { fase: 'quieto', aviso: avisos.join('\n') } : { fase: 'quieto' })
      })
      .catch((e: unknown) => poner({ fase: 'error', mensaje: e instanceof Error ? e.message : String(e) }))
      // Lo guardado mientras tanto, también si esta vuelta ha fallado (18/12: se quedaba sin clasificar).
      .finally(() => {
        if (!otraVez) return
        otraVez = false
        empezar()
      })
    return true
  }

  /** Cada nota se clasifica nada más guardarla (y lo pendiente, al arrancar). */
  const trasGuardar: TrasGuardar = () => {
    if (!ajustes.get().usarClaude) return
    if (estado.fase === 'clasificando') otraVez = true
    else empezar()
  }

  manejar('galaxia:obtener', () => almacen.galaxia())

  /**
   * Varias seguidas con «Guardar y otro» (19/12, él: «¿se espera que yo termine o va una a una?»): mientras
   * el cuadro sigue abierto, no se ordena nada; al cerrarlo (o guardando la última con Ctrl+Enter) se
   * ordenan todas juntas, en una sola pasada. Si se queda abierto 2 minutos sin guardar otra, empieza igual.
   */
  const ESPERA_SEGUIDAS = 2 * 60 * 1000
  let seguidas: ReturnType<typeof setTimeout> | null = null
  const soltarSeguidas = (): void => {
    if (!seguidas) return
    clearTimeout(seguidas)
    seguidas = null
    trasGuardar()
  }
  alEsconderCaptura(soltarSeguidas)
  manejar('ideas:guardar', (texto: string, seguir?: boolean) => {
    const idea = almacen.guardar(String(texto), new Date())
    cambio()
    if (seguir === true) {
      if (seguidas) clearTimeout(seguidas)
      seguidas = setTimeout(soltarSeguidas, ESPERA_SEGUIDAS)
    } else {
      if (seguidas) clearTimeout(seguidas)
      seguidas = null
      trasGuardar()
    }
    return idea
  })
  manejar('red:darPorHecho', (id: string, hecho: boolean) => {
    const s = almacen.darPorHecho(String(id), !!hecho)
    cambio()
    recogerHechas()
    // Su supernexo cuenta cómo va cada pieza (19/12): se pone al día.
    trasGuardar()
    return s
  })
  /** Un nodo hecho de un nexo con el desarrollo concluido (20/12, él): ni se deshace, ni se edita, ni se borra. */
  const nodoCerrado = (id: string): boolean => {
    const g = almacen.galaxia()
    return !!g.ideas.find((i) => i.id === id)?.hecha && (g.sintesis ?? []).some((s) => !s.uniones && !!s.proyecto?.terminado && s.de.includes(id))
  }
  manejar('ideas:hecha', (id: string, hecha: boolean) => {
    if (!hecha && nodoCerrado(String(id))) throw new Error(t('Su nexo está concluido: ya no se puede deshacer.'))
    const idea = almacen.marcarHecha(String(id), !!hecha)
    cambio()
    recogerHechas()
    trasGuardar()
    return idea
  })
  manejar('ideas:categoria', (id: string, viejo: string | null, tema: string, subtema: string) => {
    const idea = almacen.cambiarCategoria(String(id), viejo ? String(viejo) : null, String(tema ?? ''), String(subtema ?? ''))
    cambio()
    trasGuardar()
    return idea
  })
  manejar('ideas:editar', (id: string, texto: string) => {
    if (nodoCerrado(String(id))) throw new Error(t('Su nexo está concluido: ya no se puede editar.'))
    const idea = almacen.editar(String(id), String(texto))
    cambio()
    // Si estaba en alguna unión, se rehace.
    trasGuardar()
    return idea
  })
  manejar('ideas:reclasificar', (id: string) => {
    const idea = almacen.reclasificar(String(id))
    cambio()
    return idea
  })
  manejar('ideas:borrar', (id: string) => {
    if (nodoCerrado(String(id))) throw new Error(t('Su nexo está concluido: ya no se puede borrar.'))
    almacen.borrar(String(id))
    cambio()
    // Si estaba en alguna unión, se rehace o, si se queda corta, a la papelera.
    trasGuardar()
    return true
  })

  manejar('ideas:audio', (id: string) => almacen.leerAudio(String(id)))
  manejar('ideas:fijar', (id: string, si: boolean) => {
    const idea = almacen.fijar(String(id), !!si)
    cambio()
    return idea
  })
  manejar('ideas:bloquear', (id: string, si: boolean) => {
    const idea = almacen.bloquear(String(id), !!si)
    cambio()
    return idea
  })
  manejar('ideas:quitarAviso', (id: string) => {
    const idea = almacen.quitarAviso(String(id))
    cambio()
    return idea
  })
  manejar('ideas:quitarParecida', (id: string) => {
    const idea = almacen.marcarParecida(String(id), null)
    cambio()
    return idea
  })
  /** Un adjunto de imagen, para enseñarlo en la tarjeta (como data: URL: la página no carga archivos). */
  manejar('ideas:imagen', (id: string, archivo: string) => {
    const tipo = tipoImagen(String(archivo))
    if (!tipo) throw new Error(t('Ese adjunto no es una imagen.'))
    return `data:${tipo};base64,${readFileSync(almacen.rutaAdjunto(String(id), String(archivo))).toString('base64')}`
  })
  /** Abre un adjunto con su programa; los ejecutables, solo se enseñan en su carpeta. */
  manejar('ideas:abrirAdjunto', async (id: string, archivo: string) => {
    const ruta = almacen.rutaAdjunto(String(id), String(archivo))
    if (esPeligroso(ruta)) return shell.showItemInFolder(ruta)
    const error = await shell.openPath(ruta)
    if (error) throw new Error(error)
  })
  manejar('ideas:porAbrir', () => porAbrir())

  // La red de pensamientos.
  /** Ideas nuevas que salen de una nota, cuando él las pide: esperan en ella (sustituyen a las de antes) hasta aceptarlas o descartarlas. */
  manejar('red:expandir', async (id: string, ya: string[]) => {
    conClaude()
    const g = almacen.galaxia()
    const idea = g.ideas.find((i) => i.id === String(id))
    if (!idea?.texto.trim()) throw new Error(t('Ese nodo no tiene texto que expandir.'))
    if (idea.hecha) throw new Error(t('Un nodo hecho no propone ideas.'))
    const previas = Array.isArray(ya) ? ya.map(String).slice(0, 30) : []
    const lista = await expandir(comoNota(idea, g), cercaDe(g, idea).map((i) => comoNota(i, g)), previas, carpetaClaude)
    almacen.ponerPropuestas(idea.id, lista)
    cambio()
    return lista
  })
  /** Descarta una idea propuesta o, sin texto, todas las de la nota. */
  manejar('red:descartar', (id: string, texto: string | null) => {
    almacen.quitarPropuesta(String(id), texto === null ? null : String(texto))
    cambio()
  })
  /** Una idea propuesta pasa a ser nota, unida a la suya; luego se clasifica como cualquier otra. */
  manejar('red:aceptar', (origen: string, texto: string, motivo: string) => {
    const idea = almacen.aceptarPropuesta(String(origen), String(texto), String(motivo ?? ''))
    cambio()
    trasGuardar()
    return idea
  })
  /** Otra versión de una síntesis, con otro enfoque. */
  manejar('red:rehacer', async (id: string) => {
    conClaude()
    const s0 = almacen.galaxia().sintesis?.find((x) => x.id === String(id))
    if (!s0) throw new Error(t('Ese nexo ya no existe.'))
    return conActividad(s0.titulo, () => rehacerYa(String(id)))
  })
  const rehacerYa = async (id: string): Promise<Sintesis> => {
    const g = almacen.galaxia()
    const s = g.sintesis?.find((x) => x.id === id)
    if (!s) throw new Error(t('Ese nexo ya no existe.'))
    if (s.uniones) {
      const piezas = piezasDe(s)
      const hijas = piezas.map((u) => g.sintesis?.find((x) => x.id === u)).filter((x): x is Sintesis => !!x)
      if (hijas.length < 2) throw new Error(t('Le quedan menos de dos nexos.'))
      const hecho = await unirUniones(hijas.map((x) => comoPieza(g, x)), motivosEntre(g, piezas), carpetaClaude, { anterior: { titulo: s.titulo, texto: s.texto }, rechazadas: almacen.rechazadasCumbre(piezas), ...loSuyo(s) })
      const nueva = almacen.rehacerCumbre(s.id, hecho.titulo, hecho.texto, piezas, false)
      cambio()
      return nueva
    }
    const notas = almacen.notasDe(s.id).filter((i) => i.texto.trim())
    if (notas.length < 2) throw new Error(t('Le quedan menos de dos nodos.'))
    const hecho = await unir(notas.map((i) => comoNota(i, g)), carpetaClaude, { anterior: { titulo: s.titulo, texto: s.texto }, rechazadas: almacen.rechazadasPara(s.de), ...loSuyo(s) })
    // Con la marca de antes ('' si no estaba desfasado): si se desfasa mientras Claude escribe, sigue desfasado (19/12).
    const nueva = almacen.rehacerSintesis(s.id, hecho.titulo, hecho.texto, undefined, hecho.app, s.desfasada ?? '')
    cambio()
    return nueva
  }
  /**
   * Responder una pregunta de «Por decidir» (17/12): se guarda en el nexo, sin nodos, al momento. Claude
   * reescribe lo demás una sola vez, con todas las respuestas, cuando ya no queda ninguna pregunta (19/12,
   * él: «que no lo haga uno a uno, porque tarda bastante»). Si eso falla, las respuestas ya están guardadas.
   */
  const quedanPreguntas = (s: Sintesis): boolean => puntosDe(s.texto, 'Por decidir').length > 0
  manejar('red:responder', async (id: string, pregunta: string, respuesta: string) => {
    const s = almacen.responder(String(id), String(pregunta), String(respuesta))
    cambio()
    return quedanPreguntas(s) ? s : reescribir(s, 'respondido')
  })
  /**
   * Tras tocar lo suyo (responder, editar o borrar un punto del «Orden», quitar una pregunta), Claude
   * reescribe lo demás del nexo en el momento (17/12, él: «se reconfigurará todo lo demás»). También
   * el título (19/12, él: «si hay cambios se reconfigura»): antes se quedaba el de antes aunque la
   * decisión lo contradijera. Si falla, lo tocado ya está guardado.
   */
  /**
   * Lo que Claude hace con un nexo a petición suya, en el aviso de abajo (18/12, él: «no sé qué está
   * cargando»): «Reescribiendo…» mientras, y «reescrito» al acabar. Si ya hay otra tarea en marcha, no la pisa.
   */
  const conActividad = async <T,>(titulo: string, fn: () => Promise<T>): Promise<T> => {
    if (estado.fase === 'clasificando') {
      // Con otra tarea en marcha no tiene aviso propio: si cambia de nombre, sale con el de esa tarea.
      const r = await fn()
      const ahora = (r as { titulo?: unknown } | null)?.titulo
      if (typeof ahora === 'string' && ahora !== titulo) avisosSueltos.push(aviso('nexo', t('Reescrito'), titulo, { destino: ahora }))
      return r
    }
    poner({ fase: 'clasificando', cuantas: 0, que: t('Reescribiendo «{titulo}»', { titulo }) })
    try {
      const r = await fn()
      // Si al reescribirlo ha cambiado de nombre (19/12), se dice.
      const ahora = (r as { titulo?: unknown } | null)?.titulo
      poner({ fase: 'quieto', aviso: aviso('nexo', t('Reescrito'), titulo, typeof ahora === 'string' && ahora !== titulo ? { destino: ahora } : {}) })
      return r
    } catch (e) {
      // El error ya lo enseña su panel.
      poner({ fase: 'quieto' })
      throw e
    } finally {
      // Lo que llegara mientras tanto, a clasificar; y lo que se tocó mientras (19/12: ediciones o borrados durante
      // una reescritura larga no se reajustaban hasta la siguiente vuelta).
      if (almacen.porClasificar().length > 0) otraVez = true
      seguirSiHace()
    }
  }
  const reescribir = (s: Sintesis, queSeGuardo: 'respondido' | 'orden'): Promise<Sintesis> => (ajustes.get().usarClaude ? conActividad(s.titulo, () => reescribirYa(s, queSeGuardo)) : Promise.resolve(s))
  const reescribirYa = async (s: Sintesis, queSeGuardo: 'respondido' | 'orden'): Promise<Sintesis> => {
    const g = almacen.galaxia()
    // «Por decidir» no crece al responder o quitar (17/12, él: «si la contesto, ya basta»): quedan las que
    // había. Las nuevas solo salen cuando él mete notas nuevas.
    const fuera = [...(s.decididas ?? []).map((d) => d.pregunta), ...(s.quitadas ?? [])]
    const pendientes = puntosDe(s.texto, 'Por decidir').filter((p) => !fuera.some((f) => mismaPregunta(p, f)))
    const sinNuevas = (texto: string): string => conApartado(texto, 'Por decidir', pendientes, ['Siguiente paso'])
    try {
      if (s.uniones) {
        const piezas = piezasDe(s)
        const hijas = piezas.map((u) => g.sintesis?.find((x) => x.id === u)).filter((x): x is Sintesis => !!x)
        if (hijas.length < 2) return s
        const hecho = await unirUniones(hijas.map((x) => comoPieza(g, x)), motivosEntre(g, piezas), carpetaClaude, { rechazadas: almacen.rechazadasCumbre(piezas), ...loSuyo(s) })
        const nueva = almacen.rehacerCumbre(s.id, hecho.titulo, sinNuevas(hecho.texto), piezas, false)
        cambio()
        return nueva
      }
      const notas = almacen.notasDe(s.id).filter((i) => i.texto.trim())
      if (notas.length < 2) return s
      const hecho = await unir(notas.map((i) => comoNota(i, g)), carpetaClaude, { rechazadas: almacen.rechazadasPara(s.de), ...loSuyo(s) })
      const nueva = almacen.rehacerSintesis(s.id, hecho.titulo, sinNuevas(hecho.texto), undefined, hecho.app, s.desfasada ?? '')
      cambio()
      return nueva
    } catch (e) {
      const error = e instanceof Error ? e.message : String(e)
      throw new Error(
        queSeGuardo === 'orden'
          ? t('El orden está guardado, pero Claude no ha podido reescribir el nexo: {error}', { error })
          : t('Lo que has respondido está guardado, pero Claude no ha podido reescribir el nexo: {error}', { error })
      )
    }
  }
  // Quitar una pregunta no llama a Claude (18/12, él: «¿por qué se tarda tanto?»): se va la línea y lo
  // demás se queda; queda apuntada para que no vuelva en la próxima reescritura. Si era la última y antes
  // respondió otras, ahora sí se reescribe, una vez, con esas respuestas (19/12).
  manejar('red:quitarPregunta', async (id: string, pregunta: string) => {
    const s = almacen.quitarPregunta(String(id), String(pregunta))
    cambio()
    return s.porReescribir && !quedanPreguntas(s) ? reescribir(s, 'respondido') : s
  })
  // El «Orden» de un nexo, punto a punto (17/12): lo único que se edita a mano.
  manejar('red:fijarOrden', async (id: string, puntos: string[]) => {
    const s = almacen.fijarOrden(String(id), Array.isArray(puntos) ? puntos.map(String) : [])
    cambio()
    return reescribir(s, 'orden')
  })
  manejar('red:cambiarSintesis', (id: string, titulo: string, texto: string) => {
    const s = almacen.cambiarSintesis(String(id), String(titulo), String(texto))
    cambio()
    return s
  })
  manejar('red:borrarSintesis', (id: string) => {
    almacen.borrarSintesis(String(id))
    cambio()
  })
  /**
   * «Pensar otra unión»: a los grupos cuya unión se borró, Claude les busca
   * otra distinta con las notas que quedan (lo de la papelera no cuenta),
   * sabiendo cuáles no convencieron.
   */
  manejar('red:noPensarOtras', () => {
    almacen.noPensarOtros()
    cambio()
  })
  manejar('red:pensarOtras', () => {
    conClaude()
    if (estado.fase === 'clasificando') throw new Error(t('Espera a que Claude acabe.'))
    poner({ fase: 'clasificando', cuantas: 0, que: t('Pensando otro nexo') })
    void (async () => {
      const avisos = await ordenarUniones(true)
      // Las uniones nuevas, con su título corto (si no, salen cortadas con «…»).
      poner({ fase: 'clasificando', cuantas: 0, que: t('Resumiendo títulos') })
      await titularSolas().catch((e: unknown) => console.error('[títulos]', e))
      avisos.push(...(await cerrarVuelta(0)))
      return avisos
    })()
      .then((avisos) => poner({ fase: 'quieto', aviso: avisos.length > 0 ? avisos.join('\n') : aviso('red', t('Sin nexo'), t('ya no forman grupo')) }))
      .catch((e: unknown) => poner({ fase: 'error', mensaje: e instanceof Error ? e.message : String(e) }))
      // Lo guardado mientras pensaba, a ordenar (19/12: se quedaba sin clasificar).
      .finally(seguirSiHace)
  })

  // «Desarrollar» (APPCEPTION): una unión que es una app pasa a ser un proyecto con Claude Code.
  const unionDe = (id: string): Sintesis => {
    const s = almacen.galaxia().sintesis?.find((x) => x.id === String(id))
    if (!s) throw new Error(t('Ese nexo ya no existe.'))
    return s
  }
  /** Sus notas, con su categoría y los hilos entre ellas, para `brain-ii/notas.md`. */
  const notasDelProyecto = (s: Sintesis): NotaDelProyecto[] => {
    const g = almacen.galaxia()
    const nombre = (id: string): string => {
      const i = g.ideas.find((x) => x.id === id)
      return g.titulos?.[id] ?? (i?.texto ?? '').slice(0, 80)
    }
    return s.de
      .map((id) => g.ideas.find((i) => i.id === id))
      .filter((i): i is Idea => !!i && !!i.texto.trim())
      .map((i) => ({
        id: i.id,
        texto: i.texto,
        tema: g.temas.find((t) => t.id === i.temas[0])?.nombre,
        hilos: (g.hilos ?? [])
          .filter((h) => (h.a === i.id && s.de.includes(h.b)) || (h.b === i.id && s.de.includes(h.a)))
          .map((h) => ({ con: nombre(h.a === i.id ? h.b : h.a), motivo: h.motivo }))
      }))
  }
  const archivosDe = (s: Sintesis, app: string | null = null): ReturnType<typeof archivosDelProyecto> => archivosDelProyecto(s.titulo, s.texto, notasDelProyecto(s), app)
  /** Si Claude Code ya tuvo una conversación en esa carpeta (las guarda en `~/.claude/projects/<ruta con guiones>`). */
  const haySesion = (carpeta: string): boolean => {
    const dir = join(homedir(), '.claude', 'projects', carpeta.replace(/[^a-zA-Z0-9]/g, '-'))
    try {
      return readdirSync(dir).some((f) => f.endsWith('.jsonl'))
    } catch {
      return false
    }
  }
  const mirarHitos = (): void => {
    try {
      if (almacen.sincronizarHitos()) cambio()
    } catch (e) {
      console.error('[hitos]', e)
    }
  }
  // El repaso de los desarrollos, a la vista (19/12, él: «no me entero de que lo está haciendo»): abajo dice cuál
  // repasa mientras Claude lee y, al acabar, lo que ha marcado. Las marcas se leen en el momento.
  // Y el repaso general (19/12): los nodos de una categoría que Claude ve programados en su código se marcan
  // como hechos, con su aviso; de ahí, la red sigue sola (entran en su nexo cerrado, el nexo madura…).
  let fraseRepaso: string | null = null
  manejar('repaso:estado', () => fraseRepaso)
  alRepasar((e) => {
    fraseRepaso = e.titulo === null ? null : e.categoria ? t('Comparando «{titulo}» con el código', { titulo: e.titulo }) : t('Repasando «{titulo}»', { titulo: e.titulo })
    avisarTodas('repaso:cambio', fraseRepaso)
    if (e.programados) {
      const marcados = almacen.marcarProgramados(e.programados.ids)
      const g = almacen.galaxia()
      const nombre = (id: string): string => g.titulos?.[id] ?? g.ideas.find((i) => i.id === id)?.texto ?? ''
      const dicho =
        marcados.length === 0
          ? aviso('red', t('Comparado'), e.programados.nombre, { extra: t('nada nuevo') })
          : marcados.length <= 3
            ? marcados.map((id) => aviso('hecho', t('En el código'), nombre(id))).join('\n')
            : aviso('hecho', t('En el código'), e.programados.nombre, { extra: tn(marcados.length, '{n} hecho', '{n} hechos') })
      if (estado.fase === 'quieto') poner({ fase: 'quieto', aviso: dicho })
      else avisosSueltos.push(dicho)
      if (marcados.length > 0) {
        cambio()
        recogerHechas()
        trasGuardar()
      }
    }
    if (!e.hecho) return
    mirarHitos()
    const { titulo, hitos, notas } = e.hecho
    const partes = [hitos > 0 && tn(hitos, '{n} hito', '{n} hitos'), notas > 0 && tn(notas, '{n} nota', '{n} notas')].filter((x): x is string => !!x)
    const dicho = aviso(partes.length > 0 ? 'hecho' : 'red', t('Repasado'), titulo, { extra: partes.length > 0 ? partes.join(', ') : t('nada nuevo') })
    if (estado.fase === 'quieto') poner({ fase: 'quieto', aviso: dicho })
    else avisosSueltos.push(dicho)
  })
  manejar('red:carpetaProyecto', (id: string) => {
    const s = unionDe(id)
    return { carpeta: carpetaPropuesta(s.titulo), app: appPropuesta(notasDelProyecto(s).map((n) => n.tema)) }
  })
  manejar('red:desarrollar', async (id: string, carpeta: string, app: string) => {
    conClaude()
    const s = unionDe(id)
    if (s.proyecto) throw new Error(t('Este nexo ya tiene proyecto.'))
    const ruta = prepararProyecto(String(carpeta ?? ''), archivosDe(s, carpetaDeApp(String(app ?? ''), String(carpeta ?? ''))), true)
    almacen.ponerProyecto(s.id, ruta)
    almacen.sincronizarHitos()
    cambio()
    try {
      await abrirClaude(ruta, buscarClaude(), true)
    } catch (e) {
      throw new Error(t('La carpeta está creada, pero no he podido abrir Claude Code: {error}', { error: e instanceof Error ? e.message : String(e) }))
    }
  })
  // «Ahora no» al aviso de absorber: no vuelve hasta que su grupo cambie (16/12).
  manejar('red:noAbsorber', (id: string) => {
    almacen.noAbsorber(unionDe(id).id)
    cambio()
  })
  // Fijar o bloquear un nexo, como un nodo (20/12, él).
  manejar('red:fijarNexo', (id: string, si: boolean) => {
    almacen.marcarNexo(unionDe(id).id, 'fijada', !!si)
    cambio()
  })
  manejar('red:bloquearNexo', (id: string, si: boolean) => {
    almacen.marcarNexo(unionDe(id).id, 'bloqueada', !!si)
    cambio()
  })
  // Plegar o desplegar los nodos de un nexo (16/12).
  manejar('red:plegarNexo', (id: string, plegada: boolean) => {
    almacen.plegarNexo(unionDe(id).id, !!plegada)
    cambio()
  })
  // Dar por terminado un desarrollo, o reabrirlo (16/12).
  manejar('red:terminarProyecto', (id: string, terminado: boolean) => {
    almacen.terminarProyecto(unionDe(id).id, !!terminado)
    cambio()
    recogerHechas()
    trasGuardar()
  })
  manejar('red:abrirProyecto', async (id: string) => {
    conClaude()
    const s = unionDe(id)
    if (!s.proyecto) throw new Error(t('Este nexo aún no tiene proyecto.'))
    if (!existsSync(s.proyecto.carpeta)) {
      // Un disco que no está (19/12): no se olvida el proyecto, solo se avisa. Si el disco está y la carpeta no,
      // se borró o se movió: vuelve a poder desarrollarse.
      if (!existsSync(parse(s.proyecto.carpeta).root)) throw new Error(t('No encuentro el disco de su carpeta ({carpeta}). Conéctalo y vuelve a probar.', { carpeta: s.proyecto.carpeta }))
      almacen.quitarProyecto(s.id)
      cambio()
      throw new Error(t('Su carpeta ya no está: se puede volver a desarrollar.'))
    }
    // El plan y las notas, al día; y sigue la última conversación si la hubo.
    prepararProyecto(s.proyecto.carpeta, archivosDe(s), false)
    mirarHitos()
    await abrirClaude(s.proyecto.carpeta, buscarClaude(), !haySesion(s.proyecto.carpeta))
  })

  // La papelera: borrar categorías enteras, ver lo borrado y recuperarlo.
  manejar('temas:borrar', (id: string) => {
    const n = almacen.borrarTema(String(id))
    cambio()
    // Las uniones que tocaban sus notas y siguen en pie se rehacen sin ellas.
    trasGuardar()
    return n
  })
  manejar('temas:borrarSubtema', (temaId: string, subId: string | null, notas: string[]) => {
    almacen.borrarSubtema(String(temaId), subId ? String(subId) : null, Array.isArray(notas) ? notas.map(String) : [])
    cambio()
  })
  manejar('temas:borrarNodosDeRama', (temaId: string, subId: string, notas: string[]) => {
    const n = almacen.borrarNodosDeRama(String(temaId), String(subId), Array.isArray(notas) ? notas.map(String) : [])
    cambio()
    // Las uniones que tocaban sus nodos y siguen en pie se rehacen sin ellos.
    trasGuardar()
    return n
  })
  manejar('papelera:ver', () => almacen.verPapelera())
  manejar('papelera:recuperar', (ids: string[]) => {
    const vueltas = almacen.recuperar(Array.isArray(ids) ? ids.map(String) : [])
    cambio()
    recogerHechas()
    // Una que vuelve sin categoría (la suya ya no estaba) se clasifica otra vez; y la
    // red se reajusta con lo que vuelve (sus uniones la recogen, o sale una nueva).
    if (vueltas.ideas.length > 0) trasGuardar()
    if (vueltas.sinNotas > 0 && vueltas.ideas.length + vueltas.uniones === 0)
      throw new Error(t('A ese nexo le quedan menos de dos nodos: recupera antes sus nodos.'))
    return vueltas.ideas.length + vueltas.uniones
  })
  // Lo que lleva 24 h en la papelera se va del todo.
  // Lo de cada poco, sin que un fallo (un archivo bloqueado por otro programa) tumbe nada: se apunta y ya.
  const sinRomper = (que: string, f: () => void) => (): void => {
    try {
      f()
    } catch (e) {
      console.error(`[${que}]`, e)
    }
  }
  const vaciarPapelera = sinRomper('papelera', () => {
    if (almacen.vaciarCaducadas() > 0) cambio()
  })
  vaciarPapelera()
  setInterval(vaciarPapelera, 10 * 60_000)
  // Los hitos de los desarrollos (17/12): Claude Code los marca en su `hitos.md`; se miran cada poco.
  mirarHitos()
  setInterval(mirarHitos, 10_000)
  // Al cambiar de día, las notas que dicen cuándo se leen de otra manera («mañana» pasa a «hoy»),
  // y los recordatorios de ayer se dan por hechos.
  sinRomper('pasados', () => almacen.cerrarPasados())()
  let hoy = new Date().toDateString()
  setInterval(
    sinRomper('pasados', () => {
      if (new Date().toDateString() === hoy) return
      hoy = new Date().toDateString()
      almacen.cerrarPasados()
      cambio()
      almacen.alCambiarNota()
    }),
    60_000
  )
  manejar('calendario:estado', () => estadoCalendario())
  manejar('calendario:conectar', () => conectarCalendario())
  manejar('calendario:cancelar', () => cancelarConexion())
  manejar('calendario:sincronizar', () => sincronizarCalendario())
  manejar('calendario:desconectar', () => desconectarCalendario())
  manejar('telegram:estado', () => estadoTelegram())
  manejar('telegram:conectar', (token: string) => conectarTelegram(String(token)))
  manejar('telegram:desconectar', () => desconectarTelegram())

  manejar('notas:abrirCarpeta', async () => {
    const error = await shell.openPath(almacen.carpetaIdeas)
    if (error) throw new Error(error)
  })

  manejar('enlace:abrir', async (url: string) => {
    if (!esEnlaceWeb(String(url))) throw new Error(t('Solo se abren enlaces web.'))
    await shell.openExternal(String(url))
  })

  manejar('ajustes:avisarRed', () => ajustes.get().avisarRed)
  manejar('ajustes:ponerAvisarRed', (si: boolean) => {
    ajustes.poner({ avisarRed: !!si })
    return ajustes.get().avisarRed
  })
  manejar('ajustes:sonido', () => ajustes.get().sonido)
  manejar('ajustes:ponerSonido', (si: boolean) => {
    ajustes.poner({ sonido: !!si })
    return ajustes.get().sonido
  })
  manejar('ajustes:ocultarHechas', () => ajustes.get().ocultarHechas)
  manejar('ajustes:ponerOcultarHechas', (si: boolean) => {
    ajustes.poner({ ocultarHechas: !!si })
    avisarTodas('ajustes:ocultarHechas', !!si)
    return !!si
  })
  manejar('ajustes:categoriasOcultas', () => ajustes.get().categoriasOcultas)
  manejar('ajustes:ponerCategoriasOcultas', (ids: unknown) => {
    const lista = Array.isArray(ids) ? [...new Set(ids.filter((x): x is string => typeof x === 'string'))] : []
    ajustes.poner({ categoriasOcultas: lista })
    avisarTodas('ajustes:categoriasOcultas', lista)
    return lista
  })

  manejar('ajustes:bienvenidaVista', () => ajustes.get().bienvenidaVista)
  manejar('ajustes:modelos', () => ({ ordenar: ajustes.get().modeloOrdenar, pensar: ajustes.get().modeloPensar }))
  manejar('ajustes:ponerModelo', (tarea: string, modelo: string) => {
    if (!esModelo(modelo) || (tarea !== 'ordenar' && tarea !== 'pensar')) throw new Error(t('Ese modelo no existe.'))
    ajustes.poner(tarea === 'ordenar' ? { modeloOrdenar: modelo } : { modeloPensar: modelo })
    ponerModelos({ [tarea]: modelo })
    // Si el error era del modelo de antes, se reintenta con el nuevo.
    if (estado.fase === 'error') empezar()
    return { ordenar: ajustes.get().modeloOrdenar, pensar: ajustes.get().modeloPensar }
  })
  manejar('ajustes:esfuerzos', () => ({ ordenar: ajustes.get().esfuerzoOrdenar, pensar: ajustes.get().esfuerzoPensar }))
  manejar('ajustes:ponerEsfuerzo', (tarea: string, esfuerzo: string) => {
    if (!esEsfuerzo(esfuerzo) || (tarea !== 'ordenar' && tarea !== 'pensar')) throw new Error(t('Ese nivel no existe.'))
    ajustes.poner(tarea === 'ordenar' ? { esfuerzoOrdenar: esfuerzo } : { esfuerzoPensar: esfuerzo })
    ponerEsfuerzos({ [tarea]: esfuerzo })
    return { ordenar: ajustes.get().esfuerzoOrdenar, pensar: ajustes.get().esfuerzoPensar }
  })
  manejar('claude:uso', () => ajustes.get().uso ?? null)
  manejar('ajustes:verBienvenida', () => ajustes.poner({ bienvenidaVista: true }))
  manejar('ajustes:usarClaude', () => ajustes.get().usarClaude)
  manejar('ajustes:ponerUsarClaude', (si: boolean) => {
    ajustes.poner({ usarClaude: !!si })
    avisarTodas('ajustes:usarClaude', !!si)
    if (si) empezar()
    else {
      // Apagado: el repaso de los desarrollos, si estaba en marcha, se corta.
      cerrarRepaso()
      if (estado.fase === 'error') poner({ fase: 'quieto' })
    }
    return !!si
  })
  /** En Mac la sesión va en el llavero, que no se toca: se mira si Claude Code tiene apuntada una cuenta. */
  const sesionEnMac = (): boolean => {
    try {
      return readFileSync(join(homedir(), '.claude.json'), 'utf8').includes('"oauthAccount"')
    } catch {
      return false
    }
  }
  /** Si está Claude Code y tiene sesión: su archivo de credenciales, sin gastar nada en preguntarle. */
  manejar('claude:estado', () => ({
    encontrado: buscarClaude() !== null,
    sesion: existsSync(join(homedir(), '.claude', '.credentials.json')) || (process.platform === 'darwin' && sesionEnMac())
  }))

  manejar('clasificar:estado', () => estado)
  // Con una vuelta en marcha, se apunta para después (19/12: «Reclasificar» durante otra vuelta no hacía nada).
  manejar('clasificar:empezar', () => {
    if (estado.fase === 'clasificando') {
      otraVez = true
      return true
    }
    return empezar()
  })

  manejar('captura:cerrar', () => esconderCaptura())
  manejar('captura:abrir', () => mostrarCaptura())

  // Los dos atajos: «nota» (apuntar) y «voz» (grabar).
  const atajos: Record<'nota' | 'voz', AtajoGlobal> = { nota: atajoNota, voz: atajoVoz }
  const cual = (c: unknown): 'nota' | 'voz' => (c === 'voz' ? 'voz' : 'nota')
  // El de guardar y apuntar otra es del cuadro de apuntar, no de todo el equipo: no se registra en el sistema.
  const seguir = (): { acelerador: string; activo: boolean } => ({ acelerador: ajustes.get().atajoSeguir, activo: true })
  manejar('atajo:estado', (c: string) => (c === 'seguir' ? seguir() : atajos[cual(c)].estado()))
  manejar('atajo:pausar', (c: string, pausa: boolean) => (c === 'seguir' ? undefined : atajos[cual(c)].pausar(!!pausa)))
  manejar('atajo:cambiar', (c: string, acelerador: string) => {
    if (c === 'seguir') {
      const nuevo = String(acelerador)
      if (nuevo === 'Control+Enter') throw new Error(t('Ctrl+Intro ya es guardar y cerrar'))
      if (nuevo === atajos.nota.estado().acelerador || nuevo === atajos.voz.estado().acelerador) throw new Error(t('Ese atajo ya es de apuntar un nodo o del nodo de voz'))
      ajustes.poner({ atajoSeguir: nuevo })
      avisarTodas('atajo:cambio', { cual: 'seguir', ...seguir() })
      return seguir()
    }
    const este = cual(c)
    const otro = este === 'nota' ? 'voz' : 'nota'
    const nuevo = String(acelerador)
    if (nuevo === ajustes.get().atajoSeguir) throw new Error(t('Ese atajo ya es el de guardar y apuntar otra'))
    if (atajos[otro].estado().acelerador === nuevo) throw new Error(otro === 'voz' ? t('Ese atajo ya es el de el nodo de voz') : t('Ese atajo ya es el de apuntar un nodo'))
    if (!atajos[este].cambiar(nuevo)) throw new Error(t('Ese atajo no se puede usar: lo tiene otro programa o el sistema'))
    ajustes.poner(este === 'nota' ? { atajo: nuevo } : { atajoVoz: nuevo })
    alCambiarAtajo()
    avisarTodas('atajo:cambio', { cual: este, ...atajos[este].estado() })
    return atajos[este].estado()
  })

  manejar('voz:estado', () => estadoVoz())
  manejar('voz:alternar', () => alternarVoz())
  manejar('voz:audio', (audio: ArrayBuffer | Uint8Array, wav: ArrayBuffer | Uint8Array, duracion: number) => {
    const bytes = (b: ArrayBuffer | Uint8Array): Uint8Array => (b instanceof Uint8Array ? b : new Uint8Array(b))
    // No se espera: lo que va pasando llega por `voz:estado`.
    void recibirAudio(bytes(audio), bytes(wav), Number(duracion) || 0)
    return true
  })
  manejar('voz:fallo', (mensaje: string) => falloVoz(String(mensaje)))
  manejar('voz:cerrar', () => cerrarAviso())
  manejar('voz:descartar', () => descartarVoz())

  manejar('actualizacion:estado', () => estadoActualizacion())
  manejar('actualizacion:descargar', () => descargarActualizacion())
  manejar('actualizacion:instalar', () => instalarActualizacion())
  return trasGuardar
}
