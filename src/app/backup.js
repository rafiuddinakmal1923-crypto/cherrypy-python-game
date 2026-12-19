// Backup file download shared by the map button and the save-failed banner (D13).
import { downloadText } from '../store/download.js';

/**
 * Save pending work, offer the backup file, and remember when it was saved.
 * @param {object} store the progress store
 * @param {{ download?: (fileName: string, text: string) => boolean|void, nowIso?: string }} [opts]
 * @returns {boolean} true if a backup file was offered
 */
export function triggerBackup(store, { download = downloadText, nowIso } = {}) {
  store.flush?.();
  const backup = store.exportBackup();
  if (!backup) return false;
  if (download(backup.fileName, backup.text) === false) return false;
  if (typeof store.markBackupSaved === 'function') store.markBackupSaved(nowIso);
  return true;
}

/** Levels passed since the last backup at which the map starts asking for one. */
export const BACKUP_PROMPT_AFTER = 2;

/**
 * What the map shows next to "Save backup".
 * @param {{ lastBackupAt: string|null, passedSinceBackup: number }|null|undefined} status from store.backupStatus()
 * @returns {{ prompt: boolean, key: string|null, reasonKey: string|null, params: object }}
 *   prompt: use the nudge style; key: i18n key of the short line (null = no line);
 *   reasonKey: i18n key of the line that says why a backup matters (null = none)
 */
export function backupPrompt(status) {
  const passed = Number(status?.passedSinceBackup) || 0;
  if (!status || passed < BACKUP_PROMPT_AFTER) return { prompt: false, key: null, reasonKey: null, params: {} };
  if (!status.lastBackupAt) return { prompt: true, key: 'map.backupNever', reasonKey: 'map.backupWhy', params: { n: passed } };
  return { prompt: true, key: 'map.backupSince', reasonKey: 'map.backupWhy', params: { n: passed } };
}
