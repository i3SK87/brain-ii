<div align="center">

# BRAIN II

**The one that actually finishes what it starts.**

Drop in an idea. It sorts it, connects it and turns it into a plan. If it can be built, it builds it.

[![Latest version](https://img.shields.io/github/v/release/i3SK87/brain-ii?label=version&color=f0c674)](https://github.com/i3SK87/brain-ii/releases/latest)
[![Windows](https://img.shields.io/badge/Windows-10%20%7C%2011-2b2b30)](https://github.com/i3SK87/brain-ii/releases/latest)
[![Linux](https://img.shields.io/badge/Linux-AppImage%20%7C%20.deb-2b2b30)](https://github.com/i3SK87/brain-ii-linux/releases/latest)
[![Made with Claude Code](https://img.shields.io/badge/with-Claude%20Code-d97757)](https://code.claude.com)

**English** · [Español](README.es.md)

![An idea is typed, lands in its category and, together with two related ones, becomes a nexus](docs/demo.gif)

<sub>For Windows and Linux; there is no macOS version. To organize itself, it needs [Claude Code](#letting-the-network-think-for-itself) and a paid Claude account.</sub>

</div>

## What it is

BRAIN II is a desktop app for the ideas you'd otherwise leave half-finished.

You press a shortcut, type an idea (or say it) and carry on with what you were doing. BRAIN II puts it in a category and links it to related ideas. When a few of them add up to something bigger, it turns them into a plan, called a **nexus**. If it's something that can be programmed (an app, a website, a script, a game), one button sets up a folder and gets it built.

Everything stays on your computer. There is no BRAIN II server or account.

BRAIN II is an independent project. It runs on Claude Code, but it isn’t made, endorsed or sponsored by Anthropic.

## See it in action

[![A 19-second demo: a new idea is sorted into its category and, with two related ones, becomes a nexus whose plan Claude has written](docs/demo.png)](https://cdn.jsdelivr.net/gh/i3SK87/brain-ii@39472cf384ee3a54ff797f496ac8f1391aa9655f/docs/demo.mp4)

The full walkthrough, narrated (3:31):

[![A narrated walkthrough: from the first idea and a voice note to a network full of threads across categories, nexuses and a supernexus, zooming into a subcategory, Claude’s suggestions on a node, Develop with Claude Code, a supernexus absorbing a finished nexus, hiding categories and deleting](docs/demo-larga.png)](https://cdn.jsdelivr.net/gh/i3SK87/brain-ii@7dcf7854ec106afe2d04d3e7068735ec26593cd4/docs/demo-larga.mp4)

## Highlights

- **Jot things down without leaving what you're doing.** <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>N</kbd> opens the box from any program, even with the app hidden in the tray. Each idea fits in 140 characters, like a tweet.
- **Voice notes.** <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>G</kbd> records, Whisper turns it into text on your computer and Claude sums it up. If you say several things, you get one node for each.
- **A network that sorts itself.** Ideas are grouped into categories and subcategories, linked by threads and, when there's enough to go on, they form nexuses and supernexuses. The eye next to search hides categories, to see only your work ideas, say, without splitting the network.
- **Ideas from Claude when you ask for them.** A node's orange icon asks for three ideas to keep pulling on it. You pick the ones you want and they join the network.
- **From idea to code.** A nexus marked `</>` can be programmed, whether it's an app, a website, a script or a game: **Develop** sets up a folder with its plan and opens Claude Code in it. BRAIN II follows its progress and marks what's already built.
- **Reminders.** “Dentist on the 30th at 7” becomes a reminder that alerts you an hour before. With Google Calendar, the alert reaches your phone too.
- **From your phone.** With a Telegram bot of your own, whatever you send it (text, audio, photos or files) comes in as a node. Start a message with “?” to ask it about your network instead, and Claude answers in the chat.

<table>
  <tr>
    <td width="50%"><img src="docs/nexo.png" alt="A nexus in development: its plan written by Claude, its steps checked off as Claude Code builds them, and one of its nodes beside it"></td>
    <td width="50%"><img src="docs/nodo.png" alt="A node with Claude's three suggestions on its card and in the network"></td>
  </tr>
  <tr>
    <td align="center"><sub>A nexus in development: each step is checked off as Claude Code builds it</sub></td>
    <td align="center"><sub>Claude's suggestions for a node</sub></td>
  </tr>
</table>

## Download

| System | Download | Updates itself |
|---|---|---|
| **Windows 10 or 11** (64-bit) | [`BRAIN-II-x.y.z-Setup.exe`](https://github.com/i3SK87/brain-ii/releases/latest) | Yes |
| **Linux** (x86_64) | [AppImage or `.deb`](https://github.com/i3SK87/brain-ii-linux/releases/latest) | The AppImage does |

The Windows installer isn't signed, so the first time Windows SmartScreen may ask you to confirm (“More info” › “Run anyway”).

The app follows your system language (English or Spanish); you can change it in **Settings**.

## Letting the network think for itself

On its own, BRAIN II works as a notes app. For the network to grow by itself (sorting, linking, suggesting ideas and developing) it needs **Claude Code**, Claude in the terminal. Claude Desktop won't do. The first time you open the app, a walkthrough guides you and checks off each step as soon as you do it:

1. **A paid Claude account** (Pro, Max, Team or Enterprise). The free plan doesn't include Claude Code, and you don't need an API key.
2. **Install Claude Code.** In PowerShell, without admin rights:
   ```powershell
   irm https://claude.ai/install.ps1 | iex
   ```
3. **Sign in with your account.** In another PowerShell window, type `claude` and follow the steps in the browser.

BRAIN II uses the Claude Code session you already have on your computer. More details in the [official setup guide](https://code.claude.com/docs/en/setup).

In **Settings** you pick two models, each with its own effort: one for sorting, Haiku with low effort by default, and one for thinking, Sonnet with high effort by default. At the top you can see how much of your Claude account you've used in the 5-hour window and in the week.

## How it works

| | |
|---|---|
| **Node** | An idea: a `.md` file of up to 140 characters. Pin it with the pin, lock it with the padlock so it can't be deleted, and mark it as done. |
| **Category** | A topic, with its own color. Categories sit in circles around the skull, and inside each one the nodes about the same thing show up together as subcategories. |
| **Thread** | The line between two related nodes, with the reason written by Claude. |
| **Nexus** | A golden hexagon that brings several nodes together into something bigger, with a plan written by Claude. Anything you need to decide yourself shows up under “To decide”. |
| **Supernexus** | A bigger hexagon that brings together three or more nexuses that are pieces of the same whole. It only absorbs wrapped-up nexuses; the rest wait outside. |
| **Develop** | For nexuses marked `</>`: it creates the project folder, hands the plan to Claude Code and follows its milestones until you wrap it up. |

The illustrated guide (ⓘ, top right) explains it with drawings and lists every shortcut.

### Shortcuts

| Shortcut | What it does |
|---|---|
| <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>N</kbd> | Jot down a node, from any program |
| <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>G</kbd> | Record a voice note |
| <kbd>Ctrl</kbd>+<kbd>Enter</kbd> / <kbd>Shift</kbd>+<kbd>Enter</kbd> | Save / save and jot down another |
| <kbd>Ctrl</kbd>+<kbd>F</kbd> | Search nodes, categories and nexuses |
| <kbd>←</kbd> <kbd>→</kbd> | Go through the nodes in the same group |
| <kbd>Alt</kbd>+<kbd>←</kbd> <kbd>→</kbd> | Go back to the previous node or nexus, or forward to the next |
| <kbd>0</kbd> | Fit the whole network |
| `#Topic#` or `#Topic/Subtopic#` | At the start of an idea, choose its category yourself |

The global shortcuts can be changed in Settings.

## Your data

BRAIN II has no server: your nodes are stored on your computer, in `%APPDATA%\BRAIN II`, and only leave it for the services you turn on.

- **Claude**, if it's turned on in Settings. To sort, summarize and weave the network, Claude Code sends Anthropic the nodes it needs.
- **Google Calendar**, only if you connect it. BRAIN II asks for the narrowest permission there is, `calendar.app.created`, which only lets it create calendars and touch the ones it created. It can't see your other calendars or anything else in your account. It uploads the text, day and time of your reminders and of the nodes that say when, with the alerts you've set, and nothing else. The permission is stored encrypted with your Windows user. When you disconnect, BRAIN II revokes it; the “BRAIN II” calendar stays in your account until you delete it.
- **Telegram**, only if you connect a bot of your own (its token comes from @BotFather):
  - BRAIN II asks Telegram for new messages, and every text message in your chat becomes a node.
  - Only the chat that sends the six-digit code shown in Settings when connecting counts; any other is ignored.
  - Audio messages are turned into text on your PC with Whisper, and the audio isn't kept.
  - Photos and files (up to 20 MB, Telegram's limit for bots) are saved with the node in `ideas/adjuntos/`.
  - Every new nexus is sent to the same chat, with its title and a summary.
  - A message that starts with “?” is a question, not a node: to answer it, Claude Code sends Anthropic your network (nodes and nexuses) along with the question, and the answer goes back to the chat.
  - Messages come in while BRAIN II is open. With the PC off, Telegram keeps them for about 24 hours.
  - The token is stored encrypted with your Windows user.
- None of this data is shared with anyone else.
- If a data file can't be read, BRAIN II doesn't write over it: it sets it aside as is (`x.json.roto-fecha`) and tells you when it opens. A copy of BRAIN II older than the last one that opened your data won't open it, and asks you to install the latest.
- Anything you delete spends 24 hours in the trash before it's gone for good. A voice note that couldn't be turned into text isn't lost: its audio stays attached to a note.

## Development

Electron 43, React 19 and TypeScript, built with electron-vite.

```sh
npm install
npm run dev     # the app in development mode
npm test        # the tests
npm run textos  # strings still missing an English translation
npm run dist    # the Windows installer, in release/
```

The Linux version is built on GitHub Actions (the **Linux** workflow, run by hand) and published at [i3SK87/brain-ii-linux](https://github.com/i3SK87/brain-ii-linux). New Windows versions are published as *releases* of this repository, and the app updates itself from there.

The code, its comments and the data folders are in Spanish. Translations work gettext-style: the key is the Spanish text, `t('Nueva nota')`, and `src/shared/i18n/en/` holds the English.

| Folder | What's in it |
|---|---|
| `src/main` | The main process: data, Claude Code, voice, Telegram, Google Calendar and updates |
| `src/renderer` | The interface: the network, the cards, the jot-down box and the recording pill |
| `src/shared` | What both share: types, the network layout, dates and languages (`i18n`) |
| `test` | The tests, without Electron |

## Credits

The skull in the middle is rendered in Blender from [BodyParts3D](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/desc.html), © The Database Center for Life Science, licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/): its skull bones and teeth, joined and given a glass look, with the tooth roots removed, the nasal spine lowered and the jaw slightly open. The animation is at 574 × 585 (`src/renderer/src/recursos/calavera.webp`).

The typeface is [JetBrains Mono](https://www.jetbrains.com/lp/mono/) (OFL license) and many of the icons are from [Lucide](https://lucide.dev) (ISC license).

## License

[PolyForm Noncommercial 1.0.0](LICENSE.md): the source code is available, and you can use it, change it and share it for any noncommercial purpose. For commercial use, open an issue to ask for permission. The skull, the typeface and the icons keep their own licenses, listed in the credits.
