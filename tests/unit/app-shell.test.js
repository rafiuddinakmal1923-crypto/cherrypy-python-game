// Backup helper, backup nudge, document titles (src/app/*).
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { triggerBackup, backupPrompt } from '../../src/app/backup.js';
import { documentTitle } from '../../src/app/titles.js';
import { t, setLang, _resetForTests } from '../../src/i18n/i18n.js';

beforeEach(() => _resetForTests());

describe('triggerBackup', () => {
  it('downloads the backup and marks it saved', () => {
    const store = { flush: vi.fn(), exportBackup: () => ({ fileName: 'a.json', text: '{}' }), markBackupSaved: vi.fn() };
    const download = vi.fn(() => true);
    expect(triggerBackup(store, { download, nowIso: '2027-01-15T00:00:00.000Z' })).toBe(true);
    expect(download).toHaveBeenCalledWith('a.json', '{}');
    expect(store.markBackupSaved).toHaveBeenCalledWith('2027-01-15T00:00:00.000Z');
  });
  it('does nothing without a student, or when the download did not happen', () => {
    const none = { exportBackup: () => null, markBackupSaved: vi.fn() };
    expect(triggerBackup(none, { download: vi.fn() })).toBe(false);
    const store = { exportBackup: () => ({ fileName: 'a', text: '' }), markBackupSaved: vi.fn() };
    expect(triggerBackup(store, { download: () => false })).toBe(false);
    expect(store.markBackupSaved).not.toHaveBeenCalled();
  });
  it('works with an older store that has no markBackupSaved', () => {
    const store = { exportBackup: () => ({ fileName: 'a', text: '' }) };
    expect(triggerBackup(store, { download: () => true })).toBe(true);
  });
});

describe('backupPrompt', () => {
  it('asks after 2 levels since the last backup', () => {
    expect(backupPrompt({ lastBackupAt: null, passedSinceBackup: 2 })).toMatchObject({ prompt: true, key: 'map.backupNever' });
    expect(backupPrompt({ lastBackupAt: '2027-01-15T00:00:00Z', passedSinceBackup: 3 })).toMatchObject({ prompt: true, key: 'map.backupSince', params: { n: 3 } });
  });
  it('gives the reason line only while nudging (A2-6, C2-9)', () => {
    expect(backupPrompt({ lastBackupAt: null, passedSinceBackup: 3 }).reasonKey).toBe('map.backupWhy');
    expect(backupPrompt({ lastBackupAt: null, passedSinceBackup: 0 }).reasonKey).toBeNull();
    setLang('en');
    expect(t('map.backupWhy')).toMatch(/PC is cleared/);
  });
  it('stays quiet below 2 or without a status', () => {
    expect(backupPrompt({ lastBackupAt: null, passedSinceBackup: 1 })).toMatchObject({ prompt: false, key: null });
    expect(backupPrompt(null).prompt).toBe(false);
  });
  it('has EN and BM text', () => {
    expect(t('map.backupSince', { n: 2 })).toBe('2 levels since your last backup');
    setLang('ms');
    expect(t('map.backupNever')).toBe('Sandaran terakhir: belum pernah');
  });
});

describe('documentTitle', () => {
  const loaded = { levels: [{ id: 8, title: { en: 'Only the ripe one', ms: 'Yang masak sahaja' } }] };
  it('names the screen', () => {
    expect(documentTitle({ path: '#/' }, loaded, 'en', t)).toBe('Robo Pak Abu');
    expect(documentTitle({ path: '#/map' }, loaded, 'en', t)).toBe('Map · Robo Pak Abu');
    expect(documentTitle({ path: '#/report' }, loaded, 'en', t)).toBe('Report card · Robo Pak Abu');
  });
  it('names the level, in the current language', () => {
    const r = { path: '#/level/:id', params: { id: '8' } };
    expect(documentTitle(r, loaded, 'en', t)).toBe('Level 8 · Only the ripe one · Robo Pak Abu');
    expect(documentTitle(r, loaded, 'ms', t)).toBe('Level 8 · Yang masak sahaja · Robo Pak Abu');
    expect(documentTitle(r, null, 'en', t)).toBe('Level 8 · Robo Pak Abu');
  });
});
