// Hash router (src/router.js): route matching, redirects and guards, and
// screen switching with a fake root and a fake window (no DOM in Node).
import { describe, it, expect, vi } from 'vitest';
import { matchRoute, normalizeHash, resolveRoute, createRouter } from '../../src/router.js';

const routes = [
  { path: '#/', name: 'login' },
  { path: '#/login', name: 'login' },
  { path: '#/map', name: 'map', guard: (ctx) => (ctx.store.progress ? null : '#/login') },
  { path: '#/level/:id', name: 'level' },
  { path: '#/report', redirect: '#/map' },
];

describe('normalizeHash', () => {
  it('turns empty and bare hashes into #/', () => {
    expect(normalizeHash('')).toBe('#/');
    expect(normalizeHash('#')).toBe('#/');
    expect(normalizeHash(undefined)).toBe('#/');
  });

  it('drops a trailing slash and a query string', () => {
    expect(normalizeHash('#/map/')).toBe('#/map');
    expect(normalizeHash('#/map?x=1')).toBe('#/map');
    expect(normalizeHash('#/')).toBe('#/');
  });

  it('adds a missing #/', () => {
    expect(normalizeHash('#map')).toBe('#/map');
    expect(normalizeHash('map')).toBe('#/map');
  });
});

describe('matchRoute', () => {
  it('matches static routes', () => {
    expect(matchRoute('#/login', routes).route.path).toBe('#/login');
    expect(matchRoute('#/map', routes).params).toEqual({});
  });

  it("treats '' and '#' as '#/'", () => {
    expect(matchRoute('', routes).route.path).toBe('#/');
    expect(matchRoute('#', routes).route.path).toBe('#/');
  });

  it('extracts params', () => {
    const m = matchRoute('#/level/8', routes);
    expect(m.route.path).toBe('#/level/:id');
    expect(m.params).toEqual({ id: '8' });
  });

  it('decodes params and survives bad escapes', () => {
    expect(matchRoute('#/level/a%20b', routes).params).toEqual({ id: 'a b' });
    expect(matchRoute('#/level/%E0%A4%A', routes)).toBeNull();
  });

  it('accepts a trailing slash', () => {
    expect(matchRoute('#/map/', routes).route.path).toBe('#/map');
    expect(matchRoute('#/level/3/', routes).params).toEqual({ id: '3' });
  });

  it('returns null for unknown routes and wrong segment counts', () => {
    expect(matchRoute('#/nope', routes)).toBeNull();
    expect(matchRoute('#/level', routes)).toBeNull();
    expect(matchRoute('#/level/8/extra', routes)).toBeNull();
    expect(matchRoute('#/map', [])).toBeNull();
  });
});

describe('resolveRoute', () => {
  const loggedOut = { store: { progress: null } };
  const loggedIn = { store: { progress: { student: { name: 'A' } } } };

  it('sends a guarded route to its redirect', () => {
    expect(resolveRoute('#/map', routes, loggedOut).hash).toBe('#/login');
    expect(resolveRoute('#/map', routes, loggedIn).hash).toBe('#/map');
  });

  it('keeps the login screen even when a student is logged in', () => {
    expect(resolveRoute('#/login', routes, loggedIn).hash).toBe('#/login');
    expect(resolveRoute('#/', routes, loggedIn).hash).toBe('#/');
  });

  it('follows a plain redirect, then that route’s guard', () => {
    expect(resolveRoute('#/report', routes, loggedIn).hash).toBe('#/map');
    expect(resolveRoute('#/report', routes, loggedOut).hash).toBe('#/login');
  });

  it('sends unknown routes to the fallback', () => {
    expect(resolveRoute('#/nope', routes, loggedOut).hash).toBe('#/');
  });

  it('gives up on a redirect loop', () => {
    const loop = [{ path: '#/a', redirect: '#/b' }, { path: '#/b', redirect: '#/a' }];
    expect(resolveRoute('#/a', loop, {}, '#/a')).toBeNull();
  });
});

// ---- createRouter with fakes ----

function fakeRoot() {
  const focusTarget = { attrs: {}, focused: false };
  focusTarget.getAttribute = (k) => (k in focusTarget.attrs ? focusTarget.attrs[k] : null);
  focusTarget.setAttribute = (k, v) => {
    focusTarget.attrs[k] = v;
  };
  focusTarget.focus = () => {
    focusTarget.focused = true;
  };
  return {
    children: [],
    heading: focusTarget,
    replaceChildren() {
      this.children = [];
    },
    querySelector(sel) {
      return sel === 'h1' && this.children.length ? focusTarget : null;
    },
  };
}

function fakeWin(hash = '') {
  const handlers = {};
  const win = {
    location: { hash },
    history: {
      pushState: (_s, _t, h) => {
        win.location.hash = h;
      },
      replaceState: (_s, _t, h) => {
        win.location.hash = h;
      },
    },
    addEventListener: (type, fn) => {
      handlers[type] = fn;
    },
    removeEventListener: (type) => {
      delete handlers[type];
    },
    /** Simulate the user typing a new hash. */
    navigate(h) {
      win.location.hash = h;
      handlers.hashchange?.();
    },
    handlers,
  };
  return win;
}

function fakeScreen(name, log) {
  return {
    render: vi.fn((root, _ctx, params) => {
      root.children.push(name);
      log.push(`render ${name} ${JSON.stringify(params)}`);
    }),
    destroy: vi.fn(() => log.push(`destroy ${name}`)),
  };
}

async function flush() {
  for (let i = 0; i < 5; i++) await Promise.resolve();
}

describe('createRouter', () => {
  function setup(hash, progress = null) {
    const log = [];
    const login = fakeScreen('login', log);
    const map = fakeScreen('map', log);
    const level = fakeScreen('level', log);
    const ctx = { store: { progress } };
    const r = [
      { path: '#/', screen: login },
      { path: '#/login', screen: login },
      { path: '#/map', screen: map, guard: (c) => (c.store.progress ? null : '#/login') },
      { path: '#/level/:id', screen: level },
      { path: '#/lazy', load: async () => ({ ...fakeScreen('lazy', log) }) },
    ];
    const root = fakeRoot();
    const win = fakeWin(hash);
    const router = createRouter(root, r, ctx, { win });
    return { log, ctx, root, win, router, login, map };
  }

  it("shows '#/' for an empty hash and rewrites the hash", async () => {
    const { log, win, router, root } = setup('');
    await router.start();
    expect(log).toEqual(['render login {}']);
    expect(win.location.hash).toBe('#/');
    expect(router.current.path).toBe('#/');
    expect(root.heading.focused).toBe(true);
    expect(root.heading.attrs.tabindex).toBe('-1');
  });

  it('redirects a guarded route and replaces the hash', async () => {
    const { log, win, router } = setup('#/map');
    await router.start();
    expect(log).toEqual(['render login {}']);
    expect(win.location.hash).toBe('#/login');
  });

  it('destroys the old screen, clears the root and passes params on hashchange', async () => {
    const { log, win, router, root } = setup('#/login');
    await router.start();
    win.navigate('#/level/8');
    await flush();
    expect(log).toEqual(['render login {}', 'destroy login', 'render level {"id":"8"}']);
    expect(root.children).toEqual(['level']);
    expect(router.current).toEqual({ hash: '#/level/8', path: '#/level/:id', params: { id: '8' } });
  });

  it('go() navigates once and the guard sees the latest ctx', async () => {
    const { log, win, router, ctx } = setup('#/login');
    await router.start();
    ctx.store.progress = { student: {} };
    await router.go('#/map');
    expect(win.location.hash).toBe('#/map');
    expect(log).toEqual(['render login {}', 'destroy login', 'render map {}']);
  });

  it('loads lazy screens', async () => {
    const { log, router } = setup('#/lazy');
    await router.start();
    expect(log).toEqual(['render lazy {}']);
  });

  it('sends unknown hashes to #/', async () => {
    const { log, win, router } = setup('#/nowhere');
    await router.start();
    expect(win.location.hash).toBe('#/');
    expect(log).toEqual(['render login {}']);
  });

  it('shows the error panel when a lazy screen fails to load, and keeps navigation working', async () => {
    const log = [];
    const renderError = vi.fn((root) => root.children.push('error'));
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const good = fakeScreen('good', log);
    const routes = [
      { path: '#/good', screen: good },
      { path: '#/bad', load: async () => { throw new Error('chunk 404'); } },
    ];
    const root = fakeRoot();
    const win = fakeWin('#/good');
    const router = createRouter(root, routes, {}, { win, renderError });
    await router.start();
    await router.go('#/bad');
    expect(renderError).toHaveBeenCalledTimes(1);
    expect(renderError.mock.calls[0][1].message).toBe('chunk 404');
    expect(root.children).toEqual(['error']);
    expect(good.destroy).toHaveBeenCalled();
    await router.go('#/good');
    expect(root.children).toEqual(['good']);
    err.mockRestore();
  });

  it('shows the error panel when a screen throws while rendering', async () => {
    const renderError = vi.fn((root) => root.children.push('error'));
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const screen = {
      render: vi.fn(async (root) => {
        root.children.push('half');
        throw new Error('boom');
      }),
      destroy: vi.fn(),
    };
    const root = fakeRoot();
    const router = createRouter(root, [{ path: '#/x', screen }], {}, { win: fakeWin('#/x'), renderError });
    await expect(router.start()).resolves.toBeUndefined();
    expect(root.children).toEqual(['error']);
    expect(screen.destroy).toHaveBeenCalled();
    expect(router.current).toBeNull();
    err.mockRestore();
  });

  it('does not throw when there is no renderError or it fails', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const routes = [{ path: '#/bad', load: async () => { throw new Error('x'); } }];
    const a = createRouter(fakeRoot(), routes, {}, { win: fakeWin('#/bad') });
    await expect(a.start()).resolves.toBeUndefined();
    const b = createRouter(fakeRoot(), routes, {}, { win: fakeWin('#/bad'), renderError: () => { throw new Error('y'); } });
    await expect(b.start()).resolves.toBeUndefined();
    err.mockRestore();
  });

  it('destroy() stops listening and destroys the screen', async () => {
    const { log, win, router } = setup('#/login');
    await router.start();
    router.destroy();
    expect(win.handlers.hashchange).toBeUndefined();
    expect(log).toEqual(['render login {}', 'destroy login']);
    expect(router.current).toBeNull();
  });
});

describe('router onChange', () => {
  it('tells listeners which screen was shown, and stops after unsubscribe', async () => {
    const win = {
      location: { hash: '#/a' },
      history: { pushState: (_s, _t, h) => { win.location.hash = h; }, replaceState: (_s, _t, h) => { win.location.hash = h; } },
      addEventListener() {}, removeEventListener() {},
    };
    const root = { replaceChildren() {}, querySelector: () => null };
    const screen = { render() {}, destroy() {} };
    const router = createRouter(root, [{ path: '#/a', screen }, { path: '#/b', screen }], {}, { win });
    const seen = [];
    const off = router.onChange((r) => seen.push(r.hash));
    await router.start();
    await router.go('#/b');
    off();
    await router.go('#/a');
    expect(seen).toEqual(['#/a', '#/b']);
  });
});
