# Historical pre-release audit

This document records a point-in-time audit, not the current release status. Package metadata and release decisions have changed since this review.

## Outcome

Verified defects were fixed and regression-tested. This is a pre-release implementation, not a claim that the code is free of all bugs. At the time of this audit, publication was blocked pending licensing and release decisions.

Scope: this extension and its packaging, tested against stock Pi 1.7.0 on macOS arm64 with Node 26.13.0. Managed Pi source files, permissions, search settings and stored sessions were not modified.

## Findings and fixes

| Finding | Impact | Resolution |
| --- | --- | --- |
| Terminal-control pass-through inherited from native Markdown | Raw OSC 52 text could reach terminal output; a supporting terminal could change the clipboard. The issue was reproduced in a headless parser, not against the OS clipboard. | Added a typed token-output allowlist permitting SGR styling and OSC 8 links only. It covers decorated assistant text, entity-decoded content, incomplete streaming, native-style mode and block-renderer fallback. |
| Cleanup stopped after one invalidation failure | A failing Markdown instance could prevent prototype/ownership restoration, breaking subsequent loads. | Isolated cleanup operations, restored property descriptors/inherited methods, rolled back failed installations and prevented decoration after disposal. Later extensions' wrappers are not overwritten. |
| Wrapped table-cell attributes leaked | Bold/italic could affect borders or the adjacent column. | Reset cell attributes after wrapping, then restore enclosing inline context. Headless terminal-cell assertions cover ordinary and quoted tables. |
| Pending commands outlived their session | A stale picker could open an obsolete preview or initiate an unintended clipboard operation. | Added generation guards, TUI-only access and guarded deferred diagnostics. In-flight clipboard requests cannot be cancelled after they have started; late notifications are suppressed. |
| Preview was not bounded/scrollable | Tall examples were difficult to inspect on small terminals. | Added a native ScrollView viewport, resize clamping, configurable navigation, wheel handling and close-key idempotence. Ctrl+J navigation follows native SelectList precedence over its LF/Enter alias. |
| Developer checks depended on managed-home metadata | An explicit host override was insufficient for developers without a managed installation. | Added portable host resolution, independent override tests and a TypeScript CLI-based checker. |
| Release packaging lacked explicit controls | Missing release/licensing decisions and no reviewed artifact boundary. | Added a publish-file allowlist, package graph checks, dependency notices, release checklist and a pinned/read-only CI workflow. At the time, publication remained disabled. |

Original response objects and exact transformer input are preserved. Original-code copying intentionally retains original bytes, including controls removed from display; the clipboard tests use an injected function, never the OS clipboard.

## Verification

A clean temporary source copy was installed with:

```sh
npm ci --ignore-scripts --omit=peer --no-audit --no-fund
```

With an isolated HOME and an explicit `PI_RICH_RENDER_HOST`:

```sh
npm run check
node --test --experimental-test-coverage \
  --test-coverage-include='*.mjs' --test-coverage-include='index.ts' \
  --test-coverage-exclude='test/**' test/*.test.mjs
```

Results:

- **88 unit tests passed**, with no failures or skips.
- JavaScript syntax checks, strict entry-point type checking and the terminal-safety helper's opt-in JSDoc checking passed.
- Measured runtime coverage: **99.34% lines, 91.47% branches, 94.69% functions**. This is Node/V8 coverage over the selected runtime files, excluding tests, developer scripts and host/dependency code; it is not a correctness proof.
- Every streaming prefix of the 27-example corpus rendered within widths 8, 40 and 80 without reported renderer failures.
- Headless terminal tests verified cell attributes and intercepted clipboard-control sequences without using a real terminal clipboard. A deterministic malformed-control corpus also passed the sanitizer's idempotence checks.
- A second clean install with `--omit=dev --omit=peer --ignore-scripts` installed only `lovely-mermaid@0.3.3`.
- `npm audit --ignore-scripts --json`: **zero known advisories**, including development dependencies, at review time.
- `npm pack --dry-run --ignore-scripts --json`: **13 intended files**, no bundled dependencies, tests, developer tools or local artifacts. No package was published.

Only unit suites and packaging/dependency checks were run; no model requests, integration/system/end-to-end suites or OS clipboard success tests were run.

## Remaining release risks

1. **License and metadata (historical).** These decisions were outstanding at the time of the audit.
2. **Run CI.** The configured Node 22.19/24/26 and macOS/Linux/Windows matrix has not been executed remotely. Local results cover only the environment above.
3. **Perform real-terminal and clipboard checks.** Font/grapheme behavior, regular/fullscreen interaction and OS clipboard availability are not established by headless tests.
4. **Private Pi interfaces remain a compatibility risk.** Shape checks cannot detect every semantic change. Retest before supporting another Pi release.
5. **Terminal filtering is not Pi-wide.** User messages, thinking, tool output, unsupported layouts and other extensions remain outside its scope. Raw inline-image protocols within decorated assistant Markdown are intentionally blocked; native image components elsewhere are unaffected. SGR/links can still mislead, so this is not a sandbox or phishing defense.
6. **Multiple independent TUI sessions in one process are unsupported.** The adapter replaces a process-global prototype method.

Restart Pi after these helper-module changes; `/reload` alone may retain cached `.mjs` implementations.
