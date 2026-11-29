import assert from 'node:assert/strict';
import { it } from 'node:test';
import { createPreviewScreen } from '../screen.mjs';
import { host, KeybindingsManager, themeModule } from './host.mjs';

themeModule.initTheme('dark');
function fixture() {
  let closes = 0;
  let frames = 0;
  const tui = { terminal: { rows: 16 }, requestRender() { frames++; } };
  const keybindings = new KeybindingsManager();
  const markdown = new host.Text(Array.from({ length: 60 }, (_, index) => `row-${index}`).join('\n'), 0, 0);
  const screen = createPreviewScreen({ host, markdown, tui, keybindings, getTheme: () => themeModule.theme, done() { closes++; } });
  return { screen, tui, keybindings, closes: () => closes, frames: () => frames };
}
const plain = (lines) => lines.map(host.stripTerminalSequences).join('\n');

it('bounds tall previews, scrolls using public ScrollView state and keeps the footer visible', () => {
  const { screen, frames } = fixture();
  const first = screen.render(80);
  assert.ok(first.length <= 8);
  assert.match(plain(first), /row-0/);
  assert.match(plain(first), /close/);
  assert.equal(screen.render(80), first);
  screen.handleInput('\x1b[B');
  const next = plain(screen.render(80));
  assert.doesNotMatch(next, /row-0\s/);
  assert.match(next, /row-1/);
  assert.ok(frames() > 0);
  screen.handleInput('\x1b[6~');
  assert.match(plain(screen.render(80)), /row-7/);
});

it('respects remapped navigation and close keys', () => {
  const { screen, keybindings, closes } = fixture();
  keybindings.setUserBindings({ 'tui.select.down': 'ctrl+n', 'tui.select.cancel': 'ctrl+x' });
  assert.match(plain(screen.render(80)), /ctrl\+x/);
  screen.handleInput('\x0e');
  assert.match(plain(screen.render(80)), /row-1/);
  screen.handleInput('\x18');
  screen.handleInput('\x18');
  assert.equal(closes(), 1);
});

it('gives remapped Ctrl+J navigation precedence over its LF/Enter alias', () => {
  const { screen, keybindings, closes } = fixture();
  keybindings.setUserBindings({ 'tui.select.down': 'ctrl+j' });
  screen.render(80);
  screen.handleInput('\n');
  assert.match(plain(screen.render(80)), /row-1/);
  assert.equal(closes(), 0);
  screen.handleInput('\r');
  assert.equal(closes(), 1);
});

it('handles an empty preview, zero-width layout and input after closing', () => {
  const tui = { terminal: { rows: 16 }, requestRender() {} };
  const screen = createPreviewScreen({
    host, markdown: new host.Text('', 0, 0), tui, keybindings: new KeybindingsManager(),
    getTheme: () => themeModule.theme, done() {},
  });
  assert.deepEqual(screen.render(0), []);
  assert.match(plain(screen.render(80)), /0-0\/0/);
  screen.handleInput('\r');
  assert.equal(screen.handleMouse({ type: 'wheel', wheelDelta: 100 }), undefined);
});

it('clamps scrolling during resize and accepts wheel input', () => {
  const { screen, tui } = fixture();
  screen.render(80);
  assert.deepEqual(screen.handleMouse({ type: 'wheel', wheelDelta: 100 }), { handled: true });
  assert.match(plain(screen.render(80)), /row-59/);
  tui.terminal.rows = 80;
  assert.match(plain(screen.render(80)), /row-0/);
  for (const rows of [1, 2, 9, 16, 24]) {
    tui.terminal.rows = rows;
    for (const width of [1, 8, 20, 80]) {
      const output = screen.render(width);
      assert.ok(output.length <= Math.max(1, rows - 8));
      assert.ok(output.every((line) => host.visibleWidth(line) <= width));
    }
  }
});
