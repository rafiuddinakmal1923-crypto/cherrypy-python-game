// Progress store (SDD §5.1, §9): one progress object per student in localStorage,
// debounced autosave, backup export and import. No network, nothing leaves the PC.

/** Schema string written into every progress object and backup file. */
export const SCHEMA = 'cherrypy.progress.v1';
/** localStorage key prefix; the full key is `cherrypy.v1.<student.id>`. */
export const KEY_PREFIX = 'cherrypy.v1.';
/** localStorage key holding the id of the last active student. */
export const LAST_KEY = 'cherrypy.v1.last';

const MAX_FIELD = 40;
const MAX_CODE = 20000;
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
 * `bonusPassed`) becomes three boolean stars. Does not validate.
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

  /** Valid progress stored for this id, migrated, or null. Never throws. */
  function loadProgress(id) {
    if (typeof id !== 'string' || id === '') return null;
    const raw = readItem(KEY_PREFIX + id);
    if (raw === null) return null;
    try {
      const p = migrate(JSON.parse(raw));
      if (!p || validateProgress(p).length > 0 || p.student.id !== id) return null;
      return p;
    } catch {
      return null;
    }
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

  function saveNow() {
    cancelTimer();
    if (!progress) return false;
    try {
      storage.setItem(KEY_PREFIX + progress.student.id, JSON.stringify(progress));
    } catch (error) {
      saveFailed = true;
      notifySave({ ok: false, error });
      return false;
    }
    saveFailed = false;
    notifySave({ ok: true });
    return true;
  }

  function flush() {
    if (timer !== null) saveNow();
  }

  function adopt(p) {
    flush();
    progress = p;
  }

  function update(fn) {
    if (!progress) return;
    fn(progress);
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
      saveNow();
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
     * @param {{ confirmReplace?: (info: { name: string }) => Promise<boolean> }} [opts]
     *   Asked only when stored progress for the same student is newer than the backup.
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
      if (local && Date.parse(local.updatedAt) > Date.parse(p.updatedAt)) {
        const yes = await confirmReplace({ name: p.student.name });
        if (!yes) return { ok: false, error: 'cancelled' };
      }
      adopt(p);
      writeLast(p.student.id);
      saveNow();
      notify();
      return { ok: true, progress };
    },
  };
  return store;
}
