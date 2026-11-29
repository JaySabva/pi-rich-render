// All access to Pi's private rendering fields is confined to this adapter.
const OWNER = Symbol.for('pi-rich-render.adapter.v1');
const OTHER_RENDERER = Symbol.for('pi-better-render.assistant-patch');

export function installAdapter({ AssistantMessageComponent, Markdown, renderBlock, sanitizeLines, isEnabled, getTheme, getMermaidMode, onError = (/** @type {string} */ _message) => {} }) {
  const prototype = AssistantMessageComponent.prototype;
  if (prototype[OWNER] || prototype[OTHER_RENDERER]) {
    throw new Error('Another assistant renderer is active. Disable it before enabling rich-render.');
  }
  if (typeof prototype.updateContent !== 'function') {
    throw new Error('Unsupported Pi renderer: assistant updateContent is unavailable.');
  }
  const originalUpdate = prototype.updateContent;
  const updateDescriptor = Object.getOwnPropertyDescriptor(prototype, 'updateContent');
  const ownerDescriptor = Object.getOwnPropertyDescriptor(prototype, OWNER);
  const records = new WeakMap();
  const tracked = new Set();
  const finalizer = new FinalizationRegistry((reference) => tracked.delete(reference));
  let active = true;
  let reported = false;
  let decorated = 0;
  let failures = 0;

  function report(error) {
    failures++;
    if (reported) return;
    reported = true;
    try { onError(error instanceof Error ? error.message : String(error)); }
    catch { /* Diagnostics must not break native rendering. */ }
  }

  function attempt(operation) {
    try { operation(); return true; }
    catch (error) { report(error); return false; }
  }

  function restoreSlot(target, key, installed, descriptor) {
    // Never overwrite a wrapper installed by another extension after ours.
    if (target[key] !== installed) return;
    if (descriptor) Object.defineProperty(target, key, descriptor);
    else if (!Reflect.deleteProperty(target, key)) throw new Error(`Could not restore ${String(key)}.`);
  }

  function invalidateRecord(record, markdown) {
    if (!attempt(() => markdown.invalidate())) record.failed = true;
  }

  function decorate(markdown, streaming) {
    if (!active) return;
    const previous = records.get(markdown);
    if (previous) {
      const currentStreaming = streaming();
      if (previous.streaming !== currentStreaming) {
        previous.streaming = currentStreaming;
        invalidateRecord(previous, markdown);
      }
      return;
    }
    // This is the version-sensitive boundary, not an assumption made by block renderers.
    if (typeof markdown.renderToken !== 'function' || typeof markdown.renderInlineTokens !== 'function' || !markdown.theme) {
      report('Unsupported Pi Markdown internals; keeping the native renderer.');
      return;
    }
    const originalToken = markdown.renderToken;
    const tokenDescriptor = Object.getOwnPropertyDescriptor(markdown, 'renderToken');
    const inline = markdown.renderInlineTokens;
    const record = {
      markdown: new WeakRef(markdown), originalToken, tokenDescriptor,
      wrapped: undefined, failed: false, streaming: streaming(),
    };
    record.wrapped = function richToken(token, width, nextType, styleContext) {
      const native = (replacement = token) => originalToken.call(this, replacement, width, nextType, styleContext);
      if (!active) return native();
      if (record.failed) return sanitizeLines(native(), width);
      let lines;
      try {
        if (isEnabled()) {
          const api = {
            theme: getTheme(),
            streaming: streaming(),
            get mermaidMode() { return getMermaidMode(); },
            original: native,
            inline: (tokens) => inline.call(this, tokens, styleContext),
            inlineStylePrefix: styleContext?.stylePrefix ?? '',
            highlight: (code, language) => {
              const key = `${language ?? ''}\0${code}`;
              const cache = this.blockHighlightedCode;
              let highlighted = cache?.get(key);
              if (!highlighted) {
                highlighted = this.theme.highlightCode
                  ? this.theme.highlightCode(code, language)
                  : code.split('\n').map((line) => this.theme.codeBlock(line));
                cache?.set(key, highlighted);
              }
              return highlighted;
            },
            tokens: (tokens, availableWidth) => tokens.flatMap((child, index) =>
              this.renderToken(child, availableWidth, tokens[index + 1]?.type, styleContext)),
          };
          lines = renderBlock(token, width, nextType, api);
        }
      } catch (error) {
        record.failed = true;
        report(error);
      }
      return sanitizeLines(lines ?? native(), width);
    };
    // Register only a successfully installed wrapper, but track it before invalidation can fail.
    markdown.renderToken = record.wrapped;
    if (markdown.renderToken !== record.wrapped) throw new Error('Pi Markdown rejected the renderer wrapper.');
    records.set(markdown, record);
    const reference = new WeakRef(record);
    tracked.add(reference);
    finalizer.register(markdown, reference);
    if (!attempt(() => markdown.invalidate())) {
      record.failed = true;
      attempt(() => restoreSlot(markdown, 'renderToken', record.wrapped, tokenDescriptor));
      return;
    }
    decorated++;
  }

  function wrappedUpdate(...args) {
    const result = originalUpdate.apply(this, args);
    if (!active) return result;
    attempt(() => {
      const children = this.contentContainer?.children;
      if (!Array.isArray(children)) throw new Error('Unsupported Pi assistant layout; keeping the native renderer.');
      for (const child of children) {
        // Thinking is wrapped by MouseRegion; user messages and tools never pass here.
        if (child instanceof Markdown) attempt(() => decorate(child, () => Boolean(this.isStreaming)));
      }
    });
    return result;
  }

  const ownership = { wrappedUpdate };
  try {
    prototype[OWNER] = ownership;
    prototype.updateContent = wrappedUpdate;
    if (prototype.updateContent !== wrappedUpdate) throw new Error('Pi rejected the assistant renderer wrapper.');
  } catch (error) {
    active = false;
    attempt(() => restoreSlot(prototype, 'updateContent', wrappedUpdate, updateDescriptor));
    attempt(() => restoreSlot(prototype, OWNER, ownership, ownerDescriptor));
    throw error;
  }

  return {
    status: () => ({ active, decorated, failures }),
    decorate(markdown, streaming = () => false) {
      if (active) attempt(() => decorate(markdown, streaming));
      return markdown;
    },
    invalidate() {
      if (!active) return;
      reported = false;
      for (const reference of tracked) {
        const record = reference.deref();
        const markdown = record?.markdown.deref();
        if (!markdown) { tracked.delete(reference); continue; }
        record.failed = false;
        invalidateRecord(record, markdown);
      }
    },
    dispose() {
      if (!active) return;
      active = false;
      // Each cleanup is independent: one broken instance cannot strand the prototype patch.
      for (const reference of tracked) {
        const record = reference.deref();
        const markdown = record?.markdown.deref();
        if (!markdown) continue;
        attempt(() => restoreSlot(markdown, 'renderToken', record.wrapped, record.tokenDescriptor));
        attempt(() => markdown.invalidate());
      }
      tracked.clear();
      attempt(() => restoreSlot(prototype, 'updateContent', wrappedUpdate, updateDescriptor));
      attempt(() => restoreSlot(prototype, OWNER, ownership, ownerDescriptor));
    },
  };
}
