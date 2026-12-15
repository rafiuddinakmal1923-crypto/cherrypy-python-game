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
    expect(refuse).toHaveBeenCalledWith({ name: 'Aisyah binti Ali' });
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
