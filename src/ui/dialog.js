// Modal dialog shell (UI.md §4.4, §7): scrim, role="dialog" aria-modal,
// focus trapped inside, Esc closes and focus goes back to a chosen element.
// The rest of the screen is made inert while the dialog is open.

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function visibleFocusables(root) {
  return [...root.querySelectorAll(FOCUSABLE)].filter((el) => !el.closest('[hidden]') && el.getClientRects().length > 0);
}

/**
 * Open a modal dialog inside `host`.
 * @param {HTMLElement} host element the scrim is appended to (the screen)
 * @param {object} opts
 * @param {HTMLElement} opts.dialog the dialog element (gets role, aria-modal)
 * @param {string} [opts.labelledBy] id of the dialog's title
 * @param {HTMLElement} [opts.initialFocus] focused on open (default: first control)
 * @param {() => (HTMLElement|null)} [opts.returnFocus] element to focus after close
 * @param {(reason: 'escape'|'action') => void} [opts.onClose] called once after closing
 * @returns {{ el: HTMLElement, close: (reason?: 'escape'|'action', focusTarget?: HTMLElement|null) => void, readonly open: boolean }}
 *   close(reason, focusTarget): focusTarget overrides returnFocus (null = leave focus alone)
 */
export function openDialog(host, { dialog, labelledBy, initialFocus, returnFocus, onClose } = {}) {
  const scrim = document.createElement('div');
  scrim.className = 'modal-scrim';
  dialog.classList.add('modal');
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  if (labelledBy) dialog.setAttribute('aria-labelledby', labelledBy);
  scrim.append(dialog);

  // Everything else in the host is inert while the dialog is open.
  const others = [...host.children].filter((c) => !c.inert);
  for (const c of others) c.inert = true;
  host.append(scrim);

  let isOpen = true;

  function onKeydown(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close('escape');
      return;
    }
    if (e.key !== 'Tab') return;
    const items = visibleFocusables(dialog);
    if (items.length === 0) {
      e.preventDefault();
      return;
    }
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (e.shiftKey && (active === first || !dialog.contains(active))) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && (active === last || !dialog.contains(active))) {
      e.preventDefault();
      first.focus();
    }
  }
  // Keep focus inside if something outside grabs it.
  function onFocusIn(e) {
    if (isOpen && !dialog.contains(e.target)) (visibleFocusables(dialog)[0] ?? dialog).focus();
  }

  document.addEventListener('keydown', onKeydown, true);
  document.addEventListener('focusin', onFocusIn);

  if (!dialog.hasAttribute('tabindex')) dialog.setAttribute('tabindex', '-1');
  (initialFocus ?? visibleFocusables(dialog)[0] ?? dialog).focus();

  function close(reason = 'action', focusTarget) {
    if (!isOpen) return;
    isOpen = false;
    document.removeEventListener('keydown', onKeydown, true);
    document.removeEventListener('focusin', onFocusIn);
    for (const c of others) c.inert = false;
    scrim.remove();
    const target = focusTarget === undefined ? returnFocus?.() : focusTarget;
    target?.focus?.();
    onClose?.(reason);
  }

  return {
    el: scrim,
    close,
    get open() {
      return isOpen;
    },
  };
}
