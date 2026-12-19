// Hash router (SDD §4): '#/login', '#/map', '#/level/8', '#/report'.
// A route is { path, screen } or { path, load } (load returns a screen module,
// e.g. a dynamic import), optionally with guard(ctx) -> redirect hash, or a
// plain { path, redirect }. Screens export render(root, ctx, params) and destroy().

/** Hash used for '', '#' and anything that matches no route. */
export const DEFAULT_HASH = '#/';

/**
 * Normalise a location hash: '' and '#' become '#/', a query string is dropped,
 * and a trailing slash is removed (except for '#/' itself).
 * @param {string} hash
 * @returns {string}
 */
export function normalizeHash(hash) {
  let h = String(hash ?? '').trim();
  const q = h.indexOf('?');
  if (q !== -1) h = h.slice(0, q);
  if (h === '' || h === '#') return DEFAULT_HASH;
  if (!h.startsWith('#')) h = `#${h}`;
  if (!h.startsWith('#/')) h = `#/${h.slice(1)}`;
  if (h.length > 2 && h.endsWith('/')) h = h.replace(/\/+$/, '');
  return h;
}

function splitPath(p) {
  return p.slice(2).split('/').filter((s) => s !== '');
}

/**
 * Find the route for a hash.
 * @param {string} hash e.g. '#/level/8'
 * @param {{ path: string }[]} routes e.g. [{ path: '#/level/:id', ... }]
 * @returns {{ route: object, params: Record<string, string> } | null} null for an unknown hash.
 */
export function matchRoute(hash, routes) {
  const parts = splitPath(normalizeHash(hash));
  for (const route of routes ?? []) {
    const pattern = splitPath(normalizeHash(route.path));
    if (pattern.length !== parts.length) continue;
    const params = {};
    let ok = true;
    for (let i = 0; i < pattern.length; i++) {
      const seg = pattern[i];
      if (seg.startsWith(':')) {
        let value;
        try {
          value = decodeURIComponent(parts[i]);
        } catch {
          ok = false;
          break;
        }
        params[seg.slice(1)] = value;
      } else if (seg !== parts[i]) {
        ok = false;
        break;
      }
    }
    if (ok) return { route, params };
  }
  return null;
}

/**
 * Decide where a hash should end up, following redirects and guards.
 * Pure: no DOM, no screens loaded.
 * @param {string} hash
 * @param {object[]} routes
 * @param {object} ctx passed to guard(ctx)
 * @param {string} [fallback] hash for unknown routes
 * @returns {{ hash: string, route: object, params: Record<string, string> } | null}
 *   null if nothing matches even the fallback, or redirects loop.
 */
export function resolveRoute(hash, routes, ctx, fallback = DEFAULT_HASH) {
  let h = normalizeHash(hash);
  for (let hops = 0; hops < 10; hops++) {
    const m = matchRoute(h, routes);
    if (!m) {
      const fb = normalizeHash(fallback);
      if (h === fb) return null;
      h = fb;
      continue;
    }
    let next = m.route.redirect ?? null;
    if (!next && typeof m.route.guard === 'function') next = m.route.guard(ctx, m.params) || null;
    if (next && normalizeHash(next) !== h) {
      h = normalizeHash(next);
      continue;
    }
    return { hash: h, route: m.route, params: m.params };
  }
  return null;
}

/** Put focus on the screen's main heading (or the root) for screen readers. */
function focusScreen(root) {
  const target = root.querySelector?.('[data-autofocus]') ?? root.querySelector?.('h1') ?? root;
  if (!target || typeof target.focus !== 'function') return;
  if (target.getAttribute && target.getAttribute('tabindex') === null) target.setAttribute('tabindex', '-1');
  try {
    target.focus({ preventScroll: true });
  } catch {
    // focus can fail on a detached element; nothing to do
  }
}

/**
 * Create the hash router.
 * @param {Element} root element the screens render into
 * @param {object[]} routes see the file header
 * @param {object} ctx shared app context, passed to screens and guards
 * @param {object} [opts]
 * @param {Window} [opts.win] window-like object (tests pass a fake)
 * @param {string} [opts.fallback] hash for unknown routes
 * @param {(root: Element, err: unknown, ctx: object) => void} [opts.renderError] shows a friendly panel when a
 *   screen fails to load or render (default: nothing is shown, the error is only logged)
 * @returns {{ start: () => Promise<void>, go: (hash: string) => Promise<void>, onChange: (fn: Function) => () => void, readonly current: { hash: string, path: string, params: object } | null, destroy: () => void }}
 */
export function createRouter(root, routes, ctx, { win = globalThis.window, fallback = DEFAULT_HASH, renderError = null } = {}) {
  let current = null; // { hash, path, params, screen }
  let token = 0;
  let started = false;
  const listeners = new Set();

  function clearRoot() {
    if (typeof root.replaceChildren === 'function') root.replaceChildren();
    else root.innerHTML = '';
  }

  function setHashSilently(hash) {
    if (win.location.hash === hash) return;
    if (win.history?.replaceState) win.history.replaceState(null, '', hash);
    else win.location.hash = hash;
  }

  function fail(err) {
    if (typeof renderError !== 'function') return;
    try {
      renderError(root, err, ctx);
    } catch (e) {
      console.error('Error panel failed', e);
    }
  }

  async function show(rawHash) {
    const my = ++token;
    const target = resolveRoute(rawHash, routes, ctx, fallback);
    if (!target) return;
    if (normalizeHash(rawHash) !== target.hash || win.location.hash !== target.hash) {
      setHashSilently(target.hash);
    }
    const { route, params } = target;
    let screen = route.screen;
    if (!screen && typeof route.load === 'function') {
      try {
        const mod = await route.load();
        screen = mod?.default && typeof mod.default.render === 'function' ? mod.default : mod;
      } catch (err) {
        console.error('Screen failed to load', err);
        if (my === token) {
          try {
            current?.screen?.destroy?.();
          } catch (e) {
            console.error('Screen destroy failed', e);
          }
          clearRoot();
          current = null;
          fail(err);
        }
        return;
      }
    }
    if (my !== token) return; // a newer navigation won
    if (current?.screen) {
      try {
        current.screen.destroy?.();
      } catch (err) {
        console.error('Screen destroy failed', err);
      }
    }
    clearRoot();
    current = { hash: target.hash, path: route.path, params, screen };
    try {
      await screen.render(root, ctx, params);
    } catch (err) {
      console.error('Screen failed to render', err);
      if (my === token) {
        try {
          screen.destroy?.();
        } catch (e) {
          console.error('Screen destroy failed', e);
        }
        clearRoot();
        current = null;
        fail(err);
      }
      return;
    }
    if (my === token) {
      focusScreen(root);
      for (const fn of [...listeners]) {
        try {
          fn({ hash: target.hash, path: route.path, params });
        } catch (err) {
          console.error('Route listener failed', err);
        }
      }
    }
  }

  const onHashChange = () => {
    // Ignore the event when the screen for this hash is already shown
    // (e.g. a fallback without history.pushState set location.hash itself).
    if (current && normalizeHash(win.location.hash) === current.hash) return;
    show(win.location.hash);
  };

  return {
    /** Listen for hash changes and show the current hash. */
    start() {
      if (!started) {
        started = true;
        win.addEventListener('hashchange', onHashChange);
      }
      return show(win.location.hash);
    },

    /**
     * Navigate to a hash. Shows it now (and again only if the hash differs).
     * @param {string} hash
     */
    go(hash) {
      const h = normalizeHash(hash);
      if (win.location.hash !== h) {
        // Update the hash without waiting for hashchange, which then sees the
        // same hash and is ignored by the token check below.
        if (win.history?.pushState) win.history.pushState(null, '', h);
        else win.location.hash = h;
      }
      return show(h);
    },

    /**
     * Call `fn({ hash, path, params })` after each screen is shown.
     * @param {(route: { hash: string, path: string, params: object }) => void} fn
     * @returns {() => void} unsubscribe
     */
    onChange(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },

    get current() {
      return current ? { hash: current.hash, path: current.path, params: current.params } : null;
    },

    /** Stop listening and destroy the current screen. */
    destroy() {
      token++;
      win.removeEventListener('hashchange', onHashChange);
      started = false;
      current?.screen?.destroy?.();
      current = null;
      clearRoot();
    },
  };
}
