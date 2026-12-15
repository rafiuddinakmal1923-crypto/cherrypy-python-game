// Interface text lookup: EN/BM dictionaries, placeholders, language switching.
import { describe, it, expect, beforeEach, vi } from 'vitest';
import en from '../../src/i18n/en.json';
import ms from '../../src/i18n/ms.json';
import {
  LANGS, getLang, setLang, onLangChange, t, has, applyI18n, _resetForTests,
} from '../../src/i18n/i18n.js';

// Every key in docs/UI.md section 6 (Interface copy).
const UI_MD_KEYS = [
  'login.title', 'login.name', 'login.school', 'login.class', 'login.start',
  'login.continue', 'login.or', 'login.loadBackup',
  'loading.python', 'loading.typeWhile', 'loading.failed',
  'map.welcome', 'map.continue', 'map.saveBackup', 'map.reportCard', 'map.unlocksAfter',
  'level.run', 'level.running', 'level.reset', 'level.resetConfirm', 'level.hint',
  'level.output', 'level.robotKnows', 'level.confused', 'level.notYet', 'level.showPython',
  'test.notRun', 'test.passed',
  'pass.title', 'pass.star.passed', 'pass.star.short', 'pass.star.bonus',
  'pass.tryBonus', 'pass.next', 'pass.saved',
  'checkpoint.title', 'checkpoint.save', 'checkpoint.later',
  'pin.title',
  'report.title', 'report.download', 'report.code', 'report.print', 'report.tip',
  'banner.saveFailed',
];

const placeholders = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

// Minimal fake element: enough for applyI18n (no DOM in Node).
function fakeEl(attrs = {}) {
  const map = { ...attrs };
  return {
    textContent: '',
    getAttribute: (n) => (n in map ? map[n] : null),
    setAttribute: (n, v) => { map[n] = String(v); },
    hasAttribute: (n) => n in map,
    _attrs: map,
  };
}
const fakeRoot = (els) => ({ querySelectorAll: () => els });

beforeEach(() => {
  _resetForTests();
});

describe('t()', () => {
  it('defaults to English', () => {
    expect(getLang()).toBe('en');
    expect(t('common.ok')).toBe('OK');
    expect(t('level.run')).toBe('Run');
  });

  it('returns the Malay text after setLang("ms")', () => {
    setLang('ms');
    expect(t('level.running')).toBe('Sedang berjalan…');
    expect(t('common.cancel')).toBe('Batal');
  });

  it('returns the key itself for an unknown key', () => {
    expect(t('no.such.key')).toBe('no.such.key');
    setLang('ms');
    expect(t('no.such.key')).toBe('no.such.key');
  });

  it('returns the matching value for every en key in both languages', () => {
    for (const key of Object.keys(en)) {
      expect(t(key)).toBe(en[key]);
    }
    setLang('ms');
    for (const key of Object.keys(ms)) {
      expect(t(key)).toBe(ms[key]);
    }
  });

  it('replaces {placeholders} from params', () => {
    expect(t('login.continue', { name: 'Aisyah' })).toBe('Continue as Aisyah');
    expect(t('level.hint', { n: 2 })).toBe('Hint · 2 left');
    expect(t('login.continueMeta', { school: 'MRSM', class: '4 A', level: 3, stars: 5 }))
      .toBe('MRSM · 4 A · Level 3, 5 stars');
  });

  it('keeps a placeholder whose param is missing, null or undefined', () => {
    expect(t('login.continue')).toBe('Continue as {name}');
    expect(t('login.continue', {})).toBe('Continue as {name}');
    expect(t('login.continue', { name: null })).toBe('Continue as {name}');
    expect(t('login.continue', { name: undefined })).toBe('Continue as {name}');
  });

  it('converts a param value with String()', () => {
    expect(t('map.continue', { n: 0 })).toBe('Continue level 0');
  });
});

describe('setLang()', () => {
  it('ignores unsupported codes', () => {
    setLang('fr');
    expect(getLang()).toBe('en');
    expect(LANGS).toEqual(['en', 'ms']);
  });

  it('fires listeners once per real change, with the new language', () => {
    const fn = vi.fn();
    onLangChange(fn);
    setLang('ms');
    setLang('ms');
    setLang('en');
    setLang('fr');
    expect(fn.mock.calls).toEqual([['ms'], ['en']]);
  });

  it('unsubscribe stops further calls', () => {
    const fn = vi.fn();
    const off = onLangChange(fn);
    off();
    setLang('ms');
    expect(fn).not.toHaveBeenCalled();
  });

  it('_resetForTests returns to English and clears listeners', () => {
    const fn = vi.fn();
    onLangChange(fn);
    setLang('ms');
    _resetForTests();
    expect(getLang()).toBe('en');
    setLang('ms');
    expect(fn).toHaveBeenCalledTimes(1);
  });
});

describe('has()', () => {
  it('is true for existing keys and false otherwise', () => {
    expect(has('login.start')).toBe(true);
    expect(has('nope')).toBe(false);
    expect(has('constructor')).toBe(false);
  });
});

describe('applyI18n()', () => {
  it('sets text, placeholder, aria-label and title, with params', () => {
    const text = fakeEl({ 'data-i18n': 'login.continue', 'data-i18n-params': '{"name":"Ali"}' });
    const ph = fakeEl({ 'data-i18n-placeholder': 'login.namePlaceholder' });
    const aria = fakeEl({ 'data-i18n-aria': 'topbar.switch' });
    const title = fakeEl({ 'data-i18n-title': 'topbar.map' });
    applyI18n(fakeRoot([text, ph, aria, title]));
    expect(text.textContent).toBe('Continue as Ali');
    expect(ph._attrs.placeholder).toBe('e.g. Muhammad Hafiz');
    expect(aria._attrs['aria-label']).toBe('Switch student');
    expect(title._attrs.title).toBe('Map');
  });

  it('uses the current language', () => {
    const el = fakeEl({ 'data-i18n': 'common.ok' });
    setLang('ms');
    applyI18n(fakeRoot([el]));
    expect(el.textContent).toBe('OK');
    const el2 = fakeEl({ 'data-i18n': 'common.cancel' });
    applyI18n(fakeRoot([el2]));
    expect(el2.textContent).toBe('Batal');
  });

  it('does not throw on bad JSON params', () => {
    const el = fakeEl({ 'data-i18n': 'login.continue', 'data-i18n-params': '{bad' });
    expect(() => applyI18n(fakeRoot([el]))).not.toThrow();
    expect(el.textContent).toBe('Continue as {name}');
  });

  it('does nothing without a root', () => {
    expect(() => applyI18n(null)).not.toThrow();
  });
});

describe('dictionary integrity', () => {
  it('en.json and ms.json have exactly the same keys', () => {
    expect(Object.keys(ms).sort()).toEqual(Object.keys(en).sort());
  });

  it('no value is empty', () => {
    for (const dict of [en, ms]) {
      for (const [key, value] of Object.entries(dict)) {
        expect(typeof value, key).toBe('string');
        expect(value.trim(), key).not.toBe('');
      }
    }
  });

  it('each key has the same {placeholders} in EN and BM', () => {
    for (const key of Object.keys(en)) {
      expect(placeholders(ms[key]), key).toEqual(placeholders(en[key]));
    }
  });

  it('every key listed in docs/UI.md section 6 exists', () => {
    const missing = UI_MD_KEYS.filter((k) => !has(k));
    expect(missing).toEqual([]);
    for (const k of UI_MD_KEYS) expect(k in ms, k).toBe(true);
  });

  it('the new interface keys exist', () => {
    for (const k of [
      'brand', 'lang.label', 'lang.en', 'lang.ms', 'login.tagline', 'login.namePlaceholder',
      'login.schoolPlaceholder', 'login.classPlaceholder', 'login.continueMeta',
      'login.continueMetaNew', 'loading.ready', 'loading.retry', 'backup.loaded',
      'backup.invalid', 'backup.confirmReplace', 'backup.saved', 'topbar.stars',
      'topbar.switch', 'topbar.map', 'map.comingSoon', 'common.cancel', 'common.ok',
    ]) {
      expect(has(k), k).toBe(true);
    }
  });
});
