import { AssistantMessageComponent, copyToClipboard, type ExtensionAPI, getMarkdownTheme, VERSION } from '@earendil-works/pi-coding-agent';
import * as host from '@earendil-works/pi-tui';
import type { TUI } from '@earendil-works/pi-tui';
import { installAdapter } from './adapter.mjs';
import { createBlockRenderer } from './renderer.mjs';
import { SAMPLES } from './preview.mjs';
import { copyOriginalCode } from './copy.mjs';
import { createPreviewScreen } from './screen.mjs';
import { createLineSanitizer } from './terminal-safety.mjs';

export default function richRender(pi: ExtensionAPI): void {
  let controller: ReturnType<typeof installAdapter> | undefined;
  let tui: TUI | undefined;
  let enabled = true;
  let sessionActive = false;
  let generation = 0;
  let failure: string | undefined;
  const parser = new host.Marked();
  const renderBlock = createBlockRenderer(host);
  const errorText = (error: unknown): string => host.replaceControlCharacters(error instanceof Error ? error.message : String(error));

  function refresh(): void {
    controller?.invalidate();
    tui?.invalidate();
    tui?.requestRender();
  }

  function stop(): void {
    generation++;
    sessionActive = false;
    const previous = controller;
    controller = undefined;
    tui = undefined;
    try { previous?.dispose(); }
    catch (error) { failure = errorText(error); }
  }

  pi.on('session_start', (_event, ctx) => {
    if (ctx.mode !== 'tui') { stop(); return; }
    if (sessionActive) return;
    sessionActive = true;
    failure = undefined;
    const current = ++generation;
    try {
      controller = installAdapter({
        AssistantMessageComponent,
        Markdown: host.Markdown,
        renderBlock,
        sanitizeLines: createLineSanitizer(host),
        isEnabled: () => enabled,
        getTheme: () => ctx.ui.theme,
        getMermaidMode: () => pi.getSettings().markdown?.mermaid ?? 'streaming',
        onError: (message: string) => {
          failure = errorText(message);
          // A renderer must not mutate the TUI while a frame is being built.
          queueMicrotask(() => {
            if (sessionActive && generation === current && controller?.status().active) {
              try { ctx.ui.notify(`Rich renderer: ${failure}`, 'warning'); }
              catch { /* The UI may have closed before the deferred diagnostic runs. */ }
            }
          });
        },
      });
      const key = 'rich-render:probe';
      ctx.ui.setWidget(key, (instance) => {
        tui = instance;
        return new host.Container();
      });
      ctx.ui.setWidget(key, undefined);
      refresh();
    } catch (error) {
      const previous = controller;
      controller = undefined;
      tui = undefined;
      try { previous?.dispose(); }
      finally { failure = errorText(error); }
      ctx.ui.notify(`Rich renderer unavailable: ${failure}`, 'warning');
    }
  });

  pi.on('session_shutdown', stop);

  pi.registerCommand('rich-render', {
    description: 'Rich display: status | on | off | preview | copy',
    getArgumentCompletions: (prefix) => ['status', 'on', 'off', 'preview', 'copy']
      .filter((value) => value.startsWith(prefix.trim())).map((value) => ({ value, label: value })),
    handler: async (args, ctx) => {
      if (ctx.mode !== 'tui') {
        ctx.ui.notify('Rich rendering requires interactive mode.', 'error');
        return;
      }
      const started = generation;
      const isCurrent = (): boolean => sessionActive && generation === started;
      if (!isCurrent()) return;
      const action = args.trim() || 'status';
      if (action === 'copy') {
        await copyOriginalCode({ parser, ctx, host, copy: copyToClipboard, isCurrent });
        return;
      }
      if (action === 'on' || action === 'off') {
        if (!controller) {
          ctx.ui.notify(`Rich renderer unavailable: ${failure ?? 'not initialized'}`, 'warning');
          return;
        }
        enabled = action === 'on';
        refresh();
        ctx.ui.notify(`Rich renderer ${enabled ? 'on' : 'off'}.`, 'info');
        return;
      }
      if (action === 'preview') {
        const owner = controller;
        if (!owner) {
          ctx.ui.notify(`Rich renderer unavailable: ${failure ?? 'not initialized'}`, 'warning');
          return;
        }
        const selected = await ctx.ui.select('Rich renderer examples', SAMPLES.map((sample) => sample.title));
        if (!isCurrent()) return;
        const sample = SAMPLES.find((item) => item.title === selected);
        if (!sample) return;
        await ctx.ui.custom<void>((instance, _theme, keybindings, done) => {
          if (!isCurrent()) { done(); return new host.Container(); }
          const markdown = new host.Markdown(sample.markdown, 0, 0, getMarkdownTheme());
          owner.decorate(markdown);
          return createPreviewScreen({ host, markdown, tui: instance, keybindings, getTheme: () => ctx.ui.theme, done });
        }, { blocked: { kind: 'question', message: 'Rich renderer preview' } });
        return;
      }
      if (action !== 'status') {
        ctx.ui.notify('Usage: /rich-render status|on|off|preview|copy', 'warning');
        return;
      }
      const status = controller?.status();
      ctx.ui.notify(`Rich renderer: ${status?.active ? enabled ? 'on' : 'off' : 'unavailable'} · Pi ${VERSION} · ${status?.decorated ?? 0} Markdown blocks\n${failure ?? 'Display only; no transcript or model-context changes.'}`, 'info');
    },
  });
}
