import assert from 'node:assert/strict';
import { afterEach, beforeEach, it } from 'node:test';
import xterm from '@xterm/headless';
import { host, makeHarness } from './host.mjs';

const { Terminal } = xterm;
let harness;
beforeEach(() => { harness = makeHarness(); });
afterEach(() => harness.controller.dispose());

it('does not leak wrapped cell bold or italic into borders and adjacent cells', async () => {
  const source = '| Text | Other |\n| --- | --- |\n| ***abcdefghijklmnopqrstuvwxyz*** | plain |';
  const lines = harness.markdown(source).render(25);
  const visible = lines.map(host.stripTerminalSequences);
  const row = visible.findIndex((line) => line.includes('plain'));
  const column = visible[row].indexOf('plain');
  const terminal = new Terminal({ cols: 25, rows: 20, allowProposedApi: true });
  try {
    // Pi ends each terminal row with a style reset; the bug is within a row, not between rows.
    await new Promise((resolve) => terminal.write(lines.map((line) => line + '\x1b[0m').join('\r\n'), resolve));
    const header = terminal.buffer.active.getLine(1).getCell(2);
    assert.ok(header.isBold(), 'the test must actually enable ANSI attributes');
    const styled = terminal.buffer.active.getLine(row).getCell(2);
    assert.ok(styled.isBold());
    assert.ok(styled.isItalic());
    const adjacent = terminal.buffer.active.getLine(row).getCell(column);
    assert.equal(adjacent.isBold(), 0);
    assert.equal(adjacent.isItalic(), 0);
    const border = terminal.buffer.active.getLine(row).getCell(column - 2);
    assert.equal(border.isBold(), 0);
    assert.equal(border.isItalic(), 0);
  } finally {
    terminal.dispose();
  }
});

it('restores enclosing quote styling after resetting wrapped table-cell attributes', async () => {
  const source = '> | Text | Other |\n> | --- | --- |\n> | **abcdefghijklmnopqrstuvwxyz** | plain |';
  const lines = harness.markdown(source).render(30);
  const visible = lines.map(host.stripTerminalSequences);
  const row = visible.findIndex((line) => line.includes('plain'));
  const column = visible[row].indexOf('plain');
  const terminal = new Terminal({ cols: 30, rows: 20, allowProposedApi: true });
  try {
    await new Promise((resolve) => terminal.write(lines.map((line) => line + '\x1b[0m').join('\r\n'), resolve));
    const adjacent = terminal.buffer.active.getLine(row).getCell(column);
    assert.equal(adjacent.isBold(), 0);
    assert.ok(adjacent.isItalic(), 'ordinary blockquotes retain their enclosing italic style');
  } finally {
    terminal.dispose();
  }
});
