// A bounded preview using Pi's public ScrollView state and width helpers in both terminal modes.
export function createPreviewScreen({ host, markdown, tui, keybindings, getTheme, done }) {
  const scroll = new host.ScrollView(markdown, { overscroll: 'contain' });
  const footer = new host.Text('', 0, 0);
  const keys = (id) => keybindings.getKeys(id).join('/');
  let cache;
  let closed = false;

  return {
    capturesViewportInput: true,
    render(width) {
      if (width < 1) return [];
      const lines = scroll.render(width);
      const maxHeight = Math.max(1, Math.floor(tui.terminal.rows) - 8);
      const footerHeight = maxHeight > 1 ? 1 : 0;
      const height = maxHeight - footerHeight;
      scroll.updateLayout(lines.length, height, () => tui.requestRender());
      const start = scroll.scrollTop;
      const end = Math.min(lines.length, start + height);
      const closeKeys = [keys('tui.select.confirm'), keys('tui.select.cancel')].filter(Boolean).join('/');
      const scrollKeys = [keys('tui.select.up'), keys('tui.select.down')].filter(Boolean).join('/');
      footer.setText(getTheme().fg('dim', host.truncateToWidth(`${closeKeys} close · ${scrollKeys} scroll · ${lines.length ? start + 1 : 0}-${end}/${lines.length}`, width, '')));
      const foot = footerHeight ? footer.render(width) : undefined;
      if (cache?.lines === lines && cache.footer === foot && cache.start === start && cache.width === width && cache.height === height) return cache.output;
      const output = lines.slice(start, end).map((line) => host.truncateToWidth(line, width, ''));
      if (foot) output.push(...foot);
      cache = { lines, footer: foot, start, width, height, output };
      return output;
    },
    invalidate() {
      cache = undefined;
      scroll.invalidate();
      footer.invalidate();
    },
    handleInput(data) {
      if (closed) return;
      // Match native SelectList precedence: Ctrl+J can be both a remapped down key and LF/Enter.
      if (keybindings.matches(data, 'tui.select.up')) scroll.scrollBy(-1);
      else if (keybindings.matches(data, 'tui.select.down')) scroll.scrollBy(1);
      else if (keybindings.matches(data, 'tui.select.pageUp')) scroll.scrollBy(-Math.max(1, scroll.viewportHeight - 1));
      else if (keybindings.matches(data, 'tui.select.pageDown')) scroll.scrollBy(Math.max(1, scroll.viewportHeight - 1));
      else if (keybindings.matches(data, 'tui.select.confirm') || keybindings.matches(data, 'tui.select.cancel')) {
        closed = true;
        done();
      }
    },
    handleMouse(event) {
      if (closed || event.type !== 'wheel') return undefined;
      scroll.scrollBy(event.wheelDelta ?? 0);
      return { handled: true };
    },
  };
}
