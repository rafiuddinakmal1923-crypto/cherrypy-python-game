// World map (route '#/map'; UI.md §4.2, Figma frame 2; SRS FR-05 to FR-08,
// FR-25, FR-27): top bar, welcome banner with Continue, the three world cards
// with level nodes, and a footer with the badges line, Save backup and Report
// card. A locked node opens the facilitator PIN dialog.
import '../styles/map.css';
import { t, getLang, onLangChange, applyI18n } from '../i18n/i18n.js';
import { createTopbar } from '../ui/topbar.js';
import { openDialog } from '../ui/dialog.js';
import { pakAbuAvatar, iconLock } from '../ui/art.js';
import { triggerBackup, backupPrompt } from '../app/backup.js';
import { play } from '../audio/audio.js';
import { escapeHtml } from '../ui/mini-markdown.js';
import { DEFAULT_IDS, syncStatuses, facilitatorUnlock, checkPin } from '../store/unlock.js';
import { awardBadges } from '../store/badges.js';
import { worldCards, welcomeView, footerText, maxStars } from './map-view.js';

export { firstName } from './map-view.js';

let current = null; // { alive, cleanups }

/**
 * Correct stored statuses (an M5-era 'open' on a locked level) and store any
 * badges earned but not yet recorded. Writes only when something changes.
 * @param {object} store
 */
function syncProgress(store) {
  const p = store.progress;
  if (!p) return;
  const synced = syncStatuses(p, DEFAULT_IDS);
  const { badges } = awardBadges(p);
  const badgesChanged = badges.join() !== (Array.isArray(p.badges) ? p.badges.join() : '');
  if (synced === p && !badgesChanged) return;
  store.update((q) => {
    if (synced !== p) q.levels = synced.levels;
    q.badges = badges;
  });
}

/** Markup of one level node (a link, or a button that opens the PIN dialog). */
function nodeHtml(node) {
  // A locked node still shows its number, with a small lock badge (UI-5).
  const disc = node.state === 'locked'
    ? `${escapeHtml(String(node.id))}<span class="map-node__lock">${iconLock(12)}</span>`
    : escapeHtml(String(node.id));
  const inner = `
    <span class="map-node__disc">${disc}</span>
    <span class="map-node__stars" aria-hidden="true">${node.stars || '&nbsp;'}</span>
    <span class="map-node__label" aria-hidden="true">${escapeHtml(node.label)}</span>`;
  const common = `class="map-node" data-id="${node.id}" data-state="${node.state}" aria-label="${escapeHtml(node.aria)}"`;
  if (node.href) {
    return `<a ${common} href="${node.href}"${node.state === 'current' ? ' aria-current="step"' : ''}>${inner}</a>`;
  }
  return `<button type="button" ${common} aria-haspopup="dialog">${inner}</button>`;
}

/** Markup of one world card. */
function cardHtml(card) {
  return `
    <section class="card map-world" data-world="${escapeHtml(card.id)}" data-locked="${card.locked}"
      style="flex-grow: ${card.weight}; --nodes-min: ${Math.min(card.weight, 3)}" aria-labelledby="world-${escapeHtml(card.id)}">
      <div class="map-world__head">
        <div class="map-world__names">
          <h2 class="map-world__title" id="world-${escapeHtml(card.id)}">${escapeHtml(card.title)}</h2>
          <p class="map-world__topics">${escapeHtml(card.topics)}</p>
        </div>
        <span class="map-world__pill">${escapeHtml(card.pill)}</span>
      </div>
      <ol class="map-nodes">
        ${card.nodes.map((n) => `<li class="map-nodes__item">${nodeHtml(n)}</li>`).join('')}
      </ol>
      ${card.note ? `<p class="map-world__note">${escapeHtml(card.note)}</p>` : ''}
    </section>`;
}

/**
 * Facilitator PIN dialog (UI.md §4.2): unlock every level up to `upTo`.
 * The PIN is only read from the field, compared and cleared; it is never
 * written to the DOM, storage or the console.
 * @param {HTMLElement} host
 * @param {object} ctx
 * @param {number} upTo
 * @param {() => HTMLElement|null} returnFocus
 * @param {(inst: { close: Function }) => void} track
 */
function openPinDialog(host, ctx, upTo, returnFocus, track) {
  const { store } = ctx;
  const dialog = document.createElement('div');
  dialog.className = 'small-dialog pin-dialog';
  dialog.innerHTML = `
    <form class="small-dialog__form" novalidate>
      <h2 class="small-dialog__title" id="pin-title"></h2>
      <p class="small-dialog__body pin-dialog__lead"></p>
      <p class="small-dialog__body pin-dialog__body"></p>
      <div class="field">
        <label class="field__label" for="pin-input"></label>
        <input class="field__input pin-dialog__input" id="pin-input" type="password" inputmode="numeric"
          autocomplete="off" maxlength="4" pattern="[0-9]*" spellcheck="false" aria-describedby="pin-msg" />
      </div>
      <p class="pin-dialog__msg" id="pin-msg" role="status" aria-live="polite"></p>
      <div class="small-dialog__actions">
        <button type="button" class="btn btn-secondary pin-dialog__cancel"></button>
        <button type="submit" class="btn btn-primary pin-dialog__unlock"></button>
      </div>
    </form>`;
  const form = dialog.querySelector('form');
  const input = dialog.querySelector('.pin-dialog__input');
  const msg = dialog.querySelector('.pin-dialog__msg');
  let msgKey = null;

  function fill() {
    dialog.querySelector('.small-dialog__title').textContent = t('map.lockedTitle', { n: upTo });
    dialog.querySelector('.pin-dialog__lead').textContent = t('map.lockedLead', { n: upTo, prev: Math.max(1, upTo - 1) });
    dialog.querySelector('.pin-dialog__body').textContent = t('pin.body', { n: upTo });
    dialog.querySelector('.field__label').textContent = t('pin.label');
    dialog.querySelector('.pin-dialog__cancel').textContent = t('common.cancel');
    dialog.querySelector('.pin-dialog__unlock').textContent = t('pin.unlock');
    msg.textContent = msgKey ? t(msgKey) : '';
  }
  fill();
  const offLang = onLangChange(fill);

  const handle = openDialog(host, {
    dialog,
    labelledBy: 'pin-title',
    initialFocus: input,
    returnFocus,
    onClose: () => {
      offLang();
      input.value = '';
    },
  });
  track(handle);

  // Digits only, so a slip of the keyboard doesn't count as a wrong PIN.
  input.addEventListener('input', () => {
    const digits = input.value.replace(/\D/g, '').slice(0, 4);
    if (digits !== input.value) input.value = digits;
  });

  dialog.querySelector('.pin-dialog__cancel').addEventListener('click', () => handle.close('action'));

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const value = input.value;
    input.value = '';
    if (!/^\d{4}$/.test(value)) {
      msgKey = 'pin.short';
      fill();
      input.focus();
      return;
    }
    if (!checkPin(value, ctx.config)) {
      msgKey = 'pin.wrong';
      fill();
      input.focus();
      return;
    }
    const p = store.progress;
    if (p) {
      const res = facilitatorUnlock(p, upTo, DEFAULT_IDS, { nowIso: new Date().toISOString() });
      if (res.unlocked.length > 0) {
        store.update((q) => {
          q.levels = res.progress.levels;
        });
        store.saveNow();
        play('unlock');
      }
    }
    handle.close('action');
    ctx.toast('pin.unlocked', { n: upTo });
  });
}

/**
 * @param {HTMLElement} root
 * @param {object} ctx app context (store, levels, config, toast, go)
 */
export async function render(root, ctx) {
  const inst = { alive: true, cleanups: [], dialog: null };
  current = inst;
  const { store } = ctx;

  let loaded = null;
  try {
    loaded = await ctx.levels;
  } catch (err) {
    console.error('Levels failed to load', err);
  }
  if (!inst.alive) return;

  syncProgress(store);

  const student = () => store.progress?.student;
  const screen = document.createElement('div');
  screen.className = 'screen map';

  const topbar = createTopbar(ctx, {
    context: () => {
      const s = student();
      return s ? `${s.name} · ${s.school} · ${s.class}` : '';
    },
    starsTotal: maxStars(DEFAULT_IDS),
  });
  inst.cleanups.push(topbar.destroy);

  const main = document.createElement('main');
  main.className = 'map__body';
  main.innerHTML = `
    <section class="card map-welcome">
      <span class="map-welcome__avatar">${pakAbuAvatar(52)}</span>
      <div class="map-welcome__text">
        <h1 class="map-welcome__title"></h1>
        <p class="map-welcome__line"></p>
      </div>
      <a class="btn btn-accent map-welcome__continue" href="#/"></a>
    </section>
    <div class="map-worlds" role="group" data-i18n-aria="map.worldsLabel"></div>
    <footer class="map-foot">
      <p class="map-foot__text"></p>
      <span class="map-foot__spacer"></span>
      <span class="map-foot__backup" aria-live="polite"></span>
      <button type="button" class="btn btn-secondary map-foot__save" data-i18n="map.saveBackup"></button>
      <a class="btn btn-primary map-foot__report" href="#/report" data-i18n="map.reportCard"></a>
    </footer>`;
  screen.append(topbar.el, main);
  root.append(screen);

  const worldsEl = main.querySelector('.map-worlds');
  const continueBtn = main.querySelector('.map-welcome__continue');

  const saveBtn = main.querySelector('.map-foot__save');
  saveBtn.addEventListener('click', () => {
    if (triggerBackup(store)) ctx.toast('backup.saved');
  });

  const nodeEl = (id) => worldsEl.querySelector(`.map-node[data-id="${id}"]`);

  worldsEl.addEventListener('click', (e) => {
    const btn = e.target.closest('button.map-node');
    if (!btn || !worldsEl.contains(btn) || btn.dataset.state !== 'locked') return;
    const id = Number(btn.dataset.id);
    openPinDialog(screen, ctx, id, () => nodeEl(id), (handle) => {
      inst.dialog = handle;
    });
  });

  function renderAll() {
    if (!store.progress) return;
    const lang = getLang();
    const progress = store.progress;
    applyI18n(screen);

    const w = welcomeView(progress, loaded, lang, t, DEFAULT_IDS);
    main.querySelector('.map-welcome__title').textContent = w.title;
    main.querySelector('.map-welcome__line').textContent = w.line;
    continueBtn.textContent = w.button;
    continueBtn.setAttribute('href', w.href);

    // Keep keyboard focus on the same node across a re-render.
    const focusedId = document.activeElement?.closest?.('.map-node')?.dataset.id;
    worldsEl.innerHTML = worldCards(loaded, progress, t, DEFAULT_IDS).map(cardHtml).join('');
    if (focusedId) nodeEl(focusedId)?.focus({ preventScroll: true });

    main.querySelector('.map-foot__text').textContent = footerText(progress, t, DEFAULT_IDS);

    // Nudge a backup after 2+ levels passed since the last one (D13).
    const status = typeof store.backupStatus === 'function' ? store.backupStatus() : null;
    const nudge = backupPrompt(status);
    const nudgeEl = main.querySelector('.map-foot__backup');
    nudgeEl.replaceChildren();
    if (nudge.key) {
      // The line, and why a backup matters, in one soft pill beside the button (A2-6, C2-9).
      const line = document.createElement('span');
      line.className = 'map-foot__backup-line';
      line.textContent = t(nudge.key, nudge.params);
      nudgeEl.append(line);
      if (nudge.reasonKey) nudgeEl.append(t(nudge.reasonKey));
    }
    // Continue stays the only solid turmeric button; the nudge is an outlined one.
    saveBtn.classList.toggle('is-nudging', nudge.prompt);
  }
  renderAll();
  inst.cleanups.push(onLangChange(renderAll));
  inst.cleanups.push(store.subscribe(renderAll));
  inst.cleanups.push(() => inst.dialog?.close('action', null));
}

/** Close the PIN dialog and remove listeners and subscriptions. */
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
