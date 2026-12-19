// The student's Python editor (CodeMirror 6): SRS FR-10, FR-20; UI.md §2, §4.3, §7.
// Plain, beginner-friendly: no autocomplete popups, 4-space indents, no ligatures.
import { EditorState, StateField, StateEffect, Annotation, RangeSet } from '@codemirror/state';
import {
  EditorView,
  Decoration,
  WidgetType,
  GutterMarker,
  gutterLineClass,
  lineNumbers,
  drawSelection,
  keymap,
} from '@codemirror/view';
import {
  indentUnit,
  indentOnInput,
  bracketMatching,
  syntaxHighlighting,
  HighlightStyle,
} from '@codemirror/language';
import { history, historyKeymap, defaultKeymap, indentWithTab } from '@codemirror/commands';
import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete';
import { python } from '@codemirror/lang-python';
import { tags } from '@lezer/highlight';

/** One indent level: four spaces (Python convention, UI.md §7). */
export const pythonIndentUnit = '    ';

/** Marks transactions made by code (setCode, setErrorLine) so onChange ignores them. */
const programmatic = Annotation.define();

/**
 * Set (1-based line number) or clear (null) the error line.
 * Out-of-range numbers are ignored by `errorLineField`.
 */
export const setErrorLineEffect = StateEffect.define();

/** Small bar after the end of the error line (the "dotted marker" in Figma frame 3). */
class ErrorMarkerWidget extends WidgetType {
  eq() {
    return true;
  }
  toDOM() {
    const bar = document.createElement('span');
    bar.className = 'cm-error-marker';
    bar.setAttribute('aria-hidden', 'true');
    return bar;
  }
  ignoreEvent() {
    return true;
  }
}

/** Gutter marker whose only job is to add a class to the line-number element. */
class ErrorGutterMarker extends GutterMarker {
  constructor() {
    super();
    this.elementClass = 'cm-error-gutter';
  }
}

const errorGutterMarker = new ErrorGutterMarker();
const errorLineDeco = Decoration.line({ class: 'cm-error-line' });
const NO_ERROR = Object.freeze({
  line: null,
  decorations: Decoration.none,
  markers: RangeSet.empty,
});

function errorStateFor(doc, lineNumber) {
  if (!Number.isInteger(lineNumber) || lineNumber < 1 || lineNumber > doc.lines) return null;
  const line = doc.line(lineNumber);
  return {
    line: lineNumber,
    decorations: Decoration.set(
      [
        errorLineDeco.range(line.from),
        Decoration.widget({ widget: new ErrorMarkerWidget(), side: 1 }).range(line.to),
      ],
      true
    ),
    markers: RangeSet.of([errorGutterMarker.range(line.from)]),
  };
}

/**
 * State field `{ line, decorations, markers }`. `line` is the 1-based error line or null.
 * Cleared on the next document change unless the same transaction sets a new line.
 */
export const errorLineField = StateField.define({
  create: () => NO_ERROR,
  update(value, tr) {
    let next = value;
    let touched = false;
    for (const effect of tr.effects) {
      if (!effect.is(setErrorLineEffect)) continue;
      touched = true;
      if (effect.value === null || effect.value === undefined) {
        next = NO_ERROR;
      } else {
        // Out of range: ignore the effect and keep what we had.
        next = errorStateFor(tr.newDoc, effect.value) || value;
      }
    }
    if (!touched && tr.docChanged) return NO_ERROR;
    return next;
  },
  provide: (field) => [
    EditorView.decorations.from(field, (v) => v.decorations),
    gutterLineClass.from(field, (v) => v.markers),
  ],
});

const highlightStyle = HighlightStyle.define([
  { tag: [tags.keyword, tags.controlKeyword, tags.definitionKeyword, tags.moduleKeyword, tags.operatorKeyword], color: 'var(--color-code-keyword)' },
  { tag: [tags.bool, tags.null], color: 'var(--color-code-keyword)' },
  { tag: [tags.function(tags.variableName), tags.function(tags.definition(tags.variableName))], color: 'var(--color-code-fn)' },
  { tag: [tags.number, tags.integer, tags.float], color: 'var(--color-code-num)' },
  { tag: [tags.string, tags.special(tags.string)], color: 'var(--color-turmeric-soft)' },
  { tag: [tags.comment, tags.lineComment], color: 'var(--color-code-dim)', fontStyle: 'italic' },
]);

const theme = EditorView.theme(
  {
    '&': {
      height: '100%',
      backgroundColor: 'var(--color-code-bg)',
      color: 'var(--color-code-text)',
      font: 'var(--type-code-18)',
    },
    '&.cm-focused': {
      outline: '2px solid var(--color-turmeric)',
      outlineOffset: '-2px',
    },
    '.cm-scroller': {
      overflow: 'auto',
      font: 'inherit',
      fontFamily: 'var(--font-code)',
      lineHeight: '1.7',
    },
    '.cm-content': {
      caretColor: 'var(--color-turmeric)',
      fontVariantLigatures: 'none',
      padding: '8px 0',
    },
    '.cm-content:focus-visible': { outline: 'none' },
    '.cm-line': { padding: '0 12px 0 8px' },
    '.cm-cursor, .cm-dropCursor': { borderLeftColor: 'var(--color-turmeric)', borderLeftWidth: '2px' },
    '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
      backgroundColor: 'rgba(242, 179, 61, 0.35)',
    },
    '&.cm-focused .cm-matchingBracket': {
      backgroundColor: 'rgba(242, 179, 61, 0.28)',
      outline: '1px solid rgba(242, 179, 61, 0.6)',
    },
    '&.cm-focused .cm-nonmatchingBracket': {
      backgroundColor: 'rgba(154, 52, 18, 0.45)',
    },
    '.cm-gutters': {
      backgroundColor: 'var(--color-code-bg)',
      color: 'var(--color-code-dim)',
      border: 'none',
      fontVariantLigatures: 'none',
    },
    '.cm-lineNumbers .cm-gutterElement': {
      minWidth: '48px',
      padding: '0 8px 0 4px',
      textAlign: 'right',
      color: 'var(--color-code-dim)',
    },
    '.cm-error-line': {
      backgroundColor: 'rgba(242, 179, 61, 0.16)',
      boxShadow: 'inset 3px 0 0 var(--color-turmeric)',
    },
    '.cm-lineNumbers .cm-gutterElement.cm-error-gutter': {
      color: 'var(--color-turmeric)',
    },
    '.cm-error-marker': {
      display: 'inline-block',
      width: '14px',
      height: '3px',
      marginLeft: '4px',
      verticalAlign: 'middle',
      backgroundColor: 'var(--color-alert-ink)',
    },
  },
  { dark: true }
);

/**
 * Every extension the editor uses. Pure state (no DOM), so it can be tested in Node.
 * @param {{ onChange?: (code: string) => void, label?: string, maxLength?: number, onTooLong?: () => void }} [options]
 * @returns {import('@codemirror/state').Extension[]}
 */
export function editorExtensions({ onChange, label = 'Python code', maxLength, onTooLong } = {}) {
  return [
    // Refuse input that would make the code longer than maxLength (pastes included).
    ...(maxLength > 0 ? [EditorState.transactionFilter.of((tr) => {
      if (!tr.docChanged || tr.newDoc.length <= maxLength) return tr;
      if (tr.newDoc.length <= tr.startState.doc.length) return tr; // shrinking is always fine
      onTooLong?.();
      return [];
    })] : []),
    lineNumbers(),
    history(),
    drawSelection(),
    indentUnit.of(pythonIndentUnit),
    EditorState.tabSize.of(4),
    indentOnInput(),
    bracketMatching(),
    closeBrackets(),
    python(),
    syntaxHighlighting(highlightStyle),
    keymap.of([...closeBracketsKeymap, ...defaultKeymap, ...historyKeymap, indentWithTab]),
    errorLineField,
    theme,
    EditorView.contentAttributes.of({
      'aria-label': label,
      lang: 'en', // Python code is English even when the interface is BM
      spellcheck: 'false',
      autocorrect: 'off',
      autocapitalize: 'off',
    }),
    EditorView.updateListener.of((update) => {
      if (!onChange || !update.docChanged) return;
      if (update.transactions.some((tr) => tr.annotation(programmatic))) return;
      onChange(update.state.doc.toString());
    }),
  ];
}

/**
 * Create the Python editor inside `parent`.
 * @param {HTMLElement} parent
 * @param {{ doc?: string, onChange?: (code: string) => void, label?: string, maxLength?: number, onTooLong?: () => void }} [options]
 * @returns {{
 *   view: EditorView,
 *   getCode: () => string,
 *   setCode: (text: string) => void,
 *   setErrorLine: (lineNumber: number | null) => void,
 *   focus: () => void,
 *   destroy: () => void
 * }}
 */
export function createEditor(parent, { doc = '', onChange, label = 'Python code', maxLength, onTooLong } = {}) {
  const view = new EditorView({
    parent,
    state: EditorState.create({ doc, extensions: editorExtensions({ onChange, label, maxLength, onTooLong }) }),
  });

  return {
    view,
    getCode: () => view.state.doc.toString(),
    /** Replace the whole document in one transaction. Clears the error line; no onChange. */
    setCode(text) {
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: String(text) },
        effects: setErrorLineEffect.of(null),
        selection: { anchor: 0 },
        annotations: programmatic.of(true),
      });
    },
    /** Highlight line n (1-based) and scroll it into view; null clears. */
    setErrorLine(lineNumber) {
      const { doc: current } = view.state;
      if (lineNumber === null || lineNumber === undefined) {
        view.dispatch({ effects: setErrorLineEffect.of(null), annotations: programmatic.of(true) });
        return;
      }
      if (!Number.isInteger(lineNumber) || lineNumber < 1 || lineNumber > current.lines) return;
      view.dispatch({
        effects: [
          setErrorLineEffect.of(lineNumber),
          EditorView.scrollIntoView(current.line(lineNumber).from, { y: 'nearest', yMargin: 24 }),
        ],
        annotations: programmatic.of(true),
      });
    },
    focus: () => view.focus(),
    destroy: () => view.destroy(),
  };
}
