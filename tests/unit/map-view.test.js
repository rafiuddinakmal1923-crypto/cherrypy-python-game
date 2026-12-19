// World map view model and the passed-dialog badge line (src/screens/map-view.js).
import { describe, it, expect, beforeEach, beforeAll } from 'vitest';
import { t, setLang, _resetForTests } from '../../src/i18n/i18n.js';
import { newProgress, emptyLevel } from '../../src/store/store.js';
import { loadLevels } from '../../src/levels/loader.js';
import { facilitatorUnlock } from '../../src/store/unlock.js';
import { awardBadges } from '../../src/store/badges.js';
import {
  firstName, joinList, starCountOf, topicsLine, nodeView, worldCards, welcomeView, footerText,
  maxStars, badgeName, badgeLine, needsCheckpoint, STARS_PER_LEVEL,
} from '../../src/screens/map-view.js';

let loaded;
beforeAll(async () => {
  loaded = await loadLevels();
});
beforeEach(() => {
  _resetForTests();
});

const fresh = () => newProgress({ name: 'Nur Aisyah', school: 'MRSM Taiping', class: '4 Bestari' }, 'en', '2027-01-15T00:00:00.000Z');
const STARS = {
  1: { passed: true, short: false, bonus: false },
  2: { passed: true, short: true, bonus: false },
  3: { passed: true, short: true, bonus: true },
};
/** Progress with the given levels passed (n stars each, default 2). */
const withPassed = (p, ids, n = 2) => {
  const levels = { ...p.levels };
  for (const id of ids) levels[id] = { ...emptyLevel(), status: 'passed', stars: { ...STARS[n] } };
  return { ...p, levels };
};
const upTo = (n) => [...Array(n)].map((_, i) => i + 1);

describe('small helpers', () => {
  it('firstName takes the first word', () => {
    expect(firstName('  Nur Aisyah binti Ali ')).toBe('Nur');
    expect(firstName('')).toBe('');
    expect(firstName(undefined)).toBe('');
  });

  it('joinList uses commas and "and" / "dan"', () => {
    expect(joinList([], t)).toBe('');
    expect(joinList([7], t)).toBe('7');
    expect(joinList([7, 16], t)).toBe('7 and 16');
    expect(joinList([7, 13, 16], t)).toBe('7, 13 and 16');
    setLang('ms');
    expect(joinList([7, 16], t)).toBe('7 dan 16');
    expect(joinList(['a', 'b', 'c'], t)).toBe('a, b dan c');
  });

  it('starCountOf counts true stars only', () => {
    expect(starCountOf(undefined)).toBe(0);
    expect(starCountOf(STARS[2])).toBe(2);
    expect(starCountOf({ passed: true, short: 'yes', bonus: true })).toBe(2);
  });

  it('maxStars is 3 per level', () => {
    expect(STARS_PER_LEVEL).toBe(3);
    expect(maxStars()).toBe(48);
    expect(maxStars([1, 2])).toBe(6);
  });

  it('topicsLine lists each concept once, in level order', () => {
    const levels = [{ concept: 'print' }, { concept: 'arithmetic' }, { concept: 'arithmetic' }, undefined, { concept: 'checkpoint' }];
    expect(topicsLine(levels, t)).toBe('Print, Arithmetic, Checkpoint');
    setLang('ms');
    expect(topicsLine(levels, t)).toBe('Print, Aritmetik, Titik semak');
  });

  it('badge names in EN and BM', () => {
    expect(badgeName('for', t)).toBe('For Loop');
    expect(badgeName('problemsolver', t)).toBe('Problem Solver');
    setLang('ms');
    expect(badgeName('for', t)).toBe('Gelung For');
    expect(badgeName('variables', t)).toBe('Pemboleh Ubah');
  });
});

describe('nodeView', () => {
  const level8 = { id: 8, concept: 'if' };

  it('passed: stars line and aria text', () => {
    const p = withPassed(fresh(), upTo(8));
    const n = nodeView(level8, 8, p, t);
    expect(n).toMatchObject({ id: 8, state: 'passed', stars: '★★☆', starCount: 2, label: 'If / else', href: '#/level/8' });
    expect(n.aria).toBe('Level 8, If / else, passed, 2 of 3 stars');
    setLang('ms');
    expect(nodeView(level8, 8, p, t).aria).toBe('Level 8, If / else, lulus, 2 daripada 3 bintang');
  });

  it('current, locked and facilitator-open', () => {
    const p = withPassed(fresh(), upTo(7));
    const cur = nodeView(level8, 8, p, t);
    expect(cur).toMatchObject({ state: 'current', stars: '', starCount: 0, href: '#/level/8' });
    expect(cur.aria).toBe('Level 8, If / else, current level');
    const locked = nodeView({ id: 9, concept: 'if' }, 9, p, t);
    expect(locked).toMatchObject({ state: 'locked', href: null, stars: '' });
    expect(locked.aria).toBe('Level 9, If / else, locked');
    const { progress } = facilitatorUnlock(p, 10);
    // E2: after a facilitator unlock the newest level is current; the stuck level stays open and reachable.
    expect(nodeView({ id: 10, concept: 'if' }, 10, progress, t)).toMatchObject({ state: 'current', href: '#/level/10' });
    expect(nodeView(level8, 8, progress, t)).toMatchObject({ state: 'open', href: '#/level/8' });
    expect(nodeView(level8, 8, progress, t).aria).toBe('Level 8, If / else, open');
  });

  it('a level without data still gets a node', () => {
    expect(nodeView(undefined, 1, fresh(), t)).toMatchObject({ state: 'current', label: '' });
  });
});

describe('worldCards with the real levels', () => {
  it('three worlds from index.json: Gerai 1-7, Dusun 8-13, Hari Pasar 14-16', () => {
    const cards = worldCards(loaded, fresh(), t);
    expect(cards.map((c) => c.id)).toEqual(['gerai', 'dusun', 'pasar']);
    expect(cards.map((c) => c.nodes.map((n) => n.id))).toEqual([upTo(7), [8, 9, 10, 11, 12, 13], [14, 15, 16]]);
    expect(cards.map((c) => c.weight)).toEqual([7, 6, 3]);
    expect(cards.map((c) => c.title)).toEqual(['Gerai Pak Abu', 'Dusun', 'Hari Pasar']);
    expect(cards[0].topics).toBe('Print, Variables, Data types, Arithmetic, Comparison, Checkpoint');
    expect(cards[1].topics).toBe('If / else, for loop, Checkpoint');
    expect(cards[2].topics).toBe('while loop, Capstone');
  });

  it('a fresh student: only level 1 current, the other worlds locked with a note', () => {
    const cards = worldCards(loaded, fresh(), t);
    const states = cards.flatMap((c) => c.nodes.map((n) => n.state));
    expect(states[0]).toBe('current');
    expect(states.slice(1).every((s) => s === 'locked')).toBe(true);
    expect(cards[0]).toMatchObject({ locked: false, pill: '0 / 7 done', note: null });
    expect(cards[1]).toMatchObject({ locked: true, pill: 'Locked', note: 'Unlocks after the Gerai Pak Abu checkpoint (level 7).' });
    expect(cards[2]).toMatchObject({ locked: true, pill: 'Locked', note: 'Unlocks after the Dusun checkpoint (level 13).' });
    setLang('ms');
    const ms = worldCards(loaded, fresh(), t);
    expect(ms[2]).toMatchObject({ pill: 'Berkunci', note: 'Dibuka selepas titik semak Dusun (level 13).' });
  });

  it('mid-way (Figma frame 2): Gerai done, Dusun open, Hari Pasar locked', () => {
    const p = withPassed(fresh(), upTo(11));
    const cards = worldCards(loaded, p, t);
    expect(cards[0].pill).toBe('7 / 7 done');
    expect(cards[1]).toMatchObject({ pill: '4 / 6 done', locked: false, note: null });
    expect(cards[1].nodes.map((n) => n.state)).toEqual(['passed', 'passed', 'passed', 'passed', 'current', 'locked']);
    expect(cards[2].locked).toBe(true);
  });

  it('PIN unlock up to 14 opens Hari Pasar up to 14 only', () => {
    const { progress } = facilitatorUnlock(withPassed(fresh(), [1]), 14);
    const cards = worldCards(loaded, progress, t);
    expect(cards[2].locked).toBe(false);
    // E2: Continue points at the newest unlocked level (14); the stuck level 2 stays open on the map.
    expect(cards[2].nodes.map((n) => n.state)).toEqual(['current', 'locked', 'locked']);
    expect(cards[0].nodes[1]).toMatchObject({ state: 'open', href: '#/level/2' });
    expect(welcomeView(progress, loaded, 'en', t).next).toBe(14);
  });

  it('copes with missing data', () => {
    expect(worldCards(null, fresh(), t)).toEqual([]);
    expect(worldCards({ worlds: [{ id: 'gerai', levelIds: [1] }] }, fresh(), t)[0].nodes[0].label).toBe('');
  });

  it('a locked world after a non-checkpoint level uses the plain note', () => {
    const data = { worlds: [{ id: 'gerai', levelIds: [1, 2] }, { id: 'dusun', levelIds: [3] }], levels: [{ id: 2, concept: 'variables' }] };
    expect(worldCards(data, fresh(), t, [1, 2, 3])[1].note).toBe('Unlocks after level 2.');
  });
});

describe('welcomeView', () => {
  it('new student: welcome and the first level', () => {
    const w = welcomeView(fresh(), loaded, 'en', t);
    expect(w.title).toBe('Welcome, Nur!');
    expect(w.line).toMatch(/^Start with Level 1, .+\.$/);
    expect(w).toMatchObject({ next: 1, button: 'Continue level 1', href: '#/level/1' });
  });

  it('returning student: next level and its title', () => {
    const p = withPassed(fresh(), upTo(11));
    const w = welcomeView(p, loaded, 'en', t);
    const title = loaded.levels.find((l) => l.id === 12).title.en;
    expect(w.title).toBe('Welcome back, Nur!');
    expect(w.line).toBe(`Next up: Level 12, ${title}.`);
    expect(w.button).toBe('Continue level 12');
    setLang('ms');
    const ms = welcomeView(p, loaded, 'ms', t);
    expect(ms.title).toBe('Selamat kembali, Nur!');
    expect(ms.line).toBe(`Seterusnya: Level 12, ${loaded.levels.find((l) => l.id === 12).title.ms}.`);
  });

  it('everything passed', () => {
    const w = welcomeView(withPassed(fresh(), upTo(16)), loaded, 'en', t);
    expect(w.line).toBe('You passed all 16 levels! Replay any level to earn more stars.');
    expect(w.next).toBe(16);
    expect(w).toMatchObject({ allDone: true, button: 'See my report card', href: '#/report' });
  });

  it('not finished: the button continues the next level', () => {
    expect(welcomeView(withPassed(fresh(), upTo(5)), loaded, 'en', t).allDone).toBe(false);
  });
});

describe('footerText', () => {
  it('no badges yet', () => {
    expect(footerText(fresh(), t)).toBe('0 of 16 levels done · no badges yet');
    setLang('ms');
    expect(footerText(fresh(), t)).toBe('0 daripada 16 level siap · belum ada lencana');
  });

  it('lists earned and stored badges in order', () => {
    const p = withPassed(fresh(), upTo(11));
    expect(footerText(p, t)).toBe('11 of 16 levels done · badges: Print, Variables, Data Types, Arithmetic, Comparison, If/Else');
    // A badge once earned stays even if it is no longer derivable.
    expect(footerText({ ...fresh(), badges: ['while'] }, t)).toBe('0 of 16 levels done · badges: While Loop');
  });
});

describe('badgeLine', () => {
  it('a new badge for this level', () => {
    const p = withPassed(fresh(), [1]);
    const { newBadges } = awardBadges(p);
    const line = badgeLine(p, 1, newBadges, t);
    expect(line).toMatchObject({ kind: 'new', badges: ['print'], text: 'New badge: Print' });
    expect(line.html).toBe('New badge: <strong>Print</strong>');
    setLang('ms');
    expect(badgeLine(p, 1, newBadges, t).text).toBe('Lencana baharu: Print');
  });

  it('two new badges at once', () => {
    const p = withPassed(fresh(), upTo(16));
    const line = badgeLine(p, 13, ['for', 'problemsolver'], t);
    expect(line.text).toBe('New badges: For Loop and Problem Solver');
    expect(line.html).toBe('New badges: <strong>For Loop</strong> and <strong>Problem Solver</strong>');
  });

  it('ignores new badges that do not include this level', () => {
    const p = withPassed(fresh(), upTo(12));
    const line = badgeLine(p, 12, ['print'], t);
    expect(line.kind).toBe('hint');
  });

  it('hint with one missing level (Figma frame 4)', () => {
    const p = withPassed(fresh(), upTo(12));
    const line = badgeLine(p, 12, [], t);
    expect(line).toMatchObject({ kind: 'hint', badges: ['for'], text: 'Pass level 13 to earn the For Loop badge.' });
    expect(line.html).toBe('Pass level 13 to earn the <strong>For Loop</strong> badge.');
    setLang('ms');
    expect(badgeLine(p, 12, [], t).text).toBe('Lulus level 13 untuk dapat lencana Gelung For.');
  });

  it('hint with several missing levels', () => {
    const p = withPassed(fresh(), upTo(7));
    expect(badgeLine(p, 7, [], t).text).toBe('Pass levels 13 and 16 to earn the Problem Solver badge.');
    const p8 = withPassed(fresh(), [8]);
    expect(badgeLine(p8, 8, [], t).text).toBe('Pass levels 9 and 10 to earn the If/Else badge.');
    const p11 = withPassed(fresh(), [11]);
    expect(badgeLine(p11, 11, [], t).text).toBe('Pass levels 12 and 13 to earn the For Loop badge.');
  });

  it('badge already earned (a replay)', () => {
    const p = withPassed(fresh(), [1]);
    expect(badgeLine(p, 1, [], t)).toMatchObject({ kind: 'earned', text: 'Print badge earned.' });
    setLang('ms');
    expect(badgeLine(p, 1, [], t).text).toBe('Lencana Print sudah diperoleh.');
  });

  it('a level in no badge has no line', () => {
    expect(badgeLine(fresh(), 99, [], t)).toBeNull();
  });

  it('escapes the text', () => {
    const fake = (key, params) => (key === 'badge.print' ? '<b>' : `${params?.badge ?? key}`);
    expect(badgeLine(withPassed(fresh(), [1]), 1, ['print'], fake).html).toBe('<strong>&lt;b&gt;</strong>');
  });
});

describe('needsCheckpoint', () => {
  it('follows the level data', () => {
    expect(needsCheckpoint({ checkpoint: true })).toBe(true);
    expect(needsCheckpoint({ checkpoint: 'yes' })).toBe(false);
    expect(needsCheckpoint({})).toBe(false);
    expect(needsCheckpoint(null)).toBe(false);
  });

  it('levels 7, 13 and 16 are checkpoints in levels/', () => {
    expect(loaded.levels.filter(needsCheckpoint).map((l) => l.id)).toEqual([7, 13, 16]);
  });
});
