// Shared preview fixtures and source-only code extraction for the copy command.
const fence = (language, ...lines) => ['```' + language, ...lines, '```'].join('\n');

export const SAMPLES = [
  { title: 'Markdown — headings, links and emphasis', markdown: [
    '# Main heading', '## Section', '### Subsection',
    '**Bold**, *italic*, ~~struck out~~ and `inline code`.', '',
    '[Documentation](https://pi.dev) and a paragraph that wraps naturally.',
    '', '---', 'Prose stays unboxed.',
  ].join('\n') },
  { title: 'Lists — nesting and tasks', markdown: [
    '## Lists', '- Parent item', '  - Nested **item**', '- [x] Finished task', '- [ ] Pending task', '',
    '1. Inspect the code', '2. Run focused tests', '3. Review the result',
  ].join('\n') },
  { title: 'Code — TypeScript', markdown: ['## TypeScript', fence('typescript',
    'const greet = (name: string) => {', '  return "Hello, " + name;', '};')].join('\n') },
  { title: 'Code — Java', markdown: ['## Java', fence('java',
    'record Signal(String name, boolean active) {}', '', 'var names = signals.stream()',
    '    .filter(Signal::active)', '    .map(Signal::name)', '    .toList();')].join('\n') },
  { title: 'Code — Python', markdown: ['## Python', fence('python',
    'async def load_signals(client, ids):', '    for signal_id in ids:',
    '        yield await client.fetch(signal_id)')].join('\n') },
  { title: 'Code — JSON and SQL', markdown: [fence('json', '{ "enabled": true, "retries": 3 }'), '',
    fence('sql', 'SELECT name, COUNT(*) AS total', 'FROM signals', 'GROUP BY name;')].join('\n') },
  { title: 'Code — diff', markdown: fence('diff', '--- a/config.ts', '+++ b/config.ts',
    '@@ -1 +1 @@', '-const retries = 1;', '+const retries = 3;') },
  { title: 'Code — wrapping and Unicode', markdown: ['Resize the terminal to inspect wrapping.', '', fence('typescript',
    'const endpoint = "https://example.com/api/signals?environment=preview&include=metadata,owners,history&sort=updatedAt&direction=descending";',
    'const greeting = "Hello · नमस्ते · 你好 · café";')].join('\n') },
  { title: 'Code — unknown and unlabelled', markdown: [fence('', 'Signal received', '  status: ready'), '',
    fence('example-dsl', 'when signal.active -> emit "ready"')].join('\n') },
  { title: 'Tables — alignment and narrow fallback', markdown: [
    '| Service | State | Count |', '| :--- | :---: | ---: |', '| Signals | Ready | 42 |',
    '| 分析 | **Active** | 1200 |', '| Notifications | Pending | 3 |', '',
    'Resize narrower to see labelled rows instead of a cramped grid.',
  ].join('\n') },
  ...['NOTE', 'TIP', 'IMPORTANT', 'WARNING', 'CAUTION'].map((kind) => ({
    title: `Callout — ${kind}`,
    markdown: `> [!${kind}]\n> Callouts keep **emphasis**, [links](https://pi.dev), and nested lists.\n>\n> - First item\n> - Second item`,
  })),
  { title: 'Nested blocks — lists and quotes', markdown: [
    '- Run a command:', '', '  ```sh', "  printf '%s\\n' 'hello'", '  ```', '',
    '> Quoted code:', '>', '> ```json', '> { "status": "ready" }', '> ```',
  ].join('\n') },
  { title: 'Diagram — flowchart', markdown: fence('mermaid', 'flowchart TD',
    '  A[Receive] --> B{Valid?}', '  B -->|yes| C[Publish]', '  B -->|no| D[Reject]') },
  { title: 'Diagram — sequence', markdown: fence('mermaid', 'sequenceDiagram',
    '  Client->>API: Request', '  API->>DB: Read', '  DB-->>API: Rows', '  API-->>Client: Response') },
  { title: 'Diagram — state machine', markdown: fence('mermaid', 'stateDiagram-v2',
    '  [*] --> Pending', '  Pending --> Active: approve', '  Active --> [*]: finish') },
  { title: 'Diagram — class', markdown: fence('mermaid', 'classDiagram',
    '  class Signal', '  class Topic', '  Topic "1" --> "many" Signal') },
  { title: 'Diagram — entity relationship', markdown: fence('mermaid', 'erDiagram',
    '  TOPIC ||--o{ SIGNAL : contains') },
  { title: 'Diagram — pie', markdown: fence('mermaid', 'pie', '  "Ready" : 60', '  "Pending" : 40') },
  { title: 'Diagram — mindmap', markdown: fence('mermaid', 'mindmap', '  root((Signals))', '    Active', '    Pending') },
  { title: 'Diagram — timeline', markdown: fence('mermaid', 'timeline', '  2026 : Build', '  2027 : Ship') },
  { title: 'Diagram — git graph', markdown: fence('mermaid', 'gitGraph', '  commit', '  branch feature', '  checkout feature', '  commit') },
  { title: 'Diagram — unsupported fallback', markdown: fence('mermaid',
    'gantt', '  title Release', '  section Build', '  Compile :a1, 2026-11-29, 1d') },
  { title: 'Diagram — incomplete source', markdown: ['```mermaid', 'flowchart TD', '  A[Start] --> B['].join('\n') },
];

export function collectCodeBlocks(parser, markdown) {
  const blocks = [];
  const pending = [];
  function push(tokens) {
    for (let index = tokens.length - 1; index >= 0; index--) pending.push(tokens[index]);
  }
  push(parser.lexer(markdown));
  while (pending.length) {
    const token = pending.pop();
    if (token.type === 'code') blocks.push({ code: token.text, language: token.lang || 'code' });
    else if (token.type === 'list') {
      for (let index = token.items.length - 1; index >= 0; index--) push(token.items[index].tokens);
    } else if (token.type === 'blockquote') push(token.tokens);
  }
  return blocks;
}
