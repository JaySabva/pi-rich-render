import assert from 'node:assert/strict';
import { afterEach, beforeEach, it } from 'node:test';
import xterm from '@xterm/headless';
import { AssistantMessageComponent, host, makeHarness, message } from './host.mjs';
import { createLineSanitizer } from '../terminal-safety.mjs';

const clipboard = '\x1b]52;c;YXVkaXQtdGVzdA==\x07';
let harness;
beforeEach(() => { harness = makeHarness(); });
afterEach(() => harness.controller.dispose());

async function clipboardControls(lines, width = 80) {
  const terminal = new xterm.Terminal({ cols: width, rows: 80, allowProposedApi: true });
  const controls = [];
  terminal.parser.registerOscHandler(52, (data) => { controls.push(data); return true; });
  try {
    await new Promise((resolve) => terminal.write(lines.map((line) => line + '\x1b[0m').join('\r\n') + '\x07', resolve));
    return controls;
  } finally {
    terminal.dispose();
  }
}

it('does not emit clipboard controls from assistant prose or entity-decoded inline text', async () => {
  for (const source of [
    `hello${clipboard}world`,
    'hello&#x1b;]52;c;YXVkaXQtdGVzdA==&#x07;world',
    `inline \`${clipboard}\``,
    `> ${clipboard} quote`,
    `> [!WARNING]\n> ${clipboard} body`,
    `| Text | Other |\n| --- | --- |\n| ${clipboard} | plain |`,
  ]) {
    for (const width of [8, 40, 80]) {
      const lines = harness.markdown(source).render(width);
      assert.deepEqual(await clipboardControls(lines, width), []);
      assert.ok(lines.every((line) => host.visibleWidth(line) <= width));
    }
  }
});

it('filters the real assistant component without changing original response objects', async () => {
  const original = message(`hello${clipboard}world`);
  const snapshot = structuredClone(original);
  const component = new AssistantMessageComponent(original);
  assert.deepEqual(await clipboardControls(component.render(80)), []);
  assert.deepEqual(original, snapshot);
});

it('preserves exact transformer input while filtering its terminal output', async () => {
  const source = `secret${clipboard}world`;
  let received;
  const component = harness.markdown(source, 0, (text) => {
    received = text;
    return text.replace('secret', '[redacted]');
  });
  const lines = component.render(80);
  assert.equal(received, source);
  assert.match(lines.map(host.stripTerminalSequences).join('\n'), /\[redacted\]/);
  assert.deepEqual(await clipboardControls(lines), []);
});

it('keeps control filtering active for native-style mode and renderer-error fallback', async () => {
  harness.setEnabled(false);
  assert.deepEqual(await clipboardControls(harness.markdown(`hello${clipboard}world`).render(80)), []);
  harness.controller.dispose();
  harness = makeHarness({ renderBlock() { throw new Error('renderer unavailable'); } });
  assert.deepEqual(await clipboardControls(harness.markdown(`hello${clipboard}world`).render(80)), []);
});

it('allows native styling and hyperlinks while rejecting other terminal protocols without mutating caches', () => {
  const sanitize = createLineSanitizer(host);
  const safe = ['\x1b[1;38;2;1;2;3mstyled\x1b[0m', '\x1b]8;;https://example.com\x07link\x1b]8;;\x07'];
  assert.equal(sanitize(safe), safe);
  assert.equal(sanitize(['\x1b]8;id=test;https://example.com\x1b\\link\x1b]8;;\x1b\\'])[0], '\x1b]8;id=test;https://example.com\x1b\\link\x1b]8;;\x1b\\');
  const unsafe = [`hello${clipboard}world`, 'a\x1b[2Jb', 'a\x1b[6nb', 'a\x00\x08\x9bb', 'a\tb', 'a\x1b_Gpayload\x1b\\b'];
  const original = [...unsafe];
  const result = sanitize(unsafe);
  assert.notEqual(result, unsafe);
  assert.deepEqual(unsafe, original);
  assert.deepEqual(result, ['helloworld', 'ab', 'ab', 'ab', 'a   b', 'ab']);
});

it('keeps malformed control filtering bounded by the requested terminal width and idempotent', () => {
  const sanitize = createLineSanitizer(host);
  assert.ok(host.visibleWidth(sanitize(['a\x1b[fgmb'], 2)[0]) <= 2);
  const pieces = ['text', '\x1b[', '\x1b]', '\x1b_', '\x1bP', '\x1b^', '\x1bX', '\x1b(', '52;c;', '8;;https://example.com', '\x00', '\x07', '\x1b\\', '\x9b', 'm', ';', ':', '\t'];
  let seed = 123456789;
  for (let iteration = 0; iteration < 2000; iteration++) {
    let source = '';
    for (let index = 0; index < 12; index++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      source += pieces[seed % pieces.length];
    }
    const safe = sanitize([source]);
    assert.equal(sanitize(safe), safe, 'a second pass must not expose newly dangerous controls');
  }
});

it('does not forward controls through incomplete streamed text', async () => {
  const source = `hello${clipboard}world`;
  const component = harness.markdown('');
  for (let index = 1; index <= source.length; index++) {
    component.setText(source.slice(0, index));
    assert.deepEqual(await clipboardControls(component.render(80)), []);
  }
});
