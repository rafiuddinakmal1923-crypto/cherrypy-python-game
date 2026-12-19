// Progress store (src/store/store.js): ids, validation, migration, autosave, backup round trip.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  SCHEMA,
  KEY_PREFIX,
  LAST_KEY,
  studentId,
  cleanField,
  newProgress,
  emptyLevel,
  validateProgress,
  migrate,
  MAX_CODE,
  progressIdFromKey,
  backupFileName,
  createStore,
} from '../../src/store/store.js';
import { downloadText } from '../../src/store/download.js';

/** In-memory localStorage stand-in that counts writes. */
function fakeStorage() {
  const map = new Map();
  return {
    map,
    writes: 0,
    getItem(k) {
      return map.has(k) ? map.get(k) : null;
    },
    setItem(k, v) {
      this.writes += 1;
      map.set(k, String(v));
    },
    removeItem(k) {
      map.delete(k);
    },
    clear() {
      map.clear();
    },
  };
}

function quotaError() {
  const e = new Error('The quota has been exceeded.');
  e.name = 'QuotaExceededError';
  return e;
}

const AISYAH = { name: 'Aisyah binti Ali', school: 'MRSM Taiping', class: '4 Bestari' };
const ID = 'aisyah-binti-ali|mrsm-taiping|4-bestari';

function validProgress() {
  return newProgress(AISYAH, 'en', '2027-01-15T08:05:12.000Z');
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2027-01-15T01:00:00.000Z'));
});
afterEach(() => {
  vi.useRealTimers();
});

describe('studentId and cleanField', () => {
  it('builds the id from lower-cased, hyphenated parts', () => {
    expect(studentId(AISYAH)).toBe(ID);
  });

  it('ignores casing, outer and repeated spaces', () => {
    const messy = { name: '  AISYAH   Binti\tAli ', school: 'mrsm  TAIPING', class: ' 4   BESTARI ' };
    expect(studentId(messy)).toBe(ID);
  });

  it('cleanField trims, collapses whitespace and cuts to 40 characters', () => {
    expect(cleanField('  Aisyah \n  binti   Ali  ')).toBe('Aisyah binti Ali');
    expect(cleanField('x'.repeat(60))).toHaveLength(40);
    expect(cleanField(undefined)).toBe('');
    expect(cleanField(null)).toBe('');
    expect(cleanField(`${'a'.repeat(39)} b`)).toBe('a'.repeat(39));
  });
});

describe('newProgress, emptyLevel, constants', () => {
  it('creates a fresh progress object', () => {
    const p = validProgress();
    expect(p).toEqual({
      schema: SCHEMA,
      student: { id: ID, ...AISYAH },
      lang: 'en',
      createdAt: '2027-01-15T08:05:12.000Z',
      updatedAt: '2027-01-15T08:05:12.000Z',
      levels: {},
      badges: [],
    });
    expect(validateProgress(p)).toEqual([]);
  });

  it('emptyLevel returns a new default entry each time', () => {
    const a = emptyLevel();
    expect(a).toEqual({
      status: 'open',
      unlockedBy: 'progress',
      code: '',
      stars: { passed: false, short: false, bonus: false },
      runs: 0,
      hintsUsed: 0,
      firstOpenedAt: null,
      passedAt: null,
      timeSpentSec: 0,
    });
    a.stars.passed = true;
    expect(emptyLevel().stars.passed).toBe(false);
  });

  it('exposes the storage keys', () => {
    expect(SCHEMA).toBe('cherrypy.progress.v1');
    expect(KEY_PREFIX).toBe('cherrypy.v1.');
    expect(LAST_KEY).toBe('cherrypy.v1.last');
  });
});

describe('validateProgress', () => {
  it('accepts a progress object with level entries', () => {
    const p = validProgress();
    p.levels['3'] = { ...emptyLevel(), status: 'passed', code: 'say("hi")', firstOpenedAt: '2027-01-15T09:00:00+08:00' };
    p.badges = ['print'];
    expect(validateProgress(p)).toEqual([]);
  });

  it('rejects non-objects', () => {
    for (const bad of [null, undefined, 5, 'x', [], [validProgress()]]) {
      expect(validateProgress(bad).length).toBeGreaterThan(0);
    }
  });

  it('rejects a wrong or missing schema', () => {
    expect(validateProgress({ ...validProgress(), schema: 'other' }).length).toBeGreaterThan(0);
    const p = validProgress();
    delete p.schema;
    expect(validateProgress(p).length).toBeGreaterThan(0);
  });

  it('rejects missing or empty student fields and a tampered id', () => {
    for (const field of ['name', 'school', 'class']) {
      const missing = validProgress();
      delete missing.student[field];
      expect(validateProgress(missing).length).toBeGreaterThan(0);
      const blank = validProgress();
      blank.student[field] = '   ';
      expect(validateProgress(blank).length).toBeGreaterThan(0);
    }
    const tampered = validProgress();
    tampered.student.id = 'someone-else|mrsm-taiping|4-bestari';
    expect(validateProgress(tampered).join(' ')).toMatch(/id/);
    const noStudent = validProgress();
    noStudent.student = null;
    expect(validateProgress(noStudent).length).toBeGreaterThan(0);
  });

  it('rejects bad lang and dates', () => {
    expect(validateProgress({ ...validProgress(), lang: 'fr' }).length).toBeGreaterThan(0);
    expect(validateProgress({ ...validProgress(), createdAt: 'not a date' }).length).toBeGreaterThan(0);
    expect(validateProgress({ ...validProgress(), updatedAt: 12345 }).length).toBeGreaterThan(0);
  });

  it('rejects bad level keys, including prototype pollution keys', () => {
    for (const key of ['0', '100', 'abc', '1.5', '-1', '01', '']) {
      const p = validProgress();
      p.levels[key] = emptyLevel();
      expect(validateProgress(p).length).toBeGreaterThan(0);
    }
    const polluted = JSON.parse(
      JSON.stringify(validProgress()).replace('"levels":{}', '"levels":{"__proto__":{"status":"open"}}'),
    );
    expect(Object.keys(polluted.levels)).toContain('__proto__');
    expect(validateProgress(polluted).length).toBeGreaterThan(0);
    const levelsArray = { ...validProgress(), levels: [] };
    expect(validateProgress(levelsArray).length).toBeGreaterThan(0);
  });

  it('rejects wrong types inside a level entry', () => {
    const cases = [
      (e) => (e.status = 'done'),
      (e) => (e.unlockedBy = 'magic'),
      (e) => (e.code = 42),
      (e) => (e.code = 'x'.repeat(20001)),
      (e) => (e.stars = 2),
      (e) => (e.stars = { passed: true, short: 1, bonus: false }),
      (e) => delete e.stars.bonus,
      (e) => (e.runs = -1),
      (e) => (e.runs = 1.5),
      (e) => (e.hintsUsed = '2'),
      (e) => (e.firstOpenedAt = 5),
      (e) => (e.passedAt = 'garbage'),
      (e) => (e.timeSpentSec = -3),
      (e) => (e.timeSpentSec = Number.NaN),
    ];
    for (const mutate of cases) {
      const p = validProgress();
      p.levels['1'] = emptyLevel();
      mutate(p.levels['1']);
      expect(validateProgress(p).length, String(mutate)).toBeGreaterThan(0);
    }
    const notObject = validProgress();
    notObject.levels['1'] = 'open';
    expect(validateProgress(notObject).length).toBeGreaterThan(0);
  });

  it('accepts code of exactly 20000 characters and fractional seconds', () => {
    const p = validProgress();
    p.levels['2'] = { ...emptyLevel(), code: 'x'.repeat(20000), timeSpentSec: 12.5 };
    expect(validateProgress(p)).toEqual([]);
  });

  it('rejects bad badges', () => {
    expect(validateProgress({ ...validProgress(), badges: 'print' }).length).toBeGreaterThan(0);
    expect(validateProgress({ ...validProgress(), badges: ['ok', 3] }).length).toBeGreaterThan(0);
    const p = validProgress();
    delete p.badges;
    expect(validateProgress(p).length).toBeGreaterThan(0);
  });
});

describe('migrate', () => {
  it('deep-copies current-schema data', () => {
    const p = validProgress();
    p.levels['1'] = emptyLevel();
    const m = migrate(p);
    expect(m).toEqual(p);
    expect(m).not.toBe(p);
    expect(m.levels['1']).not.toBe(p.levels['1']);
  });

  it('converts the old numeric stars and bonusPassed', () => {
    const old = validProgress();
    const entry = (stars, bonusPassed) => ({ ...emptyLevel(), stars, bonusPassed });
    old.levels = { 1: entry(0, false), 2: entry(1, false), 3: entry(2, false), 4: entry(3, true), 5: entry(1, true) };
    const m = migrate(old);
    expect(m.levels['1'].stars).toEqual({ passed: false, short: false, bonus: false });
    expect(m.levels['2'].stars).toEqual({ passed: true, short: false, bonus: false });
    expect(m.levels['3'].stars).toEqual({ passed: true, short: true, bonus: false });
    expect(m.levels['4'].stars).toEqual({ passed: true, short: true, bonus: true });
    expect(m.levels['5'].stars).toEqual({ passed: true, short: false, bonus: true });
    expect(m.levels['2']).not.toHaveProperty('bonusPassed');
    expect(validateProgress(m)).toEqual([]);
    expect(old.levels['3'].stars).toBe(2); // input untouched
  });

  it('returns null for unknown schemas and non-objects', () => {
    expect(migrate({ ...validProgress(), schema: 'cherrypy.progress.v2' })).toBeNull();
    expect(migrate(null)).toBeNull();
    expect(migrate('text')).toBeNull();
    expect(migrate([])).toBeNull();
    expect(migrate({})).toBeNull();
  });
});

describe('backupFileName', () => {
  it('turns spaces into underscores', () => {
    expect(backupFileName(AISYAH)).toBe('CherryPy_Aisyah_binti_Ali_4_Bestari.cherrypy.json');
  });

  it('removes characters outside A-Za-z0-9_-', () => {
    expect(backupFileName({ name: 'Ali/../Abu\\x:*?', class: '4 <Bestari>' })).toBe('CherryPy_AliAbux_4_Bestari.cherrypy.json');
    expect(backupFileName({ name: 'Nur 😀 Aina', class: '5-Cekap' })).toBe('CherryPy_Nur_Aina_5-Cekap.cherrypy.json');
  });

  it('falls back when a part is empty after cleaning', () => {
    expect(backupFileName({ name: '😀😀', class: '' })).toBe('CherryPy_Student_Class.cherrypy.json');
    expect(backupFileName({})).toBe('CherryPy_Student_Class.cherrypy.json');
  });
});

describe('createStore: login and saving', () => {
  it('login creates new progress, sets LAST_KEY and saves immediately', () => {
    const storage = fakeStorage();
    const store = createStore({ storage });
    const p = store.login({ name: '  Aisyah  binti Ali ', school: 'MRSM Taiping', class: '4 Bestari' }, 'ms');
    expect(p.student).toEqual({ id: ID, ...AISYAH });
    expect(p.lang).toBe('ms');
    expect(p.createdAt).toBe('2027-01-15T01:00:00.000Z');
    expect(store.progress).toBe(p);
    expect(storage.getItem(LAST_KEY)).toBe(ID);
    expect(JSON.parse(storage.getItem(KEY_PREFIX + ID))).toEqual(p);
    expect(store.saveFailed).toBe(false);
  });

  it('login returns null and stores nothing when a field is empty', () => {
    const storage = fakeStorage();
    const store = createStore({ storage });
    expect(store.login({ name: 'Ali', school: '  ', class: '4A' }, 'en')).toBeNull();
    expect(store.progress).toBeNull();
    expect(storage.writes).toBe(0);
  });

  it('login with the same details (any casing/spacing) loads existing progress', () => {
    const storage = fakeStorage();
    const first = createStore({ storage });
    first.login(AISYAH, 'en');
    first.update((p) => {
      p.levels['1'] = { ...emptyLevel(), code: 'say("Hai")', status: 'passed' };
      p.badges.push('print');
    });
    first.flush();

    const second = createStore({ storage });
    const p = second.login({ name: ' AISYAH  BINTI ali', school: 'mrsm   taiping ', class: '4 BESTARI' }, 'ms');
    expect(p.levels['1'].code).toBe('say("Hai")');
    expect(p.badges).toEqual(['print']);
    expect(p.student.name).toBe('Aisyah binti Ali'); // original spelling kept
    expect(p.lang).toBe('ms'); // follows the given language
    expect(JSON.parse(storage.getItem(KEY_PREFIX + ID)).lang).toBe('ms');
  });

  it('keeps different students apart and LAST_KEY on the latest', () => {
    const storage = fakeStorage();
    const store = createStore({ storage });
    store.login(AISYAH, 'en');
    store.login({ name: 'Ahmad', school: 'MRSM Taiping', class: '4 Bestari' }, 'en');
    expect(storage.getItem(LAST_KEY)).toBe('ahmad|mrsm-taiping|4-bestari');
    expect(storage.getItem(KEY_PREFIX + ID)).not.toBeNull();
    expect(storage.getItem(KEY_PREFIX + 'ahmad|mrsm-taiping|4-bestari')).not.toBeNull();
  });

  it('update is debounced: three quick updates give one write after 500 ms', () => {
    const storage = fakeStorage();
    const store = createStore({ storage });
    store.login(AISYAH, 'en');
    const before = storage.writes;
    store.update((p) => (p.badges = ['a']));
    vi.advanceTimersByTime(200);
    store.update((p) => (p.badges = ['a', 'b']));
    vi.advanceTimersByTime(200);
    store.update((p) => (p.badges = ['a', 'b', 'c']));
    expect(storage.writes).toBe(before);
    vi.advanceTimersByTime(499);
    expect(storage.writes).toBe(before);
    vi.advanceTimersByTime(1);
    expect(storage.writes).toBe(before + 1);
    expect(JSON.parse(storage.getItem(KEY_PREFIX + ID)).badges).toEqual(['a', 'b', 'c']);
    vi.advanceTimersByTime(5000);
    expect(storage.writes).toBe(before + 1);
  });

  it('update sets updatedAt, notifies subscribers and is a no-op without progress', () => {
    const storage = fakeStorage();
    const store = createStore({ storage });
    const seen = [];
    const off = store.subscribe((p) => seen.push(p && p.updatedAt));
    store.update(() => {
      throw new Error('should not run');
    });
    expect(seen).toEqual([]);
    store.login(AISYAH, 'en'); // notifies once
    vi.setSystemTime(new Date('2027-01-15T02:00:00.000Z'));
    store.update((p) => (p.badges = ['x']));
    expect(store.progress.updatedAt).toBe('2027-01-15T02:00:00.000Z');
    expect(seen).toEqual(['2027-01-15T01:00:00.000Z', '2027-01-15T02:00:00.000Z']);
    off();
    store.update((p) => (p.badges = ['y']));
    expect(seen).toHaveLength(2);
  });

  it('flush saves a pending update at once, and does nothing otherwise', () => {
    const storage = fakeStorage();
    const store = createStore({ storage });
    store.login(AISYAH, 'en');
    store.flush();
    const base = storage.writes;
    store.update((p) => (p.badges = ['z']));
    store.flush();
    expect(storage.writes).toBe(base + 1);
    vi.advanceTimersByTime(1000);
    expect(storage.writes).toBe(base + 1);
    store.flush();
    expect(storage.writes).toBe(base + 1);
  });

  it('logout flushes, clears memory and keeps storage and LAST_KEY', () => {
    const storage = fakeStorage();
    const store = createStore({ storage });
    store.login(AISYAH, 'en');
    store.update((p) => (p.badges = ['kept']));
    const seen = [];
    store.subscribe((p) => seen.push(p));
    store.logout();
    expect(store.progress).toBeNull();
    expect(seen).toEqual([null]);
    expect(storage.getItem(LAST_KEY)).toBe(ID);
    expect(JSON.parse(storage.getItem(KEY_PREFIX + ID)).badges).toEqual(['kept']);
    vi.advanceTimersByTime(1000); // no stray timer fires on a cleared store
    expect(store.saveNow()).toBe(false);
  });

  it('level() creates a default entry once and saves it', () => {
    const storage = fakeStorage();
    const store = createStore({ storage });
    expect(store.level(1)).toBeNull(); // not logged in
    store.login(AISYAH, 'en');
    const e = store.level(4);
    expect(e).toEqual(emptyLevel());
    e.runs = 2;
    expect(store.level('4')).toBe(e);
    expect(store.level(0)).toBeNull();
    expect(store.level('__proto__')).toBeNull();
    store.flush();
    expect(JSON.parse(storage.getItem(KEY_PREFIX + ID)).levels['4'].runs).toBe(2);
  });

  it('setLang changes the language and ignores invalid values', () => {
    const storage = fakeStorage();
    const store = createStore({ storage });
    store.login(AISYAH, 'en');
    store.setLang('ms');
    expect(store.progress.lang).toBe('ms');
    store.setLang('fr');
    expect(store.progress.lang).toBe('ms');
    store.flush();
    expect(JSON.parse(storage.getItem(KEY_PREFIX + ID)).lang).toBe('ms');
  });
});

describe('createStore: save failures', () => {
  it('sets saveFailed and fires onSaveState when setItem throws', () => {
    const storage = fakeStorage();
    const store = createStore({ storage });
    const states = [];
    store.onSaveState((s) => states.push(s));
    store.login(AISYAH, 'en');
    expect(states).toEqual([{ ok: true }]);

    storage.setItem = () => {
      throw quotaError();
    };
    store.update((p) => (p.badges = ['q']));
    vi.advanceTimersByTime(500);
    expect(store.saveFailed).toBe(true);
    expect(states).toHaveLength(2);
    expect(states[1].ok).toBe(false);
    expect(states[1].error.name).toBe('QuotaExceededError');
    expect(store.saveNow()).toBe(false);
  });

  it('recovers when a later save works and unsubscribes listeners', () => {
    const storage = fakeStorage();
    const realSet = storage.setItem.bind(storage);
    let broken = true;
    storage.setItem = (k, v) => {
      if (broken) throw quotaError();
      realSet(k, v);
    };
    const store = createStore({ storage });
    const states = [];
    const off = store.onSaveState((s) => states.push(s.ok));
    expect(store.login(AISYAH, 'en')).not.toBeNull(); // login still works in memory
    expect(store.saveFailed).toBe(true);
    broken = false;
    expect(store.saveNow()).toBe(true);
    expect(store.saveFailed).toBe(false);
    off();
    store.saveNow();
    expect(states).toEqual([false, true]);
  });

  it('works with no storage at all', () => {
    const store = createStore({ storage: undefined });
    expect(store.lastSummary()).toBeNull();
    expect(store.continueLast()).toBeNull();
    expect(store.login(AISYAH, 'en')).not.toBeNull();
    expect(store.saveFailed).toBe(true);
  });

  it('never throws when getItem throws (SecurityError)', async () => {
    const storage = fakeStorage();
    storage.getItem = () => {
      throw new DOMException('denied', 'SecurityError');
    };
    const store = createStore({ storage });
    expect(store.lastSummary()).toBeNull();
    expect(store.continueLast()).toBeNull();
    const p = store.login(AISYAH, 'en');
    expect(p.levels).toEqual({});
    const result = await store.importBackup(JSON.stringify(validProgress()));
    expect(result.ok).toBe(true);
  });
});

describe('createStore: reload simulation and lastSummary', () => {
  it('a new store on the same storage shows the student and continues the same progress', () => {
    const storage = fakeStorage();
    const first = createStore({ storage });
    first.login(AISYAH, 'ms');
    first.update((p) => {
      p.levels['1'] = { ...emptyLevel(), status: 'passed', stars: { passed: true, short: true, bonus: false } };
      p.levels['2'] = { ...emptyLevel(), status: 'passed', stars: { passed: true, short: false, bonus: true } };
      p.levels['3'] = { ...emptyLevel(), status: 'open' };
    });
    first.flush();
    const saved = JSON.parse(JSON.stringify(first.progress));

    const second = createStore({ storage });
    expect(second.progress).toBeNull();
    expect(second.lastSummary()).toEqual({
      id: ID,
      name: 'Aisyah binti Ali',
      school: 'MRSM Taiping',
      class: '4 Bestari',
      lang: 'ms',
      levelReached: 3,
      stars: 4,
    });
    expect(second.continueLast()).toEqual(saved);
    expect(second.progress).toEqual(saved);
  });

  it('levelReached is 1 with nothing passed and capped at 16', () => {
    const storage = fakeStorage();
    const store = createStore({ storage });
    store.login(AISYAH, 'en');
    expect(store.lastSummary().levelReached).toBe(1);
    expect(store.lastSummary().stars).toBe(0);
    store.update((p) => {
      p.levels['16'] = { ...emptyLevel(), status: 'passed' };
    });
    store.flush();
    expect(store.lastSummary().levelReached).toBe(16);
  });

  it('lastSummary is null for garbage stored data', () => {
    const cases = [
      () => {},
      (s) => s.setItem(LAST_KEY, ID),
      (s) => {
        s.setItem(LAST_KEY, ID);
        s.setItem(KEY_PREFIX + ID, 'not json {');
      },
      (s) => {
        s.setItem(LAST_KEY, ID);
        s.setItem(KEY_PREFIX + ID, '[]');
      },
      (s) => {
        s.setItem(LAST_KEY, ID);
        s.setItem(KEY_PREFIX + ID, JSON.stringify({ schema: 'nope' }));
      },
      (s) => {
        s.setItem(LAST_KEY, ID);
        const p = validProgress();
        p.levels['1'] = { status: 'open' };
        s.setItem(KEY_PREFIX + ID, JSON.stringify(p));
      },
      (s) => {
        // stored under a key that does not match the student inside
        s.setItem(LAST_KEY, 'other|school|class');
        s.setItem(KEY_PREFIX + 'other|school|class', JSON.stringify(validProgress()));
      },
    ];
    for (const setup of cases) {
      const storage = fakeStorage();
      setup(storage);
      const store = createStore({ storage });
      expect(store.lastSummary()).toBeNull();
      expect(store.continueLast()).toBeNull();
    }
  });

  it('login ignores corrupt stored data for that id and starts fresh', () => {
    const storage = fakeStorage();
    storage.setItem(KEY_PREFIX + ID, '{{{');
    const store = createStore({ storage });
    const p = store.login(AISYAH, 'en');
    expect(p.levels).toEqual({});
    expect(JSON.parse(storage.getItem(KEY_PREFIX + ID)).student.id).toBe(ID);
  });

  it('migrates old numeric stars when loading from storage', () => {
    const storage = fakeStorage();
    const old = validProgress();
    old.levels['1'] = { ...emptyLevel(), status: 'passed', stars: 2, bonusPassed: true };
    storage.setItem(LAST_KEY, ID);
    storage.setItem(KEY_PREFIX + ID, JSON.stringify(old));
    const store = createStore({ storage });
    expect(store.lastSummary().stars).toBe(3);
    expect(store.continueLast().levels['1'].stars).toEqual({ passed: true, short: true, bonus: true });
  });
});

describe('createStore: backup export and import', () => {
  it('exportBackup returns null when logged out, else a file name and pretty JSON', () => {
    const store = createStore({ storage: fakeStorage() });
    expect(store.exportBackup()).toBeNull();
    store.login(AISYAH, 'en');
    const { fileName, text } = store.exportBackup();
    expect(fileName).toBe('CherryPy_Aisyah_binti_Ali_4_Bestari.cherrypy.json');
    expect(text).toContain('\n  "schema": "cherrypy.progress.v1"');
    expect(JSON.parse(text)).toEqual(store.progress);
  });

  it('export, clear storage, import gives deep-equal progress', async () => {
    const storage = fakeStorage();
    const store = createStore({ storage });
    store.login(AISYAH, 'ms');
    store.update((p) => {
      p.levels['1'] = {
        ...emptyLevel(),
        status: 'passed',
        code: 'say("Hai")\n',
        stars: { passed: true, short: true, bonus: false },
        runs: 3,
        passedAt: '2027-01-15T09:46:21+08:00',
        timeSpentSec: 381.5,
      };
      p.badges = ['print'];
    });
    const { text } = store.exportBackup();
    const original = JSON.parse(JSON.stringify(store.progress));

    storage.clear();
    const fresh = createStore({ storage });
    const result = await fresh.importBackup(text);
    expect(result.ok).toBe(true);
    expect(result.progress).toEqual(original);
    expect(fresh.progress).toEqual(original);
    expect(storage.getItem(LAST_KEY)).toBe(ID);
    expect(JSON.parse(storage.getItem(KEY_PREFIX + ID))).toEqual(original);
    expect(createStore({ storage }).continueLast()).toEqual(original);
  });

  it('rejects bad JSON, wrong schema and non-string input', async () => {
    const storage = fakeStorage();
    const store = createStore({ storage });
    expect(await store.importBackup('{nope')).toEqual({ ok: false, error: 'invalid' });
    expect(await store.importBackup('')).toEqual({ ok: false, error: 'invalid' });
    expect(await store.importBackup(undefined)).toEqual({ ok: false, error: 'invalid' });
    expect(await store.importBackup('null')).toEqual({ ok: false, error: 'invalid' });
    expect(await store.importBackup('[1,2]')).toEqual({ ok: false, error: 'invalid' });
    const wrong = await store.importBackup(JSON.stringify({ ...validProgress(), schema: 'cherrypy.progress.v9' }));
    expect(wrong).toEqual({ ok: false, error: 'invalid' });
    expect(storage.writes).toBe(0);
    expect(store.progress).toBeNull();
  });

  it('rejects missing student field, tampered id, wrong types and __proto__ keys with problems', async () => {
    const storage = fakeStorage();
    const store = createStore({ storage });
    const noSchool = validProgress();
    delete noSchool.student.school;
    const tampered = validProgress();
    tampered.student.id = 'x|y|z';
    const wrongTypes = validProgress();
    wrongTypes.levels['1'] = { ...emptyLevel(), runs: 'many' };
    const protoText = JSON.stringify(validProgress()).replace('"levels":{}', '"levels":{"__proto__":{}}');

    for (const text of [JSON.stringify(noSchool), JSON.stringify(tampered), JSON.stringify(wrongTypes), protoText]) {
      const r = await store.importBackup(text);
      expect(r.ok).toBe(false);
      expect(r.error).toBe('invalid');
      expect(r.problems.length).toBeGreaterThan(0);
    }
    expect(storage.writes).toBe(0);
    expect(store.progress).toBeNull();
    expect(({}).status).toBeUndefined(); // no prototype pollution
  });

  it('asks confirmReplace only when local progress is newer, and cancel keeps local', async () => {
    const storage = fakeStorage();
    const store = createStore({ storage });
    store.login(AISYAH, 'en');
    vi.setSystemTime(new Date('2027-01-15T03:00:00.000Z'));
    store.update((p) => (p.badges = ['local']));
    const localUpdatedAt = store.progress.updatedAt;

    const older = validProgress();
    older.updatedAt = '2027-01-15T02:00:00.000Z';
    older.badges = ['backup'];

    const refuse = vi.fn(async () => false);
    const cancelled = await store.importBackup(JSON.stringify(older), { confirmReplace: refuse });
    expect(cancelled).toEqual({ ok: false, error: 'cancelled' });
    expect(refuse).toHaveBeenCalledTimes(1);
    expect(refuse).toHaveBeenCalledWith({ name: 'Aisyah binti Ali', localPassed: 0, backupPassed: 0, localNewer: true });
    expect(store.progress.badges).toEqual(['local']);
    expect(store.progress.updatedAt).toBe(localUpdatedAt);
    expect(JSON.parse(storage.getItem(KEY_PREFIX + ID)).badges).toEqual(['local']); // flushed and kept

    const accept = vi.fn(async () => true);
    const done = await store.importBackup(JSON.stringify(older), { confirmReplace: accept });
    expect(accept).toHaveBeenCalledTimes(1);
    expect(done.ok).toBe(true);
    expect(store.progress.badges).toEqual(['backup']);
    expect(JSON.parse(storage.getItem(KEY_PREFIX + ID)).badges).toEqual(['backup']);
  });

  it('does not ask when the backup is newer or equal, or nothing is stored locally', async () => {
    const storage = fakeStorage();
    const store = createStore({ storage });
    const confirm = vi.fn(async () => false);

    const backup = validProgress();
    backup.updatedAt = '2027-01-15T05:00:00.000Z';
    expect((await store.importBackup(JSON.stringify(backup), { confirmReplace: confirm })).ok).toBe(true); // nothing local

    const newer = { ...backup, updatedAt: '2027-01-15T06:00:00.000Z', badges: ['n'] };
    expect((await store.importBackup(JSON.stringify(newer), { confirmReplace: confirm })).ok).toBe(true);
    const same = { ...newer, badges: ['s'] };
    expect((await store.importBackup(JSON.stringify(same), { confirmReplace: confirm })).ok).toBe(true);
    expect(confirm).not.toHaveBeenCalled();
    expect(store.progress.badges).toEqual(['s']);
  });

  it('import with unsaved pending edits compares against them (flushes first)', async () => {
    const storage = fakeStorage();
    const store = createStore({ storage });
    store.login(AISYAH, 'en');
    vi.setSystemTime(new Date('2027-01-15T04:00:00.000Z'));
    store.update((p) => (p.badges = ['pending'])); // still waiting for the debounce
    const older = { ...validProgress(), updatedAt: '2027-01-15T02:00:00.000Z' };
    const confirm = vi.fn(async () => false);
    const r = await store.importBackup(JSON.stringify(older), { confirmReplace: confirm });
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(r.error).toBe('cancelled');
  });

  it('imports an old-shape backup through migrate()', async () => {
    const store = createStore({ storage: fakeStorage() });
    const old = validProgress();
    old.levels['8'] = { ...emptyLevel(), status: 'passed', stars: 2, bonusPassed: false };
    const r = await store.importBackup(JSON.stringify(old));
    expect(r.ok).toBe(true);
    expect(r.progress.levels['8'].stars).toEqual({ passed: true, short: true, bonus: false });
  });

  it('notifies subscribers on import', async () => {
    const store = createStore({ storage: fakeStorage() });
    const seen = [];
    store.subscribe((p) => seen.push(p && p.student.id));
    await store.importBackup(JSON.stringify(validProgress()));
    expect(seen).toEqual([ID]);
  });
});

describe('downloadText', () => {
  it('returns false without a document', () => {
    expect(typeof document).toBe('undefined');
    expect(downloadText('a.json', '{}')).toBe(false);
  });

  it('creates and clicks a temporary download link, then revokes the URL', () => {
    const clicks = [];
    const appended = [];
    const link = { style: {}, click: () => clicks.push(link), remove: () => appended.splice(0) };
    vi.stubGlobal('document', {
      createElement: (tag) => {
        expect(tag).toBe('a');
        return link;
      },
      body: { appendChild: (el) => appended.push(el) },
    });
    const create = vi.fn(() => 'blob:fake');
    const revoke = vi.fn();
    vi.stubGlobal('URL', { createObjectURL: create, revokeObjectURL: revoke });
    try {
      expect(downloadText('x.cherrypy.json', '{"a":1}')).toBe(true);
      expect(link.href).toBe('blob:fake');
      expect(link.download).toBe('x.cherrypy.json');
      expect(clicks).toHaveLength(1);
      expect(appended).toHaveLength(0); // removed again
      expect(create.mock.calls[0][0].type).toBe('application/json');
      expect(revoke).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1000);
      expect(revoke).toHaveBeenCalledWith('blob:fake');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('D1: long code and unreadable records', () => {
  const lastKey = (storage) => [...storage.map.keys()].filter((k) => k.includes('.unreadable-'));

  it('clamps code to MAX_CODE when saving, keeping the record valid', () => {
    const storage = fakeStorage();
    const store = createStore({ storage });
    store.login(AISYAH, 'en');
    store.update((p) => {
      p.levels['1'] = { ...emptyLevel(), code: 'x'.repeat(MAX_CODE + 500) };
    });
    store.saveNow();
    const saved = JSON.parse(storage.getItem(KEY_PREFIX + ID));
    expect(saved.levels['1'].code).toHaveLength(MAX_CODE);
    expect(validateProgress(saved)).toEqual([]);
    expect(store.progress.levels['1'].code).toHaveLength(MAX_CODE);
  });

  it('loads a stored record with over-long code by truncating it', () => {
    const storage = fakeStorage();
    const p = validProgress();
    p.levels['1'] = { ...emptyLevel(), status: 'passed', code: 'y'.repeat(MAX_CODE + 10) };
    storage.setItem(LAST_KEY, ID);
    storage.setItem(KEY_PREFIX + ID, JSON.stringify(p));
    const store = createStore({ storage });
    expect(store.lastSummary()).not.toBeNull();
    const loaded = store.continueLast();
    expect(loaded.levels['1'].code).toHaveLength(MAX_CODE);
    expect(loaded.levels['1'].status).toBe('passed');
    expect(lastKey(storage)).toEqual([]);
  });

  it('login keeps the record with over-long code instead of replacing it', () => {
    const storage = fakeStorage();
    const p = validProgress();
    p.levels['2'] = { ...emptyLevel(), status: 'passed', code: 'z'.repeat(MAX_CODE * 2) };
    storage.setItem(KEY_PREFIX + ID, JSON.stringify(p));
    const store = createStore({ storage });
    expect(store.login(AISYAH, 'en').levels['2'].status).toBe('passed');
    expect(lastKey(storage)).toEqual([]);
  });

  it('import truncates long code but still rejects other invalid data', async () => {
    const p = validProgress();
    p.levels['3'] = { ...emptyLevel(), code: 'q'.repeat(MAX_CODE + 1) };
    const store = createStore({ storage: fakeStorage() });
    const r = await store.importBackup(JSON.stringify(p));
    expect(r.ok).toBe(true);
    expect(r.progress.levels['3'].code).toHaveLength(MAX_CODE);
    const bad = validProgress();
    bad.levels['3'] = { ...emptyLevel(), runs: -1 };
    expect((await store.importBackup(JSON.stringify(bad))).error).toBe('invalid');
    // validateProgress itself stays strict
    expect(validateProgress(p)).not.toEqual([]);
  });

  it('login copies an unreadable stored record aside before writing a fresh one', () => {
    const storage = fakeStorage();
    storage.setItem(KEY_PREFIX + ID, '{{{ broken');
    const store = createStore({ storage });
    store.login(AISYAH, 'en');
    const copies = lastKey(storage);
    expect(copies).toHaveLength(1);
    expect(copies[0]).toBe(`${KEY_PREFIX}${ID}.unreadable-2027-01-15T01:00:00.000Z`);
    expect(storage.getItem(copies[0])).toBe('{{{ broken');
    expect(JSON.parse(storage.getItem(KEY_PREFIX + ID)).student.id).toBe(ID);
  });

  it('import over an unreadable stored record also keeps a copy', async () => {
    const storage = fakeStorage();
    storage.setItem(KEY_PREFIX + ID, '[]');
    const store = createStore({ storage });
    expect((await store.importBackup(JSON.stringify(validProgress()))).ok).toBe(true);
    expect(lastKey(storage)).toHaveLength(1);
  });

  it('does not copy when nothing is stored or the record is fine', () => {
    const storage = fakeStorage();
    const store = createStore({ storage });
    store.login(AISYAH, 'en');
    store.saveNow();
    store.logout();
    store.login(AISYAH, 'en');
    expect(lastKey(storage)).toEqual([]);
  });

  it('progressIdFromKey ignores the last pointer, unreadable copies and other keys', () => {
    expect(progressIdFromKey(KEY_PREFIX + ID)).toBe(ID);
    expect(progressIdFromKey(LAST_KEY)).toBeNull();
    expect(progressIdFromKey(`${KEY_PREFIX}${ID}.unreadable-2027-01-15T01:00:00.000Z`)).toBeNull();
    expect(progressIdFromKey('other.key')).toBeNull();
  });

  it('AP2-5: the store has no listStudents (src/app/students.js lists students)', () => {
    expect(createStore({ storage: fakeStorage() }).listStudents).toBeUndefined();
  });

  it('AP2-4: a failing write on an unreadable record copies it aside only once', () => {
    const storage = fakeStorage();
    storage.setItem(KEY_PREFIX + ID, '{{{ broken');
    const store = createStore({ storage });
    store.login(AISYAH, 'en');
    expect(lastKey(storage)).toHaveLength(1);
    // put the unreadable value back and make the main write fail repeatedly
    storage.map.set(KEY_PREFIX + ID, '{{{ broken');
    const realSet = storage.setItem.bind(storage);
    storage.setItem = (k, v) => {
      if (k === KEY_PREFIX + ID) throw quotaError();
      realSet(k, v);
    };
    for (let i = 0; i < 3; i += 1) {
      vi.setSystemTime(new Date(Date.UTC(2027, 0, 15, 2, i)));
      store.saveNow();
    }
    expect(lastKey(storage)).toHaveLength(1);
    // a different unreadable value is still kept
    storage.map.set(KEY_PREFIX + ID, '[[[ other');
    store.saveNow();
    expect(lastKey(storage)).toHaveLength(2);
  });
});

describe('D2: two tabs on one student', () => {
  function twoTabs() {
    const storage = fakeStorage();
    const a = createStore({ storage });
    a.login(AISYAH, 'en');
    a.level(1);
    a.saveNow();
    const b = createStore({ storage });
    b.continueLast();
    return { storage, a, b };
  }

  it('QA-2: a stale tab typing does not undo a pass made in the other tab', () => {
    const { storage, a, b } = twoTabs();
    a.update((p) => {
      Object.assign(p.levels['1'], { status: 'passed', passedAt: '2027-01-15T01:10:00.000Z', runs: 3, code: 'print(1)' });
      p.levels['1'].stars = { passed: true, short: true, bonus: false };
    });
    a.saveNow();
    b.update((p) => {
      p.levels['1'].code = 'print(1)x';
    });
    b.saveNow();
    const stored = JSON.parse(storage.getItem(KEY_PREFIX + ID)).levels['1'];
    expect(stored.status).toBe('passed');
    expect(stored.stars).toEqual({ passed: true, short: true, bonus: false });
    expect(stored.runs).toBe(3);
    expect(stored.code).toBe('print(1)x'); // the tab that edited keeps its code
    expect(b.progress.levels['1'].status).toBe('passed');
  });

  it('a tab that did not edit the code takes the newer stored code', () => {
    const { storage, a, b } = twoTabs();
    a.update((p) => {
      p.levels['1'].code = 'from tab a';
    });
    a.saveNow();
    b.update((p) => {
      p.levels['1'].runs = 2;
    });
    b.saveNow();
    const stored = JSON.parse(storage.getItem(KEY_PREFIX + ID)).levels['1'];
    expect(stored.code).toBe('from tab a');
    expect(stored.runs).toBe(2);
  });

  it('merges stars, max counters, earliest dates, badges and unlockedBy', () => {
    const { storage, a, b } = twoTabs();
    a.update((p) => {
      Object.assign(p.levels['1'], { hintsUsed: 3, timeSpentSec: 50, firstOpenedAt: '2027-01-15T01:00:00.000Z', status: 'passed', passedAt: '2027-01-15T01:20:00.000Z' });
      p.levels['1'].stars.bonus = true;
      p.badges = ['print'];
      p.levels['2'] = { ...emptyLevel(), status: 'open', unlockedBy: 'facilitator' };
    });
    a.saveNow();
    b.update((p) => {
      Object.assign(p.levels['1'], { runs: 9, timeSpentSec: 20, firstOpenedAt: '2027-01-15T00:30:00.000Z', status: 'passed', passedAt: '2027-01-15T01:05:00.000Z' });
      p.levels['1'].stars.passed = true;
      p.badges = ['variables'];
    });
    b.saveNow();
    const s = JSON.parse(storage.getItem(KEY_PREFIX + ID));
    expect(s.levels['1']).toMatchObject({
      hintsUsed: 3,
      runs: 9,
      timeSpentSec: 50,
      firstOpenedAt: '2027-01-15T00:30:00.000Z',
      passedAt: '2027-01-15T01:05:00.000Z',
      stars: { passed: true, short: false, bonus: true },
    });
    expect(s.badges.sort()).toEqual(['print', 'variables']);
    expect(s.levels['2'].unlockedBy).toBe('facilitator');
    expect(validateProgress(s)).toEqual([]);
  });

  it('reloadFromStorage pulls in the other tab, notifies, and returns null when logged out', () => {
    const { a, b } = twoTabs();
    expect(createStore({ storage: fakeStorage() }).reloadFromStorage()).toBeNull();
    a.update((p) => {
      p.levels['1'].status = 'passed';
      p.levels['1'].stars.passed = true;
    });
    a.saveNow();
    const seen = vi.fn();
    b.subscribe(seen);
    const merged = b.reloadFromStorage();
    expect(merged.levels['1'].status).toBe('passed');
    expect(seen).toHaveBeenCalledTimes(1);
    b.reloadFromStorage();
    expect(seen).toHaveBeenCalledTimes(1); // nothing new, no notify
  });

  it('reloadFromStorage keeps pending local edits (saves them merged)', () => {
    const { storage, a, b } = twoTabs();
    a.update((p) => {
      p.levels['1'].status = 'passed';
    });
    a.saveNow();
    b.update((p) => {
      p.levels['1'].code = 'mine';
    }); // pending debounce
    b.reloadFromStorage();
    const s = JSON.parse(storage.getItem(KEY_PREFIX + ID)).levels['1'];
    expect(s).toMatchObject({ status: 'passed', code: 'mine' });
  });

  it('import replaces local progress outright (no merge back)', async () => {
    const { storage, a, b } = twoTabs();
    a.update((p) => {
      p.levels['1'].stars.passed = true;
      p.levels['1'].status = 'passed';
    });
    a.saveNow();
    const backup = validProgress();
    backup.updatedAt = '2027-01-15T09:00:00.000Z';
    const r = await b.importBackup(JSON.stringify(backup), { confirmReplace: async () => true });
    expect(r.ok).toBe(true);
    expect(JSON.parse(storage.getItem(KEY_PREFIX + ID)).levels).toEqual({});
  });
});

describe('D13 / QA-3 / QA-13: backup status, saveOk, import confirm', () => {
  it('v1 records without lastBackupAt stay valid; bad values are rejected', () => {
    const p = validProgress();
    expect(validateProgress(p)).toEqual([]);
    expect(validateProgress({ ...p, lastBackupAt: null })).toEqual([]);
    expect(validateProgress({ ...p, lastBackupAt: '2027-01-15T01:00:00.000Z' })).toEqual([]);
    expect(validateProgress({ ...p, lastBackupAt: 'nope' })).not.toEqual([]);
  });

  it('backupStatus counts levels passed since the last backup', () => {
    const storage = fakeStorage();
    const store = createStore({ storage });
    expect(store.backupStatus()).toEqual({ lastBackupAt: null, passedSinceBackup: 0 });
    store.login(AISYAH, 'en');
    const pass = (k, at) =>
      store.update((p) => {
        p.levels[k] = { ...emptyLevel(), status: 'passed', passedAt: at };
      });
    pass('1', '2027-01-15T01:00:00.000Z');
    pass('2', '2027-01-15T01:05:00.000Z');
    expect(store.backupStatus()).toEqual({ lastBackupAt: null, passedSinceBackup: 2 });
    store.markBackupSaved('2027-01-15T01:30:00.000Z');
    expect(store.backupStatus()).toEqual({ lastBackupAt: '2027-01-15T01:30:00.000Z', passedSinceBackup: 0 });
    expect(JSON.parse(storage.getItem(KEY_PREFIX + ID)).lastBackupAt).toBe('2027-01-15T01:30:00.000Z');
    pass('3', '2027-01-15T01:40:00.000Z');
    expect(store.backupStatus().passedSinceBackup).toBe(1);
    vi.setSystemTime(new Date('2027-01-15T02:00:00.000Z'));
    store.markBackupSaved();
    expect(store.backupStatus()).toEqual({ lastBackupAt: '2027-01-15T02:00:00.000Z', passedSinceBackup: 0 });
  });

  it('saveOk is false after a failed write until a write succeeds', () => {
    const storage = fakeStorage();
    const store = createStore({ storage });
    store.login(AISYAH, 'en');
    expect(store.saveOk()).toBe(true);
    const real = storage.setItem;
    storage.setItem = () => {
      throw quotaError();
    };
    store.update((p) => (p.badges = ['x']));
    store.saveNow();
    expect(store.saveOk()).toBe(false);
    storage.setItem = real;
    store.saveNow();
    expect(store.saveOk()).toBe(true);
  });

  it('import asks when local has more levels passed even if the backup is newer, passing counts', async () => {
    const storage = fakeStorage();
    const store = createStore({ storage });
    store.login(AISYAH, 'en');
    store.update((p) => {
      p.levels['1'] = { ...emptyLevel(), status: 'passed' };
      p.levels['2'] = { ...emptyLevel(), status: 'passed' };
    });
    const backup = validProgress();
    backup.updatedAt = '2030-01-01T00:00:00.000Z'; // newer (clock skew)
    backup.levels['1'] = { ...emptyLevel(), status: 'passed' };
    const confirm = vi.fn(async () => false);
    const r = await store.importBackup(JSON.stringify(backup), { confirmReplace: confirm });
    expect(r.error).toBe('cancelled');
    expect(confirm).toHaveBeenCalledWith({ name: 'Aisyah binti Ali', localPassed: 2, backupPassed: 1, localNewer: false });
    expect(store.progress.levels['2'].status).toBe('passed');
  });
});

describe('AP2-4: autosave skips work when storage is unchanged', () => {
  it('does not re-read-and-merge when storage holds what this tab last wrote', () => {
    const storage = fakeStorage();
    const store = createStore({ storage });
    store.login(AISYAH, 'en');
    const parse = vi.spyOn(JSON, 'parse');
    store.update((p) => {
      p.lang = 'ms';
    });
    store.saveNow();
    expect(parse).not.toHaveBeenCalled();
    parse.mockRestore();
    expect(JSON.parse(storage.getItem(KEY_PREFIX + ID)).lang).toBe('ms');
  });

  it('still merges when another tab changed the record', () => {
    const storage = fakeStorage();
    const a = createStore({ storage });
    a.login(AISYAH, 'en');
    a.level(1);
    a.flush();
    const b = createStore({ storage });
    b.continueLast();
    b.update((p) => {
      p.levels['1'].status = 'passed';
      p.levels['1'].stars.passed = true;
    });
    b.saveNow();
    a.update((p) => {
      p.levels['1'].runs = 3;
    });
    a.saveNow();
    const stored = JSON.parse(storage.getItem(KEY_PREFIX + ID));
    expect(stored.levels['1'].stars.passed).toBe(true);
    expect(stored.levels['1'].runs).toBe(3);
  });
});

describe('QA2-2: passedCode', () => {
  const code = 'print("ok")';
  const passed = (store, id, c) => {
    store.level(id);
    store.update((p) => {
      p.levels[String(id)].status = 'passed';
      p.levels[String(id)].stars.passed = true;
      p.levels[String(id)].code = c;
    });
    store.recordPass(id, c);
  };

  it('is optional: records without it stay valid', () => {
    const p = validProgress();
    p.levels['1'] = emptyLevel();
    expect(validateProgress(p)).toEqual([]);
    expect('passedCode' in emptyLevel()).toBe(false);
  });

  it('validates type and length; migrate cuts long values', () => {
    const p = validProgress();
    p.levels['1'] = { ...emptyLevel(), passedCode: 5 };
    expect(validateProgress(p).join()).toContain('levels.1.passedCode');
    p.levels['1'] = { ...emptyLevel(), passedCode: 'x'.repeat(MAX_CODE + 1) };
    expect(validateProgress(p).join()).toContain('passedCode');
    expect(migrate(p).levels['1'].passedCode).toHaveLength(MAX_CODE);
    p.levels['1'] = { ...emptyLevel(), passedCode: 'x'.repeat(MAX_CODE) };
    expect(validateProgress(p)).toEqual([]);
  });

  it('recordPass stores the code, keeps it when the working code changes, and survives reload and backup', async () => {
    const storage = fakeStorage();
    const store = createStore({ storage });
    store.login(AISYAH, 'en');
    passed(store, 1, code);
    store.update((p) => {
      p.levels['1'].code = 'while True: pass';
    });
    store.flush();
    const stored = JSON.parse(storage.getItem(KEY_PREFIX + ID));
    expect(stored.levels['1'].passedCode).toBe(code);
    expect(stored.levels['1'].code).toBe('while True: pass');
    expect(validateProgress(stored)).toEqual([]);
    const fresh = createStore({ storage: fakeStorage() });
    expect((await fresh.importBackup(store.exportBackup().text)).ok).toBe(true);
    expect(fresh.progress.levels['1'].passedCode).toBe(code);
  });

  it('a later pass replaces passedCode; invalid calls are refused', () => {
    const store = createStore({ storage: fakeStorage() });
    expect(store.recordPass(1, code)).toBe(false); // logged out
    store.login(AISYAH, 'en');
    expect(store.recordPass(0, code)).toBe(false);
    expect(store.recordPass(1, 5)).toBe(false);
    passed(store, 1, code);
    store.recordPass(1, 'print("better")');
    expect(store.progress.levels['1'].passedCode).toBe('print("better")');
    store.recordPass(1, 'y'.repeat(MAX_CODE + 50));
    expect(store.progress.levels['1'].passedCode).toHaveLength(MAX_CODE);
  });

  it('two tabs: a pass in another tab is not undone by a stale tab, and a newer pass wins', () => {
    const storage = fakeStorage();
    const a = createStore({ storage });
    a.login(AISYAH, 'en');
    a.level(1);
    a.flush();
    const b = createStore({ storage });
    b.continueLast();
    passed(b, 1, code);
    b.flush();
    a.update((p) => {
      p.levels['1'].runs = 1; // stale tab, did not touch passedCode
    });
    a.saveNow();
    expect(a.progress.levels['1'].passedCode).toBe(code);
    expect(JSON.parse(storage.getItem(KEY_PREFIX + ID)).levels['1'].passedCode).toBe(code);
    a.recordPass(1, 'print("newer")');
    a.saveNow();
    expect(JSON.parse(storage.getItem(KEY_PREFIX + ID)).levels['1'].passedCode).toBe('print("newer")');
  });
});
