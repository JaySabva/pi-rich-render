// @ts-check
// Markdown may decode numeric HTML entities into controls. Filter final token output,
// not just raw input. Native SGR styling and OSC 8 links remain supported.
const controls = /[\x00-\x1f\x7f-\x9f]/;
const sgr = /^\x1b\[[0-9:;]*m$/;
const hyperlink = /^\x1b\]8;[^\x00-\x1f\x7f-\x9f;]*;[^\x00-\x1f\x7f-\x9f]*(?:\x07|\x1b\\)$/;

// Public Pi utilities cannot preserve selected protocols while stripping others.
// Scan each sequence once, then use Pi's width utility if removing it exposes text.
/** @param {string} line @param {number} index */
function escapeLength(line, index) {
  const next = line[index + 1];
  if (next === ']' || next === '_' || next === 'P' || next === '^' || next === 'X') {
    for (let end = index + 2; end < line.length; end++) {
      if (line.charCodeAt(end) === 0x07) return end + 1 - index;
      if (line[end] === '\x1b' && line[end + 1] === '\\') return end + 2 - index;
    }
    return line.length - index; // Never leave a partial terminal string open.
  }
  let end = index + (next === '[' ? 2 : 1);
  if (next === '[') {
    while (end < line.length && line.charCodeAt(end) >= 0x30 && line.charCodeAt(end) <= 0x3f) end++;
  }
  while (end < line.length && line.charCodeAt(end) >= 0x20 && line.charCodeAt(end) <= 0x2f) end++;
  const code = line.charCodeAt(end);
  if (code >= (next === '[' ? 0x40 : 0x30) && code <= 0x7e) end++;
  return Math.max(1, end - index);
}

/** @param {{ truncateToWidth(text: string, width: number, ellipsis?: string): string }} host */
export function createLineSanitizer(host) {
  /** @param {string} line */
  function sanitize(line) {
    if (!controls.test(line)) return line;
    let result = '';
    let start = 0;
    for (let index = 0; index < line.length;) {
      const code = line.charCodeAt(index);
      if (code === 0x1b) {
        const length = escapeLength(line, index);
        const sequence = line.slice(index, index + length);
        if (!sgr.test(sequence) && !hyperlink.test(sequence)) {
          result += line.slice(start, index);
          start = index + length;
        }
        index += length;
      } else if (code < 0x20 || (code >= 0x7f && code <= 0x9f)) {
        result += line.slice(start, index) + (code === 0x09 ? '   ' : '');
        start = ++index;
      } else index++;
    }
    return start ? result + line.slice(start) : line;
  }

  /** @param {readonly string[]} lines @param {number} [width] @returns {readonly string[]} */
  return function sanitizeLines(lines, width) {
    let result;
    for (let index = 0; index < lines.length; index++) {
      const safe = sanitize(lines[index]);
      if (safe !== lines[index]) {
        result ??= lines.slice();
        result[index] = width === undefined ? safe : host.truncateToWidth(safe, width, '');
      }
    }
    return result ?? lines;
  };
}
