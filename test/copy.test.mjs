import assert from 'node:assert/strict';
import { it } from 'node:test';
import { copyOriginalCode } from '../copy.mjs';
import { collectCodeBlocks } from '../preview.mjs';
import { host, message } from './host.mjs';

function fixture() {
  let current = true;
  const calls = [];
  const notifications = [];
  const parser = new host.Marked();
  const raw = '\tconst x = 1;\n\n  return x;';
  const ctx = {
    mode: 'tui',
    sessionManager: { getBranch: () => [{ type: 'message', message: message('```ts\n' + raw + '\n```') }] },
    ui: {
      select: async (_title, choices) => choices[0],
      notify: (text, level) => notifications.push({ text, level }),
    },
  };
  return {
    parser, ctx, host, raw, calls, notifications,
    copy: async (value) => { calls.push(value); },
    isCurrent: () => current,
    stale() { current = false; },
  };
}

it('copies exactly the parsed original code, not panel formatting', async () => {
  const test = fixture();
  await copyOriginalCode(test);
  assert.deepEqual(test.calls, [test.raw]);
  assert.match(test.notifications[0].text, /copied without panels or fences/);
});

it('keeps explicitly selected original code intact even when display filtering removes controls', async () => {
  const test = fixture();
  const original = 'literal\x1b]52;c;YXVkaXQtdGVzdA==\x07code';
  test.ctx.sessionManager.getBranch = () => [{ type: 'message', message: message('```text\n' + original + '\n```') }];
  await copyOriginalCode(test);
  assert.deepEqual(test.calls, [original]); // Injected clipboard only; never the OS clipboard.
});

it('does not copy after session replacement while the picker is open', async () => {
  const test = fixture();
  test.ctx.ui.select = async (_title, choices) => { test.stale(); return choices[0]; };
  await copyOriginalCode(test);
  assert.deepEqual(test.calls, []);
  assert.deepEqual(test.notifications, []);
});

it('does not notify a stale UI if the clipboard finishes after shutdown', async () => {
  const test = fixture();
  test.copy = async (value) => { test.calls.push(value); test.stale(); };
  await copyOriginalCode(test);
  assert.deepEqual(test.calls, [test.raw]);
  assert.deepEqual(test.notifications, []);
});

it('reports clipboard errors without emitting terminal controls', async () => {
  const test = fixture();
  test.copy = async () => { throw new Error('clipboard\u001b[2J unavailable'); };
  await copyOriginalCode(test);
  assert.equal(test.notifications[0].level, 'error');
  assert.match(test.notifications[0].text, /Copy failed:/);
  assert.doesNotMatch(test.notifications[0].text, /\u001b/);
});

it('handles parse failures, cancelled pickers and invalid selections', async () => {
  const test = fixture();
  test.parser = { lexer() { throw new Error('cannot parse'); } };
  await copyOriginalCode(test);
  assert.match(test.notifications[0].text, /Could not parse/);
  for (const selection of [undefined, 'not a choice']) {
    const cancelled = fixture();
    cancelled.ctx.ui.select = async () => selection;
    await copyOriginalCode(cancelled);
    assert.deepEqual(cancelled.calls, []);
  }
});

it('never reads sessions or touches the clipboard from non-TUI or stale contexts', async () => {
  for (const mode of ['print', 'json', 'rpc']) {
    const test = fixture();
    test.ctx.mode = mode;
    test.ctx.sessionManager.getBranch = () => { throw new Error('must not read sessions'); };
    await copyOriginalCode(test);
    assert.deepEqual(test.calls, []);
  }
  const test = fixture();
  test.stale();
  await copyOriginalCode(test);
  assert.deepEqual(test.calls, []);
});

it('extracts deeply nested code iteratively in document order', () => {
  const code = { type: 'code', text: 'deep', lang: 'ts' };
  let tree = [code];
  for (let depth = 0; depth < 20000; depth++) tree = [{ type: 'blockquote', tokens: tree }];
  const blocks = collectCodeBlocks({ lexer: () => [
    { type: 'code', text: 'first' }, ...tree,
    { type: 'list', items: [{ tokens: [{ type: 'code', text: 'third' }] }, { tokens: [{ type: 'code', text: 'fourth' }] }] },
  ] }, '');
  assert.deepEqual(blocks.map((block) => block.code), ['first', 'deep', 'third', 'fourth']);
});
