// Progress store (SDD §5.1, §9): one progress object per student in localStorage,
// debounced autosave, backup export and import. No network, nothing leaves the PC.

/** Schema string written into every progress object and backup file. */
export const SCHEMA = 'cherrypy.progress.v1';
/** localStorage key prefix; the full key is `cherrypy.v1.<student.id>`. */
export const KEY_PREFIX = 'cherrypy.v1.';
/** localStorage key holding the id of the last active student. */
export const LAST_KEY = 'cherrypy.v1.last';

/** Longest code string kept per level; longer code is cut when saving and loading. */
export const MAX_CODE = 20000;
/** Marker in the key of a stored record that could not be read and was moved aside. */
export const UNREADABLE_MARK = '.unreadable-';

const MAX_FIELD = 40;
const LANGS = ['en', 'ms'];
const STATUSES = ['locked', 'open', 'passed'];
const UNLOCKED_BY = ['progress', 'facilitator'];
const LEVEL_KEY = /^[1-9][0-9]?$/;
const MAX_LEVEL = 16;

const hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

/** True for a non-null, non-array object (what JSON.parse gives for `{}`). */
function isPlainObject(v) {
  if (v === null || typeof v !== 'object' || Array.isArray(v)) return false;
  const proto = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
}

const isDateString = (v) => typeof v === 'string' && !Number.isNaN(Date.parse(v));
const isCount = (v) => Number.isInteger(v) && v >= 0;

/**
 * Clean a text field from the login form: trim, collapse inner whitespace to
 * single spaces and cut to 40 characters.
 * @param {unknown} s
 * @returns {string}
 */
export function cleanField(s) {
  return String(s ?? '').trim().replace(/\s+/g, ' ').slice(0, MAX_FIELD).trim();
}

/**
 * Build the student id used as the storage key suffix: each of name, school
 * and class lower-cased, trimmed, whitespace runs turned into one hyphen,
 * joined with `|`.
 * @param {{ name: string, school: string, class: string }} student
 * @returns {string}
 */
export function studentId(student) {
  const part = (v) => String(v ?? '').trim().toLowerCase().replace(/\s+/g, '-');
  return [part(student?.name), part(student?.school), part(student?.class)].join('|');
}

/**
 * A default level entry (status 'open', nothing earned yet).
 * @returns {object}
 */
export function emptyLevel() {
  return {
    status: 'open',
    unlockedBy: 'progress',
    code: '',
    stars: { passed: false, short: false, bonus: false },
    runs: 0,
    hintsUsed: 0,
    firstOpenedAt: null,
    passedAt: null,
    timeSpentSec: 0,
  };
}

/**
 * A fresh progress object. `levels` starts empty: unlock logic lives elsewhere.
 * @param {{ name: string, school: string, class: string }} student Already cleaned fields.
 * @param {'en'|'ms'} lang
 * @param {string} nowIso
 * @returns {object}
 */
export function newProgress(student, lang, nowIso) {
  const s = { name: student.name, school: student.school, class: student.class };
  return {
    schema: SCHEMA,
    student: { id: studentId(s), ...s },
    lang: LANGS.includes(lang) ? lang : 'en',
    createdAt: nowIso,
    updatedAt: nowIso,
    levels: {},
    badges: [],
  };
}

function validateLevelEntry(key, e, out) {
  const at = `levels.${key}`;
  if (!isPlainObject(e)) {
    out.push(`${at} must be an object`);
    return;
  }
  if (!STATUSES.includes(e.status)) out.push(`${at}.status is invalid`);
  if (!UNLOCKED_BY.includes(e.unlockedBy)) out.push(`${at}.unlockedBy is invalid`);
  if (typeof e.code !== 'string' || e.code.length > MAX_CODE) out.push(`${at}.code must be a string of at most ${MAX_CODE} characters`);
  if (e.passedCode !== undefined && (typeof e.passedCode !== 'string' || e.passedCode.length > MAX_CODE)) {
    out.push(`${at}.passedCode must be a string of at most ${MAX_CODE} characters`);
  }
  if (!isPlainObject(e.stars)) {
    out.push(`${at}.stars must be an object`);
  } else {
    for (const k of ['passed', 'short', 'bonus']) {
      if (typeof e.stars[k] !== 'boolean') out.push(`${at}.stars.${k} must be a boolean`);
    }
  }
  if (!isCount(e.runs)) out.push(`${at}.runs must be a non-negative integer`);
  if (!isCount(e.hintsUsed)) out.push(`${at}.hintsUsed must be a non-negative integer`);
  for (const k of ['firstOpenedAt', 'passedAt']) {
    if (e[k] !== null && !isDateString(e[k])) out.push(`${at}.${k} must be a date string or null`);
  }
  if (typeof e.timeSpentSec !== 'number' || !Number.isFinite(e.timeSpentSec) || e.timeSpentSec < 0) {
    out.push(`${at}.timeSpentSec must be a non-negative number`);
  }
}

/**
 * Check an object against the progress schema.
 * @param {unknown} obj
 * @returns {string[]} Problems found; empty means valid.
 */
export function validateProgress(obj) {
  const out = [];
  if (!isPlainObject(obj)) return ['progress must be an object'];
  if (obj.schema !== SCHEMA) out.push('schema is missing or unknown');

  const st = obj.student;
  if (!isPlainObject(st)) {
    out.push('student must be an object');
  } else {
    for (const k of ['name', 'school', 'class']) {
      if (typeof st[k] !== 'string' || st[k].trim() === '') out.push(`student.${k} must be a non-empty string`);
    }
    if (typeof st.id !== 'string') out.push('student.id must be a string');
    else if (st.id !== studentId(st)) out.push('student.id does not match the student details');
  }

  if (!LANGS.includes(obj.lang)) out.push('lang must be "en" or "ms"');
  if (!isDateString(obj.createdAt)) out.push('createdAt must be a date string');
  if (!isDateString(obj.updatedAt)) out.push('updatedAt must be a date string');
  if (obj.lastBackupAt !== undefined && obj.lastBackupAt !== null && !isDateString(obj.lastBackupAt)) {
    out.push('lastBackupAt must be a date string or null');
  }

  if (!isPlainObject(obj.levels)) {
    out.push('levels must be an object');
  } else {
    for (const key of Object.keys(obj.levels)) {
      if (!LEVEL_KEY.test(key)) out.push(`levels has an invalid key "${key}"`);
      else validateLevelEntry(key, obj.levels[key], out);
    }
  }

  if (!Array.isArray(obj.badges) || obj.badges.some((b) => typeof b !== 'string')) {
    out.push('badges must be an array of strings');
  }
  return out;
}

/**
 * Bring stored or imported data to the current schema.
 * Current data is deep-copied. The older level shape (`stars` as a number plus
 * `bonusPassed`) becomes three boolean stars. Code longer than MAX_CODE is cut
 * (tolerant loading; `validateProgress` itself stays strict). Does not validate.
 * @param {unknown} obj
 * @returns {object|null} Progress in the current schema, or null if it cannot be migrated.
 */
export function migrate(obj) {
  if (!isPlainObject(obj) || obj.schema !== SCHEMA) return null;
  let copy;
  try {
    copy = JSON.parse(JSON.stringify(obj));
  } catch {
    return null;
  }
  if (isPlainObject(copy.levels)) {
    for (const key of Object.keys(copy.levels)) {
      const e = copy.levels[key];
      if (isPlainObject(e) && typeof e.stars === 'number') {
        e.stars = { passed: e.stars >= 1, short: e.stars >= 2, bonus: !!e.bonusPassed };
        delete e.bonusPassed;
      }
      if (isPlainObject(e) && typeof e.code === 'string' && e.code.length > MAX_CODE) e.code = e.code.slice(0, MAX_CODE);
      if (isPlainObject(e) && typeof e.passedCode === 'string' && e.passedCode.length > MAX_CODE) e.passedCode = e.passedCode.slice(0, MAX_CODE);
    }
  }
  return copy;
}

function fileNamePart(s, fallback) {
  const v = String(s ?? '').trim().replace(/\s+/g, '_').replace(/[^A-Za-z0-9_-]/g, '').replace(/_+/g, '_');
  return v || fallback;
}

/**
 * File name for a backup download: `CherryPy_<Name>_<Class>.cherrypy.json`.
 * @param {{ name: string, class: string }} student
 * @returns {string}
 */
export function backupFileName(student) {
  return `CherryPy_${fileNamePart(student?.name, 'Student')}_${fileNamePart(student?.class, 'Class')}.cherrypy.json`;
}

/**
 * The student id behind a localStorage key, or null when the key is not a
 * progress record (the `last` pointer, an `.unreadable-` copy, other apps' keys).
 * Use this when scanning storage to list students.
 * @param {string} key
 * @returns {string|null}
 */
export function progressIdFromKey(key) {
  if (typeof key !== 'string' || !key.startsWith(KEY_PREFIX) || key === LAST_KEY) return null;
  if (key.includes(UNREADABLE_MARK)) return null;
  const id = key.slice(KEY_PREFIX.length);
  return id === '' ? null : id;
}

const STATUS_RANK = { locked: 0, open: 1, passed: 2 };
const minDate = (a, b) => {
  if (!a) return b ?? null;
  if (!b) return a;
  return Date.parse(a) <= Date.parse(b) ? a : b;
};
const maxDate = (a, b) => {
  if (!a) return b ?? null;
  if (!b) return a;
  return Date.parse(a) >= Date.parse(b) ? a : b;
};

/** Number of levels with status 'passed'. */
function countPassed(p) {
  let n = 0;
  for (const e of Object.values(p?.levels ?? {})) if (e?.status === 'passed') n += 1;
  return n;
}

/**
 * Merge two records of one level without losing anything earned: status
 * passed > open > locked, stars OR, runs/hints/time max, earliest dates.
 * `code` and `passedCode` are chosen by the caller.
 */
function mergeLevel(mine, stored, code, passedCode) {
  const rm = STATUS_RANK[mine.status] ?? 0;
  const rs = STATUS_RANK[stored.status] ?? 0;
  const status = rm >= rs ? mine.status : stored.status;
  let unlockedBy;
  if (rm === rs) unlockedBy = mine.unlockedBy === 'progress' || stored.unlockedBy === 'progress' ? 'progress' : 'facilitator';
  else unlockedBy = rm > rs ? mine.unlockedBy : stored.unlockedBy;
  const merged = {
    status,
    unlockedBy,
    code,
    stars: {
      passed: !!(mine.stars.passed || stored.stars.passed),
      short: !!(mine.stars.short || stored.stars.short),
      bonus: !!(mine.stars.bonus || stored.stars.bonus),
    },
    runs: Math.max(mine.runs, stored.runs),
    hintsUsed: Math.max(mine.hintsUsed, stored.hintsUsed),
    firstOpenedAt: minDate(mine.firstOpenedAt, stored.firstOpenedAt),
    passedAt: minDate(mine.passedAt, stored.passedAt),
    timeSpentSec: Math.max(mine.timeSpentSec, stored.timeSpentSec),
  };
  if (passedCode !== undefined) merged.passedCode = passedCode;
  return merged;
}

/** True when two level entries hold the same values (used to tell if a merge changed anything). */
function sameLevel(a, b) {
  return (
    a.status === b.status && a.unlockedBy === b.unlockedBy && a.code === b.code && a.passedCode === b.passedCode &&
    a.stars.passed === b.stars.passed && a.stars.short === b.stars.short && a.stars.bonus === b.stars.bonus &&
    a.runs === b.runs && a.hintsUsed === b.hintsUsed && a.firstOpenedAt === b.firstOpenedAt &&
    a.passedAt === b.passedAt && a.timeSpentSec === b.timeSpentSec
  );
}

function defaultStorage() {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined; // access can throw SecurityError when storage is blocked
  }
}

/**
 * Create a progress store over a localStorage-like object.
 * @param {object} [opts]
 * @param {Storage} [opts.storage] getItem/setItem/removeItem.
 * @param {() => Date} [opts.now]
 * @param {number} [opts.debounceMs] Delay before an autosave after an update.
 * @param {Function} [opts.setTimer]
 * @param {Function} [opts.clearTimer]
 * @returns {object} The store.
 */
export function createStore({
  storage = defaultStorage(),
  now = () => new Date(),
  debounceMs = 500,
  setTimer = setTimeout,
  clearTimer = clearTimeout,
} = {}) {
  let progress = null;
  let saveFailed = false;
  // What this tab last read from or wrote to storage; used to tell which fields
  // this tab changed itself when merging with a newer stored record (D2).
  let baseCodes = {};
  let baseLang = null;
  // The exact string this tab last wrote to (or merged from) storage for the
  // current student: when storage still holds it, nothing needs merging or checking.
  let lastRaw = null;
  // Unreadable raw values already copied aside this session, per id (copy once).
  const quarantined = new Map();
  let timer = null;
  const subscribers = new Set();
  const saveListeners = new Set();

  const nowIso = () => now().toISOString();

  function readItem(key) {
    try {
      const v = storage.getItem(key);
      return typeof v === 'string' ? v : null;
    } catch {
      return null;
    }
  }

  function writeLast(id) {
    try {
      storage.setItem(LAST_KEY, id);
    } catch {
      // the progress write reports failures; the pointer is only a convenience
    }
  }

  function snapshot() {
    baseCodes = {};
    baseLang = progress ? progress.lang : null;
    if (!progress) return;
    for (const key of Object.keys(progress.levels)) {
      baseCodes[key] = progress.levels[key].code;
      baseCodes[`p${key}`] = progress.levels[key].passedCode;
    }
  }

  function clampCodes() {
    for (const e of Object.values(progress?.levels ?? {})) {
      if (typeof e.code === 'string' && e.code.length > MAX_CODE) e.code = e.code.slice(0, MAX_CODE);
      if (typeof e.passedCode === 'string' && e.passedCode.length > MAX_CODE) e.passedCode = e.passedCode.slice(0, MAX_CODE);
    }
  }

  /** Valid progress stored for this id, migrated, or null. Never throws. */
  function loadProgress(id) {
    if (typeof id !== 'string' || id === '') return null;
    return parseStored(readItem(KEY_PREFIX + id), id);
  }

  /** Valid progress parsed from a raw stored string for this id, or null. Never throws. */
  function parseStored(raw, id) {
    if (raw === null) return null;
    try {
      const p = migrate(JSON.parse(raw));
      if (!p || validateProgress(p).length > 0 || p.student.id !== id) return null;
      return p;
    } catch {
      return null;
    }
  }

  /**
   * If a stored value exists for this id but cannot be read, copy it aside to
   * `<key>.unreadable-<ISO time>` before anything overwrites it.
   */
  function preserveUnreadable(id, raw) {
    if (raw === null || quarantined.get(id) === raw || parseStored(raw, id) !== null) return;
    quarantined.set(id, raw); // one copy per distinct unreadable value, even if the main write keeps failing
    try {
      storage.setItem(`${KEY_PREFIX}${id}${UNREADABLE_MARK}${nowIso()}`, raw);
    } catch {
      // nothing more we can do; the main write reports its own failure
    }
  }

  /**
   * Merge the stored record into the in-memory one (see mergeLevel). Levels,
   * badges and dates only move forward; `code` and `lang` keep this tab's value
   * only when this tab changed them since it last loaded or saved.
   * @param {string|null} raw The stored string, read once by the caller.
   * @returns {boolean} True if the in-memory progress changed.
   */
  function mergeFromStorage(raw) {
    const stored = parseStored(raw, progress.student.id);
    if (!stored) return false;
    let changed = false;
    for (const key of Object.keys(stored.levels)) {
      const s = stored.levels[key];
      const m = progress.levels[key];
      if (!m) {
        progress.levels[key] = s;
        changed = true;
        continue;
      }
      const codeChanged = m.code !== (baseCodes[key] ?? '');
      const passedCodeChanged = m.passedCode !== baseCodes[`p${key}`];
      const merged = mergeLevel(m, s, codeChanged ? m.code : s.code, passedCodeChanged ? m.passedCode : (s.passedCode ?? m.passedCode));
      if (!sameLevel(m, merged)) changed = true;
      progress.levels[key] = merged;
    }
    if (progress.lang === baseLang && progress.lang !== stored.lang) {
      progress.lang = stored.lang;
      changed = true;
    }
    const newBadges = stored.badges.filter((b) => !progress.badges.includes(b));
    if (newBadges.length > 0) {
      progress.badges = [...progress.badges, ...newBadges];
      changed = true;
    }
    const createdAt = minDate(progress.createdAt, stored.createdAt);
    const updatedAt = maxDate(progress.updatedAt, stored.updatedAt);
    if (createdAt !== progress.createdAt || updatedAt !== progress.updatedAt) changed = true;
    progress.createdAt = createdAt;
    progress.updatedAt = updatedAt;
    const backedUp = maxDate(progress.lastBackupAt ?? null, stored.lastBackupAt ?? null);
    if (backedUp && backedUp !== progress.lastBackupAt) {
      progress.lastBackupAt = backedUp;
      changed = true;
    }
    return changed;
  }

  function notify() {
    for (const fn of [...subscribers]) {
      try {
        fn(progress);
      } catch {
        // one bad listener must not break the others or the store
      }
    }
  }

  function notifySave(state) {
    for (const fn of [...saveListeners]) {
      try {
        fn(state);
      } catch {
        // see notify()
      }
    }
  }

  function cancelTimer() {
    if (timer !== null) {
      clearTimer(timer);
      timer = null;
    }
  }

  /** Write now. `merge` first folds in what another tab may have stored meanwhile. */
  function writeNow(merge) {
    cancelTimer();
    if (!progress) return false;
    clampCodes();
    const id = progress.student.id;
    // Skip the read-check-merge work when storage still holds exactly what we wrote.
    const raw = readItem(KEY_PREFIX + id);
    const known = raw !== null && raw === lastRaw;
    if (!known) preserveUnreadable(id, raw);
    const merged = merge && !known ? mergeFromStorage(raw) : false;
    const text = JSON.stringify(progress);
    try {
      storage.setItem(KEY_PREFIX + id, text);
    } catch (error) {
      saveFailed = true;
      notifySave({ ok: false, error });
      if (merged) notify();
      return false;
    }
    saveFailed = false;
    lastRaw = text;
    snapshot();
    notifySave({ ok: true });
    if (merged) notify();
    return true;
  }

  const saveNow = () => writeNow(true);

  function flush() {
    if (timer !== null) saveNow();
  }

  function adopt(p) {
    flush();
    progress = p;
    lastRaw = null;
    snapshot();
  }

  function update(fn) {
    if (!progress) return;
    fn(progress);
    clampCodes();
    progress.updatedAt = nowIso();
    notify();
    cancelTimer();
    timer = setTimer(() => {
      timer = null;
      saveNow();
    }, debounceMs);
  }

  const store = {
    get progress() {
      return progress;
    },
    get saveFailed() {
      return saveFailed;
    },

    /**
     * False after a failed write until the next successful one.
     * @returns {boolean}
     */
    saveOk() {
      return !saveFailed;
    },

    /**
     * Re-read this student's stored record and merge it into memory. Call it
     * from a `storage` event for the student's key (another tab saved):
     * `window.addEventListener('storage', (e) => { if (progressIdFromKey(e.key) === store.progress?.student.id) store.reloadFromStorage(); })`.
     * Pending local edits are saved (merged) first. Subscribers are notified if
     * anything changed.
     * @returns {object|null} The merged progress, or null when logged out.
     */
    reloadFromStorage() {
      if (!progress) return null;
      if (timer !== null) {
        saveNow();
        return progress;
      }
      const raw = readItem(KEY_PREFIX + progress.student.id);
      if (raw !== null && raw === lastRaw) return progress;
      if (mergeFromStorage(raw)) {
        snapshot();
        notify();
      }
      return progress;
    },

    /**
     * Record that a backup file was just saved.
     * @param {string} [at] ISO time; defaults to now.
     */
    markBackupSaved(at) {
      const iso = isDateString(at) ? at : nowIso();
      update((p) => {
        p.lastBackupAt = iso;
      });
      flush();
    },

    /**
     * @returns {{ lastBackupAt: string|null, passedSinceBackup: number }} Levels passed since the last backup (all passed levels if never backed up).
     */
    backupStatus() {
      if (!progress) return { lastBackupAt: null, passedSinceBackup: 0 };
      const last = progress.lastBackupAt ?? null;
      if (!last) return { lastBackupAt: null, passedSinceBackup: countPassed(progress) };
      let n = 0;
      for (const e of Object.values(progress.levels)) {
        if (e.status === 'passed' && e.passedAt && Date.parse(e.passedAt) > Date.parse(last)) n += 1;
      }
      return { lastBackupAt: last, passedSinceBackup: n };
    },

    /**
     * Summary of the last active student, read from storage.
     * @returns {{ id: string, name: string, school: string, class: string, lang: string, levelReached: number, stars: number }|null}
     */
    lastSummary() {
      const p = loadProgress(readItem(LAST_KEY));
      if (!p) return null;
      let highestPassed = 0;
      let stars = 0;
      for (const key of Object.keys(p.levels)) {
        const e = p.levels[key];
        if (e.status === 'passed') highestPassed = Math.max(highestPassed, Number(key));
        stars += Object.values(e.stars).filter(Boolean).length;
      }
      return {
        id: p.student.id,
        name: p.student.name,
        school: p.student.school,
        class: p.student.class,
        lang: p.lang,
        levelReached: highestPassed === 0 ? 1 : Math.min(highestPassed + 1, MAX_LEVEL),
        stars,
      };
    },

    /**
     * Start or resume a student. Existing valid progress for the same id is kept.
     * @param {{ name: string, school: string, class: string }} student
     * @param {'en'|'ms'} lang
     * @returns {object|null} The progress, or null if name, school or class is empty.
     */
    login(student, lang) {
      const s = {
        name: cleanField(student?.name),
        school: cleanField(student?.school),
        class: cleanField(student?.class),
      };
      if (!s.name || !s.school || !s.class) return null;
      const id = studentId(s);
      const existing = loadProgress(id);
      let p;
      if (existing) {
        p = existing;
        if (LANGS.includes(lang) && p.lang !== lang) {
          p.lang = lang;
          p.updatedAt = nowIso();
        }
      } else {
        p = newProgress(s, lang, nowIso());
      }
      adopt(p);
      writeLast(id);
      writeNow(false);
      notify();
      return progress;
    },

    /**
     * Load the progress of the last active student.
     * @returns {object|null}
     */
    continueLast() {
      const id = readItem(LAST_KEY);
      const p = loadProgress(id);
      if (!p) return null;
      adopt(p);
      notify();
      return progress;
    },

    /** Save anything pending and forget the current student (storage is kept). */
    logout() {
      flush();
      progress = null;
      notify();
    },

    update,

    /**
     * The entry for a level, created with defaults if missing.
     * @param {number|string} id 1..99
     * @returns {object|null}
     */
    level(id) {
      if (!progress) return null;
      const key = String(id);
      if (!LEVEL_KEY.test(key)) return null;
      if (!hasOwn(progress.levels, key)) {
        update((p) => {
          p.levels[key] = emptyLevel();
        });
      }
      return progress.levels[key];
    },

    /**
     * Record the code that passed a level: sets `passedCode` (cut to MAX_CODE) on
     * the level entry. Call it in the same step as the pass, right after the level
     * entry was updated with the passing run (first pass and every later pass).
     * @param {number|string} id Level id.
     * @param {string} code The code that just passed.
     * @returns {boolean} False when logged out, the id is invalid or code is not a string.
     */
    recordPass(id, code) {
      const key = String(id);
      if (!progress || !LEVEL_KEY.test(key) || typeof code !== 'string') return false;
      store.level(id);
      update((p) => {
        p.levels[key].passedCode = code.slice(0, MAX_CODE);
      });
      return true;
    },

    /** @param {'en'|'ms'} lang Ignored if invalid. */
    setLang(lang) {
      if (!LANGS.includes(lang)) return;
      update((p) => {
        p.lang = lang;
      });
    },

    saveNow,
    flush,

    /**
     * @param {(progress: object|null) => void} fn
     * @returns {() => void} Unsubscribe.
     */
    subscribe(fn) {
      subscribers.add(fn);
      return () => subscribers.delete(fn);
    },

    /**
     * @param {(state: { ok: boolean, error?: unknown }) => void} fn
     * @returns {() => void} Unsubscribe.
     */
    onSaveState(fn) {
      saveListeners.add(fn);
      return () => saveListeners.delete(fn);
    },

    /**
     * @returns {{ fileName: string, text: string }|null}
     */
    exportBackup() {
      if (!progress) return null;
      return { fileName: backupFileName(progress.student), text: JSON.stringify(progress, null, 2) };
    },

    /**
     * Import a backup file's text and make it the current progress.
     * @param {string} text
     * @param {{ confirmReplace?: (info: { name: string, localPassed: number, backupPassed: number, localNewer: boolean }) => Promise<boolean> }} [opts]
     *   Asked only when stored progress for the same student is newer than the
     *   backup or has more levels passed. `localPassed` and `backupPassed` are the
     *   levels passed in each record, for the confirm text.
     * @returns {Promise<{ ok: true, progress: object } | { ok: false, error: 'invalid'|'cancelled', problems?: string[] }>}
     */
    async importBackup(text, { confirmReplace = async () => true } = {}) {
      if (typeof text !== 'string') return { ok: false, error: 'invalid' };
      let parsed;
      try {
        parsed = JSON.parse(text);
      } catch {
        return { ok: false, error: 'invalid' };
      }
      const p = migrate(parsed);
      if (!p) return { ok: false, error: 'invalid' };
      const problems = validateProgress(p);
      if (problems.length > 0) return { ok: false, error: 'invalid', problems };

      flush(); // so storage reflects any pending edits before comparing
      const local = loadProgress(p.student.id);
      const localPassed = local ? countPassed(local) : 0;
      const backupPassed = countPassed(p);
      const localNewer = !!local && Date.parse(local.updatedAt) > Date.parse(p.updatedAt);
      if (local && (localNewer || localPassed > backupPassed)) {
        const yes = await confirmReplace({ name: p.student.name, localPassed, backupPassed, localNewer });
        if (!yes) return { ok: false, error: 'cancelled' };
      }
      adopt(p);
      writeLast(p.student.id);
      writeNow(false);
      notify();
      return { ok: true, progress };
    },
  };
  return store;
}
