/** Inglés: los textos de esta parte. La clave es el español tal cual sale en el código. */
const textos: Record<string, string> = {
  // Captura.tsx
  'Apuntar una idea': 'Jot down an idea',
  Idea: 'Idea',
  'Añade un concepto o una idea…': 'Add a concept or an idea…',
  Categorías: 'Categories',
  Recordatorio: 'Reminder',
  'Recordatorio, sin fecha: irá a Recordatorios sin aviso': 'Reminder, no date: it will go to Reminders with no alert',
  'Recordatorio · {cuando}: ya no da tiempo a avisar': 'Reminder · {cuando}: too late for an alert',
  'Recordatorio · {cuando} · aviso {aviso}': 'Reminder · {cuando} · alert {aviso}',
  'Te avisará ese día': 'You’ll get an alert that day',
  'Nodo de voz ({atajo})': 'Voice node ({atajo})',
  'Nodo de voz': 'Voice node',
  'Grabar un nodo de voz': 'Record a voice node',
  'Guardado ✓': 'Saved ✓',
  'Descartar lo escrito (Esc)': 'Discard what you wrote (Esc)',
  'Cerrar sin guardar (Esc)': 'Close without saving (Esc)',
  '¿Descartar?': 'Discard?',
  Cerrar: 'Close',
  'Pulsa Esc otra vez para descartar lo escrito': 'Press Esc again to discard what you wrote',
  'Guardar y dejar el cuadro abierto para apuntar otro': 'Save and keep the box open to jot down another',
  'Guardar y otro': 'Save and next',
  'Guardar (Ctrl+Enter)': 'Save (Ctrl+Enter)',
  Guardar: 'Save',

  // Grabacion.tsx
  'Nota de voz': 'Voice note',
  'El sistema no deja usar el micrófono: mira los ajustes de privacidad o de sonido.': 'The system won’t allow the microphone: check your privacy or sound settings.',
  'Windows no deja usar el micrófono: mira Configuración › Privacidad › Micrófono.': 'Windows won’t allow the microphone: check Settings › Privacy › Microphone.',
  'No encuentro ningún micrófono.': 'No microphone found.',
  'El micrófono lo está usando otro programa.': 'Another program is using the microphone.',
  'No se ha podido grabar: {error}': 'Couldn’t record: {error}',
  'No se estaba grabando.': 'Nothing was being recorded.',
  'No se ha oído nada. ¿Está bien el micrófono?': 'Nothing was heard. Is the microphone OK?',
  'No se ha podido leer la grabación: {error}': 'Couldn’t read the recording: {error}',
  'El modelo de voz se baja solo la primera vez': 'The voice model is only downloaded the first time',
  '· modelo {n} %': '· model {n} %',
  'Descartar: parar sin guardar nada': 'Discard: stop without saving anything',
  Descartar: 'Discard',
  'Parar y guardar la nota': 'Stop and save the note',
  Parar: 'Stop',
  'Bajando el modelo de voz, solo esta vez: {n} %': 'Downloading the voice model, just this once: {n} %',
  'Bajando el modelo de voz…': 'Downloading the voice model…',
  'Pasando a texto…': 'Transcribing…',
  'Resumiendo…': 'Summarizing…',

  // Lista.tsx
  Hoy: 'Today',
  Ayer: 'Yesterday',
  '{semana} {dia} {mes}': '{semana}, {mes} {dia}',
  '{fecha} {año}': '{fecha}, {año}',
  'Sin clasificar': 'Unsorted',
  'Categorías y nexos': 'Categories and nexuses',
  'Nada con «{consulta}»': 'Nothing matching “{consulta}”',
  'Aún no hay nodos.': 'No nodes yet.',
  Nexos: 'Nexuses',
  'Nodo de voz · {duracion}': 'Voice node · {duracion}',
  'también en {lista}': 'also in {lista}',
  'Con aviso': 'With alert',
  Fijado: 'Pinned',
  Hecho: 'Done',
  'junta {n} nexos, {m} en espera': 'joins {n} nexuses, {m} waiting',
  'junta {n} nexos': 'joins {n} nexuses',
  '{n} nodo': '{n} node',
  '{n} nodos': '{n} nodes',
  hecho: 'done',
  'en desarrollo': 'in development',
  'se puede desarrollar': 'can be developed',

  // Buscador.tsx
  '{n} nexos': '{n} nexuses',
  'Buscar nodos y categorías': 'Search nodes and categories',
  Buscar: 'Search',
  Resultados: 'Results',
  Nodos: 'Nodes',

  // Actividad.tsx
  'Clasificando {n} nodos': 'Sorting {n} nodes',
  Clasificando: 'Sorting',
  Error: 'Error',

  // Historial.tsx
  'Nexo nuevo': 'New nexus',
  'Desarrollo empezado': 'Development started',
  'Desarrollo concluido': 'Development wrapped up',
  'Hito conseguido': 'Milestone reached',
  '{n} nodo de voz': '{n} voice node',
  '{n} nodos de voz': '{n} voice nodes',
  '{n} nodo desde Telegram': '{n} node from Telegram',
  '{n} nodos desde Telegram': '{n} nodes from Telegram',
  '{n} nodo idea de Claude': '{n} idea from Claude',
  '{n} nodos idea de Claude': '{n} ideas from Claude',
  'Hoy · {hora}': 'Today · {hora}',
  'Ayer · {hora}': 'Yesterday · {hora}',
  Historial: 'History',
  HISTORIAL: 'HISTORY',
  'Ocultar el historial': 'Hide history',
  'Pincha un nodo o un nexo para ir a él en el mapa, o la hora de una tanda para iluminarla entera.':
    'Click a node or a nexus to go to it on the map, or the time of a batch to highlight all of it.',
  'Aún no hay nada.': 'Nothing yet.',
  'Ir al nexo': 'Go to the nexus',
  'Dejar de iluminarla': 'Stop highlighting it',
  'Iluminarla en el mapa': 'Highlight it on the map',
  'Clasificando…': 'Sorting…',
  'En un nexo': 'In a nexus',
  voz: 'voice',
  adjunto: 'attachment',
  'Ver más': 'Show more',

  // Papelera.tsx
  ya: 'now',
  Papelera: 'Trash',
  'Lo borrado se va del todo a las {n} h': 'Deleted items are gone for good after {n} h',
  PAPELERA: 'TRASH',
  'Cerrar la papelera': 'Close the trash',
  'Vacía.': 'Empty.',
  'Recuperar todo ({n})': 'Restore all ({n})',
  'Recuperar los {n}': 'Restore all {n}',
  Nexo: 'Nexus',
  'Se va del todo en {tiempo}': 'Gone for good in {tiempo}',
  Recuperar: 'Restore',
  'Recuperar {que}': 'Restore {que}',
  'el nodo de voz': 'the voice node',

  // Reproductor.tsx
  Pausar: 'Pause',
  Escuchar: 'Play',

  // ElegirCategoria.tsx
  'Categoría o Categoría/Subcategoría': 'Category or Category/Subcategory',
  'Nueva categoría': 'New category',
  'Nueva:': 'New:',

  // Subcategorias.tsx
  Subcategorías: 'Subcategories',
  'Subcategoría anterior': 'Previous subcategory',
  'Categoría anterior': 'Previous category',
  'Volver a los nodos de la categoría': 'Back to the category’s nodes',
  Volver: 'Back',
  'Ir a {nombre}': 'Go to {nombre}',
  'Subcategoría siguiente': 'Next subcategory',
  'Categoría siguiente': 'Next category',

  // Atajo.tsx
  '{para} ({atajo})': '{para} ({atajo})',
  'Cambiar el atajo': 'Change the shortcut',
  'Pulsa el atajo nuevo; Esc cancela': 'Press the new shortcut; Esc cancels',
  'Atajo para {para}: {atajo}. Pulsa para cambiarlo': 'Shortcut to {para}: {atajo}. Press to change it',
  'Pulsa el atajo nuevo…': 'Press the new shortcut…',
  'Esc cancela': 'Esc cancels',
  'Lo tiene otro programa · pulsa el atajo para cambiarlo': 'Another program has it · press the shortcut to change it',

  // SiFalla.tsx
  'Algo ha fallado al enseñar la red': 'Something went wrong showing the network',
  'Tus notas están bien: no se ha tocado nada.': 'Your notes are fine: nothing was touched.',
  Recargar: 'Reload',

  // Contador.tsx
  '{largo} de {max} caracteres': '{largo} of {max} characters',

  // shared/atajos.ts
  'Tiene que llevar Ctrl, Alt o Win': 'It has to include Ctrl, Alt or Win',
  Mayús: 'Shift',
  Espacio: 'Space',
  'Tiene que llevar Mayús, Ctrl, Alt o Win': 'It has to include Shift, Ctrl, Alt or Win',
  'Con solo Mayús, tiene que ser Intro, una F u otra tecla que no escriba': 'With only Shift, it has to be Enter, an F key or another key that doesn’t type',
  'Ctrl+Intro ya es guardar y cerrar': 'Ctrl+Enter is already save and close',

  // shared/avisoCorto.ts
  Aviso: 'Notice',

  // shared/hitos.ts
  'Primera parte': 'First part',

  // shared/red.ts
  'Nodo nuevo': 'New node',
  'Nodos nuevos': 'New nodes',
  'y {ultima}': 'and {ultima}',

  // shared/tipos.ts (ESFUERZOS: se traducen al pintarlos, en Uso.tsx)
  Bajo: 'Low',
  Medio: 'Medium',
  Alto: 'High',
  'Muy alto': 'Very high',
  Máximo: 'Max',
  // Mostrar.tsx (21/12)
  'Categorías que se ven': 'Visible categories',
  '{n} de {total}': '{n} of {total}',
  'VER EN LA RED': 'SHOW IN THE NETWORK',
  'Ver todas': 'Show all',
  'Ocultar todas': 'Hide all',
  'Por Telegram, un mensaje que empieza por «?» es una pregunta, no un nodo: Claude lee tu red y te contesta en el chat. Necesita BRAIN II abierta en el PC.': 'On Telegram, a message that starts with “?” is a question, not a node: Claude reads your network and answers in the chat. BRAIN II needs to be open on your PC.',
  'El ojo, junto al buscador, oculta categorías para ver solo unas. Lo oculto sigue vivo: Claude lo ordena y lo une igual.': 'The eye, next to search, hides categories so you see only some. Hidden things stay alive: Claude still sorts and links them.',
  'Desmarca una categoría para ocultarla. Lo oculto sigue vivo: Claude lo ordena y lo une igual.': 'Untick a category to hide it. Hidden things stay alive: Claude still sorts and links them.',
  'Guardado en {tema}, que tienes oculta': 'Saved in {tema}, which you have hidden'
}

export default textos
