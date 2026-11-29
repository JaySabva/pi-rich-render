// Local terminal diagrams only: no browser, subprocess, network or image downloads.
import { render } from 'lovely-mermaid';

export function renderDiagram(source, width, theme) {
  if (source.length > 32768) return { reason: 'source exceeds diagram size limit' };
  try {
    const art = render(source);
    if (!art) return { reason: 'unsupported or incomplete diagram' };
    // Do not substitute a partial drawing for source containing unreadable statements.
    if (art.warnings.length) return { reason: 'diagram has parse warnings' };
    if (art.width > width) return { reason: `diagram needs ${art.width} columns` };
    const colors = { border: 'borderMuted', text: 'text', edge: 'accent', edgeLabel: 'muted', title: 'mdHeading' };
    const lines = art.styled.map((row) => row.map((span) => colors[span.role]
      ? theme.fg(colors[span.role], span.text) : span.text).join(''));
    return { lines };
  } catch {
    return { reason: 'diagram could not be rendered' };
  }
}

export function hasClosingFence(raw) {
  const opening = /^ {0,3}(`{3,}|~{3,})/.exec(raw)?.[1];
  if (!opening) return false;
  const lines = raw.trimEnd().split('\n');
  return lines.length > 1 && new RegExp(`^ {0,3}${opening[0]}{${opening.length},}[ \\t]*$`).test(lines.at(-1));
}
