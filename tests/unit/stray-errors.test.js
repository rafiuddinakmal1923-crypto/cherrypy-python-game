// Stray-error toast timing and the honest error texts (AP2-9, AP2-10).
import { describe, it, expect, vi } from 'vitest';
import { createStrayErrorHandler, errorToastKey, ERROR_TOAST_GAP_MS } from '../../src/app/stray-errors.js';
import { errorBodyKey } from '../../src/app/error-panel.js';
import { t, setLang, _resetForTests } from '../../src/i18n/i18n.js';

describe('createStrayErrorHandler', () => {
  it('toasts the first error, stays quiet within 30 s, toasts again after 30 s', () => {
    let now = 1000;
    const toast = vi.fn();
    const log = vi.fn();
    const onStray = createStrayErrorHandler({ toast, log, now: () => now });
    expect(onStray(new Error('a'))).toBe(true);
    now += 5000;
    expect(onStray(new Error('b'))).toBe(false);
    now += ERROR_TOAST_GAP_MS - 5000;
    expect(onStray(new Error('c'))).toBe(true);
    expect(toast).toHaveBeenCalledTimes(2);
    expect(log).toHaveBeenCalledTimes(3); // every error is still logged
  });

  it('says saving is failing when store.saveOk() is false', () => {
    const toast = vi.fn();
    let ok = true;
    let now = 0;
    const onStray = createStrayErrorHandler({ toast, log: () => {}, now: () => now, saveOk: () => ok });
    onStray('x');
    ok = false;
    now += ERROR_TOAST_GAP_MS;
    onStray('y');
    expect(toast.mock.calls.map((c) => c[0])).toEqual(['error.toast', 'error.toastUnsaved']);
  });
});

describe('honest error text', () => {
  it('picks the unsaved variants only when saving failed', () => {
    expect(errorToastKey(true)).toBe('error.toast');
    expect(errorToastKey(undefined)).toBe('error.toast');
    expect(errorToastKey(false)).toBe('error.toastUnsaved');
    expect(errorBodyKey(true)).toBe('error.body');
    expect(errorBodyKey(false)).toBe('error.bodyUnsaved');
  });
  it('the unsaved texts never claim the progress is saved (EN and BM)', () => {
    _resetForTests();
    for (const lang of ['en', 'ms']) {
      setLang(lang);
      expect(t('error.bodyUnsaved')).not.toMatch(/is saved|sudah disimpan/i);
      expect(t('error.toastUnsaved')).not.toMatch(/is saved|sudah disimpan/i);
    }
    setLang('en');
  });
});
