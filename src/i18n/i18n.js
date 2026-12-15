// Interface text lookup (EN default, BM). No storage here: the progress store
// remembers the chosen language and calls setLang() on start-up.
import en from './en.json';
import ms from './ms.json';

/** Supported language codes. */
export const LANGS = ['en', 'ms'];

const DICTS = { en, ms };

let current = 'en';
let listeners = [];

/**
 * Current interface language.
 * @returns {'en' | 'ms'}
 */
export function getLang() {
  return current;
}

/**
 * Switch the interface language. Unsupported codes are ignored. Listeners are
 * called only when the language actually changes.
 * @param {string} lang - 'en' or 'ms'
 */
export function setLang(lang) {
  if (!LANGS.includes(lang) || lang === current) return;
  current = lang;
  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.lang = lang;
  }
  for (const fn of [...listeners]) fn(lang);
}

/**
 * Subscribe to language changes.
 * @param {(lang: string) => void} fn
 * @returns {() => void} unsubscribe function
 */
export function onLangChange(fn) {
  listeners.push(fn);
  return () => {
    listeners = listeners.filter((f) => f !== fn);
  };
}

/**
 * Look up a message. Falls back to English, then to the key itself.
 * `{name}` placeholders are replaced from `params`; a placeholder with no
 * matching param (missing, null or undefined) is left as it is.
 * @param {string} key
 * @param {Record<string, unknown>} [params]
 * @returns {string}
 */
export function t(key, params) {
  const raw = DICTS[current][key] ?? en[key];
  if (raw === undefined) return key;
  if (!params) return raw;
  return raw.replace(/\{(\w+)\}/g, (match, name) => {
    const value = params[name];
    return value === undefined || value === null ? match : String(value);
  });
}

/**
 * Whether a key exists in the English dictionary.
 * @param {string} key
 * @returns {boolean}
 */
export function has(key) {
  return Object.prototype.hasOwnProperty.call(en, key);
}

/**
 * Fill every `data-i18n*` element under `root` with the current language.
 * - `data-i18n="key"` sets textContent
 * - `data-i18n-placeholder`, `data-i18n-aria`, `data-i18n-title` set the
 *   placeholder, aria-label and title attributes
 * - `data-i18n-params` holds optional JSON params (bad JSON is treated as {})
 * @param {ParentNode} root
 */
export function applyI18n(root) {
  if (!root || typeof root.querySelectorAll !== 'function') return;
  for (const el of root.querySelectorAll('[data-i18n],[data-i18n-placeholder],[data-i18n-aria],[data-i18n-title]')) {
    let params;
    const raw = el.getAttribute('data-i18n-params');
    if (raw) {
      try {
        params = JSON.parse(raw);
      } catch {
        params = {};
      }
    }
    if (el.hasAttribute('data-i18n')) el.textContent = t(el.getAttribute('data-i18n'), params);
    if (el.hasAttribute('data-i18n-placeholder')) {
      el.setAttribute('placeholder', t(el.getAttribute('data-i18n-placeholder'), params));
    }
    if (el.hasAttribute('data-i18n-aria')) {
      el.setAttribute('aria-label', t(el.getAttribute('data-i18n-aria'), params));
    }
    if (el.hasAttribute('data-i18n-title')) {
      el.setAttribute('title', t(el.getAttribute('data-i18n-title'), params));
    }
  }
}

/** Test helper: reset to English and drop all listeners. */
export function _resetForTests() {
  current = 'en';
  listeners = [];
}
