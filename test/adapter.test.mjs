import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { installAdapter } from '../adapter.mjs';
import { AssistantMessageComponent, UserMessageComponent, host, makeHarness, message, themeModule } from './host.mjs';

const original = AssistantMessageComponent.prototype.updateContent;
const source = '```typescript\nconst x = 1;\n```';
const text = (component) => component.render(80).map(host.stripTerminalSequences).join('\n');
let harness;
beforeEach(() => { harness = makeHarness(); });
afterEach(() => { harness.controller.dispose(); AssistantMessageComponent.prototype.updateContent = original; });

describe('Pi runtime adapter', () => {
  it('decorates new and existing assistant messages without modifying their content', () => {
    const originalMessage = message(source);
    const snapshot = structuredClone(originalMessage);
    const component = new AssistantMessageComponent(originalMessage);
    assert.match(text(component), /const x = 1;/);
    assert.doesNotMatch(text(component), /```/);
    component.updateContent(originalMessage, true);
    assert.deepEqual(originalMessage, snapshot);
    assert.equal(harness.controller.status().decorated, 1);
  });

  it('never decorates thinking, user messages or tool output', () => {
    const component = new AssistantMessageComponent(message([
      { type: 'thinking', thinking: source }, { type: 'text', text: source },
    ]), false);
    assert.equal((text(component).match(/```typescript/g) ?? []).length, 1);
    assert.match(text(new UserMessageComponent(source)), /```typescript/);
    const standalone = new host.Markdown(source, 0, 0, themeModule.getMarkdownTheme());
    assert.match(text(standalone), /```typescript/);
  });

  it('updates streamed content and final-only diagrams when streaming ends', () => {
    harness.controller.dispose();
    harness = makeHarness({ mermaidMode: 'final' });
    const source = '```mermaid\nflowchart TD\n A[Start] --> B[Done]\n```';
    const component = new AssistantMessageComponent();
    component.updateContent(message(source), true);
    assert.match(text(component), /flowchart TD/);
    component.updateContent(message(source), false);
    assert.doesNotMatch(text(component), /flowchart TD/);
    assert.match(text(component), /Start/);
  });

  it('respects Pi diagram-off settings and partial Mermaid fences', () => {
    harness.controller.dispose();
    harness = makeHarness({ mermaidMode: 'off' });
    assert.match(harness.text('```mermaid\nflowchart TD\n A --> B\n```'), /flowchart TD/);
    harness.controller.dispose();
    harness = makeHarness();
    assert.match(harness.text('```mermaid\nflowchart TD\n A --> B'), /flowchart TD/);
  });

  it('recolors existing messages after a theme invalidation', () => {
    const component = new AssistantMessageComponent(message(source));
    const dark = component.render(80).join('\n');
    themeModule.initTheme('light');
    component.invalidate();
    const light = component.render(80).join('\n');
    assert.notEqual(light, dark);
    assert.doesNotMatch(host.stripTerminalSequences(light), /```/);
  });

  it('fails back to native rendering and reports a renderer error once', () => {
    harness.controller.dispose();
    harness = makeHarness({ renderBlock() { throw new Error('broken renderer'); } });
    const component = new AssistantMessageComponent(message(source));
    assert.match(text(component), /```typescript/);
    component.updateContent(message(source + '\n\nmore'), true);
    assert.match(text(component), /more/);
    assert.deepEqual(harness.errors, ['broken renderer']);
  });

  it('restores native prototype and instance methods on disposal', () => {
    const component = new AssistantMessageComponent(message(source));
    assert.doesNotMatch(text(component), /```/);
    harness.controller.dispose();
    assert.equal(AssistantMessageComponent.prototype.updateContent, original);
    assert.match(text(component), /```typescript/);
    assert.equal(harness.controller.status().active, false);
    harness.controller.dispose();
  });

  it('does not overwrite another extension wrapping the prototype after ours', () => {
    const ours = AssistantMessageComponent.prototype.updateContent;
    function foreign(...args) { return ours.apply(this, args); }
    AssistantMessageComponent.prototype.updateContent = foreign;
    harness.controller.dispose();
    assert.equal(AssistantMessageComponent.prototype.updateContent, foreign);
    assert.match(text(new AssistantMessageComponent(message(source))), /```typescript/);
  });

  it('refuses duplicate installs and a known conflicting renderer', () => {
    const config = { AssistantMessageComponent, Markdown: host.Markdown, renderBlock: () => [], isEnabled: () => true };
    assert.throws(() => installAdapter(config), /Another assistant renderer/);
    harness.controller.dispose();
    const key = Symbol.for('pi-better-render.assistant-patch');
    AssistantMessageComponent.prototype[key] = {};
    try { assert.throws(() => installAdapter(config), /Another assistant renderer/); }
    finally { delete AssistantMessageComponent.prototype[key]; }
  });

  it('preserves native updates on unknown layouts even if diagnostic reporting throws', () => {
    class OddAssistant { updateContent() { return 'native result'; } }
    const adapter = installAdapter({
      AssistantMessageComponent: OddAssistant, Markdown: host.Markdown,
      renderBlock: () => [], isEnabled: () => true,
      onError() { throw new Error('diagnostics unavailable'); },
    });
    try { assert.equal(new OddAssistant().updateContent(), 'native result'); }
    finally { adapter.dispose(); }
  });

  it('rolls back ownership if a host method is not writable', () => {
    class ReadOnlyAssistant {}
    const native = () => 'native';
    Object.defineProperty(ReadOnlyAssistant.prototype, 'updateContent', { value: native, writable: false });
    assert.throws(() => installAdapter({
      AssistantMessageComponent: ReadOnlyAssistant, Markdown: host.Markdown,
      renderBlock: () => [], isEnabled: () => true,
    }), TypeError);
    assert.equal(ReadOnlyAssistant.prototype.updateContent, native);
    assert.equal(ReadOnlyAssistant.prototype[Symbol.for('pi-rich-render.adapter.v1')], undefined);
  });

  it('finishes cleanup when one instance throws during invalidation', () => {
    const first = harness.markdown(source);
    const second = harness.markdown(source);
    first.render(80);
    second.render(80);
    first.invalidate = () => { throw new Error('foreign invalidate error'); };
    assert.doesNotThrow(() => harness.controller.dispose());
    assert.equal(AssistantMessageComponent.prototype.updateContent, original);
    assert.equal(Object.hasOwn(AssistantMessageComponent.prototype, Symbol.for('pi-rich-render.adapter.v1')), false);
    assert.match(text(second), /```typescript/);
  });

  it('restores inherited method descriptors rather than leaving instance overrides behind', () => {
    const component = new host.Markdown(source, 0, 0, themeModule.getMarkdownTheme());
    assert.equal(Object.hasOwn(component, 'renderToken'), false);
    harness.controller.decorate(component);
    assert.equal(Object.hasOwn(component, 'renderToken'), true);
    harness.controller.dispose();
    assert.equal(Object.hasOwn(component, 'renderToken'), false);
  });

  it('refuses to decorate after disposal', () => {
    harness.controller.dispose();
    const component = new host.Markdown(source, 0, 0, themeModule.getMarkdownTheme());
    harness.controller.decorate(component);
    assert.equal(Object.hasOwn(component, 'renderToken'), false);
    assert.match(text(component), /```typescript/);
  });

  it('isolates invalidation errors so other messages can still be refreshed', () => {
    const broken = harness.markdown(source);
    const healthy = harness.markdown(source);
    text(broken);
    text(healthy);
    broken.invalidate = () => { throw new Error('invalidation unavailable'); };
    assert.doesNotThrow(() => harness.setEnabled(false));
    assert.match(text(healthy), /```typescript/);
  });

  it('rolls back an instance wrapper if initial invalidation fails', () => {
    const component = new host.Markdown(source, 0, 0, themeModule.getMarkdownTheme());
    component.invalidate = () => { throw new Error('invalidation unavailable'); };
    assert.doesNotThrow(() => harness.controller.decorate(component));
    assert.equal(Object.hasOwn(component, 'renderToken'), false);
    assert.equal(harness.controller.status().decorated, 0);
  });

  it('rejects an unsupported assistant API before installing ownership', () => {
    class UnsupportedAssistant {}
    assert.throws(() => installAdapter({ AssistantMessageComponent: UnsupportedAssistant }), /updateContent is unavailable/);
    assert.equal(Object.hasOwn(UnsupportedAssistant.prototype, Symbol.for('pi-rich-render.adapter.v1')), false);
  });

  it('keeps native rendering when Markdown internals are incompatible', () => {
    const broken = new host.Markdown(source, 0, 0, themeModule.getMarkdownTheme());
    broken.renderToken = undefined;
    harness.controller.decorate(broken);
    assert.match(harness.errors[0], /Unsupported Pi Markdown internals/);
  });
});
