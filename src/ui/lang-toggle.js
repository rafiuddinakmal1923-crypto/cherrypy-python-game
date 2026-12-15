// EN/BM language toggle (Figma: pill on a pandan-dark track). Two real
// buttons with aria-pressed inside a labelled group. Used on the login hero
// and in the top bar.
import { LANGS, getLang, setLang, onLangChange, t } from '../i18n/i18n.js';

// Short pill labels are language codes, the same in both languages.
const SHORT = { en: 'EN', ms: 'BM' };

/**
 * Create a language toggle.
 * @param {object} [opts]
 * @param {'pandan'|'light'} [opts.variant] background it sits on (default pandan)
 * @returns {{ el: HTMLElement, destroy: () => void }}
 */
export function createLangToggle({ variant = 'pandan' } = {}) {
  const el = document.createElement('div');
  el.className = `lang-toggle lang-toggle--${variant}`;
  el.setAttribute('role', 'group');

  const buttons = LANGS.map((lang) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'lang-toggle__pill';
    b.lang = lang;
    b.textContent = SHORT[lang] ?? lang.toUpperCase();
    b.dataset.lang = lang;
    b.addEventListener('click', () => setLang(lang));
    el.append(b);
    return b;
  });

  function refresh() {
    el.setAttribute('aria-label', t('lang.label'));
    const cur = getLang();
    for (const b of buttons) {
      b.setAttribute('aria-pressed', String(b.dataset.lang === cur));
      b.title = t(`lang.${b.dataset.lang}`);
    }
  }

  refresh();
  const unsub = onLangChange(refresh);
  return { el, destroy: unsub };
}
