// Editor state (src/editor/editor.js). Node only, no DOM: these tests use EditorState,
// not EditorView. Things that need a real view (rendering, theme, focus ring, scrolling,
// the onChange listener and Tab key handling) are covered by the browser check instead.
import { describe, it, expect } from 'vitest';
import { EditorState } from '@codemirror/state';
import { indentUnit } from '@codemirror/language';
import { insertNewlineAndIndent } from '@codemirror/commands';
import { insertBracket } from '@codemirror/autocomplete';
import {
  editorExtensions,
  errorLineField,
  setErrorLineEffect,
  pythonIndentUnit,
} from '../../src/editor/editor.js';

function makeState(doc = 'a = 1\nb = 2\nc = 3', selection) {
  return EditorState.create({ doc, selection, extensions: editorExtensions() });
}

/** Collect the decoration ranges of the error field as { from, to, cls }. */
function decos(state) {
  const out = [];
  const set = state.field(errorLineField).decorations;
  const cursor = set.iter();
  while (cursor.value) {
    out.push({ from: cursor.from, to: cursor.to, cls: cursor.value.spec.class, widget: !!cursor.value.spec.widget });
    cursor.next();
  }
  return out;
}

/** Minimal stand-in for an EditorView target, enough for editing commands. */
function run(command, state) {
  const target = { state, dispatch: (tr) => (target.state = tr.state) };
  const handled = command(target);
  return { handled, state: target.state };
}

describe('editor state', () => {
  it('uses 4 spaces for indents and tabs', () => {
    const state = makeState();
    expect(pythonIndentUnit).toBe('    ');
    expect(state.facet(indentUnit)).toBe('    ');
    expect(state.tabSize).toBe(4);
  });

  it('starts with no error line', () => {
    const state = makeState();
    expect(state.field(errorLineField).line).toBeNull();
    expect(decos(state)).toEqual([]);
  });
});

describe('error line field', () => {
  it('holds the line after the effect, with one line decoration on that line', () => {
    let state = makeState();
    state = state.update({ effects: setErrorLineEffect.of(2) }).state;
    expect(state.field(errorLineField).line).toBe(2);
    const all = decos(state);
    const lines = all.filter((d) => d.cls === 'cm-error-line');
    expect(lines).toHaveLength(1);
    expect(lines[0].from).toBe(state.doc.line(2).from);
    // plus the end-of-line marker widget, at the end of line 2
    const widgets = all.filter((d) => d.widget);
    expect(widgets).toHaveLength(1);
    expect(widgets[0].from).toBe(state.doc.line(2).to);
  });

  it('puts a gutter marker on the error line only', () => {
    let state = makeState();
    state = state.update({ effects: setErrorLineEffect.of(3) }).state;
    const markers = state.field(errorLineField).markers;
    const found = [];
    const cursor = markers.iter();
    while (cursor.value) {
      found.push({ from: cursor.from, cls: cursor.value.elementClass });
      cursor.next();
    }
    expect(found).toEqual([{ from: state.doc.line(3).from, cls: 'cm-error-gutter' }]);
  });

  it('moves to a new line when set again', () => {
    let state = makeState();
    state = state.update({ effects: setErrorLineEffect.of(1) }).state;
    state = state.update({ effects: setErrorLineEffect.of(3) }).state;
    expect(state.field(errorLineField).line).toBe(3);
    expect(decos(state).filter((d) => d.cls === 'cm-error-line')).toHaveLength(1);
  });

  it('clears on the next document change', () => {
    let state = makeState();
    state = state.update({ effects: setErrorLineEffect.of(2) }).state;
    state = state.update({ changes: { from: 0, insert: 'x' } }).state;
    expect(state.field(errorLineField).line).toBeNull();
    expect(decos(state)).toEqual([]);
  });

  it('survives selection-only transactions', () => {
    let state = makeState();
    state = state.update({ effects: setErrorLineEffect.of(2) }).state;
    state = state.update({ selection: { anchor: 3 } }).state;
    expect(state.field(errorLineField).line).toBe(2);
  });

  it('clears with null', () => {
    let state = makeState();
    state = state.update({ effects: setErrorLineEffect.of(2) }).state;
    state = state.update({ effects: setErrorLineEffect.of(null) }).state;
    expect(state.field(errorLineField).line).toBeNull();
    expect(decos(state)).toEqual([]);
  });

  it('keeps a line set in the same transaction as a change (setCode then highlight)', () => {
    let state = makeState();
    state = state.update({
      changes: { from: 0, to: state.doc.length, insert: 'p\nq' },
      effects: setErrorLineEffect.of(2),
    }).state;
    expect(state.field(errorLineField).line).toBe(2);
  });

  it('ignores out-of-range or invalid lines', () => {
    let state = makeState();
    for (const bad of [0, -1, 4, 99, 1.5, NaN, 'two']) {
      state = state.update({ effects: setErrorLineEffect.of(bad) }).state;
      expect(state.field(errorLineField).line).toBeNull();
    }
    // an invalid value does not clear an existing valid highlight
    state = state.update({ effects: setErrorLineEffect.of(2) }).state;
    state = state.update({ effects: setErrorLineEffect.of(50) }).state;
    expect(state.field(errorLineField).line).toBe(2);
  });
});

describe('editing behaviour', () => {
  it('auto-closes brackets and quotes', () => {
    const state = makeState('', { anchor: 0 });
    const paren = state.update(insertBracket(state, '(')).state;
    expect(paren.doc.toString()).toBe('()');
    expect(paren.selection.main.head).toBe(1);
    const quote = state.update(insertBracket(state, '"')).state;
    expect(quote.doc.toString()).toBe('""');
  });

  it('indents the new line by 4 spaces after a colon', () => {
    const state = makeState('if x:', { anchor: 5 });
    const { handled, state: next } = run(insertNewlineAndIndent, state);
    expect(handled).toBe(true);
    expect(next.doc.toString()).toBe('if x:\n    ');
    expect(next.selection.main.head).toBe(next.doc.length);
  });

  it('keeps the indent of the previous line and goes deeper after a nested colon', () => {
    const state = makeState('for i in range(3):\n    if i:', { anchor: 28 });
    const { state: next } = run(insertNewlineAndIndent, state);
    expect(next.doc.toString()).toBe('for i in range(3):\n    if i:\n        ');
  });
});

describe('maxLength', () => {
  it('refuses input that would pass the limit, and reports it', () => {
    let told = 0;
    const st = EditorState.create({ doc: 'abc', extensions: editorExtensions({ maxLength: 5, onTooLong: () => told++ }) });
    const refused = st.update({ changes: { from: 3, insert: 'defg' } });
    expect(refused.state.doc.toString()).toBe('abc');
    expect(told).toBe(1);
    expect(st.update({ changes: { from: 3, insert: 'de' } }).state.doc.toString()).toBe('abcde');
  });
});
