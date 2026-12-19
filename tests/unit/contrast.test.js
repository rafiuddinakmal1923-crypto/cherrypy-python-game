// WCAG contrast guard (UI.md §7, NFR-08): every text/background token pair the
// CSS actually uses, plus focus rings, input borders and the canvas labels.
// Text needs 4.5:1; large text (24 px bold and up) and UI parts need 3:1.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { DEFAULT_PALETTE } from '../../src/game/sprites.js';

const css = readFileSync(new URL('../../src/styles/tokens.css', import.meta.url), 'utf8');
const TOKENS = Object.fromEntries([...css.matchAll(/--color-([a-z-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1], m[2]]));

/** Relative luminance of #rrggbb (WCAG 2.x). */
function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio of two #rrggbb colours. */
function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const TEXT = 4.5;
const LARGE = 3; // large text, icons/glyphs, UI component boundaries, focus rings

// [foreground token, background token, minimum, where it is used]
const PAIRS = [
  ['surface', 'pandan', TEXT, 'top bar, primary button, login hero, passed node'],
  ['surface', 'pandan-dark', TEXT, 'star count pill, presenter panel, language pill'],
  ['turmeric', 'pandan-dark', LARGE, 'star glyph in the top bar, presenter focus ring'],
  ['pandan-dark', 'surface', TEXT, 'secondary button, pressed language pill, titles'],
  ['pandan-dark', 'mint', TEXT, 'progress pill, speed toggle on, passed chip'],
  ['ink', 'turmeric', TEXT, 'accent button (Run, Continue), current node'],
  ['ink', 'turmeric-soft', TEXT, 'badge chip'],
  ['ink', 'turmeric-dark', TEXT, 'accent button hover (Run, Continue, Save backup)'],
  ['muted', 'locked', TEXT, 'disabled button text'],
  ['turmeric-ink', 'turmeric-soft', TEXT, 'concept chip, hints panel, avatar'],
  ['turmeric-ink', 'surface', TEXT, 'hint number'],
  ['ink', 'surface', TEXT, 'body text on cards'],
  ['ink', 'ground', TEXT, 'body text on the page'],
  ['ink-soft', 'surface', TEXT, 'secondary text'],
  ['ink-soft', 'ground', TEXT, 'secondary text'],
  ['ink-soft', 'mint', TEXT, 'report stat labels'],
  ['muted', 'surface', TEXT, 'captions, node labels, Output label'],
  ['muted', 'ground', TEXT, 'test chips (not run), world note, divider'],
  ['muted', 'mint', TEXT, 'captions on mint'],
  ['muted', 'turmeric-soft', TEXT, 'continue card meta on hover'],
  ['locked-ink', 'locked', LARGE, 'locked node number (24 px bold)'],
  ['locked-ink', 'surface', TEXT, 'star not earned in the pass dialog'],
  ['pandan', 'surface', TEXT, 'link buttons, open node number'],
  ['pandan', 'ground', TEXT, 'link buttons on the page'],
  ['star', 'surface', LARGE, 'star glyphs on cards'],
  ['star', 'ground', LARGE, 'star glyphs in the pass rows'],
  ['code-text', 'code-bg', TEXT, 'editor text, printed output'],
  ['code-text', 'code-bar', TEXT, 'editor toolbar'],
  ['code-dim', 'code-bg', TEXT, 'line numbers, comments, Printed label'],
  ['code-dim', 'code-bar', TEXT, '"Robo knows" footer'],
  ['code-fn', 'code-bar', TEXT, 'function names in the footer'],
  ['code-fn', 'code-bg', TEXT, 'syntax: functions'],
  ['code-keyword', 'code-bg', TEXT, 'syntax: keywords'],
  ['code-num', 'code-bg', TEXT, 'syntax: numbers'],
  ['turmeric-soft', 'code-bg', TEXT, 'syntax: strings'],
  ['turmeric', 'code-bg', TEXT, 'error line number, editor focus ring'],
  ['turmeric', 'code-bar', LARGE, 'focus ring in the editor toolbar'],
  ['code-dim', 'code-bar', LARGE, 'Reset button border'],
  ['alert-ink', 'alert-bg', TEXT, 'friendly error title, failed chip'],
  ['alert-text', 'alert-bg', TEXT, 'friendly error text, banner'],
  ['alert-ink', 'surface', TEXT, 'PIN message, backup error'],
  ['alert-ink', 'ground', TEXT, 'Output alert line'],
  ['alert-text', 'surface', TEXT, "Python's raw message"],
  ['surface', 'ink', TEXT, 'toast'],
  ['pandan', 'surface', LARGE, 'focus ring on cards'],
  ['pandan', 'ground', LARGE, 'focus ring on the page'],
  ['pandan', 'mint', LARGE, 'focus ring on mint'],
  ['pandan', 'turmeric-soft', LARGE, 'focus ring in the hints panel'],
  ['pandan', 'alert-bg', LARGE, 'focus ring in the error card'],
  ['surface', 'pandan', LARGE, 'focus ring on the top bar and hero'],
  ['field-line', 'surface', LARGE, 'text field and select borders, dashed bonus row'],
];

describe('contrast of token pairs (UI.md §7)', () => {
  it('finds every token it checks', () => {
    for (const [fg, bg] of PAIRS) {
      expect(TOKENS[fg], fg).toMatch(/^#/);
      expect(TOKENS[bg], bg).toMatch(/^#/);
    }
  });

  it('computes known ratios', () => {
    expect(contrast('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
    expect(contrast('#FFFFFF', '#FFFFFF')).toBeCloseTo(1, 5);
  });

  it.each(PAIRS)('%s on %s ≥ %s (%s)', (fg, bg, min) => {
    expect(contrast(TOKENS[fg], TOKENS[bg])).toBeGreaterThanOrEqual(min);
  });
});

describe('contrast of canvas text (game view)', () => {
  const P = DEFAULT_PALETTE;
  const CANVAS = [
    ['ripeInk', 'grass', TEXT, 'ripe tree label'],
    ['rawInk', 'grass', TEXT, 'raw tree label'],
    ['ink', 'grass', TEXT, 'rotten tree label'],
    ['ripeInk', 'surface', TEXT, 'look bubble: ripe'],
    ['rawInk', 'surface', TEXT, 'look bubble: raw'],
    ['boardText', 'board', TEXT, 'sign and menu text'],
    ['boardDim', 'board', TEXT, 'blank sign text'],
    ['turmeric', 'board', TEXT, 'menu title'],
    ['muted', 'sky', TEXT, '"+n" more customers'],
    ['surface', 'pandan', TEXT, 'basket count badge'],
    ['surface', 'alert', TEXT, 'compost count badge'],
  ];
  it.each(CANVAS)('%s on %s ≥ %s (%s)', (fg, bg, min) => {
    expect(contrast(P[fg], P[bg])).toBeGreaterThanOrEqual(min);
  });

  it('keeps the canvas copies of tokens in step with tokens.css', () => {
    expect(P.boardDim.toUpperCase()).toBe(TOKENS['code-dim'].toUpperCase());
    expect(P.ripeInk.toUpperCase()).toBe(TOKENS['turmeric-ink'].toUpperCase());
    expect(P.muted.toUpperCase()).toBe(TOKENS.muted.toUpperCase());
    expect(P.board.toUpperCase()).toBe(TOKENS['code-bg'].toUpperCase());
  });
});
