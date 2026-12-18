// Report card model and standalone HTML (src/report/report.js; SRS FR-29 to FR-31,
// FR-33; SDD §10.1; AC-06).
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { loadLevels } from '../../src/levels/loader.js';
import { t, setLang, _resetForTests } from '../../src/i18n/i18n.js';
import {
  buildReportModel, renderReportHtml, renderReportBody, rowStatus, fillTemplate,
} from '../../src/report/report.js';
import printCss from '../../src/report/print.css?raw';

const NOW = new Date(2027, 0, 15, 10, 30);
const student = { id: 'x', name: 'Aisyah binti Ali', school: 'MRSM Taiping', class: '4 Bestari' };

let levels;

beforeAll(async () => {
  const loaded = await loadLevels();
  expect(loaded.errors).toEqual([]);
  levels = loaded.levels;
});

beforeEach(() => {
  _resetForTests();
});

function entry(over = {}) {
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
    ...over,
  };
}

const passed = (stars = {}, over = {}) => entry({
  status: 'passed',
  stars: { passed: true, short: false, bonus: false, ...stars },
  firstOpenedAt: '2027-01-15T01:00:00.000Z',
  passedAt: '2027-01-15T01:05:00.000Z',
  runs: 2,
  ...over,
});

function progress(levelsById = {}, extra = {}) {
  return { schema: 'cherrypy.progress.v1', student, lang: 'en', levels: levelsById, badges: [], ...extra };
}

/** All 16 passed with the reference solutions; level 15 unlocked by the facilitator. */
function fullProgress() {
  const lv = {};
  for (const l of levels) {
    lv[l.id] = passed({ short: l.id % 2 === 0, bonus: l.id % 4 === 0 }, {
      code: l.solution,
      timeSpentSec: 690,
      unlockedBy: l.id === 15 ? 'facilitator' : 'progress',
    });
  }
  return progress(lv);
}

const model = (p, lang = 'en') => {
  setLang(lang);
  return buildReportModel({ progress: p, levels, lang, t, now: NOW });
};

describe('buildReportModel', () => {
  it('a fresh student: 0 / 16, every row Not started, no badges, no code', () => {
    const m = model(progress());
    expect(m.student).toEqual({ name: 'Aisyah binti Ali', school: 'MRSM Taiping', class: '4 Bestari' });
    expect(m.firstName).toBe('Aisyah');
    expect(m.dateText).toBe('15 Jan 2027');
    expect([m.done, m.total, m.stars, m.maxStars]).toEqual([0, 16, 0, 48]);
    expect(m.timeText).toBe('0 min');
    expect(m.badges).toEqual([]);
    expect(m.code).toEqual([]);
    expect(m.rows).toHaveLength(16);
    expect(m.rows.every((r) => r.status === 'Not started' && r.stars === '☆☆☆')).toBe(true);
  });

  it('a student half way: stars, time, badges, opened and facilitator rows', () => {
    const p = progress({
      1: passed({ short: true, bonus: true }, { code: 'print("Nasi Lemak Pak Abu")', timeSpentSec: 300 }),
      2: passed({ short: true }, { code: 'price = 3\nstock = 20', timeSpentSec: 420 }),
      3: entry({ code: 'menu = "x"', firstOpenedAt: '2027-01-15T02:00:00.000Z', runs: 1, timeSpentSec: 125 }),
      9: entry({ unlockedBy: 'facilitator' }),
    }, { badges: ['print'] });
    const m = model(p);
    expect(m.done).toBe(2);
    expect(m.stars).toBe(5);
    expect(m.timeText).toBe('14 min');
    expect(m.badges).toEqual(['Print', 'Variables']);
    expect(m.rows[0]).toMatchObject({ id: 1, concept: 'Print', stars: '★★★', starCount: 3, status: 'Passed' });
    expect(m.rows[1]).toMatchObject({ stars: '★★☆', status: 'Passed' });
    expect(m.rows[2]).toMatchObject({ concept: 'Data types', stars: '☆☆☆', status: 'Not passed yet' });
    expect(m.rows[3].status).toBe('Not started');
    expect(m.rows[8].status).toBe('Unlocked by facilitator (not passed yet)');
    expect(m.code.map((c) => c.id)).toEqual([1, 2, 3]);
    expect(m.code[1]).toEqual({ id: 2, title: 'Price and stock', concept: 'Variables', code: 'price = 3\nstock = 20' });
  });

  it('a full run: 16 / 16, 48 max, facilitator flag on level 15, checkpoint titles', () => {
    const m = model(fullProgress());
    expect(m.done).toBe(16);
    expect(m.stars).toBe(16 + 8 + 4);
    expect(m.timeText).toBe('3 h 04 min');
    expect(m.badges).toHaveLength(9);
    expect(m.rows[14].status).toBe('Passed · unlocked by facilitator');
    expect(m.rows.filter((r) => r.status === 'Passed')).toHaveLength(15);
    expect(m.rows[6].concept).toBe('Checkpoint: Lunch rush');
    expect(m.rows[12].concept).toBe('Checkpoint: Count the harvest');
    expect(m.rows[15].concept).toBe('Capstone: Hari Pasar');
    expect(m.rows[7].concept).toBe('If / else');
    expect(m.code).toHaveLength(16);
  });

  it('keeps stored badges even if a level is no longer passed', () => {
    const m = model(progress({}, { badges: ['while'] }));
    expect(m.badges).toEqual(['While Loop']);
  });

  it('uses BM text in BM', () => {
    const m = model(fullProgress(), 'ms');
    expect(m.dateText).toBe('15 Jan 2027');
    expect(m.timeText).toBe('3 j 04 min');
    expect(m.rows[0].status).toBe('Lulus');
    expect(m.rows[14].status).toBe('Lulus · dibuka oleh fasilitator');
    expect(m.rows[6].concept).toBe('Titik semak: Waktu puncak');
  });

  it('works without level data (ids 1..16)', () => {
    const m = buildReportModel({ progress: progress(), levels: [], lang: 'en', t, now: NOW });
    expect(m.rows.map((r) => r.id)).toEqual([...Array(16)].map((_, i) => i + 1));
    expect(m.total).toBe(16);
  });
});

describe('rowStatus', () => {
  it('covers every status', () => {
    const p = progress({
      1: passed(),
      2: passed({}, { unlockedBy: 'facilitator' }),
      3: entry({ unlockedBy: 'facilitator', code: 'x = 1' }),
      4: entry({ runs: 3 }),
      5: entry(),
    });
    expect([1, 2, 3, 4, 5, 6].map((id) => rowStatus(p, id))).toEqual([
      'passed', 'passedFacilitator', 'unlockedFacilitator', 'notPassed', 'notStarted', 'notStarted',
    ]);
  });
});

describe('renderReportHtml', () => {
  const html = (p, lang = 'en') => {
    const m = model(p, lang);
    return renderReportHtml(m, { t });
  };

  it('is a complete standalone document with one inline style and no scripts or URLs', () => {
    const out = html(fullProgress());
    expect(out.startsWith('<!DOCTYPE html>')).toBe(true);
    expect(out).toContain('<html lang="en">');
    expect(out).toContain('<meta charset="utf-8">');
    expect(out).toContain('<meta name="viewport"');
    expect(out).toContain('<title>Report card · Aisyah binti Ali</title>');
    expect(out.match(/<style\b/g)).toHaveLength(1);
    expect(out.match(/<\/style>/g)).toHaveLength(1);
    for (const bad of ['<script', 'http://', 'https://', 'src=', '@import', 'url(', '<link', '<iframe', '<img']) {
      expect(out.toLowerCase()).not.toContain(bad);
    }
    expect(out).toContain('@page');
    expect(out).toContain('size: A4 portrait');
    expect(out).toContain('margin: 15mm');
    expect(out).toContain('break-before: page');
    expect(out).toContain('white-space: pre-wrap');
    expect(out).toContain('font-variant-ligatures: none');
    expect(out.trimEnd().endsWith('</html>')).toBe(true);
  });

  it('has the sections of SDD §10.1', () => {
    const out = html(fullProgress());
    for (const text of [
      'CherryPy · Intro to Python · UTP MPU4', '15 Jan 2027', 'Report card', 'Aisyah binti Ali',
      'MRSM Taiping · 4 Bestari', '16 / 16', '28 / 48', '3 h 04 min', 'levels completed', 'stars earned',
      'time coding', 'Badges earned', 'Problem Solver', 'Levels', 'Passed · unlocked by facilitator',
      'Code appendix', 'Level 16 · Hari Pasar (Capstone)', 'Level 1 · The signboard (Print)',
      "Code appendix: Aisyah&#39;s program for each level is on the following pages.",
    ]) {
      expect(out).toContain(text);
    }
    expect(out.match(/<pre class="rc-pre">/g)).toHaveLength(16);
    expect(out.match(/<tr>/g)).toHaveLength(17);
  });

  it('escapes the student fields and the code', () => {
    const evil = '<b>Ali & "Abu"</b>';
    const p = progress({
      1: passed({}, { code: 'print("</pre><script>alert(1)</script>")\nx = 1 < 2 and 3 > 2' }),
    });
    p.student = { id: 'x', name: evil, school: "S'chool <i>", class: '4 & 5' };
    const out = html(p);
    expect(out).not.toContain('<b>');
    expect(out).not.toContain('<i>');
    expect(out.toLowerCase()).not.toContain('<script');
    expect(out).toContain('&lt;b&gt;Ali &amp; &quot;Abu&quot;&lt;/b&gt;');
    expect(out).toContain('<title>Report card · &lt;b&gt;Ali &amp; &quot;Abu&quot;&lt;/b&gt;</title>');
    expect(out).toContain('S&#39;chool &lt;i&gt; · 4 &amp; 5');
    expect(out).toContain('&lt;/pre&gt;&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(out).toContain('x = 1 &lt; 2 and 3 &gt; 2');
    expect(out.match(/<\/pre>/g)).toHaveLength(1);
  });

  it('shows "No badges yet" and a no-code line for a fresh student', () => {
    const out = html(progress());
    expect(out).toContain('No badges yet.');
    expect(out).toContain('No code saved yet.');
    expect(out).not.toContain('<pre');
  });

  it('BM output uses BM labels and lang="ms"', () => {
    const out = html(fullProgress(), 'ms');
    expect(out).toContain('<html lang="ms">');
    for (const text of ['Kad laporan', 'level selesai', 'bintang diperoleh', 'Lencana diperoleh', 'Lampiran kod', 'Lulus', '3 j 04 min', 'Konsep', 'Bintang']) {
      expect(out).toContain(text);
    }
    expect(out).not.toContain('levels completed');
  });

  it('a full report of the 16 reference solutions is under 60 kB', () => {
    const out = html(fullProgress());
    expect(new TextEncoder().encode(out).length).toBeLessThan(60 * 1024);
  });

  it('inserts $ patterns in the code literally', () => {
    const p = progress({ 1: passed({}, { code: 'print("$& $1 $$ {{body}}")' }) });
    const out = html(p);
    expect(out).toContain('print(&quot;$&amp; $1 $$ {{body}}&quot;)');
  });

  it('does not let a stylesheet close the style element', () => {
    const m = model(progress());
    const out = renderReportHtml(m, { t, css: 'p { color: red } </style><script>x</script>' });
    expect(out.match(/<\/style>/g)).toHaveLength(1);
    expect(out).not.toContain('<script>');
  });

  it('the body markup has no document wrapper (for the on-screen preview)', () => {
    const body = renderReportBody(model(fullProgress()), t);
    expect(body.startsWith('<article class="rc"')).toBe(true);
    expect(body).not.toContain('<html');
    expect(body).not.toContain('<style');
  });
});

describe('fillTemplate and print.css', () => {
  it('fills placeholders once, unknown ones become empty', () => {
    expect(fillTemplate('{{a}}-{{b}}-{{c}}', { a: '{{b}}', b: '$&' })).toBe('{{b}}-$&-');
  });

  it('print.css has no external references and is scoped', () => {
    for (const bad of ['http', 'url(', '@import']) expect(printCss).not.toContain(bad);
    expect(printCss).toMatch(/\.rc-appendix\s*\{\s*break-before: page;/);
  });
});
