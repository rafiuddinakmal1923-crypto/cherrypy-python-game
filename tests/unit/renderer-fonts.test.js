// The game view redraws when the self-hosted fonts finish loading (M11), so
// canvas text never stays in a fallback font, and stops listening on destroy.
import { describe, it, expect, afterEach } from 'vitest';
import { createGameView } from '../../src/game/renderer.js';

function fakeFonts() {
  const listeners = new Map();
  return {
    listeners,
    addEventListener(type, fn) {
      listeners.set(type, [...(listeners.get(type) ?? []), fn]);
    },
    removeEventListener(type, fn) {
      listeners.set(type, (listeners.get(type) ?? []).filter((f) => f !== fn));
    },
  };
}

const fakeCanvas = () => ({
  width: 660,
  height: 203,
  attrs: {},
  setAttribute(k, v) {
    this.attrs[k] = v;
  },
  getContext: () => null,
  parentElement: null,
});

describe('game view and web fonts', () => {
  afterEach(() => {
    delete globalThis.window;
  });

  it('listens for loadingdone and stops on destroy', () => {
    const fonts = fakeFonts();
    globalThis.window = { document: { fonts } };
    const view = createGameView(fakeCanvas());
    expect(fonts.listeners.get('loadingdone')).toHaveLength(1);
    expect(() => fonts.listeners.get('loadingdone')[0]()).not.toThrow();
    view.destroy();
    expect(fonts.listeners.get('loadingdone')).toHaveLength(0);
  });

  it('works without document.fonts (Node, workers)', () => {
    const view = createGameView(fakeCanvas());
    expect(() => view.destroy()).not.toThrow();
  });
});
