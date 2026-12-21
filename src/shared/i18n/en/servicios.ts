/** Inglés: los textos de esta parte. La clave es el español tal cual sale en el código. */
const textos: Record<string, string> = {
  // main/telegram.ts
  'Un mensaje espera: {motivo}. Se reintenta en 10 minutos.': 'A message is waiting: {motivo}. Retrying in 10 minutes.',
  'sin conexión para bajar un audio': 'no connection to download a voice message',
  'sin conexión para bajar un adjunto': 'no connection to download an attachment',
  'no se ha podido preparar el modelo de voz': "the voice model couldn’t be set up",
  'Claude no ha podido resumir un audio': "Claude couldn’t summarize a voice message",
  'Claude no ha podido mirar una imagen': "Claude couldn’t look at an image",
  'Claude no ha podido acortar un mensaje largo': "Claude couldn’t shorten a long message",
  'Nota de voz sin pasar a texto ({hora})': 'Untranscribed voice note ({hora})',
  'nota-de-voz.ogg': 'voice-note.ogg',
  'foto-{n}.jpg': 'photo-{n}.jpg',
  'archivo-{n}': 'file-{n}',
  'Imagen': 'Image',
  'No he podido pasar ese audio a texto: lo tienes en un nodo para escucharlo.': "I couldn’t transcribe that voice message: it’s in a node so you can listen to it.",
  'No he podido bajar ese audio: Telegram no deja a los bots bajar archivos de más de 20 MB.': "I couldn’t download that voice message: Telegram doesn’t let bots download files over 20 MB.",
  'No he podido guardar «{nombre}»: Telegram no deja a los bots bajar archivos de más de 20 MB.': "I couldn’t save “{nombre}”: Telegram doesn’t let bots download files over 20 MB.",
  'En ese audio no se oye nada.': "I can’t hear anything in that voice message.",
  'Vinculado. Cada mensaje que me mandes será un nodo en BRAIN II. Empieza por «?» para preguntarme por tu red.': 'Linked. Every message you send me will become a node in BRAIN II. Start with “?” to ask me about your network.',
  'Escribe la pregunta después del «?». Por ejemplo: ? qué tengo sobre finanzas': 'Write your question after the “?”. For example: ? what do I have about money',
  'Para contestar preguntas hace falta Claude, y está apagado en los ajustes de BRAIN II.': 'Answering questions needs Claude, and it’s turned off in BRAIN II’s settings.',
  'No he podido contestar: {error}': 'I couldn’t answer: {error}',
  'Solo entiendo texto, audios, fotos y archivos.': 'I only understand text, voice messages, photos and files.',
  'Telegram ya no acepta este token: desconecta y pega uno nuevo.': 'Telegram no longer accepts this token: disconnect and paste a new one.',
  'Otro programa está leyendo este bot.': 'Another program is reading this bot.',
  'Sin conexión con Telegram: reintentando…': 'No connection to Telegram: retrying…',
  'Eso no parece un token de bot: es como 123456789:ABC…': "That doesn’t look like a bot token: it looks like 123456789:ABC…",
  'Este equipo no deja cifrar el token.': "This computer doesn’t allow encrypting the token.",
  'Telegram no reconoce ese token.': "Telegram doesn’t recognize that token.",
  'No se ha podido hablar con Telegram. ¿Hay conexión?': "Couldn’t reach Telegram. Are you online?",

  // shared/telegram.ts
  'Supernexo: {titulo}': 'Supernexus: {titulo}',
  'Nexo nuevo: {titulo}': 'New nexus: {titulo}',
  'Junta {n} nexos': 'Brings together {n} nexuses',
  'Junta {n} nodos': 'Brings together {n} nodes',
  'se puede desarrollar': 'can be developed',
  'Siguiente paso: {texto}': 'Next step: {texto}',

  // shared/adjuntos.ts
  'archivo': 'file',

  // shared/calendario.ts
  'Recordatorio': 'Reminder',
  'Recordatorio de BRAIN II.': 'BRAIN II reminder.',
  'Nodo de BRAIN II.': 'BRAIN II node.',
  'Nexo de BRAIN II.': 'BRAIN II nexus.',
  'Nexo': 'Nexus',
  'Lo pone BRAIN II: si lo borras o lo marcas como hecho, el evento se va solo.': 'Added by BRAIN II: if you delete it or mark it done, the event goes away on its own.',
  'Lo pone BRAIN II: si los borras o los marcas como hechos, el evento se va solo.': 'Added by BRAIN II: if you delete them or mark them done, the event goes away on its own.',

  // main/calendario.ts
  'Sin conexión con Google. Se reintenta sola.': 'No connection to Google. It will retry on its own.',
  'BRAIN II no está conectado con Google Calendar.': "BRAIN II isn’t connected to Google Calendar.",
  'Google ya no reconoce el permiso. Vuelve a conectar.': 'Google no longer recognizes the permission. Connect again.',
  'Google respondió {status}': 'Google responded {status}',
  'Los recordatorios de BRAIN II. Lo rehace BRAIN II solo.': 'Reminders from BRAIN II. BRAIN II rebuilds it on its own.',
  'Algo no cuadra': "Something’s off",
  'Esta respuesta no es la que esperaba BRAIN II. Vuelve a intentarlo.': "This isn’t the response BRAIN II was expecting. Try again.",
  'Sin permiso': 'No permission',
  'No se ha conectado nada. Puedes cerrar esta pestaña.': 'Nothing was connected. You can close this tab.',
  'No se dio permiso en Google.': 'Permission was not granted in Google.',
  'BRAIN II conectado': 'BRAIN II connected',
  'Puedes cerrar esta pestaña y volver a BRAIN II.': 'You can close this tab and go back to BRAIN II.',
  'Se acabó el tiempo para dar permiso en Google.': 'Time ran out to grant permission in Google.',
  'Se ha cancelado la conexión.': 'The connection was canceled.',
  'Google no devolvió un permiso duradero. Vuelve a intentarlo.': "Google didn’t return a lasting permission. Try again.",
  'Hace falta marcar el permiso de calendarios en la pantalla de Google.': 'You need to check the calendar permission on the Google screen.',
  // repaso.ts
  'repasar el desarrollo': 'review the development',
  'comparar los nodos con el código': 'compare the nodes with the code'
}

export default textos
