// Report card screen (route '#/report'; UI.md §4.5, Figma frame 5; SRS FR-29 to
// FR-33). Left: the A4-style preview, the same markup as the downloaded file,
// rendered into the page (no iframe, so the CSP stays as it is). Right: the
// actions column. The preview scrolls inside its panel; the page never does.
import '../report/print.css';
import '../styles/report.css';
import { t, getLang, onLangChange, applyI18n } from '../i18n/i18n.js';
import { createTopbar } from '../ui/topbar.js';
import { downloadText } from '../store/download.js';
import { buildReportModel, renderReportBody, renderReportHtml } from '../report/report.js';
import { reportFileName, formatDate } from '../report/format.js';
import { buildPy, pyFileName } from '../report/pyexport.js';

/** Longest wait for Python to finish loading before the code is exported as comments. */
const PYTHON_WAIT_MS = 30000;

/** Class on <html> while this screen is shown, so the app's print rules apply only here. */
const ROOT_CLASS = 'route-report';

let current = null;

/**
 * Wait until Python is ready. Resolves true when ready, false when it failed
 * or took longer than `ms`.
 * @param {{ state: { phase: string }, subscribe: Function }} python
 * @param {number} ms
 * @returns {Promise<boolean>}
 */
function waitForPython(python, ms) {
  if (!python) return Promise.resolve(false);
  if (python.state?.phase === 'ready') return Promise.resolve(true);
  if (python.state?.phase !== 'loading') return Promise.resolve(false);
  return new Promise((resolve) => {
    let off = () => {};
    const timer = setTimeout(() => {
      off();
      resolve(false);
    }, ms);
    off = python.subscribe((s) => {
      if (s.phase === 'loading') return;
      clearTimeout(timer);
      off();
      resolve(s.phase === 'ready');
    });
  });
}

/**
 * Ids of levels whose saved code runs in the game with no Python error in any
 * scenario. Runs one level after another; results are cached by code.
 * @param {object} runner ctx.python.runner
 * @param {object[]} levels
 * @param {object} progress
 * @param {Map<string, boolean>} cache key `${id}\n${code}`
 * @param {() => boolean} alive
 * @returns {Promise<number[]>}
 */
async function findOkIds(runner, levels, progress, cache, alive) {
  const ok = [];
  for (const level of levels) {
    if (!alive()) break;
    const code = progress?.levels?.[String(level.id)]?.code;
    if (typeof code !== 'string' || code.trim() === '') continue;
    const key = `${level.id}\n${code}`;
    if (!cache.has(key)) {
      let good = false;
      try {
        const results = await runner.run(code, level);
        good = Array.isArray(results) && results.length > 0 && results.every((r) => r?.error == null);
      } catch {
        good = false;
      }
      cache.set(key, good);
    }
    if (cache.get(key)) ok.push(level.id);
  }
  return ok;
}

/**
 * @param {HTMLElement} root
 * @param {object} ctx app context (store, python, levels, toast)
 */
export async function render(root, ctx) {
  const inst = { alive: true, cleanups: [], busy: false };
  current = inst;
  const { store } = ctx;

  let loaded = null;
  try {
    loaded = await ctx.levels;
  } catch (err) {
    console.error('Levels failed to load', err);
  }
  if (!inst.alive) return;
  const levels = loaded?.levels ?? [];
  const runCache = new Map();

  document.documentElement.classList.add(ROOT_CLASS);
  inst.cleanups.push(() => document.documentElement.classList.remove(ROOT_CLASS));

  const screen = document.createElement('div');
  screen.className = 'screen report-screen';

  const topbar = createTopbar(ctx, {
    context: () => t('report.title'),
    showSwitch: false,
    showMap: true,
    starsTotal: Math.max(levels.length, 16) * 3,
  });
  inst.cleanups.push(topbar.destroy);

  const main = document.createElement('main');
  main.className = 'report__body';
  main.innerHTML = `
    <section class="report-preview" tabindex="0" data-i18n-aria="report.previewLabel"></section>
    <aside class="report-actions">
      <h2 class="report-actions__title" data-i18n="report.takeHome"></h2>
      <button type="button" class="btn btn-primary report-actions__btn report-actions__report" data-i18n="report.download"></button>
      <button type="button" class="btn btn-secondary report-actions__btn report-actions__code"></button>
      <button type="button" class="btn btn-secondary report-actions__btn report-actions__print" data-i18n="report.print"></button>
      <p class="report-actions__tip" data-i18n="report.tip"></p>
    </aside>`;
  screen.append(topbar.el, main);
  root.append(screen);

  const preview = main.querySelector('.report-preview');
  const codeBtn = main.querySelector('.report-actions__code');

  const model = () => buildReportModel({ progress: store.progress, levels, lang: getLang(), t, now: new Date() });

  function renderAll() {
    if (!store.progress) return;
    applyI18n(screen);
    codeBtn.textContent = t(inst.busy ? 'report.preparing' : 'report.code');
    const top = preview.scrollTop;
    // The router puts focus on the card's h1; re-rendering replaces it, so put
    // focus back on the new one instead of letting it fall to <body>.
    const active = document.activeElement;
    const hadFocus = active !== preview && preview.contains(active);
    preview.innerHTML = renderReportBody(model(), t);
    preview.scrollTop = top;
    if (hadFocus) {
      const h1 = preview.querySelector('h1');
      if (h1) {
        h1.setAttribute('tabindex', '-1');
        h1.focus({ preventScroll: true });
      } else preview.focus({ preventScroll: true });
    }
  }

  main.querySelector('.report-actions__report').addEventListener('click', () => {
    if (!store.progress) return;
    store.flush();
    const html = renderReportHtml(model(), { t });
    if (downloadText(reportFileName(store.progress.student), html, 'text/html')) ctx.toast('report.savedReport');
  });

  codeBtn.addEventListener('click', async () => {
    if (inst.busy || !store.progress) return;
    store.flush();
    inst.busy = true;
    codeBtn.disabled = true;
    codeBtn.setAttribute('aria-busy', 'true');
    renderAll();
    let okIds = [];
    let python = false;
    try {
      python = await waitForPython(ctx.python, PYTHON_WAIT_MS);
      if (python && inst.alive) {
        okIds = await findOkIds(ctx.python.runner, levels, store.progress, runCache, () => inst.alive);
      }
    } catch (err) {
      console.error('Checking the code failed', err);
      python = false;
      okIds = [];
    }
    if (!inst.alive) return;
    const progress = store.progress;
    if (progress) {
      const student = progress.student;
      const fileName = pyFileName(student);
      const text = buildPy({
        student,
        levels,
        progress,
        okIds,
        dateText: formatDate(new Date(), getLang()),
        fileName,
      });
      if (downloadText(fileName, text, 'text/x-python')) {
        ctx.toast(python ? 'report.savedCode' : 'report.savedCodeComments');
      }
    }
    inst.busy = false;
    codeBtn.disabled = false;
    codeBtn.removeAttribute('aria-busy');
    renderAll();
  });

  main.querySelector('.report-actions__print').addEventListener('click', () => {
    renderAll();
    window.print();
  });

  renderAll();
  inst.cleanups.push(onLangChange(renderAll));
  inst.cleanups.push(store.subscribe(renderAll));
}

/** Remove listeners and the print class. */
export function destroy() {
  const inst = current;
  current = null;
  if (!inst) return;
  inst.alive = false;
  for (const fn of inst.cleanups.reverse()) {
    try {
      fn();
    } catch {
      // keep cleaning up
    }
  }
  inst.cleanups = [];
}
