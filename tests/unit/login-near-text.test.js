// QA3-4: the near-match dialog's progress wording reads naturally for 0, 1 and many.
import { describe, it, expect } from 'vitest';
import en from '../../src/i18n/en.json';
import ms from '../../src/i18n/ms.json';

describe('near-match progress text', () => {
  for (const [name, d] of [['en', en], ['ms', ms]]) {
    it(`${name} has the three forms and a {progress} slot`, () => {
      expect(d['login.near.saved']).toContain('{progress}');
      expect(d['login.near.saved']).not.toContain('{passed}');
      expect(d['login.near.passed0']).toBeTruthy();
      expect(d['login.near.passed1']).toBeTruthy();
      expect(d['login.near.passedN']).toContain('{n}');
    });
  }
  it('English reads "no levels passed yet", "1 level passed", "N levels passed"', () => {
    expect(en['login.near.passed0']).toBe('no levels passed yet');
    expect(en['login.near.passed1']).toBe('1 level passed');
    expect(en['login.near.passedN'].replace('{n}', '4')).toBe('4 levels passed');
  });
});
