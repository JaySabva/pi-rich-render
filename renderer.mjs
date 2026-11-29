// Custom block presentation; parsing, inline Markdown and streaming caches remain Pi's.
import { createTableRenderer } from './tables.mjs';
import { hasClosingFence, renderDiagram } from './diagrams.mjs';

const CALLOUTS = { NOTE: 'accent', TIP: 'success', IMPORTANT: 'accent', WARNING: 'warning', CAUTION: 'error' };

export function createBlockRenderer(host) {
  const { Box, Text, Spacer, visibleWidth, sliceByColumn, truncateToWidth, wrapTextWithAnsi, replaceControlCharacters, stripTerminalSequences } = host;
  const table = createTableRenderer(host);

  function hardWrap(line, width) {
    const size = visibleWidth(line);
    if (size <= width) return [line];
    // Keep pathological single lines on Pi's linear-time wrapper.
    if (line.length > 8192) return wrapTextWithAnsi(line, width).map((part) => truncateToWidth(part, width, ''));
    const output = [];
    for (let column = 0; column < size;) {
      const part = sliceByColumn(line, column, width, true);
      const consumed = visibleWidth(part);
      if (!consumed) {
        // A two-column grapheme cannot fit a one-column terminal. Keep progress and valid geometry.
        output.push('�');
        column += 2;
      } else {
        output.push(part);
        column += consumed;
      }
    }
    return output;
  }

  function codePanel(token, width, api) {
    const padding = width >= 5 ? 1 : 0;
    const innerWidth = Math.max(1, width - padding * 2);
    const language = replaceControlCharacters(token.lang ?? '').trim();
    const grammar = language.split(/\s+/, 1)[0].toLowerCase();
    // Source is untrusted display data. Preserve newlines but never execute its terminal controls.
    const source = token.text.split('\n').map((line) => replaceControlCharacters(stripTerminalSequences(line))).join('\n');
    let label = language || 'code';
    let body;
    if (grammar === 'mermaid' && api.mermaidMode !== 'off' && (!api.streaming || api.mermaidMode === 'streaming')) {
      const diagram = hasClosingFence(token.raw) ? renderDiagram(source, innerWidth, api.theme) : { reason: 'waiting for closing fence' };
      if (diagram.lines) {
        label = 'mermaid · diagram';
        body = diagram.lines;
      } else {
        label = `mermaid · source (${diagram.reason})`;
      }
    }
    body ??= api.highlight(source, grammar || undefined).flatMap((line) => hardWrap(line, innerWidth));
    const panel = new Box(padding, 0, (text) => api.theme.bg('toolPendingBg', text));
    panel.addChild(new Text(api.theme.fg('muted', truncateToWidth(label, innerWidth, '')), 0, 0));
    panel.addChild(new Spacer(1));
    panel.addChild({ render: () => body, invalidate() {} });
    return panel.render(width);
  }

  function callout(token, width, api) {
    const match = /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\](?:[ \t]+([^\n]*))?(?:\n|$)/i.exec(token.text);
    if (!match || width < 5) return undefined;
    const kind = match[1].toUpperCase();
    const color = CALLOUTS[kind];
    const title = replaceControlCharacters(match[2] || kind[0] + kind.slice(1).toLowerCase());
    const innerWidth = width - 2;
    const lines = [api.theme.fg(color, '│ ') + api.theme.bold(api.theme.fg(color, truncateToWidth(title, innerWidth, '')))];
    // Remove only the marker from parsed tokens; preserve resolved reference links and nested blocks.
    let remaining = match[0].length;
    const body = token.tokens.flatMap((block) => {
      if (!remaining) return [block];
      const cut = Math.min(remaining, block.raw.length);
      remaining -= cut;
      if (cut === block.raw.length) return [];
      let inlineCut = cut;
      const tokens = (block.tokens ?? []).flatMap((part) => {
        if (!inlineCut) return [part];
        const size = Math.min(inlineCut, part.raw.length);
        inlineCut -= size;
        return size === part.raw.length ? [] : [{ ...part, raw: part.raw.slice(size), text: part.text.slice(size) }];
      });
      return tokens.length ? [{ ...block, raw: block.raw.slice(cut), text: block.text.slice(cut), tokens }] : [];
    });
    for (const line of api.tokens(body, innerWidth)) {
      for (const wrapped of wrapTextWithAnsi(line, innerWidth)) {
        lines.push(api.theme.fg(color, '│ ') + truncateToWidth(wrapped, innerWidth, ''));
      }
    }
    return lines;
  }

  return function renderBlock(token, width, nextType, api) {
    let lines;
    switch (token.type) {
      case 'heading':
        // Native h1/h2 already handle styled inline tokens without printing Markdown markers.
        return api.original({ ...token, depth: Math.min(2, token.depth) });
      case 'code':
        lines = codePanel(token, width, api);
        break;
      case 'table':
        lines = table(token, width, api);
        break;
      case 'blockquote':
        lines = callout(token, width, api);
        break;
      default:
        return undefined;
    }
    if (lines === undefined) return undefined;
    const result = [...lines];
    if (nextType && nextType !== 'space') result.push('');
    return result;
  };
}
