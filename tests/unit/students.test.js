// Saved students list and the near-match check at login (src/app/students.js).
import { describe, it, expect } from 'vitest';
import { newProgress, emptyLevel } from '../../src/store/store.js';
import { listSavedStudents, isNearMatch, findNearMatch, findExact, editDistance } from '../../src/app/students.js';

function fakeStorage(entries) {
  const keys = Object.keys(entries);
  return { length: keys.length, key: (i) => keys[i] ?? null, getItem: (k) => entries[k] ?? null };
}
const rec = (name, school, cls, at) => {
  const p = newProgress({ name, school, class: cls }, 'en', at);
  return p;
};
const put = (entries, p) => {
  entries[`cherrypy.v1.${p.student.id}`] = JSON.stringify(p);
};

describe('listSavedStudents', () => {
  it('lists valid records, newest update first, ignoring other keys', () => {
    const e = {};
    const a = rec('Aisyah', 'MRSM Taiping', '4 Bestari', '2027-01-15T09:00:00.000Z');
    const b = rec('Hafiz', 'MRSM Taiping', '4 Bestari', '2027-01-15T10:00:00.000Z');
    b.levels['1'] = { ...emptyLevel(), status: 'passed', stars: { passed: true, short: true, bonus: false } };
    put(e, a);
    put(e, b);
    e['cherrypy.v1.last'] = a.student.id;
    e[`cherrypy.v1.${a.student.id}.unreadable-2027`] = '{not json';
    e['cherrypy.v1.junk|x|y'] = '{"schema":"nope"}';
    e['other.key'] = 'x';
    const list = listSavedStudents(fakeStorage(e));
    expect(list.map((s) => s.name)).toEqual(['Hafiz', 'Aisyah']);
    expect(list[0]).toMatchObject({ levelReached: 2, stars: 2 });
  });

  it('offers at most 6 by default and never throws', () => {
    const e = {};
    for (let i = 0; i < 9; i++) put(e, rec(`Student ${i}`, 'S', 'C', `2027-01-15T0${i}:00:00.000Z`));
    expect(listSavedStudents(fakeStorage(e))).toHaveLength(6);
    expect(listSavedStudents(fakeStorage(e), Infinity)).toHaveLength(9);
    expect(listSavedStudents(null)).toEqual([]);
    expect(listSavedStudents({ get length() { throw new Error('blocked'); } })).toEqual([]);
  });
});

describe('editDistance', () => {
  it('counts single edits', () => {
    expect(editDistance('kitten', 'sitting')).toBe(3);
    expect(editDistance('', 'abc')).toBe(3);
    expect(editDistance('same', 'same')).toBe(0);
  });
});

describe('isNearMatch', () => {
  const ex = { id: 'nur-aisyah|mrsm-taiping|4-bestari', name: 'Nur Aisyah', school: 'MRSM Taiping', class: '4 Bestari' };
  const typed = (name, school = 'MRSM Taiping', cls = '4 Bestari') => ({ name, school, class: cls });
  it('is false for the identical login (it just continues that student)', () => {
    expect(isNearMatch(typed('nur  aisyah'), ex)).toBe(false);
  });
  it('matches a name equal ignoring case and spaces', () => {
    expect(isNearMatch(typed('NurAisyah'), ex)).toBe(true);
  });
  it('matches a name within edit distance 2, not 3', () => {
    expect(isNearMatch(typed('Nur Aisya'), ex)).toBe(true);
    expect(isNearMatch(typed('Nur Aishah'), ex)).toBe(true);
    expect(isNearMatch(typed('Nur Aiyyyy'), ex)).toBe(false);
  });
  it('needs the same school and class, ignoring case and spaces', () => {
    expect(isNearMatch(typed('Nur Aisya', 'mrsm  taiping', '4bestari'), ex)).toBe(true);
    expect(isNearMatch(typed('Nur Aisya', 'MRSM Kuala Kubu'), ex)).toBe(false);
    expect(isNearMatch(typed('Nur Aisya', 'MRSM Taiping', '5 Bestari'), ex)).toBe(false);
  });
  it('is false for empty fields', () => {
    expect(isNearMatch(typed(''), ex)).toBe(false);
  });
  it('findNearMatch returns the first near student; findExact the same id', () => {
    const list = [{ ...ex }, { id: 'x|y|z', name: 'Other', school: 'Y', class: 'Z' }];
    expect(findNearMatch(typed('Nur Aisya'), list)).toBe(list[0]);
    expect(findNearMatch(typed('Somebody Else'), list)).toBeNull();
    expect(findExact(typed(' nur   AISYAH '), list)).toBe(list[0]);
    expect(findExact(typed('Nur Aisya'), list)).toBeNull();
  });
});
