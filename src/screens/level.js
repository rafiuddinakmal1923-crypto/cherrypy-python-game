// Level screen (route '#/level/:id'; UI.md §4.3, §4.4; Figma frames 3 and 4;
// SRS FR-09 to FR-24). Story strip, hints panel, editor, game view (canvas,
// src/game/renderer.js), Output card and the Level passed dialog. Student code
// runs only in the worker (ctx.python.runner); this screen only shows the data
// that comes back.
import '../styles/level.css';
import { t, getLang, onLangChange, applyI18n } from '../i18n/i18n.js';
import { createTopbar } from '../ui/topbar.js';
import { StateEffect } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { createEditor } from '../editor/editor.js';
import { renderInline, renderMini, escapeHtml } from '../ui/mini-markdown.js';
import { getLevel } from '../levels/loader.js';
import { starCount } from '../checker/checker.js';
import { openDialog } from '../ui/dialog.js';
import {
  pakAbuAvatar, roboConfused, roboHappy, roboCelebrates, starBig, iconCheck, iconClock, iconChevronDown, iconMedal,
} from '../ui/art.js';
import { awardBadges } from '../store/badges.js';
import { canOpenLevel } from '../store/unlock.js';
import { MAX_CODE } from '../store/store.js';
import { triggerBackup } from '../app/backup.js';
import { play } from '../audio/audio.js';
import { badgeLine, needsCheckpoint } from './map-view.js';
import {
  pickText, scenarioChips, runOutcome, describeOutcome, applyRun, showStuckLine, announceText,
} from './level-logic.js';
import { createGameView } from '../game/renderer.js';
import {
  parseLevelId, levelContext, initialCode, chipParts, hintPanelState, passRows, passNextHash,
  createTimeTracker, worldKey, isPreviewOnly, groupOf,
} from './level-view.js';

/** How often time on the level is added to the store while the screen is open. */
const TIME_SAVE_MS = 30_000;
/** Longest wait for the replay before the Continue button shows anyway. */
const PASS_WAIT_MS = 6_000;
/** Shortest time the student sees Robo's run and the output before Continue shows. */
const PASS_MIN_MS = 1_500;

let current = null; // the live screen instance: { alive, cleanups }
let speed = 1; // replay speed (1 or 2); kept across levels
let storyCollapsed = false; // story strip folded to one line; kept across levels this session

/** Set an element's i18n key (and params) and fill it now. */
function setKey(el, key, params) {
  el.setAttribute('data-i18n', key);
  if (params) el.setAttribute('data-i18n-params', JSON.stringify(params));
  else el.removeAttribute('data-i18n-params');
  el.textContent = t(key, params);
}

/** Python code is English even when the interface is BM (screen readers pronounce it right). */
function markEnglish(container) {
  for (const el of container.querySelectorAll('code, pre')) el.setAttribute('lang', 'en');
}

/** Friendly screen when the level file could not be loaded. */
function renderLoadFailed(root, ctx, inst) {
  const screen = document.createElement('div');
  screen.className = 'screen level level--failed';
  const topbar = createTopbar(ctx, { showSwitch: false, showMap: true });
  inst.cleanups.push(topbar.destroy);
  const main = document.createElement('main');
  main.className = 'level-failed';
  main.innerHTML = `
    <section class="card level-failed__card">
      ${roboConfused(56)}
      <h1 class="level-failed__text" data-i18n="level.loadFailed"></h1>
      <a class="btn btn-primary" href="#/map" data-i18n="topbar.map"></a>
    </section>`;
  screen.append(topbar.el, main);
  root.append(screen);
  applyI18n(screen);
  inst.cleanups.push(onLangChange(() => applyI18n(screen)));
}

/**
 * @param {HTMLElement} root
 * @param {object} ctx app context (store, python, levels, go)
 * @param {{ id?: string }} params route params
 */
export async function render(root, ctx, params = {}) {
  const inst = { alive: true, cleanups: [] };
  current = inst;
  const { store, python } = ctx;
  const id = parseLevelId(params.id);
  let loaded = null;
  try {
    loaded = await ctx.levels;
  } catch (err) {
    console.error('Levels failed to load', err);
  }
  if (!inst.alive) return;
  const level = id ? getLevel(loaded, id) : undefined;
  if (!level || !store.progress) {
    renderLoadFailed(root, ctx, inst);
    return;
  }

  const key = String(level.id);
  const sid = store.progress.student.id;
  // Presenter mode on a level the student has not unlocked: a read-only preview.
  // Nothing (code, runs, hints, time, passes) is written to the student's record.
  // It ends as soon as the level becomes unlocked (the presenter panel's Unlock button).
  let readOnly = isPreviewOnly(canOpenLevel(store.progress, level.id));
  const sameStudent = () => !readOnly && store.progress?.student?.id === sid;
  /** The stored entry, read fresh each time (a run replaces the object). */
  const entry = () => (sameStudent() ? store.progress.levels?.[key] ?? null : null);
  let previewHints = 0; // hints opened in a preview (kept in memory only)

  // Create the entry on first open and note when it was first opened.
  if (!readOnly) {
    store.level(level.id);
    if (!entry()?.firstOpenedAt) {
      const nowIso = new Date().toISOString();
      store.update((p) => {
        if (p.levels[key]) p.levels[key].firstOpenedAt = nowIso;
      });
    }
  }

  // State for this visit.
  const clock = createTimeTracker(undefined, document.visibilityState !== 'hidden');
  const onVisibility = () => clock.setVisible(document.visibilityState !== 'hidden');
  document.addEventListener('visibilitychange', onVisibility);
  inst.cleanups.push(() => document.removeEventListener('visibilitychange', onVisibility));
  // Whether the last save worked (the pass dialog tells the truth about it).
  let saveOk = typeof store.saveOk === 'function' ? store.saveOk() : true;
  inst.cleanups.push(store.onSaveState(({ ok }) => {
    saveOk = ok;
    passDialog?.fill();
  }));
  let failedRuns = 0;
  let running = false;
  let last = null; // { outcome, code, newly, results } of the last run, or { internal: true }
  let rawOpen = false;
  let passDialog = null; // { handle, fill }
  let checkpointDialog = null; // { handle, fill, timer }
  let pendingPass = null; // { timer, off } while Continue waits for the replay
  // After a pass: Continue shows once the replay has played (passReady); it opens the
  // Level passed dialog, and after that dialog (passSeen) the card button goes on.
  let passReady = false;
  let passSeen = false;
  let shownId = level.scenarios?.[0]?.id ?? null; // scenario in the game view

  const screen = document.createElement('div');
  screen.className = 'screen level';
  screen.dataset.world = level.world;

  const topbar = createTopbar(ctx, { context: () => levelContext(level, t, groupOf(loaded, level)), showSwitch: false, showMap: true });
  inst.cleanups.push(topbar.destroy);

  const api = Array.isArray(level.api) ? level.api : [];
  // <main> holds the story strip too, so the level title (h1) is inside it.
  const body = document.createElement('main');
  body.className = 'level__body';
  body.innerHTML = `
    <section class="story" data-collapsed="${storyCollapsed}">
      <span class="story__avatar">${pakAbuAvatar(56)}</span>
      <div class="story__text">
        <div class="story__head">
          <h1 class="story__title"></h1>
          <span class="concept-chip story__concept" data-i18n="concept.${escapeHtml(level.concept)}"></span>
        </div>
        <div class="story__more" id="story-more">
          <p class="story__story"></p>
          <p class="story__task"></p>
          <p class="story__bonus" hidden></p>
          <p class="story__preview" hidden data-i18n="level.previewNote"></p>
        </div>
      </div>
      <button type="button" class="btn btn-secondary story__hint" aria-expanded="false" aria-controls="hints-panel"></button>
      <button type="button" class="icon-btn story__fold" aria-controls="story-more">${iconChevronDown()}</button>
    </section>
    <section class="hints" id="hints-panel" aria-labelledby="hints-title" hidden>
      <div class="hints__head">
        <h2 class="hints__title" id="hints-title" data-i18n="hints.title"></h2>
        <div class="hints__foot">
          <button type="button" class="btn btn-secondary hints__next" data-i18n="hints.next"></button>
          <p class="hints__note"></p>
        </div>
        <button type="button" class="link-button hints__close" data-i18n="hints.close"></button>
      </div>
      <ol class="hints__list"></ol>
    </section>
    <div class="workspace">
      <section class="editor-panel">
        <div class="editor-panel__code"></div>
        <!-- After the editor in the DOM (so Esc, Tab lands on Run); CSS order puts the bar on top. -->
        <div class="editor-panel__bar">
          <span class="editor-panel__file code">main.py</span>
          <span class="editor-panel__spacer"></span>
          <button type="button" class="btn btn-accent editor-panel__run" aria-keyshortcuts="Control+Enter Meta+Enter"></button>
          <button type="button" class="btn btn-code editor-panel__reset" data-i18n="level.reset"></button>
        </div>
        <p class="sr-only" id="editor-keys" data-i18n="level.editorKeys"></p>
        <p class="editor-panel__keys" aria-hidden="true" data-i18n="level.keysHint"></p>
        <p class="editor-panel__foot">
          <span class="editor-panel__knows" data-i18n="level.robotKnows"></span>
          ${api.map((name) => `<code class="editor-panel__fn">${escapeHtml(name)}()</code>`).join(' ')}
        </p>
      </section>
      <div class="side">
        <section class="card game-card" aria-labelledby="game-title">
          <div class="game-card__head">
            <h2 class="game-card__title" id="game-title"></h2>
            <span class="game-card__spacer"></span>
            <span class="game-card__readout"></span>
            <div class="speed" role="group" data-i18n-aria="game.speed">
              <button type="button" class="speed__btn" data-speed="1" data-i18n="game.speed1"></button>
              <button type="button" class="speed__btn" data-speed="2" data-i18n="game.speed2"></button>
            </div>
          </div>
          <div class="game-card__stage">
            <canvas class="game-card__canvas" width="660" height="203"></canvas>
          </div>
        </section>
        <section class="card output-card" aria-labelledby="output-title">
          <h2 class="output-card__label" id="output-title" data-i18n="level.output"></h2>
          <div class="output-card__scroll">
            <p class="output-card__empty"></p>
            <div class="stdout" hidden>
              <span class="stdout__label" data-i18n="level.printed"></span>
              <pre class="stdout__text"></pre>
            </div>
            <div class="message" hidden>
              <span class="message__icon"></span>
              <div class="message__body">
                <p class="message__title"></p>
                <p class="message__text"></p>
                <p class="message__scenario"></p>
                <button type="button" class="message__toggle" aria-expanded="false" aria-controls="python-raw"></button>
                <pre class="message__raw" id="python-raw" hidden></pre>
              </div>
            </div>
            <p class="output-card__stuck" hidden></p>
          </div>
          <button type="button" class="btn btn-primary output-card__next" hidden><span class="output-card__next-text"></span><span aria-hidden="true">→</span></button>
          <ul class="chips output-card__chips" data-i18n-aria="level.tests"></ul>
        </section>
      </div>
    </div>
    <p class="sr-only" role="status" id="run-status"></p>`;
  screen.append(topbar.el, body);
  root.append(screen);

  const $ = (sel) => body.querySelector(sel);
  const strip = $('.story');
  const hintBtn = $('.story__hint');
  const foldBtn = $('.story__fold');
  const hintsPanel = $('.hints');
  const hintsList = $('.hints__list');
  const hintsNext = $('.hints__next');
  const hintsNote = $('.hints__note');
  const runBtn = $('.editor-panel__run');
  const resetBtn = $('.editor-panel__reset');
  const codeHost = $('.editor-panel__code');
  const gameTitle = $('.game-card__title');
  const readout = $('.game-card__readout');
  const canvas = $('.game-card__canvas');
  const outScroll = $('.output-card__scroll');
  const outEmpty = $('.output-card__empty');
  const stdoutBox = $('.stdout');
  const stdoutText = $('.stdout__text');
  const msg = $('.message');
  const msgIcon = $('.message__icon');
  const msgTitle = $('.message__title');
  const msgText = $('.message__text');
  const msgScenario = $('.message__scenario');
  const msgToggle = $('.message__toggle');
  const msgRaw = $('.message__raw');
  const chipsEl = $('.chips');
  const stuckEl = $('.output-card__stuck');
  const nextCardBtn = $('.output-card__next');
  const bonusEl = $('.story__bonus');
  const runStatus = $('#run-status');
  const speedBtns = [...body.querySelectorAll('.speed__btn')];

  // ---------- Editor ----------
  function saveCode(code) {
    if (!sameStudent()) return;
    store.update((p) => {
      if (p.levels[key]) p.levels[key].code = code;
    });
  }
  const editor = createEditor(codeHost, {
    doc: initialCode(entry(), level),
    onChange: saveCode,
    label: t('level.editorLabel'),
    maxLength: MAX_CODE,
    onTooLong: () => {
      ctx.toast?.('level.codeTooLong', { n: MAX_CODE.toLocaleString('en') });
    },
  });
  inst.cleanups.push(() => editor.destroy());
  // Preview (e.g. on the projector): long lines wrap so the whole code can be read (D3-4).
  // Also while presenter mode is on (it may be switched on after the screen opened).
  let wrapped = false;
  const wrapLines = () => {
    if (wrapped || !(readOnly || document.documentElement.classList.contains('presenter'))) return;
    wrapped = true;
    editor.view.dispatch({ effects: StateEffect.appendConfig.of(EditorView.lineWrapping) });
  };
  wrapLines();
  const presenterWatch = new MutationObserver(wrapLines);
  presenterWatch.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  inst.cleanups.push(() => presenterWatch.disconnect());
  // Ctrl+Enter runs (captured before CodeMirror's own Mod-Enter).
  codeHost.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      run();
      return;
    }
    // Esc leaves Tab free to move focus until the next other key (no 2 s timer).
    if (e.key === 'Escape') editor.view.setTabFocusMode(true);
    else if (e.key !== 'Tab' && e.key !== 'Shift') editor.view.setTabFocusMode(false);
  }, true);
  codeHost.addEventListener('focusout', () => editor.view.setTabFocusMode(false));
  // Ctrl+Enter also works from anywhere on the screen outside the editor and dialogs.
  const onGlobalRun = (e) => {
    if (!((e.ctrlKey || e.metaKey) && e.key === 'Enter')) return;
    if (codeHost.contains(e.target) || document.querySelector('.modal-scrim')) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName ?? '')) return;
    e.preventDefault();
    run();
  };
  document.addEventListener('keydown', onGlobalRun);
  inst.cleanups.push(() => document.removeEventListener('keydown', onGlobalRun));

  resetBtn.addEventListener('click', () => {
    if (!window.confirm(t('level.resetConfirm'))) return;
    editor.setCode(level.starterCode);
    saveCode(level.starterCode);
    editor.focus();
  });

  // ---------- Story strip ----------
  function renderStory() {
    const lang = getLang();
    $('.story__title').textContent = pickText(level.title, lang);
    $('.story__story').textContent = pickText(level.story, lang);
    $('.story__task').innerHTML = renderInline(pickText(level.task, lang));
    // Once passed, the bonus task stays in view until its star is earned (D10).
    const stars = entry()?.stars ?? {};
    const bonusTask = pickText(level.bonus?.task, lang);
    const showBonus = Boolean(stars.passed && !stars.bonus && bonusTask);
    bonusEl.hidden = !showBonus;
    bonusEl.innerHTML = showBonus ? `<strong>${escapeHtml(t('level.bonusLine'))}</strong> ${renderInline(bonusTask)}` : '';
    $('.story__preview').hidden = !readOnly;
    markEnglish(strip);
    strip.dataset.collapsed = String(storyCollapsed);
    foldBtn.setAttribute('aria-expanded', String(!storyCollapsed));
    foldBtn.setAttribute('aria-label', t(storyCollapsed ? 'level.storyShow' : 'level.storyHide'));
    foldBtn.title = foldBtn.getAttribute('aria-label');
    editor.view.contentDOM.setAttribute('aria-label', t('level.editorLabel'));
    editor.view.contentDOM.setAttribute('aria-describedby', 'editor-keys');
  }
  foldBtn.addEventListener('click', () => {
    storyCollapsed = !storyCollapsed;
    renderStory();
  });

  // ---------- Hints (FR-22) ----------
  const hintState = () => hintPanelState({ hintsUsed: readOnly ? previewHints : entry()?.hintsUsed ?? 0, failedRuns, secondsOpen: clock.elapsed() });

  function renderHintFoot() {
    const s = hintState();
    hintBtn.textContent = t('level.hint', { n: s.left });
    hintsNext.hidden = !s.canOpenNext;
    if (s.allOpen) hintsNote.textContent = t('hints.allOpen');
    else if (s.lockedSeconds != null) hintsNote.textContent = t('hints.locked', { s: s.lockedSeconds });
    else hintsNote.textContent = '';
    hintsNote.hidden = hintsNote.textContent === '';
  }

  /** Marks the list when hints are cut off above/below, so CSS can fade that edge. */
  function updateHintCue() {
    const above = hintsList.scrollTop > 2;
    const below = hintsList.scrollTop + hintsList.clientHeight < hintsList.scrollHeight - 2;
    if (above && below) hintsList.dataset.more = 'both';
    else if (above) hintsList.dataset.more = 'above';
    else if (below) hintsList.dataset.more = 'below';
    else delete hintsList.dataset.more;
  }
  hintsList.addEventListener('scroll', updateHintCue);

  /** Scrolls so the newest hint starts at the top of the list (whole hint if it fits). */
  function showNewestHint() {
    const items = hintsList.querySelectorAll('.hint');
    const newest = items[items.length - 1];
    if (!newest) return;
    hintsList.style.removeProperty('--hint-fit');
    hintsList.style.setProperty('--hint-fit', `${Math.ceil(newest.getBoundingClientRect().height)}px`);
    hintsList.scrollTop += newest.getBoundingClientRect().top - hintsList.getBoundingClientRect().top;
    updateHintCue();
  }
  /** Same, again after the layout settles (the story strip folds, hints open). */
  function showNewestHintSoon() {
    showNewestHint();
    requestAnimationFrame(() => requestAnimationFrame(showNewestHint));
  }

  // The window or panel changed size (zoom, rotate): keep the newest hint in view.
  if (typeof ResizeObserver !== 'undefined') {
    let lastH = 0;
    new ResizeObserver(() => {
      if (hintsPanel.hidden || hintsList.clientHeight === lastH) return;
      lastH = hintsList.clientHeight;
      showNewestHint();
    }).observe(hintsList);
  }

  function renderHints() {
    const lang = getLang();
    const { opened } = hintState();
    const scroll = hintsList.scrollTop;
    hintsList.innerHTML = (level.hints ?? []).slice(0, opened).map((h, i) => `
      <li class="hint" tabindex="0">
        <span class="hint__n">${escapeHtml(t('hints.n', { n: i + 1 }))}</span>
        <div class="hint__text">${renderMini(pickText(h, lang))}</div>
      </li>`).join('');
    hintsList.scrollTop = scroll;
    updateHintCue();
    markEnglish(hintsList);
    hintBtn.setAttribute('aria-expanded', String(!hintsPanel.hidden));
    renderHintFoot();
  }

  function openNextHint() {
    const s = hintState();
    if (!s.canOpenNext || (!readOnly && !sameStudent())) return;
    if (readOnly) previewHints = Math.min(3, previewHints + 1);
    else {
      store.update((p) => {
        const e = p.levels[key];
        if (e) e.hintsUsed = Math.min(3, (e.hintsUsed ?? 0) + 1);
      });
    }
    renderHints();
    play('hint');
    const items = hintsList.querySelectorAll('.hint');
    const newest = items[items.length - 1];
    newest?.focus({ preventScroll: true });
    showNewestHintSoon();
  }

  function setHintsOpen(open) {
    hintsPanel.hidden = !open;
    screen.dataset.hints = open ? 'open' : 'closed';
    if (open && hintState().opened === 0) openNextHint();
    else {
      renderHints();
      if (open) showNewestHintSoon();
    }
  }
  hintBtn.addEventListener('click', () => setHintsOpen(hintsPanel.hidden));
  $('.hints__close').addEventListener('click', () => {
    setHintsOpen(false);
    hintBtn.focus();
  });
  hintsNext.addEventListener('click', openNextHint);

  // ---------- Game view (UI.md §5) ----------
  const game = createGameView(canvas, {
    getText: t,
    onUpdate: ({ readout: text }) => {
      readout.textContent = text;
      readout.hidden = text === '';
    },
  });
  inst.cleanups.push(() => game.destroy());
  game.setSpeed(speed);

  function syncSpeed() {
    for (const b of speedBtns) b.setAttribute('aria-pressed', String(Number(b.dataset.speed) === speed));
  }
  for (const b of speedBtns) {
    b.addEventListener('click', () => {
      speed = Number(b.dataset.speed);
      game.setSpeed(speed);
      syncSpeed();
    });
  }

  /** The scenario shown in the game view (falls back to scenario 1). */
  function shownScenario() {
    const scenarios = level.scenarios ?? [];
    return scenarios.find((s) => s.id === shownId) ?? scenarios[0];
  }

  /** Card title and speed buttons. */
  function renderGameHead() {
    const shown = shownScenario();
    gameTitle.textContent = t('game.title', { world: t(worldKey(level.world)), scenario: pickText(shown?.label, getLang()) });
    syncSpeed();
  }

  /** Show a scenario: its replay after a run, else its starting world. */
  function showScenario(id) {
    shownId = id;
    const s = shownScenario();
    const result = last?.results?.find((r) => r?.scenario === s?.id) ?? null;
    const chip = last?.outcome?.chips?.find((c) => c.id === s?.id);
    game.show(level, s, result, chip ? { passed: chip.state === 'passed' } : {});
    renderGameHead();
    syncChips();
  }

  function syncChips() {
    for (const b of chipsEl.querySelectorAll('.chip')) b.setAttribute('aria-pressed', String(b.dataset.id === shownScenario()?.id));
  }
  chipsEl.addEventListener('click', (e) => {
    const b = e.target.closest('.chip');
    if (!b || !chipsEl.contains(b)) return;
    showScenario(b.dataset.id);
  });

  // ---------- Output card ----------
  function showMessage(kind, { title, html = '', scenario = '', raw = '' }) {
    msg.hidden = false;
    msg.className = `message message--${kind}`;
    msgIcon.innerHTML = kind === 'ok' ? roboHappy(40) : roboConfused(40);
    msgTitle.textContent = title;
    msgText.innerHTML = html;
    msgText.hidden = html === '';
    msgScenario.textContent = scenario;
    msgScenario.hidden = scenario === '';
    msgToggle.hidden = raw === '';
    msgToggle.setAttribute('aria-expanded', String(rawOpen && raw !== ''));
    msgToggle.textContent = t(rawOpen ? 'level.hidePython' : 'level.showPython');
    msgRaw.textContent = raw;
    msgRaw.hidden = !(rawOpen && raw !== '');
    markEnglish(msg);
  }

  /** Chip content: the ✓/✕ mark is decorative, the words carry the state. */
  function chipHtml(c, lang) {
    const { mark, text } = chipParts(c, lang, t);
    return `${mark ? `<span class="chip__mark" aria-hidden="true">${mark}</span> ` : ''}${escapeHtml(text)}`;
  }

  function renderOutput() {
    const lang = getLang();
    const scroll = outScroll.scrollTop;
    const outcome = last?.outcome ?? null;

    // Only blank lines (e.g. print("")) count as nothing printed.
    const stdout = outcome?.stdout ?? '';
    stdoutBox.hidden = stdout.trim() === '';
    stdoutText.textContent = stdout.replace(/\n$/, '');
    stdoutText.setAttribute('lang', 'en');

    msg.hidden = true;
    if (last?.internal) {
      showMessage('alert', { title: t('level.confusedNoLine'), html: escapeHtml(t('level.runFailed')) });
    } else if (outcome) {
      const d = describeOutcome(outcome, level, { lang, code: last.code, t });
      if (outcome.kind === 'error') {
        showMessage('alert', { title: d.title, html: renderInline(d.message), raw: d.raw ?? '' });
      } else if (outcome.kind === 'notyet') {
        // The test chip below names the test, so the card doesn't repeat it.
        showMessage('alert', { title: d.title, html: renderInline(d.message) });
      } else {
        showMessage('ok', { title: d.title, html: escapeHtml(t('pass.summary')) });
      }
    }

    const pyFailed = python.state.phase === 'failed';
    outEmpty.hidden = !(pyFailed || (!outcome && !last?.internal));
    outEmpty.textContent = pyFailed ? t('loading.failed') : t('level.outputEmpty');
    outEmpty.classList.toggle('output-card__empty--alert', pyFailed);

    const chips = outcome?.chips ?? scenarioChips(level, '', null);
    const focusedId = document.activeElement?.closest?.('.chip')?.dataset.id;
    chipsEl.innerHTML = chips.map((c) => `
      <li class="chips__item"><button type="button" class="chip" data-id="${escapeHtml(c.id)}" data-state="${c.state}" aria-pressed="false">${chipHtml(c, lang)}</button></li>`).join('');
    // After a pass the way forward stays in the card, even if the dialog was closed.
    // It waits for the replay, so the student sees what Robo did first.
    nextCardBtn.hidden = !(outcome?.kind === 'passed' && passReady);
    nextCardBtn.querySelector('.output-card__next-text').textContent = !passSeen
      ? t('pass.continue')
      : t(level.id >= 16 ? 'pass.toReport' : 'pass.next');
    stuckEl.hidden = !(showStuckLine(failedRuns) && outcome && outcome.kind !== 'passed');
    stuckEl.textContent = stuckEl.hidden ? '' : t('level.stuck');
    syncChips();
    if (focusedId) [...chipsEl.querySelectorAll('.chip')].find((b) => b.dataset.id === focusedId)?.focus({ preventScroll: true });
    outScroll.scrollTop = scroll;
  }

  /** Next level, via the backup checkpoint on levels 7 and 13 (after level 16: the report card). */
  function goNext() {
    if (checkpointDialog) return;
    if (needsCheckpoint(level) && !readOnly) openCheckpointDialog();
    else ctx.go(passNextHash(level.id));
  }
  nextCardBtn.addEventListener('click', () => {
    if (passSeen) goNext();
    else if (!passDialog) openPassDialog();
  });

  msgToggle.addEventListener('click', () => {
    rawOpen = !rawOpen;
    msgToggle.setAttribute('aria-expanded', String(rawOpen));
    msgToggle.textContent = t(rawOpen ? 'level.hidePython' : 'level.showPython');
    msgRaw.hidden = !rawOpen;
  });

  // ---------- Run (FR-11, FR-12, FR-18 to FR-20) ----------
  function syncRun() {
    const phase = python.state.phase;
    let k = 'level.run';
    if (running) k = 'level.running';
    else if (phase === 'loading') k = 'loading.python';
    else if (phase === 'failed') k = 'loading.retry';
    setKey(runBtn, k);
    // While running, aria-disabled (not disabled) so keyboard focus stays on the button.
    runBtn.disabled = !running && phase === 'loading';
    runBtn.setAttribute('aria-disabled', String(running));
    runBtn.classList.toggle('is-running', running);
  }

  /**
   * Save the run in the store (if the same student is still logged in) and
   * award any concept badge it completes (FR-25).
   * @returns {{ newly: object, newBadges: string[] }}
   */
  function record(outcome, code) {
    let newly = { passed: false, short: false, bonus: false };
    let newBadges = [];
    if (!sameStudent()) return { newly, newBadges };
    store.level(level.id);
    const nowIso = new Date().toISOString();
    store.update((p) => {
      const res = applyRun(p.levels[key], outcome, { code, nowIso });
      p.levels[key] = res.entry;
      newly = res.newlyEarned;
      const awarded = awardBadges(p);
      p.badges = awarded.badges;
      newBadges = awarded.newBadges;
    });
    // Keep the code that passed (the .py download uses it, not a later half-finished bonus try).
    if (outcome.kind === 'passed' && typeof store.recordPass === 'function') store.recordPass(level.id, code);
    store.flush();
    return { newly, newBadges };
  }

  function cancelPendingPass() {
    if (!pendingPass) return;
    clearTimeout(pendingPass.timer);
    pendingPass.off();
    pendingPass = null;
  }
  inst.cleanups.push(cancelPendingPass);

  /**
   * Show Continue once the replay ends and at least PASS_MIN_MS have passed (at most
   * PASS_WAIT_MS if the replay never reports back). Nothing opens by itself: the student
   * watches Robo and reads the output, then chooses Continue.
   */
  function showContinueAfterReplay() {
    cancelPendingPass();
    const started = Date.now();
    const reveal = () => {
      cancelPendingPass();
      if (!inst.alive || last?.outcome?.kind !== 'passed') return;
      passReady = true;
      renderOutput();
    };
    const onDone = () => {
      const wait = PASS_MIN_MS - (Date.now() - started);
      if (wait <= 0) reveal();
      else if (pendingPass) {
        clearTimeout(pendingPass.timer);
        pendingPass.timer = setTimeout(reveal, wait);
      }
    };
    pendingPass = { timer: setTimeout(reveal, PASS_WAIT_MS), off: game.onDone(onDone) };
  }

  /** One short sentence for screen readers per run (the Output card is not a live region). */
  function announce(desc, outcome) {
    const text = desc ? announceText(outcome, desc) : t('level.runFailed');
    runStatus.textContent = '';
    setTimeout(() => {
      if (inst.alive) runStatus.textContent = text;
    }, 50);
  }

  async function run() {
    if (running || passDialog || checkpointDialog) return;
    cancelPendingPass();
    if (python.state.phase === 'failed') {
      python.retry();
      return;
    }
    if (python.state.phase !== 'ready') return;
    running = true;
    play('run');
    syncRun();
    const code = editor.getCode();
    saveCode(code);
    editor.setErrorLine(null);

    let results = null;
    try {
      results = await python.runner.run(code, level);
    } catch (err) {
      console.error('Run failed', err);
    }
    running = false;

    let outcome = null;
    let newly = null;
    let newBadges = [];
    if (Array.isArray(results)) {
      outcome = runOutcome(level, code, results);
      ({ newly, newBadges } = record(outcome, code));
    }
    if (!inst.alive) return;

    rawOpen = false;
    passReady = false;
    passSeen = false;
    if (!outcome) {
      last = { internal: true };
    } else {
      last = { outcome, code, newly, newBadges, results };
      if (outcome.kind !== 'passed') failedRuns += 1;
    }
    syncRun();
    renderOutput();
    renderStory();
    showScenario(outcome?.shownScenarioId ?? shownId);
    renderHintFoot();
    announce(outcome ? describeOutcome(outcome, level, { lang: getLang(), code, t }) : null, outcome);

    // Sounds follow the Sound effects switch (play() is silent when it is off).
    if (outcome?.kind === 'passed') {
      play('pass');
      // One sparkle per star earned for the first time, after the pass arpeggio.
      const earned = ['passed', 'short', 'bonus'].filter((k) => newly?.[k]).length;
      for (let i = 0; i < earned; i += 1) setTimeout(() => inst.alive && play('star'), 650 + i * 350);
    } else {
      play('notYet');
    }

    if (outcome?.kind === 'error') {
      const d = describeOutcome(outcome, level, { lang: getLang(), code, t });
      if (d.line != null && editor.getCode() === code) editor.setErrorLine(d.line);
    } else if (outcome?.kind === 'passed') {
      showContinueAfterReplay();
    }
  }
  runBtn.addEventListener('click', run);

  // ---------- Level passed dialog (UI.md §4.4) ----------
  function openPassDialog() {
    const dialog = document.createElement('div');
    dialog.className = 'pass-modal';
    dialog.innerHTML = `
      <div class="pass-modal__art">${roboCelebrates()}</div>
      <h2 class="pass-modal__title" id="pass-title" tabindex="-1"></h2>
      <p class="pass-modal__summary"></p>
      <div class="pass-modal__stars" role="img"></div>
      <ul class="pass-rows"></ul>
      <p class="pass-modal__badge" hidden></p>
      <div class="pass-modal__actions">
        <button type="button" class="btn btn-secondary pass-modal__bonus"></button>
        <button type="button" class="btn btn-primary pass-modal__next"><span class="pass-modal__next-text"></span><span aria-hidden="true">→</span></button>
      </div>
      <p class="pass-modal__saved">${iconCheck(14)}<span></span></p>`;
    const bonusBtn = dialog.querySelector('.pass-modal__bonus');
    const nextBtn = dialog.querySelector('.pass-modal__next');

    function fill() {
      const lang = getLang();
      const e = entry() ?? { stars: last.outcome.stars };
      const stars = e.stars ?? {};
      const n = starCount(stars);
      dialog.querySelector('.pass-modal__title').textContent = t('pass.title', { n: level.id });
      dialog.querySelector('.pass-modal__summary').textContent = t('pass.summary');
      const starsEl = dialog.querySelector('.pass-modal__stars');
      starsEl.innerHTML = ['passed', 'short', 'bonus'].map((k) => starBig(Boolean(stars[k]))).join('');
      starsEl.setAttribute('aria-label', t('pass.starsOf', { n, total: 3 }));
      const rows = passRows(level, e, last.outcome, last.newly, lang, t);
      dialog.querySelector('.pass-rows').innerHTML = rows.map((r) => `
        <li class="pass-row" data-earned="${r.earned}">
          <span class="pass-row__icon">${r.earned ? iconCheck(22) : iconClock(22)}</span>
          <span class="pass-row__text"><strong>${escapeHtml(r.name)}</strong>${r.detail ? ` · ${r.detailIsMarkdown ? renderInline(r.detail) : escapeHtml(r.detail)}` : ''}<span class="sr-only"> (${escapeHtml(t(r.earned ? 'pass.earned' : 'pass.notEarned'))})</span></span>
          ${r.isNew ? `<span class="pass-row__new">${escapeHtml(t('pass.new'))}</span>` : ''}
          <span class="pass-row__star" aria-hidden="true">${r.earned ? '★' : '☆'}</span>
        </li>`).join('');
      const badgeEl = dialog.querySelector('.pass-modal__badge');
      const line = store.progress ? badgeLine(store.progress, level.id, last.newBadges, t) : null;
      badgeEl.hidden = !line;
      badgeEl.dataset.kind = line?.kind ?? '';
      badgeEl.innerHTML = !line ? '' : line.kind === 'new'
        ? `<span class="badge-chip">${iconMedal(18)}<span>${line.html}</span></span>`
        : line.html;
      bonusBtn.textContent = t('pass.tryBonus');
      bonusBtn.hidden = Boolean(stars.bonus);
      dialog.querySelector('.pass-modal__next-text').textContent = t(level.id >= 16 ? 'pass.toReport' : 'pass.next');
      const savedEl = dialog.querySelector('.pass-modal__saved');
      const ok = readOnly ? false : typeof store.saveOk === 'function' ? store.saveOk() : saveOk;
      savedEl.querySelector('span').textContent = readOnly ? t('level.previewNote') : t(ok ? 'pass.saved' : 'pass.saveFailed');
      savedEl.dataset.ok = String(ok);
      savedEl.querySelector('.icon')?.toggleAttribute('hidden', !ok);
    }
    fill();

    const handle = openDialog(screen, {
      dialog,
      labelledBy: 'pass-title',
      // On the heading, not a button: a stray Enter or Space cannot skip the dialog.
      initialFocus: dialog.querySelector('.pass-modal__title'),
      // Back to the card's Next level button (Run if it is not shown).
      returnFocus: () => (nextCardBtn.hidden ? runBtn : nextCardBtn),
      onClose: () => {
        passDialog = null;
      },
    });
    passDialog = { handle, fill };
    passSeen = true;
    renderOutput();

    bonusBtn.addEventListener('click', () => {
      handle.close('action', null);
      editor.focus();
    });
    nextBtn.addEventListener('click', () => {
      handle.close('action', null);
      goNext();
    });
  }
  inst.cleanups.push(() => passDialog?.handle.close('action', null));

  // ---------- Checkpoint save dialog (UI.md §4.4, FR-27) ----------
  function openCheckpointDialog() {
    const dialog = document.createElement('div');
    dialog.className = 'small-dialog checkpoint-dialog';
    dialog.innerHTML = `
      <div class="small-dialog__inner">
        <h2 class="small-dialog__title" id="checkpoint-title"></h2>
        <p class="small-dialog__body checkpoint-dialog__body"></p>
        <p class="checkpoint-dialog__saved" role="status" aria-live="polite"></p>
        <div class="small-dialog__actions">
          <button type="button" class="btn btn-secondary checkpoint-dialog__later"></button>
          <button type="button" class="btn btn-primary checkpoint-dialog__save"></button>
        </div>
      </div>`;
    const saveBtn = dialog.querySelector('.checkpoint-dialog__save');
    const laterBtn = dialog.querySelector('.checkpoint-dialog__later');
    const savedEl = dialog.querySelector('.checkpoint-dialog__saved');
    let saved = false;

    function fill() {
      dialog.querySelector('.small-dialog__title').textContent = t('checkpoint.title');
      dialog.querySelector('.checkpoint-dialog__body').textContent = t('checkpoint.body');
      saveBtn.textContent = t('checkpoint.save');
      laterBtn.textContent = t(saved ? 'checkpoint.continue' : 'checkpoint.later');
      // After saving, Continue is the one useful action: it becomes primary (D3-7).
      laterBtn.classList.toggle('btn-primary', saved);
      laterBtn.classList.toggle('btn-secondary', !saved);
      saveBtn.classList.toggle('btn-primary', !saved);
      saveBtn.classList.toggle('btn-secondary', saved);
      savedEl.innerHTML = saved ? `${iconCheck(18)}<span>${escapeHtml(t('backup.saved'))}</span>` : '';
      savedEl.classList.toggle('checkpoint-dialog__saved--shown', saved);
    }
    fill();

    /** Move on to the next level (or the map after the last one). */
    function proceed() {
      if (!checkpointDialog) return;
      checkpointDialog.handle.close('action', null);
      ctx.go(passNextHash(level.id));
    }

    const handle = openDialog(screen, {
      dialog,
      labelledBy: 'checkpoint-title',
      initialFocus: saveBtn,
      returnFocus: () => runBtn,
      onClose: (reason) => {
        checkpointDialog = null;
        // Esc does the same as "Later": move on.
        if (reason === 'escape' && inst.alive) ctx.go(passNextHash(level.id));
      },
    });
    checkpointDialog = { handle, fill };

    laterBtn.addEventListener('click', proceed);
    saveBtn.addEventListener('click', () => {
      if (saved) return;
      // Same path as the map button: "saved" only after the file was really offered.
      if (!triggerBackup(store)) {
        ctx.toast?.('checkpoint.saveFailed');
        return;
      }
      saved = true;
      saveBtn.disabled = true;
      fill();
      laterBtn.focus();
    });
  }
  inst.cleanups.push(() => {
    if (!checkpointDialog) return;
    const h = checkpointDialog.handle;
    checkpointDialog = null;
    h.close('action', null);
  });

  // ---------- Time on the level ----------
  function addTime() {
    const secs = clock.take();
    if (secs <= 0 || !sameStudent()) return;
    store.update((p) => {
      const e = p.levels[key];
      if (e) e.timeSpentSec = (Number(e.timeSpentSec) || 0) + secs;
    });
  }
  const saveTimer = setInterval(addTime, TIME_SAVE_MS);
  const tick = setInterval(() => {
    if (!hintsPanel.hidden) renderHintFoot();
  }, 1000);
  inst.cleanups.push(() => {
    clearInterval(saveTimer);
    clearInterval(tick);
    addTime();
    store.flush();
  });

  // ---------- Preview ends when the level gets unlocked ----------
  function leavePreviewIfUnlocked() {
    if (!readOnly || !inst.alive || !store.progress || store.progress.student?.id !== sid) return;
    if (!canOpenLevel(store.progress, level.id)) return;
    readOnly = false;
    store.level(level.id);
    const nowIso = new Date().toISOString();
    store.update((p) => {
      if (p.levels[key] && !p.levels[key].firstOpenedAt) p.levels[key].firstOpenedAt = nowIso;
    });
    saveCode(editor.getCode()); // what is already typed is kept from now on
    renderStory();
    renderHints();
    passDialog?.fill();
  }
  inst.cleanups.push(store.subscribe?.(leavePreviewIfUnlocked) ?? (() => {}));

  // ---------- First paint and language switch ----------
  function renderAll() {
    applyI18n(screen);
    renderStory();
    renderHints();
    renderGameHead();
    renderOutput();
    syncRun();
    game.redraw();
    passDialog?.fill();
    checkpointDialog?.fill();
  }
  renderAll();
  game.resize();
  showScenario(shownId);
  inst.cleanups.push(python.subscribe(() => {
    syncRun();
    renderOutput();
  }));
  // Code, focus and scroll positions stay; only text changes.
  inst.cleanups.push(onLangChange(renderAll));
}

/** Save time spent, close the dialog, remove listeners and the editor. */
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
