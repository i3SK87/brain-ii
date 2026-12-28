<div align="center">

# BRAIN II

**El que sí termina lo que empieza.**

Suelta una idea. La ordena, la une con otras y la convierte en un plan. Si se puede programar, la programa.

[![Última versión](https://img.shields.io/github/v/release/i3SK87/brain-ii?label=versi%C3%B3n&color=f0c674)](https://github.com/i3SK87/brain-ii/releases/latest)
[![Windows](https://img.shields.io/badge/Windows-10%20%7C%2011-2b2b30)](https://github.com/i3SK87/brain-ii/releases/latest)
[![Linux](https://img.shields.io/badge/Linux-AppImage%20%7C%20.deb-2b2b30)](https://github.com/i3SK87/brain-ii-linux/releases/latest)
[![Hecho con Claude Code](https://img.shields.io/badge/con-Claude%20Code-d97757)](https://code.claude.com)

[English](README.md) · **Español**

![Una idea se escribe, cae en su categoría y, con otras dos que tienen que ver, forma un nexo](docs/demo.gif)

<sub>Para Windows y Linux; no hay versión para macOS. Para ordenarse sola necesita [Claude Code](#para-que-la-red-piense-sola) y una cuenta de pago de Claude.</sub>

</div>

## Qué es

BRAIN II es una aplicación de escritorio para las ideas que, si no, dejarías a medias.

Pulsas un atajo, escribes una idea (o la dices) y sigues con lo que estabas haciendo. BRAIN II la pone en una categoría y la une con las que tienen que ver. Cuando varias forman algo más grande, las convierte en un plan, que se llama **nexo**. Si es algo que se puede programar (una app, una web, un script, un juego), un botón le prepara una carpeta y lo programa.

Todo se queda en tu equipo. No hay servidor ni cuenta de BRAIN II.

BRAIN II es un proyecto independiente. Funciona con Claude Code, pero no lo hace, respalda ni patrocina Anthropic.

## Cómo funciona, en vídeo

[![Una demo de 19 segundos, en inglés: una idea nueva cae en su categoría y, con otras dos que tienen que ver, forma un nexo con el plan que ha escrito Claude](docs/demo.png)](https://cdn.jsdelivr.net/gh/i3SK87/brain-ii@39472cf384ee3a54ff797f496ac8f1391aa9655f/docs/demo.mp4)

El recorrido completo, narrado en inglés (3:31):

[![Un recorrido narrado: de la primera idea y una nota de voz a una red llena de hilos entre categorías, nexos y un supernexo, el zoom en una subcategoría, las propuestas de Claude en un nodo, Desarrollar con Claude Code, un supernexo que absorbe un nexo concluido, ocultar categorías y borrar](docs/demo-larga.png)](https://cdn.jsdelivr.net/gh/i3SK87/brain-ii@7dcf7854ec106afe2d04d3e7068735ec26593cd4/docs/demo-larga.mp4)

## Lo principal

- **Apuntar sin salir de lo que haces.** <kbd>Ctrl</kbd>+<kbd>Mayús</kbd>+<kbd>N</kbd> abre el cuadro desde cualquier programa, también con la app escondida en la bandeja. Cada idea cabe en 140 caracteres, como un tuit.
- **Notas de voz.** Con <kbd>Ctrl</kbd>+<kbd>Mayús</kbd>+<kbd>G</kbd> grabas, Whisper lo pasa a texto en tu equipo y Claude lo resume. Si dices varias cosas, sale un nodo por cada una.
- **Una red que se ordena sola.** Las ideas se agrupan en categorías y subcategorías, se unen por hilos y, cuando hay de dónde, forman nexos y supernexos. El ojo junto al buscador oculta categorías, para ver solo tus ideas de trabajo, por ejemplo, sin partir la red.
- **Ideas de Claude cuando las pides.** El icono naranja de un nodo le pide tres ideas para seguir tirando de él. Eliges las que quieras y entran en la red.
- **De la idea al código.** Un nexo marcado con `</>` se puede programar, sea una app, una web, un script o un juego: **Desarrollar** le prepara una carpeta con su plan y abre Claude Code en ella. BRAIN II sigue su avance y marca lo que ya está programado.
- **Recordatorios.** «Dentista el día 30 a las 7» se convierte en un recordatorio que avisa una hora antes. Con Google Calendar, el aviso llega también al móvil.
- **Desde el móvil.** Con un bot de Telegram propio, lo que le escribes (texto, audio, fotos o archivos) entra como nodo. Si empiezas el mensaje con «?», le preguntas por tu red y Claude te contesta en el chat.

<table>
  <tr>
    <td width="50%"><img src="docs/nexo.png" alt="Un nexo en desarrollo: su plan escrito por Claude, sus pasos marcados según los hace Claude Code y uno de sus nodos al lado"></td>
    <td width="50%"><img src="docs/nodo.png" alt="Un nodo con las tres propuestas de Claude en su tarjeta y en la red"></td>
  </tr>
  <tr>
    <td align="center"><sub>Un nexo en desarrollo: cada paso se marca cuando Claude Code lo hace</sub></td>
    <td align="center"><sub>Las propuestas de Claude para un nodo</sub></td>
  </tr>
</table>

## Descargar

| Sistema | Descarga | Se actualiza sola |
|---|---|---|
| **Windows 10 u 11** (64 bits) | [`BRAIN-II-x.y.z-Setup.exe`](https://github.com/i3SK87/brain-ii/releases/latest) | Sí |
| **Linux** (x86_64) | [AppImage o `.deb`](https://github.com/i3SK87/brain-ii-linux/releases/latest) | El AppImage, sí |

El instalador de Windows no está firmado, así que la primera vez Windows SmartScreen puede pedirte que confirmes («Más información» › «Ejecutar de todas formas»).

## Para que la red piense sola

BRAIN II funciona sin nada más como app de notas. Para que la red crezca sola (clasificar, unir, proponer ideas y desarrollar) necesita **Claude Code**, el Claude de la terminal. Claude Desktop no sirve para esto. La primera vez que abres la app, un tutorial te guía y marca cada paso en cuanto lo haces:

1. **Una cuenta de pago de Claude** (Pro, Max, Team o Enterprise). El plan gratis no incluye Claude Code, y no hace falta clave de API.
2. **Instala Claude Code.** En PowerShell, sin ser administrador:
   ```powershell
   irm https://claude.ai/install.ps1 | iex
   ```
3. **Entra con tu cuenta.** En otra PowerShell, escribe `claude` y sigue los pasos en el navegador.

BRAIN II usa la sesión de Claude Code que ya tengas abierta en el equipo. Más detalles en la [guía oficial de instalación](https://code.claude.com/docs/en/setup).

En **Ajustes** eliges dos modelos, cada uno con su esfuerzo: uno para ordenar, que de serie es Haiku con esfuerzo bajo, y otro para pensar, que de serie es Sonnet con esfuerzo alto. Arriba se ve cuánto llevas gastado de tu cuenta de Claude en la franja de 5 horas y en la semana.

## Cómo funciona

| | |
|---|---|
| **Nodo** | Una idea: un archivo `.md` de hasta 140 caracteres. Se fija con la chincheta, se bloquea con el candado para que no se borre y se marca como hecho. |
| **Categoría** | Un tema, con su color. Las categorías se colocan en círculos alrededor de la calavera, y dentro de cada una los nodos que van de lo mismo salen juntos como subcategorías. |
| **Hilo** | La línea entre dos nodos que tienen que ver, con el porqué escrito por Claude. |
| **Nexo** | Un hexágono dorado que junta varios nodos en algo más grande, con un plan escrito por Claude. Si hay algo que tienes que decidir tú, sale en «Por decidir». |
| **Supernexo** | Un hexágono mayor que junta tres o más nexos que son piezas de un mismo todo. Solo absorbe los nexos concluidos; los demás esperan fuera. |
| **Desarrollar** | Para los nexos marcados con `</>`: crea la carpeta del proyecto, le pasa el plan a Claude Code y sigue sus hitos hasta que lo das por concluido. |

El manual ilustrado (ⓘ, arriba a la derecha) lo explica con dibujos y recoge todos los atajos.

### Atajos

| Atajo | Qué hace |
|---|---|
| <kbd>Ctrl</kbd>+<kbd>Mayús</kbd>+<kbd>N</kbd> | Apuntar un nodo, desde cualquier programa |
| <kbd>Ctrl</kbd>+<kbd>Mayús</kbd>+<kbd>G</kbd> | Grabar una nota de voz |
| <kbd>Ctrl</kbd>+<kbd>Enter</kbd> / <kbd>Mayús</kbd>+<kbd>Enter</kbd> | Guardar / guardar y apuntar otro |
| <kbd>Ctrl</kbd>+<kbd>F</kbd> | Buscar nodos, categorías y nexos |
| <kbd>←</kbd> <kbd>→</kbd> | Pasar por los nodos del mismo grupo |
| <kbd>Alt</kbd>+<kbd>←</kbd> <kbd>→</kbd> | Volver al nodo o nexo de antes, o ir al siguiente |
| <kbd>0</kbd> | Encuadrar toda la red |
| `#Tema#` o `#Tema/Subtema#` | Al empezar una idea, elegir tú su categoría |

Los atajos globales se cambian en Ajustes.

## Tus datos

BRAIN II no tiene servidor: los nodos se guardan en tu equipo, en `%APPDATA%\BRAIN II`, y solo salen de él hacia los servicios que tú actives.

- **Claude**, si está activado en Ajustes. Para clasificar, resumir y tejer la red, Claude Code manda a Anthropic los nodos que hacen falta.
- **Google Calendar**, solo si lo conectas. BRAIN II pide el permiso más limitado que existe, `calendar.app.created`, que solo le deja crear calendarios y tocar los que ha creado él. No ve tus otros calendarios ni nada más de tu cuenta. Sube el texto, el día y la hora de tus recordatorios y de los nodos que dicen cuándo, con los avisos que les hayas puesto, y nada más. El permiso se guarda cifrado con tu usuario de Windows. Al desconectar, BRAIN II lo revoca; el calendario «BRAIN II» se queda en tu cuenta hasta que lo borres tú.
- **Telegram**, solo si conectas un bot tuyo (su token sale de @BotFather):
  - BRAIN II le pregunta a Telegram por los mensajes nuevos, y cada mensaje de texto de tu chat es un nodo.
  - Solo vale el chat que le manda el código de seis cifras que enseña Ajustes al conectar; los demás se ignoran.
  - Los audios se pasan a texto en el PC con Whisper, y el audio no se guarda.
  - Las fotos y los archivos (hasta 20 MB, el límite de Telegram para los bots) se guardan con el nodo en `ideas/adjuntos/`.
  - Cada nexo nuevo te llega al mismo chat, con su título y un resumen.
  - Un mensaje que empieza por «?» es una pregunta, no un nodo: para contestarla, Claude Code manda a Anthropic tu red (nodos y nexos) junto con la pregunta, y la respuesta vuelve al chat.
  - Los mensajes entran con BRAIN II abierta. Con el PC apagado, Telegram los guarda unas 24 horas.
  - El token se guarda cifrado con tu usuario de Windows.
- Ninguno de estos datos se comparte con nadie más.
- Si un archivo de datos no se puede leer, BRAIN II no escribe encima: lo aparta tal cual (`x.json.roto-fecha`) y te avisa al abrir. Una copia de BRAIN II más vieja que la última que abrió tus datos no los abre, y te pide instalar la última.
- Lo borrado pasa 24 horas en la papelera antes de irse del todo. Una nota de voz que no se ha podido pasar a texto no se pierde: su audio queda adjunto a una nota.

## Desarrollo

Electron 43, React 19 y TypeScript, compilado con electron-vite.

```sh
npm install
npm run dev     # la app en modo desarrollo
npm test        # las pruebas
npm run textos  # los textos sin traducir al inglés
npm run dist    # el instalador de Windows, en release/
```

La versión de Linux se compila en GitHub Actions (flujo **Linux**, lanzado a mano) y se publica en [i3SK87/brain-ii-linux](https://github.com/i3SK87/brain-ii-linux). Las versiones nuevas de Windows se publican como *releases* de este repositorio, y la app se actualiza sola desde ahí.

| Carpeta | Qué hay |
|---|---|
| `src/main` | El proceso principal: datos, Claude Code, voz, Telegram, Google Calendar y actualizaciones |
| `src/renderer` | La interfaz: la red, las tarjetas, el cuadro de apuntar y la píldora de grabar |
| `src/shared` | Lo que comparten los dos: tipos, la colocación de la red y las fechas |
| `src/shared/i18n` | Los idiomas: la clave es el texto en español y `en/` tiene el inglés |
| `test` | Las pruebas, sin Electron |

## Créditos

La calavera del centro está renderizada en Blender a partir de [BodyParts3D](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/desc.html), © The Database Center for Life Science, con licencia [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.es): sus huesos del cráneo y sus dientes, unidos y con aspecto de vidrio, sin las raíces de los dientes, con la espina nasal rebajada y la mandíbula un poco abierta. La animación va a 574 × 585 (`src/renderer/src/recursos/calavera.webp`).

La letra es [JetBrains Mono](https://www.jetbrains.com/lp/mono/) (licencia OFL) y muchos de los iconos son de [Lucide](https://lucide.dev) (licencia ISC).

## Licencia

[PolyForm Noncommercial 1.0.0](LICENSE.md): el código está disponible y puedes usarlo, cambiarlo y compartirlo sin fines comerciales. Para un uso comercial, abre una «issue» y pide permiso. La calavera, la tipografía y los iconos conservan sus propias licencias, que están en los créditos.
