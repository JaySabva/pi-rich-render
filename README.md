# Rich Render for Pi

Personal, private package. Not affiliated with any company.

A pre-release, display-only renderer extension for **stock Pi**, tested against Pi 1.7.0. No modified Pi build is required. It uses private rendering interfaces, so compatibility must be checked when upgrading Pi.

**Publication is blocked intentionally:** the maintainer still needs to select a license and approve the release. See [RELEASE_CHECKLIST.md](RELEASE_CHECKLIST.md).

## Install or try locally

From a source checkout, install the runtime dependency without lifecycle scripts:

```sh
npm ci --ignore-scripts --omit=dev --omit=peer
pi -e ./index.ts
```

For a persistent local installation, use `pi install /absolute/path/to/checkout` after installing its runtime dependency. Do not enable two copies or combine it with another assistant renderer.

If this directory is already under `~/.pi/agent/extensions/`, Pi discovers it automatically. In ordinary Pi, run:

```text
/reload
/rich-render preview
```

Or restart ordinary `pi`. The preview picker has 27 examples and makes no model requests. Selected examples use a bounded, scrollable viewport. Use your configured selection up/down or page keys to scroll, and confirm/cancel keys to close. Mouse-wheel scrolling is also supported in fullscreen mode.

Commands:

| Command | Purpose |
| --- | --- |
| `/rich-render status` | Show availability and the latest renderer error, if any |
| `/rich-render off` | Use native styling; keep the terminal-control filter active |
| `/rich-render on` | Enable rich block rendering again |
| `/rich-render preview` | Browse Markdown, code, tables, callouts and diagram examples |
| `/rich-render copy` | Choose original code from the most recent assistant response containing code in the active branch |

Copying uses Pi's clipboard helper and excludes fences, panel labels and wrapping. It deliberately copies original code, not display-redacted or sanitized text. Selecting text directly in the terminal still copies the displayed layout. There are no clickable copy buttons yet. Clipboard and preview commands are TUI-only; pending pickers stop acting after a session replacement.

On/off is runtime state, not a saved setting. Restarting or reloading defaults to on. After updating `.mjs` helper files, restart Pi rather than relying on `/reload`, because Node may retain imported helper modules.

## What is implemented

- **Markdown:** Pi's parser, inline styling, links, nested lists, task lists, quotes, rules, HTML-comment handling and Unicode math approximation. Headings display without Markdown hash markers.
- **Code:** neutral themed panels, language headers, existing Pi highlighting, indentation, blank lines and width-aware hard wrapping. Extremely long individual lines use Pi's standard wrapper. A one-column terminal substitutes a replacement glyph for a grapheme that physically needs two columns.
- **Tables:** rounded grid borders, left/center/right alignment, Unicode-aware sizing and labelled rows when a grid is too narrow.
- **Callouts:** NOTE, TIP, IMPORTANT, WARNING and CAUTION, with nested blocks and inline formatting. Unrecognised markers retain native quote rendering.
- **Diagrams:** local Mermaid rendering through pinned `lovely-mermaid@0.3.3`: flowchart, sequence, state, class, ER, pie, mindmap, timeline and git graph. Unsupported syntax, parse warnings, incomplete fences, excessive input or insufficient width fall back to a code panel showing source.
- **Streaming:** Pi keeps parsed/rendered block caches. Completed blocks and highlighting survive appended text and width changes. The adapter invalidates affected message caches when streaming ends, so final-only diagrams update correctly.
- **Themes and resizing:** native invalidation redraws existing blocks using the active theme and available width.

Pi's existing Markdown display transformers are preserved and run before our block renderers. Its built-in Mermaid transformer may already have rendered a top-level diagram; those results stay intact. Our engine handles remaining Mermaid blocks, including nested ones, and respects Pi's `markdown.mermaid` mode.

This is not an HTML/CSS renderer or complete Mermaid implementation. Formula images, arbitrary diagram formats and graphical widgets are not part of this version.

## Runtime integration and safety

`adapter.mjs` is the only production file accessing private Pi rendering internals. It wraps `AssistantMessageComponent.updateContent`, then decorates only direct assistant-text Markdown instances. It does not change user messages, thinking blocks or tool output. It does not replace Pi's parser or stream machinery.

Private method access includes Markdown's token/inline rendering methods, theme and block highlighting cache. Pi does not guarantee these internals will remain compatible. Shape checks and rendering-error fallback retain native presentation when our renderer cannot run. A known active `pi-better-render` patch or duplicate adapter is refused; do not combine assistant renderer extensions.

Disabling changes display only. Shutdown restores original method descriptors only when the methods are still ours. One failing instance cleanup does not prevent the remaining instances and prototype from being restored. If another extension wraps a method after us, we leave its wrapper intact and deactivate ours inside the chain rather than overwrite its work. Conflicting wrappers can still require a restart.

Decorated assistant-text output permits SGR styling and OSC 8 hyperlinks, but removes other terminal protocols, including OSC 52 clipboard commands, cursor controls and raw inline-image protocols. Filtering happens after token rendering, including entity decoding, and remains active in native-style mode and block-renderer fallback. Original messages and explicitly copied source are unchanged. Trusted Markdown transformers still receive the original source and retain normal Markdown, color and hyperlink output.

This is **not a global terminal sanitizer or sandbox**. User messages, thinking and tool output remain native; unsupported host layouts may fall back without this guard. Other extensions can bypass the adapter. Native image components outside assistant Markdown are unaffected. SGR styles, hyperlinks and rich-text presentation can still be misleading; this filter is not a phishing defense.

The extension does not mutate response objects, persisted sessions, model context, permissions or search settings. It does not change files in Pi's managed installation. There are no model requests, browser processes, formula/font downloads or network requests at rendering time. The only runtime dependency is the pinned, zero-dependency terminal diagram library. Code copying writes to the clipboard only after the user invokes the command and chooses a block.

## Source layout

- `index.ts`: extension lifecycle and public UI/clipboard commands; receives Pi's own modules.
- `adapter.mjs`: version-sensitive runtime integration, cache invalidation and cleanup.
- `renderer.mjs`: headings, code panels and callouts.
- `tables.mjs`: responsive tables.
- `diagrams.mjs`: local Mermaid rendering and conservative fallback.
- `preview.mjs`: examples and iterative original-code extraction.
- `screen.mjs`: bounded preview and configurable navigation using native ScrollView state.
- `copy.mjs`: session-safe, user-initiated clipboard flow.
- `terminal-safety.mjs`: typed token-output control allowlist; preserves native SGR/OSC 8 without mutating cached arrays.
- `scripts/`: portable host resolution and reproducible syntax/type checks.
- `test/`: unit tests using real Pi classes and its extension loader, in-memory UI/session fixtures, streaming-prefix checks and headless terminal-cell assertions.
- `.github/workflows/check.yml`: proposed Node/OS test matrix, with pinned actions and host version.

This is an independent implementation built on Pi's native components and utilities, not copied from `pi-better-render`.

## Development and tests

```sh
cd /path/to/checkout
npm ci --ignore-scripts --omit=peer
npm run check
npm test
```

Pi supplies the host packages; they are optional peers and must not be bundled or installed as duplicate runtime dependencies. Installation enables no dependency lifecycle scripts.

Checks and tests first honor `PI_RICH_RENDER_HOST`, then resolve locally installed Pi peers, then try the managed installation under `~/.pi/agent/install/`. The override must name a `node_modules` directory containing both `@earendil-works/pi-tui` and `@earendil-works/pi-coding-agent`; it does not require a managed install or home-directory files.

`npm run check` checks JavaScript syntax and strictly type-checks the TypeScript entry point against the selected host's declarations. The terminal-safety helper also opts into strict checking through JSDoc. Other JavaScript helpers are covered by syntax and behavioral tests, not a claim of complete static typing. Clipboard success/failure paths are tested with an injected clipboard function; tests do not write to the OS clipboard. Tests make no real model requests and change no user settings. No integration or end-to-end suites are included.

Local verification used Pi 1.7.0 on macOS with Node 26. The CI matrix is configured for additional Node/OS combinations but is not evidence that those jobs have run. Live regular/fullscreen terminal review and OS clipboard checks remain required before release. Multiple independent TUI sessions sharing one process are not supported: the prototype adapter is process-global.

The package uses an explicit runtime-file allowlist; tests, development tools, dependencies and local artifacts are excluded from the npm tarball. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for dependency licensing and [RELEASE_CHECKLIST.md](RELEASE_CHECKLIST.md) for publication prerequisites.
