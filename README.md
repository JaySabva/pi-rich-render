<h1 align="center">Rich Render for Pi</h1>

<p align="center">Readable assistant responses, right in your terminal.</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@jaysabva/pi-rich-render"><img src="https://img.shields.io/npm/v/@jaysabva/pi-rich-render" alt="npm version"></a>
  <a href="https://github.com/JaySabva/pi-rich-render/blob/main/LICENSE"><img src="https://img.shields.io/badge/license-MIT-438778" alt="MIT license"></a>
  <img src="https://img.shields.io/badge/Node.js-22.19%2B-339933" alt="Node.js 22.19 or newer">
</p>

<p align="center">
  <a href="#install">Install</a> ·
  <a href="#features">Features</a> ·
  <a href="#commands">Commands</a> ·
  <a href="#troubleshooting">Troubleshooting</a>
</p>

Rich Render is an independently maintained extension for [Pi](https://github.com/earendil-works/pi) that makes assistant responses easier to read in the terminal. It adds code panels, responsive tables, callouts and local Mermaid diagrams while preserving Pi's Markdown parser and the original response.

## Install

You need Node.js 22.19.0 or later and Pi. Rich Render has been tested with stock Pi 1.7.0. It uses private Pi rendering interfaces, so check compatibility when upgrading Pi.

```sh
pi install npm:@jaysabva/pi-rich-render
```

Restart Pi or run `/reload`, then open the interactive preview:

```text
/rich-render preview
```

Use your configured selection and page keys to browse the preview. Mouse-wheel scrolling is supported in fullscreen mode. The preview makes no model requests.

## Features

- **Markdown:** headings, lists, quotes, links and inline styling using Pi's parser.
- **Code panels:** language labels, syntax highlighting, indentation and width-aware wrapping.
- **Responsive tables:** aligned columns and a labelled layout for narrow terminals.
- **Callouts:** NOTE, TIP, IMPORTANT, WARNING and CAUTION blocks.
- **Mermaid diagrams:** local rendering for supported flowcharts, sequence, state, class, ER, pie, mindmap, timeline and git graphs. Unsupported or incomplete diagrams fall back to source code.
- **Themes and streaming:** layouts update with the terminal width and active theme as responses arrive.

Rich Render changes the display only. It does not change stored messages or model context. Diagram rendering runs locally and makes no network requests.

## Commands

Run these commands inside Pi:

| Command | Purpose |
| --- | --- |
| `/rich-render status` | Show renderer availability and the latest error. |
| `/rich-render off` | Switch to native styling. |
| `/rich-render on` | Restore rich rendering. |
| `/rich-render preview` | Browse rendering examples. |
| `/rich-render copy` | Copy a code block from the most recent assistant response containing code in the active branch. |

The copy command uses Pi's clipboard helper and copies the **original code**, without fences or display formatting. It can therefore include content or control characters removed from the display. Preview and copy require Pi's interactive terminal UI. On/off state lasts for the current runtime; restarting or reloading enables rich rendering again.

## Compatibility and safety

Use one assistant renderer at a time. Rich Render detects a duplicate adapter and a known `pi-better-render` conflict. If another renderer conflicts, disable it and restart Pi. Multiple independent Pi terminal sessions in the same process are not supported.

Rich Render filters terminal control sequences in decorated assistant text, retaining styling and hyperlinks while removing controls such as OSC 52 clipboard commands. The filter also remains active when rich styling is switched off. It does **not** cover user messages, thinking, tool output, unsupported host layouts or output from other extensions, and is not a general terminal sandbox.

## Troubleshooting

- **The extension does not load:** Check `node --version` and your Pi version, then restart Pi. If the command is available, run `/rich-render status` for details.
- **Output looks different after a Pi upgrade:** Private Pi interfaces can change. Check for an updated extension and use `/rich-render off` if needed.
- **Diagrams show as code:** Some Mermaid syntax, incomplete diagrams or narrow terminals fall back to the source. Pi's own Mermaid setting can also affect rendering.
- **The clipboard command fails:** Check that Pi's clipboard helper works in your terminal environment. The command reports clipboard errors in Pi.
- **Another renderer is active:** Disable the other assistant renderer and restart Pi.

Report reproducible problems through [GitHub Issues](https://github.com/JaySabva/pi-rich-render/issues). Include your Pi and Node versions, operating system, terminal, and steps to reproduce; remove sensitive content from examples.

## Contributing

Bug reports, documentation improvements and fixes are welcome. For a source checkout, install dependencies with `npm ci --ignore-scripts --omit=peer`, then run `npm run check` and `npm test`. The checks require the Pi host packages: set `PI_RICH_RENDER_HOST` to a `node_modules` directory containing both `@earendil-works/pi-coding-agent` and `@earendil-works/pi-tui`, or use a supported local Pi installation. See the [release checklist](https://github.com/JaySabva/pi-rich-render/blob/main/RELEASE_CHECKLIST.md) for maintainer checks.

## License and credits

[MIT](https://github.com/JaySabva/pi-rich-render/blob/main/LICENSE) © 2026 Jay Sabva. Rich Render uses [lovely-mermaid](https://github.com/xl0/lovely-mermaid) for terminal diagrams. See [third-party notices](https://github.com/JaySabva/pi-rich-render/blob/main/THIRD_PARTY_NOTICES.md) for dependency licensing.
