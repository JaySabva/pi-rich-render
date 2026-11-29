# Release checklist

The package remains `private: true` to prevent accidental npm publication. This is deliberate, not a completed public release.

## Maintainer decisions

- [ ] Confirm the public project/package name and ownership.
- [ ] Select a license for the original code; add `LICENSE` and the corresponding SPDX `license` field.
- [ ] Configure the repository/homepage, maintainers and a private security-reporting channel.
- [ ] Review `THIRD_PARTY_NOTICES.md` and dependency licenses for the intended distribution.
- [ ] Only after release approval, remove `private: true` and update the publication guard in `test/package.test.mjs`.

## Automated checks

- [ ] Run `npm ci --ignore-scripts --omit=peer` from a clean source checkout.
- [ ] Run `npm run check` against the supported Pi host.
- [ ] Run `npm test`, including the headless terminal and streaming-prefix regressions.
- [ ] Run `npm audit` and inspect findings; an empty advisory report is not a security guarantee.
- [ ] Inspect `npm pack --dry-run --ignore-scripts --json`: only intended runtime files/docs should be included.
- [ ] Obtain successful results from `.github/workflows/check.yml`. Configuring a CI matrix does not mean it has passed.

## Manual checks that unit tests do not replace

- [ ] Verify regular and fullscreen modes in a real terminal on supported operating systems.
- [ ] Resize, scroll the preview, change themes, abort streaming, reload extensions and switch sessions.
- [ ] Test real clipboard success and failure. Unit tests inject a fake clipboard; they never write to the user's clipboard.
- [ ] Verify hyperlinks, terminal font/grapheme widths and diagram fallback visually.
- [ ] Test a new Pi release before listing it as supported. Private rendering fields may change without notice.
- [ ] Confirm that another assistant renderer is not enabled simultaneously.
- [ ] Review terminal-control filtering scope: only decorated assistant text is covered, not native thinking, user messages or tool output. Do not market it as a Pi-wide security fix.

Multiple independent TUI sessions in the same process are outside the supported scope because the adapter replaces a process-global prototype method. No audit or test suite establishes that this extension is free of all bugs.
