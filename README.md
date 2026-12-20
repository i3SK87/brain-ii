# BRAIN II

Para apuntar las ideas que se te ocurren de repente y verlas ordenadas en una galaxia.

- **Ctrl+Mayús+N** (Ctrl+Shift+N), estés donde estés (también con la app en la bandeja): sale un cuadro, escribes la idea, **Ctrl+Enter** la guarda, **Mayús+Enter** (o «Guardar y otro») la guarda y deja el cuadro abierto para apuntar otra (se cambia en Ajustes › Atajos). Las apuntadas así no se ordenan una a una: esperan a que cierres el cuadro (o guardes la última con Ctrl+Enter) y van todas juntas a la red, en una sola pasada; si el cuadro se queda abierto 2 minutos sin guardar otra, empiezan igual. Todo está a la vista, sin nada que desplegar: a la izquierda la voz y el contador; a la derecha Cerrar, Guardar y otro y Guardar; si la idea dice un día, el aviso sale en su propia línea, y **Esc** lo cierra sin guardar (con algo escrito, pide un segundo Esc para descartarlo). El atajo se cambia pulsándolo abajo a la izquierda de la galaxia. También se abre con el botón «+ Apuntar» de arriba o desde el menú de la bandeja.
- **Ctrl+Mayús+G**: una nota de voz. Con la app abierta, la ventanita sale dentro de ella, bajo la calavera, con las ondas de tu voz mientras hablas. **Parar** la guarda (Claude la pasa a texto y la resume; si dices varias cosas distintas, un nodo por cada una, y si es una sola idea, uno aunque hables mucho rato) y **Descartar** la tira sin guardar nada.
- Como mucho **140 caracteres** por idea, como un tuit del Twitter original, con contador.
- Con Claude, cada nodo nuevo se repasa solo: ortografía, tildes, signos de puntuación y mayúsculas, sin cambiar sus palabras ni su sentido (si la corrección se aleja de lo escrito, no se pone). La primera vez se repasan también todos los que ya había. Lo que se edita a mano se respeta.
- Corrector en español: subraya lo mal escrito, y el clic derecho da las sugerencias y «Añadir al diccionario».
- Cada idea es un archivo `.md` en `%APPDATA%\BRAIN II\ideas`.
- **Clasificar** manda las ideas pendientes a Claude Code, todas a la vez, y este las agrupa en temas y subtemas. Usa la sesión de Claude Code que ya tengas iniciada en el equipo, sin API de pago. Los modelos se eligen en Ajustes, con su esfuerzo: uno para ordenar (Haiku, esfuerzo bajo, de serie) y otro para pensar (Sonnet, esfuerzo alto). Arriba se ve lo que lleva gastado tu cuenta de Claude en la franja de 5 horas y en la semana.
- En la galaxia:
  - Un clic en un tema te acerca a él.
  - La red se ve tumbada, como un disco. Las categorías van en círculos alrededor de la calavera. Cuando la siguiente ya no cabe con aire en un círculo (cuenta lo que ocupa cada una, no cuántas son), se abre uno nuevo por fuera, sin límite, y la cámara se aleja para que todo entre. Las subcategorías y nexos de una categoría se separan según lo largo de su nombre, para que ninguno pise a otro.
  - Solo se mueve lo que gira (la red y cada categoría) y la cámara al viajar: nada se abre ni se cierra, ni al pasar el ratón ni al acercarte.
  - La rueda acerca y aleja; arrastrando, te mueves.
  - Los botones de la derecha (o **+**, **−** y **0**) acercan, alejan y encuadran. **Alt+← →** (o los botones laterales del ratón) van atrás y adelante por los sitios visitados: la red, categorías, subcategorías, nexos y nodos.
  - Un clic en un sitio vacío cierra el nodo o el nexo abierto; si no hay nada abierto, sube un nivel y despeja la tarjeta (pulsar la categoría en la que estás la vuelve a enseñar).
  - **Ctrl+F** busca nodos, categorías y nexos; elegir uno lleva a su sitio con zoom (un nodo de un nexo abre el nexo en ese nodo).
  - El botón del enlace, bajo los del zoom, oculta o enseña los hilos entre nodos, las líneas de cada nodo a su nexo y las de entre nexos; se recuerda.
  - Clic derecho en un nodo o un hexágono: Acercar (o Alejar) y Borrar, como en las categorías.
  - Cada nexo absorbe o suelta sus nodos desde su menú (el botón de las flechas, abajo). Con ellos sueltos, se ven en el lienzo unidos al hexágono por puntos dorados. Absorbidos, vuelan uno tras otro hacia el hexágono y dejan de dibujarse: el hexágono crece y lleva el número de los que guarda, una línea de puntos dorados lo une a la categoría de la que salen y sus nodos se leen en su menú. Al soltarlos, salen de él hacia su sitio. Los nexos nuevos salen con sus nodos sueltos.
  - Sin números fijos, Claude mira cada nexo cuando su grupo cambia y, si cree que es momento de absorberlo (una idea ya redonda, un grupo que llena su categoría…), lo dice abajo con su porqué: **Absorber** o **Ahora no** (no vuelve a preguntar hasta que el grupo cambie). Su nombre lleva al nexo. Al pinchar un nexo, la cámara se acerca y lo deja quieto mientras la red sigue girando.
  - El menú de un nexo es su zona de control: **‹ ›** en la cabecera pasan de un nexo a otro, en fila por categorías: la cuenta es la de su categoría (la que miras, o la que tiene más notas suyas) y, al acabarla, siguen por la siguiente; el nombre de la categoría, al lado, abre la lista de todos los nexos agrupada, para saltar a cualquiera; **NEXO | categoría** elige qué leer en su carrusel (sus nodos o los sueltos de su categoría, con la cámara yendo a ella sin cerrar el menú), y un chip con **‹ ›** lleva a sus subcategorías. El nodo que se lee brilla en el lienzo. También enseña los nexos con los que está conectado y el supernexo del que forma parte (o, si aún no está desarrollado, **En espera de** con el supernexo del que cuelga); pulsar uno lleva a él.
  - Un nexo con proyecto se da por terminado con **Concluir desarrollo**: el anillo deja de girar y lleva un ✓, absorbe sus nodos y en su menú pone «Desarrollo concluido» (con **Reanudar**, que los vuelve a soltar). La carpeta y todo lo demás se quedan como están; las notas que quedaban pendientes salen del nexo para que la red las junte con otras, y sus hitos ya no cambian. Un nexo que no necesita desarrollo (un plan, un viaje…) se cierra con **Concluir nexo** (en los que se pueden programar, **Concluir sin desarrollar**, encima de «Desarrollar»): sus nodos pasan a hechos, se pliega y pone «Nexo concluido», con **Reanudar**. Un nexo con todos sus nodos hechos cuenta como concluido igual. Concluido, de una forma u otra, ya no deja nada «Por decidir», Claude no lo rehace y la red no crea nexos nuevos solo con lo ya hecho.
  - **Por decidir**: Claude no pregunta, propone decisiones. Cada una va en su caja con **No**, **Cambiar** y **Sí**; con Sí pasa a «Decidido» tal cual, y con Cambiar lo que escribes la sustituye; con No se quita al momento, sin tocar lo demás, y no vuelve. Mientras Claude reescribe el nexo con tu respuesta, el menú lo dice y abajo sale «Reescribiendo el nexo…» y luego «reescrito». El **Orden** se edita punto a punto y manda: es de donde salen los hitos.
  - **Hitos y notas hechas**: al desarrollar un nexo, Claude Code marca en `brain-ii/hitos.md` los puntos del Orden que termina y apunta en `brain-ii/hechas.md` las notas que deja programadas. BRAIN II los lee solo: los hitos salen marcados en el menú del nexo y en el anillo de su hexágono, y las notas, con su ✓. Con todos los hitos hechos, propone concluir. Si Claude reescribe el plan y un hito deja de parecerse a los puntos del Orden, no se pierde: sale debajo, en **Ya hecho** con su fecha (o en **Queda de antes**, si estaba pendiente). Al arrancar, Claude repasa el código de los desarrollos abiertos y marca lo que ya está programado; y si el código de BRAIN II está en el equipo (`Projects/brain-ii`), lo compara también con los nodos pendientes de la categoría BRAIN II, sueltos o en un nexo, y marca como hechos los que ya están programados, con su aviso abajo. Solo lee, solo cuando el código ha cambiado o hay nodos nuevos, y un nodo que desmarcas no se vuelve a marcar.
  - El botón de la lista enseña las categorías, cerradas, y los nexos. Al pulsar una categoría se despliegan sus nodos; al buscar, se abren solas las que tienen algo que coincide.
  - Dentro de una categoría, la tarjeta de abajo a la derecha es un carrusel de sus nodos sueltos, cada uno con su tarjeta entera (título, botones e ideas de Claude) y la categoría arriba (**‹ ›** o **← →**; el que se lee brilla en el lienzo), con un chip para entrar en sus subcategorías. Dentro de una subcategoría, el carrusel es de los suyos y un chip con su categoría vuelve a ella. Al entrar en una categoría o subcategoría, ella y lo suyo se quedan quietos; el resto de la red sigue girando.
  - Dos grupos de nodos de una categoría con la misma subcategoría se funden en una sola rama, aunque ningún hilo los una: no salen subcategorías repetidas.
  - Al editar un nodo, empezar por «#» saca las categorías, como al apuntar: con «#Tema#» o «#Tema/Subtema#» se va a esa categoría al guardar (y la que se queda sin nodos desaparece).
  - En la tarjeta de una idea, **← →** pasan por las demás de su mismo grupo: su nexo, su subcategoría o los sueltos de su categoría. Las ideas que propone Claude (tres cada vez) salen en una tarjeta aparte, **Propuestas**, a su izquierda; mientras piensa, tres huecos con rayas que se cargan. Pulsando una propuesta se elige (borde verde); abajo, «Nuevas» (las cambia por otras que no repiten) y «Aceptar» (las elegidas; sin ninguna elegida, no se puede pulsar). Arriba, la × las descarta y el otro icono pliega la tarjeta hacia la derecha en una franja estrecha, para volver a ellas luego. Las tarjetas aparecen y se van con un fundido corto, y son algo transparentes. Los nodos con los que está unido salen también en su propia tarjeta a la izquierda, **Unido a**, con el porqué de cada hilo: al pasar el ratón por uno, su hilo se enciende en el lienzo, y al pulsarlo la cámara va a él (o a su nexo, si está dentro de uno) (si el otro está dentro de un nexo plegado, lo dice y se enciende la línea a su hexágono). Borrar, Editar y Hecho se quedan siempre a la vista abajo, juntos en una barra. Al borrarla, sale disparada como una estrella fugaz. Arriba, la **chispa** naranja (la primera, antes de la chincheta) le pide a Claude ideas para ese nodo, solo cuando la pulsas; gira mientras Claude piensa, y pulsada otra vez, las quita. Si editas el nodo, las que tuviera se quitan y no se repiensan solas. La **chincheta** fija el nodo (sale el primero de su grupo y en la red lleva un anillo dorado) y el **candado** lo bloquea (en la red lleva un candado pequeño): un nodo bloqueado no se borra de ninguna manera, ni solo ni con su subcategoría o su categoría, hasta que se desbloquea. Las dos cosas se pueden poner también desde el menú del clic derecho del nodo.
  - Si un nodo nuevo dice casi lo mismo que otro, Claude los junta solo, sin avisar: se queda el que ya estaba, con un texto que recoge lo de los dos y los adjuntos de ambos; el nuevo va a la papelera. Las notas de voz solo se marcan («Parecida a otra en…», con **Ver** y **×**).
- Con el ratón encima de un nodo, un hexágono, una categoría o una subcategoría, se para su grupo entero (sin estirar líneas ni volver a ningún sitio); las demás categorías siguen girando. Al quitar el ratón, sigue girando desde ahí.
- Al arrancar mira si hay versión nueva; como suele arrancar escondida en la bandeja, avisa con una notificación de Windows.
- Con BRAIN II en la bandeja, avisa con una notificación de lo nuevo en la red: nexos nuevos y los que se pueden desarrollar (un aviso por tanda; pulsarlo abre el nexo). Se apaga en Ajustes.
- La red sigue a tus nodos: si editas o reclasificas uno, Claude revisa sus hilos (quita los que ya no valen, busca nuevos); las ideas propuestas que tuviera se quitan, y otras se las pides tú si quieres. Los nexos (los hexágonos) van con su grupo de nodos: se rehacen cuando el grupo crece, se parte, pierde nodos o alguno cambia; si se queda sin grupo, a la papelera. Dos nexos cuyos grupos se unen por un hilo nuevo no se funden: cada uno conserva sus nodos, y los que lleguen van con el que tienen más cerca. Los cúmulos de más de 10 nodos tienen el suyo, hecho con su núcleo. Ninguno es intocable: también se rehacen los retocados a mano. Al rehacerse, o al reescribirse tras una decisión tuya, también puede cambiar su nombre, y el aviso de abajo dice cómo se llama ahora.
- La red se ramifica, sin números fijos: dentro de una categoría, cada grupo de nodos unidos por hilos es una línea de pensamiento; si hay dos o más que no se tocan, salen como cúmulos propios unidos por una rama, y los nodos sueltos se quedan en la categoría. Un clic en el centro de una categoría te mete en ella; en el de una subcategoría, en esa subcategoría sola, encuadrada; en un hexágono, en el hexágono con sus nodos (aunque sean de varias categorías) y su panel. El clic derecho en el centro de una categoría o subcategoría abre su menú (Acercar o Alejar, y Borrar). Una subcategoría se puede quitar (sus nodos se quedan en la categoría) o borrar con sus nodos. Antes de borrar, el «¿Seguro?» dice cuántos nodos van a la papelera y cuántos se salvan por estar bloqueados: los de una subcategoría pasan a su categoría, y una categoría con nodos bloqueados sigue solo con ellos. Alejar sube un nivel cada vez: nodo, subcategoría o hexágono, categoría y toda la red. Los nexos que tienen que ver entre sí se unen con una línea dorada, concluidos o no (el porqué sale al pasar el ratón por el nexo conectado, en su panel). Aparte, Claude mira todos los nexos a la vez y, si tres o más son piezas de un mismo todo, de ahí nace un supernexo: un hexágono más grande que dice qué es ese todo, qué parte es cada pieza y cómo va. No inventa un proyecto ni se desarrolla (se desarrollan sus piezas), no lleva «Por decidir» y cada nexo es pieza de un solo todo. Solo se fusionan en él las piezas desarrolladas (concluidas, o con todos sus nodos hechos); las que aún no lo están cuelgan de él como **hijos en espera**: siguen a la vista, unidas a él por los puntos dorados, y siguen recibiendo nodos hasta que maduran. En su menú salen con el hexágono hueco y «en espera», y el del hijo dice **En espera de** con su supernexo. Cuando un hijo en espera se concluye, se fusiona solo y abajo sale el aviso («… ha madurado: entra en …»); si se reanuda una pieza ya fusionada, vuelve a quedar en espera y puede madurar otra vez. Un nexo concluido o fusionado en un supernexo ya no recibe nodos nuevos: van a uno sin desarrollar o en espera con el que tengan que ver, o a su categoría. La excepción son los ya hechos: un nodo hecho y suelto que tiene hilos con los nodos de un nexo cerrado entra solo en él (abajo sale el aviso), en vez de quedarse colgando de la categoría; si no es suyo, se quita el hilo. En la tarjeta de un nodo, **Unido a** empieza por su nexo, si es de alguno. Absorbe y suelta sus nexos igual que un nexo sus nodos (los que esperan se quedan fuera); con todas sus piezas acabadas nace con ellas dentro y con su ✓, y lo mismo cuando madura el último hijo que esperaba.
- Arriba a la izquierda, bajo el nombre, la versión. Arriba, por grupos: el buscador y la lista; el **historial** (lo que has hecho y lo que ha hecho la red, con un clic para ir a cada cosa) y la **papelera** (todo lo borrado se recupera durante 24 horas); el **manual** ilustrado (ⓘ) y los ajustes. Con Ajustes, la Papelera o el manual abiertos, las tarjetas de debajo se apagan para que se lea bien el panel.
- Abajo, una línea discreta dice lo que está haciendo Claude en cada momento (clasificar, unir, reescribir un nexo…) y, al acabar, avisa de lo nuevo: dónde ha ido un nodo nuevo y qué dice. No tapa los paneles de un nodo abierto (la tarjeta, «Unido a», «Claude propone»): si caería encima, va al hueco libre de su izquierda y, si no cabe, justo encima de ellos.
- «Ocultar las hechas» (en Ajustes) quita del mapa las notas hechas, salvo las que están dentro de un nexo.
- **Sonidos** suaves y graves (la paleta «Niebla», sintetizados en el momento): al entrar y salir con el zoom en una categoría, subcategoría o nexo, al abrir y cerrar paneles, al apuntar un nodo, marcarlo hecho, borrarlo o concluir un nexo, y un clic en los botones principales (guardar, desarrollar, empezar…), no en los demás. Si coinciden, suena uno solo. Se quitan en Ajustes › Sonido.
- Los recordatorios avisan solos una hora antes de la cita, sin opciones; si no dicen la hora, a las 9:00 de ese día. Una cita («dentista el día 30 a las 7») es un recordatorio aunque no lo diga.
- Arranca con Windows y vive en la bandeja.

## Qué hace falta

BRAIN II funciona sola como app de nodos. Para que la red crezca sola (clasificar, conectar, unir y desarrollar) y para pedirle ideas necesita **Claude Code**, el Claude de la terminal; con Claude Desktop no basta. La primera vez que se abre sale un tutorial que marca cada paso en cuanto está hecho:

1. Una cuenta de pago de Claude (Pro, Max, Team o Enterprise): el plan gratis no incluye Claude Code. No hace falta clave de API.
2. En PowerShell, sin ser administrador: `irm https://claude.ai/install.ps1 | iex`
3. En otra PowerShell: `claude`, y entrar con la cuenta en el navegador.

Más detalles en la [guía oficial](https://code.claude.com/docs/en/setup).

Después, una ventana tras otra y todas con **Saltar**, porque no hacen falta:

- **Google Calendar**: conectar tu cuenta para que el móvil avise de los recordatorios (no sale si este equipo no tiene las credenciales de Google). Los nodos de un mismo nexo que avisan a la misma hora suben como un solo evento, con el nombre del nexo.
- **Telegram**: crear un bot con @BotFather, pegar su token y escribirle, para mandar nodos desde el móvil.

El tutorial también se abre desde Ajustes y desde el aviso de abajo.

## Tus datos

BRAIN II no tiene servidor: los nodos se guardan en tu equipo, en
`%APPDATA%\BRAIN II`, y solo salen de él hacia los servicios que tú actives.

- **Claude**, si está activado en Ajustes: para clasificar, resumir y tejer la
  red, Claude Code manda a Anthropic los nodos que hacen falta.
- **Google Calendar**, solo si lo conectas: BRAIN II pide el permiso más corto
  que hay (`calendar.app.created`), que solo deja crear calendarios y tocar los
  que ha creado BRAIN II. No ve tus otros calendarios ni nada más de tu cuenta.
  Sube el texto, el día y la hora de tus recordatorios y de los nodos que dicen
  cuándo, con los avisos que les hayas puesto, y nada más. El permiso se guarda
  cifrado con tu usuario de Windows. Al desconectar, BRAIN II lo revoca; el calendario «BRAIN II» se
  queda en tu cuenta hasta que lo borres tú.
- **Telegram**, solo si conectas un bot tuyo (su token sale de @BotFather): BRAIN II
  le pregunta a Telegram por los mensajes nuevos y cada mensaje de texto de tu
  chat es un nodo, también con «#Tema#» y «Recordatorio…». Los audios se pasan a
  texto en el PC con Whisper y Claude los resume, como las notas de voz (varias cosas, varios nodos); el audio
  no se guarda. Las fotos y los archivos (hasta 20 MB, el límite de Telegram para los bots) se
  guardan con el nodo en `ideas/adjuntos/`; las imágenes se ven en la tarjeta y,
  con un clic, en grande dentro de la app (Esc la cierra; ← → pasan de una a otra).
  Con un clic se abren con su programa los PDF, los documentos sin macros, el texto,
  el audio y el vídeo; cualquier otro archivo solo se enseña en su carpeta. El texto del nodo es el pie de foto o, si no hay, lo que Claude ve en
  la imagen; las fotos de un mismo álbum van al mismo nodo. Si no entiende un
  audio, o le mandas algo que no puede guardar, te lo dice en el chat. Solo vale el chat
  que le manda el código de seis cifras que enseña Ajustes al conectar; los demás
  se ignoran. Si pasa de 140 caracteres, Claude lo reescribe en 140; si no puede en
  ese momento, el mensaje espera y se reintenta a los 10 minutos (a la tercera, se
  guarda recortado sin Claude). Los mensajes entran con BRAIN II abierta; con el PC apagado,
  Telegram los guarda unas 24 horas. El token se guarda cifrado con tu usuario
  de Windows.
  Cada nexo nuevo que crea la red te llega al mismo chat: su título y un resumen.
- Ninguno de estos datos se comparte con nadie más.
- Si un archivo de datos no se puede leer, BRAIN II no escribe encima: lo aparta
  tal cual (`x.json.roto-fecha`) y te avisa al abrir. Una copia de BRAIN II más
  vieja que la última que abrió tus datos no los abre: te pide instalar la última.
- Una nota de voz que no se ha podido pasar a texto no se pierde: su audio queda
  adjunto a una nota.

## Desarrollo

```
npm install
npm run dev
npm test
npm run dist   # instalador en release/
```

Las versiones nuevas se publican como *releases* de este repositorio, y la app se actualiza sola desde ahí.

## Créditos

La calavera animada del centro es [Human skull - animation 02 bright](https://commons.wikimedia.org/wiki/File:Human_skull_-_animation_02_bright.gif), de Wikimedia Commons. Los datos de los polígonos son de BodyParts3D, © The Database Center for Life Science (DBCLS), y la animación es de Jahobr. Se publica con licencia [CC BY-SA 2.1 JP](https://creativecommons.org/licenses/by-sa/2.1/jp/deed.en). Aquí va recortada y en gris, a 574 × 585 (`src/renderer/src/recursos/calavera.webp`), con la misma licencia.
