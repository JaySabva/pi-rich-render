import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { SAMPLES, collectCodeBlocks } from '../preview.mjs';
import { host, makeHarness, themeModule } from './host.mjs';

let harness;
beforeEach(() => { harness = makeHarness(); });
afterEach(() => harness.controller.dispose());

const code = '```typescript\nconst answer = 42;\n```';

describe('Markdown presentation', () => {
  it('renders headings without fence/hash presentation and retains inline Markdown', () => {
    const text = harness.text('### Heading\n\n**bold**, *italic*, ~~old~~ and `inline`.\n\n- [x] done\n- [ ] pending');
    assert.match(text, /Heading/);
    assert.doesNotMatch(text, /###|\*\*|~~/);
    assert.match(text, /inline/);
    assert.match(text, /\[x\] done/);
    assert.match(text, /\[ \] pending/);
  });

  it('preserves the host LaTeX approximation, references, links and HTML comment handling', () => {
    const text = harness.text('Value $\\alpha$ and [docs][site].\n\n<!-- hidden -->\n\n[site]: https://pi.dev');
    assert.match(text, /α/);
    assert.match(text, /docs/);
    assert.doesNotMatch(text, /hidden/);
  });

  it('uses native display transformers without changing source', () => {
    const original = 'secret\n\n' + code;
    const widths = [];
    const component = harness.markdown(original, 2, (text, width) => {
      widths.push(width);
      return text.replace('secret', '[redacted]');
    });
    const text = component.render(40).map(host.stripTerminalSequences).join('\n');
    assert.match(text, /redacted/);
    assert.doesNotMatch(text, /secret|```/);
    assert.deepEqual(widths, [36]);
    assert.match(original, /^secret/);
  });

  it('renders all preview fixtures within common terminal widths in light and dark themes', () => {
    for (const theme of ['dark', 'light']) {
      themeModule.initTheme(theme);
      harness.controller.invalidate();
      for (const sample of SAMPLES) {
        const component = harness.markdown(sample.markdown);
        for (const width of [8, 20, 40, 80, 120]) {
          for (const line of component.render(width)) {
            assert.ok(host.visibleWidth(line) <= width, `${sample.title}, ${theme}, width ${width}: ${host.visibleWidth(line)}`);
          }
        }
      }
    }
    assert.deepEqual(harness.errors, []);
  });
});

describe('code panels', () => {
  it('shows a language header without fences and preserves indentation and blank lines', () => {
    const source = '```java\nif (ready) {\n    work();\n\n}\n```';
    const text = harness.text(source);
    assert.match(text, /java/);
    assert.match(text, /     work\(\);/);
    assert.doesNotMatch(text, /```/);
    assert.match(text, /if \(ready\)/);
  });

  it('hard-wraps code without losing interior or trailing spaces', () => {
    const source = '  one   two    three  ';
    const component = harness.markdown('```\n' + source + '\n```');
    const rows = component.render(10).map(host.stripTerminalSequences);
    // Header and its spacer precede code. Remove panel padding and native right padding.
    const chunks = rows.slice(2).map((line) => line.slice(1, 9));
    assert.equal(chunks.join('').slice(0, source.length), source);
  });

  it('handles unknown languages, unlabelled blocks and very narrow terminals', () => {
    for (const source of ['```unknown\nx = 1\n```', '```\n你好\n```', '    indented']) {
      const component = harness.markdown(source);
      for (const width of [1, 2, 3, 4, 5]) {
        for (const line of component.render(width)) assert.ok(host.visibleWidth(line) <= width);
      }
    }
    assert.deepEqual(harness.errors, []);
  });

  it('keeps terminal control sequences from code and labels out of output', () => {
    const component = harness.markdown('```bad\u001b[2J\nhello\u001b[2J\u0007world\n```');
    const text = component.render(50).join('\n');
    assert.doesNotMatch(text, /\u001b\[2J|\u0007/);
    assert.match(text, /hello/);
    assert.match(text, /world/);
  });

  it('uses reduced widths for code inside lists and quotes', () => {
    const source = '- item\n\n  ```ts\n  const x = 1234567890;\n  ```\n\n> ```ts\n> let y = 1;\n> ```';
    const component = harness.markdown(source);
    for (const width of [8, 20, 40]) {
      const lines = component.render(width);
      assert.ok(lines.every((line) => host.visibleWidth(line) <= width));
      assert.doesNotMatch(lines.map(host.stripTerminalSequences).join('\n'), /```/);
    }
  });
});

describe('tables and callouts', () => {
  it('renders rounded, aligned tables and readable narrow row cards', () => {
    const source = '| Name | Count |\n| :--- | ---: |\n| 分析 | 42 |\n| Long name | 1200 |';
    const wide = harness.text(source, 50);
    assert.match(wide, /╭/);
    assert.match(wide, /╯/);
    assert.match(wide, /分析/);
    assert.match(wide, /  42 │/);
    const narrow = harness.text(source, 12);
    assert.match(narrow, /Name:/);
    assert.match(narrow, /Count:/);
    assert.match(narrow, /1200/);
    assert.doesNotMatch(narrow, /╭/);
  });

  for (const kind of ['NOTE', 'TIP', 'IMPORTANT', 'WARNING', 'CAUTION']) {
    it(`renders ${kind} without its Markdown marker and keeps nested blocks`, () => {
      const source = `> [!${kind}]\n> Body with **emphasis**.\n>\n> - Nested item\n>\n> \`\`\`ts\n> const x = 1;\n> \`\`\``;
      const text = harness.text(source);
      assert.match(text, /Body with emphasis/);
      assert.match(text, /Nested item/);
      assert.match(text, /const x = 1;/);
      assert.doesNotMatch(text, /\[!|```/);
    });
  }

  it('preserves callout bodies with escaped, formatted and Unicode titles', () => {
    for (const title of ['', '  ', 'Custom title', '**Custom** title', '&#x1F600;', '\\*escaped\\*', '[custom](https://example.com)', '\tTitle']) {
      const text = harness.text(`> [!NOTE] ${title}\n> BODY_SENTINEL with **bold**\n>\n> END_SENTINEL`);
      assert.match(text, /BODY_SENTINEL with bold/);
      assert.match(text, /END_SENTINEL/);
    }
    assert.deepEqual(harness.errors, []);
  });

  it('preserves reference links defined outside a callout', () => {
    const text = harness.text('> [!NOTE]\n> Read [documentation][site].\n\n[site]: https://pi.dev');
    assert.match(text, /documentation/);
    assert.doesNotMatch(text, /\[documentation\]|\[!NOTE\]/);
  });

  it('leaves ordinary quotes and unknown callouts native', () => {
    const text = harness.text('> [!CUSTOM]\n> Keep this marker.');
    assert.match(text, /\[!CUSTOM\]/);
    assert.match(text, /Keep this marker/);
  });
});

describe('streaming and cache behavior', () => {
  it('reuses completed code blocks and native highlighting across updates and resize', () => {
    let highlights = 0;
    const theme = { ...themeModule.getMarkdownTheme(), highlightCode: (source) => { highlights++; return [source]; } };
    const component = harness.controller.decorate(new host.Markdown(code + '\n\nfirst', 0, 0, theme));
    component.render(50);
    component.setText(code + '\n\nfirst and second');
    component.render(50);
    component.render(30);
    assert.equal(highlights, 1);
    component.invalidate();
    component.render(30);
    assert.equal(highlights, 2);
  });

  it('keeps partial closing fences out of visible code', () => {
    for (const closing of ['', '`', '``', '```']) {
      const text = harness.text('```ts\nconst x = 1;\n' + closing);
      assert.match(text, /const x = 1;/);
      assert.doesNotMatch(text, /`/);
    }
  });

  it('renders every streaming prefix of the preview corpus without exceptions or width overflow', () => {
    for (const sample of SAMPLES) {
      const component = harness.markdown('');
      for (let length = 1; length <= sample.markdown.length; length++) {
        component.setText(sample.markdown.slice(0, length));
        for (const width of [8, 40, 80]) {
          for (const line of component.render(width)) {
            assert.ok(host.visibleWidth(line) <= width, `${sample.title}, prefix ${length}, width ${width}`);
          }
        }
      }
    }
    assert.deepEqual(harness.errors, []);
  });

  it('restores native fences when disabled and rich panels when enabled', () => {
    const component = harness.markdown(code);
    assert.doesNotMatch(component.render(50).map(host.stripTerminalSequences).join('\n'), /```/);
    harness.setEnabled(false);
    assert.match(component.render(50).map(host.stripTerminalSequences).join('\n'), /```typescript/);
    harness.setEnabled(true);
    assert.doesNotMatch(component.render(50).map(host.stripTerminalSequences).join('\n'), /```/);
  });
});

describe('copy-source extraction', () => {
  it('collects nested original code without fences, layout or tab normalization', () => {
    const source = '```ts\n\tconst x = 1;\n```\n\n- item\n\n  ```sh\n  echo hello\n  ```\n\n> ```sql\n> SELECT 1;\n> ```';
    const blocks = collectCodeBlocks(new host.Marked(), source);
    assert.deepEqual(blocks.map((block) => block.code), ['\tconst x = 1;', 'echo hello', 'SELECT 1;']);
    assert.deepEqual(blocks.map((block) => block.language), ['ts', 'sh', 'sql']);
  });
});
