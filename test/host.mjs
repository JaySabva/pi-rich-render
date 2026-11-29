import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { installAdapter } from '../adapter.mjs';
import { createBlockRenderer } from '../renderer.mjs';
import { createLineSanitizer } from '../terminal-safety.mjs';
import { resolvePiHost } from '../scripts/resolve-host.mjs';

// Headless tests must exercise attributes, not silently disable Chalk's bold/italic output.
process.env.FORCE_COLOR = '3';
process.env.PI_OFFLINE = '1';
export const hostRoots = await resolvePiHost();
const load = (name, file) => import(pathToFileURL(join(name === 'pi-tui' ? hostRoots.tui : hostRoots.agent, 'dist', file)).href);
export const host = await load('pi-tui', 'index.js');
export const { AssistantMessageComponent } = await load('pi-coding-agent', 'modes/interactive/components/assistant-message.js');
export const { UserMessageComponent } = await load('pi-coding-agent', 'modes/interactive/components/user-message.js');
export const themeModule = await load('pi-coding-agent', 'modes/interactive/theme/theme.js');
export const { loadExtensions, createExtensionRuntime } = await load('pi-coding-agent', 'core/extensions/loader.js');
export const { createEventBus } = await load('pi-coding-agent', 'core/event-bus.js');
export const { KeybindingsManager } = await load('pi-coding-agent', 'core/keybindings.js');

export function makeHarness(options = {}) {
  themeModule.initTheme(options.theme ?? 'dark');
  const errors = [];
  let enabled = true;
  const controller = installAdapter({
    AssistantMessageComponent,
    Markdown: host.Markdown,
    renderBlock: options.renderBlock ?? createBlockRenderer(host),
    sanitizeLines: createLineSanitizer(host),
    isEnabled: () => enabled,
    getTheme: () => themeModule.theme,
    getMermaidMode: () => options.mermaidMode ?? 'streaming',
    onError: (message) => errors.push(message),
  });
  return {
    controller,
    errors,
    setEnabled(value) { enabled = value; controller.invalidate(); },
    markdown(source, padding = 0, transform) {
      return controller.decorate(new host.Markdown(source, padding, 0, themeModule.getMarkdownTheme(), undefined, { transform }));
    },
    text(source, width = 80) {
      return this.markdown(source).render(width).map(host.stripTerminalSequences).join('\n');
    },
  };
}

export function message(content) {
  return {
    role: 'assistant',
    content: typeof content === 'string' ? [{ type: 'text', text: content }] : content,
    api: 'openai-completions', provider: 'test', model: 'test', timestamp: 0, stopReason: 'stop',
    usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, totalTokens: 0,
      cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } },
  };
}
