// User-initiated clipboard work, kept injectable so unit tests never touch the OS clipboard.
import { collectCodeBlocks } from './preview.mjs';

export async function copyOriginalCode({ parser, ctx, host, copy, isCurrent }) {
  if (ctx.mode !== 'tui' || !isCurrent()) return;
  const entries = ctx.sessionManager.getBranch();
  for (let index = entries.length - 1; index >= 0; index--) {
    const entry = entries[index];
    if (entry.type !== 'message' || entry.message.role !== 'assistant') continue;
    let blocks;
    try {
      blocks = entry.message.content.flatMap((content) => content.type === 'text'
        ? collectCodeBlocks(parser, content.text) : []);
    } catch {
      if (isCurrent()) ctx.ui.notify('Could not parse code blocks from this response.', 'error');
      return;
    }
    if (!blocks.length) continue;
    const choices = blocks.map((block, number) => `${number + 1}. ${host.replaceControlCharacters(block.language)} — ${host.truncateToWidth(host.replaceControlCharacters(block.code), 60)}`);
    const selected = await ctx.ui.select('Copy original code', choices);
    if (!isCurrent() || selected === undefined) return;
    const block = blocks[choices.indexOf(selected)];
    if (!block) return;
    try {
      await copy(block.code);
      if (isCurrent()) ctx.ui.notify('Original code copied without panels or fences.', 'info');
    } catch (error) {
      if (isCurrent()) ctx.ui.notify(`Copy failed: ${host.replaceControlCharacters(error instanceof Error ? error.message : String(error))}`, 'error');
    }
    return;
  }
  if (isCurrent()) ctx.ui.notify('No assistant code blocks in the active branch.', 'info');
}
