import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { SAMPLES } from '../preview.mjs';
import { AssistantMessageComponent, host, KeybindingsManager, loadExtensions, message, themeModule } from './host.mjs';

let extension;
let runtime;
let context;
let notifications;
let selections;
let screens;
let choose;
let closes;
let branch;
let baseline;

async function emit(type) {
  for (const handler of extension.handlers.get(type) ?? []) await handler({ type, reason: 'startup' }, context);
}
async function command(action) {
  await extension.commands.get('rich-render').handler(action, context);
}

beforeEach(async () => {
  themeModule.initTheme('dark');
  baseline = AssistantMessageComponent.prototype.updateContent;
  const loaded = await loadExtensions([fileURLToPath(new URL('../index.ts', import.meta.url))], process.cwd());
  assert.deepEqual(loaded.errors, []);
  [extension] = loaded.extensions;
  runtime = loaded.runtime;
  runtime.getSettings = () => ({ markdown: { mermaid: 'streaming' } });
  notifications = [];
  selections = [];
  screens = [];
  branch = [];
  closes = 0;
  choose = undefined;
  const tui = { terminal: { rows: 24, columns: 80 }, invalidate() {}, requestRender() {} };
  context = {
    mode: 'tui', hasUI: true,
    sessionManager: { getBranch: () => branch },
    ui: {
      get theme() { return themeModule.theme; },
      notify: (text, level) => notifications.push({ text, level }),
      setWidget: (_key, factory) => { if (factory) factory(tui); },
      select: async (title, options) => {
        selections.push({ title, options });
        return choose?.(options);
      },
      custom: async (factory) => {
        screens.push(await factory(tui, themeModule.theme, new KeybindingsManager(), () => { closes++; }));
      },
    },
  };
});
afterEach(async () => {
  await emit('session_shutdown');
  assert.equal(AssistantMessageComponent.prototype.updateContent, baseline);
});

describe('extension loading and commands', () => {
  it('loads with the stock Pi loader and installs only for TUI sessions', async () => {
    context.mode = 'print';
    await emit('session_start');
    assert.equal(AssistantMessageComponent.prototype.updateContent, baseline);
    context.mode = 'tui';
    await emit('session_start');
    assert.notEqual(AssistantMessageComponent.prototype.updateContent, baseline);
    assert.deepEqual(notifications, []);
  });

  it('toggles native rendering without changing messages or settings', async () => {
    await emit('session_start');
    const original = message('```ts\nconst x = 1;\n```');
    const snapshot = structuredClone(original);
    const component = new AssistantMessageComponent(original);
    const render = () => component.render(80).map(host.stripTerminalSequences).join('\n');
    assert.doesNotMatch(render(), /```/);
    await command('off');
    component.invalidate();
    assert.match(render(), /```ts/);
    await command('on');
    component.invalidate();
    assert.doesNotMatch(render(), /```/);
    assert.deepEqual(original, snapshot);
    assert.deepEqual(runtime.getSettings(), { markdown: { mermaid: 'streaming' } });
  });

  it('offers every preview and closes with configured keys without creating transcript entries', async () => {
    await emit('session_start');
    for (const sample of SAMPLES) {
      choose = (options) => options.find((title) => title === sample.title);
      await command('preview');
      assert.equal(selections.at(-1).options.length, SAMPLES.length);
      const component = screens.at(-1);
      assert.ok(component);
      for (const width of [20, 40, 80]) {
        for (const line of component.render(width)) assert.ok(host.visibleWidth(line) <= width, sample.title);
      }
      component.handleInput('\r');
    }
    assert.equal(closes, SAMPLES.length);
    assert.deepEqual(branch, []);
    assert.deepEqual(notifications.filter((entry) => entry.level === 'warning'), []);
  });

  it('supports cancelling the preview picker', async () => {
    await emit('session_start');
    await command('preview');
    assert.equal(selections.length, 1);
    assert.equal(screens.length, 0);
  });

  it('offers original assistant code from the active branch and permits cancelling copy', async () => {
    await emit('session_start');
    branch = [
      { type: 'message', message: { role: 'user', content: '```sh\nnever copy user content\n```' } },
      { type: 'message', message: message('```ts\n\tconst value = 1;\n```') },
      { type: 'message', message: message('No code in this follow-up.') },
    ];
    const snapshot = structuredClone(branch);
    await command('copy');
    assert.equal(selections.at(-1).title, 'Copy original code');
    assert.match(selections.at(-1).options[0], /const value = 1/);
    assert.equal(selections.at(-1).options.length, 1);
    assert.deepEqual(branch, snapshot);
  });

  it('reports no available code, status and invalid commands clearly', async () => {
    await emit('session_start');
    await command('copy');
    assert.match(notifications.at(-1).text, /No assistant code blocks/);
    await command('status');
    assert.match(notifications.at(-1).text, /Rich renderer: on/);
    await command('bogus');
    assert.match(notifications.at(-1).text, /Usage:/);
  });

  it('does not disable an installed renderer on a duplicate start notification', async () => {
    await emit('session_start');
    const installed = AssistantMessageComponent.prototype.updateContent;
    await emit('session_start');
    assert.equal(AssistantMessageComponent.prototype.updateContent, installed);
    assert.deepEqual(notifications, []);
  });

  it('does not open a stale preview after session replacement during selection', async () => {
    await emit('session_start');
    choose = async (options) => {
      await emit('session_shutdown');
      await emit('session_start');
      return options[0];
    };
    await command('preview');
    assert.equal(screens.length, 0);
  });

  it('does not read code or access the clipboard outside TUI mode', async () => {
    await emit('session_start');
    context.mode = 'rpc';
    context.sessionManager.getBranch = () => { throw new Error('must not read the branch'); };
    await command('copy');
    assert.equal(selections.length, 0);
    assert.match(notifications.at(-1).text, /requires interactive mode/);
  });

  it('does not crash if deferred renderer diagnostics reach a closed UI', async () => {
    await emit('session_start');
    Object.defineProperty(context.ui, 'theme', { get() { throw new Error('theme unavailable'); } });
    context.ui.notify = () => { throw new Error('closed UI'); };
    const component = new AssistantMessageComponent(message('```ts\nconst x = 1;\n```'));
    assert.doesNotThrow(() => component.render(80));
    await new Promise(setImmediate);
  });

  it('uninstalls on shutdown and installs cleanly for a replacement session', async () => {
    await emit('session_start');
    await emit('session_shutdown');
    assert.equal(AssistantMessageComponent.prototype.updateContent, baseline);
    await emit('session_start');
    assert.notEqual(AssistantMessageComponent.prototype.updateContent, baseline);
  });
});
