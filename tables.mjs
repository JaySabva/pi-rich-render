// Width-aware GFM tables, with labelled rows when a grid cannot fit.
export function createTableRenderer(host) {
  const { visibleWidth, wrapTextWithAnsi, truncateToWidth } = host;

  return function renderTable(token, width, api) {
    const count = token.header.length;
    if (!count) return undefined;
    const headers = token.header.map((cell) => api.inline(cell.tokens));
    const rows = token.rows.map((row) => token.header.map((_, index) => row[index] ? api.inline(row[index].tokens) : ''));
    // Wrapped inline attributes must stop before cell padding, borders and adjacent values.
    // Background is deliberately preserved for a containing component.
    const cellReset = '\x1b[22;23;24;25;27;28;29;39m' + (api.inlineStylePrefix ?? '');
    const fit = (text, available) => wrapTextWithAnsi(text, available)
      .map((line) => truncateToWidth(line, available, '') + cellReset);
    const border = (text) => api.theme.fg('borderMuted', text);

    if (width < count * 6 + 1) {
      const lines = [];
      for (const [index, row] of rows.entries()) {
        if (index) lines.push('');
        for (let column = 0; column < count; column++) {
          const label = api.theme.bold(headers[column] || `Column ${column + 1}`);
          lines.push(...fit(`${label}: ${row[column]}`, width));
        }
      }
      return lines.length ? lines : headers.flatMap((header) => fit(header, width));
    }

    const columns = headers.map((header, index) => Math.max(3, Math.min(36,
      Math.max(...[header, ...rows.map((row) => row[index])].flatMap((cell) => cell.split('\n').map(visibleWidth))))));
    const budget = width - (3 * count + 1);
    let used = columns.reduce((sum, value) => sum + value, 0);
    while (used > budget) {
      const index = columns.indexOf(Math.max(...columns));
      columns[index]--;
      used--;
    }
    const rule = (left, middle, right) => border(`${left}─${columns.map((size) => '─'.repeat(size)).join(`─${middle}─`)}─${right}`);
    const lines = [rule('╭', '┬', '╮')];

    function addRow(cells, heading) {
      const wrapped = cells.map((cell, index) => fit(cell, columns[index]));
      const height = Math.max(...wrapped.map((cell) => cell.length));
      for (let line = 0; line < height; line++) {
        const parts = columns.map((size, column) => {
          const content = wrapped[column][line] ?? '';
          const spare = Math.max(0, size - visibleWidth(content));
          const alignment = token.align[column];
          const before = alignment === 'right' ? spare : alignment === 'center' ? Math.floor(spare / 2) : 0;
          const cell = ' '.repeat(before) + content + ' '.repeat(spare - before);
          return heading ? api.theme.bold(cell) : cell;
        });
        lines.push(border('│ ') + parts.join(border(' │ ')) + border(' │'));
      }
    }

    addRow(headers, true);
    lines.push(rule('├', '┼', '┤'));
    for (const row of rows) addRow(row, false);
    lines.push(rule('╰', '┴', '╯'));
    return lines;
  };
}
