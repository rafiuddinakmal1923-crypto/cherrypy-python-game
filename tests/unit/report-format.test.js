// Report card helpers (src/report/format.js): file names, durations, dates, escaping, stars.
import { describe, it, expect } from 'vitest';
import {
  safeNamePart,
  reportFileName,
  formatDuration,
  formatDate,
  escapeHtml,
  starString,
  starCount,
  totalTimeSec,
} from '../../src/report/format.js';

describe('safeNamePart', () => {
  it('turns spaces into underscores and keeps letters', () => {
    expect(safeNamePart('Aisyah binti Ali', 'X')).toBe('Aisyah_binti_Ali');
  });
  it('drops characters outside A-Z a-z 0-9 _ -', () => {
    expect(safeNamePart('4/Bestari', 'X')).toBe('4Bestari');
    expect(safeNamePart('Nur Aín', 'X')).toBe('Nur_An');
    expect(safeNamePart('5-Amanah.', 'X')).toBe('5-Amanah');
  });
  it('falls back when empty or whitespace only', () => {
    expect(safeNamePart('  ', 'Student')).toBe('Student');
    expect(safeNamePart('', 'Class')).toBe('Class');
    expect(safeNamePart(undefined, 'Class')).toBe('Class');
    expect(safeNamePart(null, 'Class')).toBe('Class');
  });
  it('collapses repeated underscores and trims them at the ends', () => {
    expect(safeNamePart('__a__', 'X')).toBe('a');
    expect(safeNamePart('a   b', 'X')).toBe('a_b');
    expect(safeNamePart('a__/__b', 'X')).toBe('a_b');
    expect(safeNamePart('__', 'X')).toBe('X');
  });
  it('keeps hyphens', () => {
    expect(safeNamePart('Ali-2', 'X')).toBe('Ali-2');
  });
});

describe('reportFileName', () => {
  it('builds CherryPy_<Name>_<Class>.html', () => {
    expect(reportFileName({ name: 'Aisyah binti Ali', class: '4 Bestari' })).toBe(
      'CherryPy_Aisyah_binti_Ali_4_Bestari.html',
    );
  });
  it('sanitises the class', () => {
    expect(reportFileName({ name: 'Ali', class: '4/Bestari' })).toBe('CherryPy_Ali_4Bestari.html');
  });
  it('uses fallbacks for missing parts', () => {
    expect(reportFileName({ name: '  ', class: '' })).toBe('CherryPy_Student_Class.html');
    expect(reportFileName({})).toBe('CherryPy_Student_Class.html');
    expect(reportFileName(undefined)).toBe('CherryPy_Student_Class.html');
  });
});

describe('formatDuration', () => {
  it('shows 0 min under a minute', () => {
    expect(formatDuration(0, 'en')).toBe('0 min');
    expect(formatDuration(59, 'en')).toBe('0 min');
    expect(formatDuration(59, 'ms')).toBe('0 min');
  });
  it('shows minutes only under an hour, rounded down', () => {
    expect(formatDuration(60, 'en')).toBe('1 min');
    expect(formatDuration(1500, 'en')).toBe('25 min');
    expect(formatDuration(1500, 'ms')).toBe('25 min');
    expect(formatDuration(3599, 'en')).toBe('59 min');
  });
  it('shows hours and two-digit minutes from an hour up', () => {
    expect(formatDuration(3600, 'en')).toBe('1 h 00 min');
    expect(formatDuration(11100, 'en')).toBe('3 h 05 min');
    expect(formatDuration(11100, 'ms')).toBe('3 j 05 min');
  });
  it('treats negative and NaN as 0 min', () => {
    expect(formatDuration(-5, 'en')).toBe('0 min');
    expect(formatDuration(NaN, 'ms')).toBe('0 min');
  });
});

describe('formatDate', () => {
  it('formats an ISO date-only string in EN and BM', () => {
    expect(formatDate('2027-01-15', 'en')).toBe('15 Jan 2027');
    expect(formatDate('2027-01-15', 'ms')).toBe('15 Jan 2027');
  });
  it('uses the BM month names', () => {
    expect(formatDate('2026-12-19', 'ms')).toBe('19 Dis 2026');
    expect(formatDate(new Date(2027, 4, 1), 'ms')).toBe('1 Mei 2027');
    expect(formatDate(new Date(2027, 2, 1), 'ms')).toBe('1 Mac 2027');
    expect(formatDate(new Date(2027, 6, 1), 'ms')).toBe('1 Jul 2027');
    expect(formatDate(new Date(2027, 7, 1), 'ms')).toBe('1 Ogo 2027');
    expect(formatDate(new Date(2027, 9, 1), 'ms')).toBe('1 Okt 2027');
  });
  it('uses the EN month names', () => {
    expect(formatDate(new Date(2027, 11, 31), 'en')).toBe('31 Dec 2027');
    expect(formatDate(new Date(2027, 4, 1), 'en')).toBe('1 May 2027');
  });
  it('accepts a Date object', () => {
    expect(formatDate(new Date(2027, 0, 15), 'en')).toBe('15 Jan 2027');
  });
  it('returns an empty string for an invalid date', () => {
    expect(formatDate('not a date', 'en')).toBe('');
    expect(formatDate(undefined, 'en')).toBe('');
  });
});

describe('escapeHtml', () => {
  it('escapes all five special characters', () => {
    expect(escapeHtml(`& < > " '`)).toBe('&amp; &lt; &gt; &quot; &#39;');
  });
  it('escapes a script tag', () => {
    expect(escapeHtml('<script>alert("x")</script>')).toBe(
      '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;',
    );
  });
  it('does not double-escape the ampersand', () => {
    expect(escapeHtml('&amp;')).toBe('&amp;amp;');
  });
  it('turns null and undefined into an empty string', () => {
    expect(escapeHtml(null)).toBe('');
    expect(escapeHtml(undefined)).toBe('');
  });
  it('leaves plain text alone', () => {
    expect(escapeHtml('Aisyah binti Ali')).toBe('Aisyah binti Ali');
  });
});

describe('starString and starCount', () => {
  it('shows filled stars in order passed, short, bonus', () => {
    expect(starString({ passed: true, short: true, bonus: false })).toBe('★★☆');
    expect(starString({ passed: true, short: false, bonus: false })).toBe('★☆☆');
    expect(starString({ passed: false, short: false, bonus: true })).toBe('☆☆★');
    expect(starString({ passed: true, short: true, bonus: true })).toBe('★★★');
    expect(starString({})).toBe('☆☆☆');
    expect(starString(undefined)).toBe('☆☆☆');
  });
  it('counts earned stars 0..3', () => {
    expect(starCount({ passed: true, short: true, bonus: false })).toBe(2);
    expect(starCount({ passed: false, short: false, bonus: false })).toBe(0);
    expect(starCount({ passed: true, short: true, bonus: true })).toBe(3);
    expect(starCount(undefined)).toBe(0);
  });
});

describe('totalTimeSec', () => {
  it('sums timeSpentSec across levels', () => {
    const progress = {
      levels: {
        1: { timeSpentSec: 600 },
        2: { timeSpentSec: 900 },
        3: { status: 'locked' },
      },
    };
    expect(totalTimeSec(progress)).toBe(1500);
  });
  it('returns 0 for no levels or no progress', () => {
    expect(totalTimeSec({ levels: {} })).toBe(0);
    expect(totalTimeSec({})).toBe(0);
    expect(totalTimeSec(undefined)).toBe(0);
  });
});
