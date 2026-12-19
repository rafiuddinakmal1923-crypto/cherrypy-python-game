// Stray errors (ARCH-3): always logged, and the student is told with a toast at
// most once every 30 s, so a second problem later in the session is not silent
// (AP2-10) but a burst of errors does not flood the screen.

/** Shortest time between two error toasts. */
export const ERROR_TOAST_GAP_MS = 30000;

/**
 * Toast key for a stray error: the plain one, or the "save a backup" one when
 * saving to this PC is failing (AP2-9).
 * @param {boolean} saveOk false after a failed write
 * @returns {'error.toast'|'error.toastUnsaved'}
 */
export function errorToastKey(saveOk) {
  return saveOk === false ? 'error.toastUnsaved' : 'error.toast';
}

/**
 * @param {object} opts
 * @param {(key: string, params?: object) => void} opts.toast
 * @param {() => boolean} [opts.saveOk] store.saveOk
 * @param {() => number} [opts.now] clock in ms
 * @param {(...args: unknown[]) => void} [opts.log]
 * @param {number} [opts.gapMs]
 * @returns {(err: unknown) => boolean} call with the error; true if a toast was shown
 */
export function createStrayErrorHandler({ toast, saveOk = () => true, now = Date.now, log = console.error, gapMs = ERROR_TOAST_GAP_MS }) {
  let lastToastAt = -Infinity;
  return function onStray(err) {
    log('Unexpected error', err);
    const at = now();
    if (at - lastToastAt < gapMs) return false;
    lastToastAt = at;
    toast(errorToastKey(saveOk()));
    return true;
  };
}
