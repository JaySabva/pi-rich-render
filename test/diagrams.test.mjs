import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { hasClosingFence, renderDiagram } from '../diagrams.mjs';
import { host, themeModule } from './host.mjs';

themeModule.initTheme('dark');

describe('terminal diagrams', () => {
  const examples = [
    ['flowchart', 'flowchart TD\n A[Start] --> B[Done]'],
    ['sequence', 'sequenceDiagram\n A->>B: Request\n B-->>A: Reply'],
    ['state', 'stateDiagram-v2\n [*] --> Pending\n Pending --> Active'],
    ['class', 'classDiagram\n class Signal\n class Topic\n Topic --> Signal'],
    ['ER', 'erDiagram\n TOPIC ||--o{ SIGNAL : contains'],
    ['pie', 'pie\n "Ready" : 60\n "Pending" : 40'],
    ['mindmap', 'mindmap\n root((Signals))\n  Active\n  Pending'],
    ['timeline', 'timeline\n 2026 : Build\n 2027 : Ship'],
    ['git graph', 'gitGraph\n commit\n branch feature\n checkout feature\n commit'],
  ];
  for (const [name, source] of examples) {
    it(`renders ${name} locally with valid terminal widths`, () => {
      const result = renderDiagram(source, 240, themeModule.theme);
      assert.ok(result.lines, result.reason);
      assert.ok(result.lines.length);
      assert.ok(result.lines.every((line) => host.visibleWidth(line) <= 240));
    });
  }

  it('falls back for unsupported source, parse warnings, excessive size and narrow widths', () => {
    for (const [source, width] of [
      ['gantt\n title Release', 80],
      ['flowchart TD\n A[unterminated', 80],
      ['x'.repeat(32769), 80],
      ['flowchart LR\n A[Very wide starting node] --> B[Very wide ending node]', 8],
    ]) {
      const result = renderDiagram(source, width, themeModule.theme);
      assert.equal(result.lines, undefined);
      assert.ok(result.reason);
    }
  });

  it('recognizes only complete fences of the original marker type and length', () => {
    assert.equal(hasClosingFence('```mermaid\nflowchart TD\n```\n'), true);
    assert.equal(hasClosingFence('~~~~mermaid\nflowchart TD\n~~~~~'), true);
    for (const source of ['```mermaid\nx', '```mermaid\nx\n``', '~~~~mermaid\nx\n~~~', '```mermaid\nx\n~~~']) {
      assert.equal(hasClosingFence(source), false);
    }
  });
});
