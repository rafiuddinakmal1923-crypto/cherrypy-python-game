import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { escapeHtml, renderInline, renderMini } from '../../src/ui/mini-markdown.js';

describe('escapeHtml', () => {
  it('escapes & < > " and single quotes', () => {
    expect(escapeHtml(`& < > " '`)).toBe('&amp; &lt; &gt; &quot; &#39;');
  });
});

describe('renderInline', () => {
  it('turns a code span into a code element', () => {
    expect(renderInline('Use `if x:` here')).toBe('Use <code>if x:</code> here');
  });

  it('handles several spans in one line', () => {
    expect(renderInline('`a` and `b`')).toBe('<code>a</code> and <code>b</code>');
  });

  it('escapes HTML in text and inside code', () => {
    const out = renderInline('<img src=x onerror=alert(1)> and `<script>x</script>`');
    expect(out).toBe(
      '&lt;img src=x onerror=alert(1)&gt; and <code>&lt;script&gt;x&lt;/script&gt;</code>',
    );
    expect(out).not.toContain('<img');
    expect(out).not.toContain('<script');
  });

  it('escapes quotes', () => {
    expect(renderInline(`say "hi" it's`)).toBe('say &quot;hi&quot; it&#39;s');
  });

  it('keeps a lone unclosed backtick as a literal', () => {
    expect(renderInline('a `b')).toBe('a `b');
  });

  it('keeps an empty pair of backticks as two backticks', () => {
    expect(renderInline('x `` y')).toBe('x `` y');
  });

  it('turns newlines into br', () => {
    expect(renderInline('one\ntwo')).toBe('one<br>two');
  });

  it('returns empty string for non-string input', () => {
    expect(renderInline(null)).toBe('');
    expect(renderInline(undefined)).toBe('');
  });
});

describe('renderMini', () => {
  it('wraps plain text in a paragraph', () => {
    expect(renderMini('  Hello world  ')).toBe('<p>Hello world</p>');
  });

  it('renders a fence without a language word', () => {
    expect(renderMini('```\nprint(1)\n```')).toBe(
      '<pre class="md-code"><code>print(1)</code></pre>',
    );
  });

  it('renders a fence with a language word and ignores it', () => {
    expect(renderMini('```python\nprint(1)\n```')).toBe(
      '<pre class="md-code"><code>print(1)</code></pre>',
    );
  });

  it('keeps indentation inside a fence', () => {
    expect(renderMini('```\nif x:\n    y()\n```')).toBe(
      '<pre class="md-code"><code>if x:\n    y()</code></pre>',
    );
  });

  it('escapes HTML inside a fence', () => {
    expect(renderMini('```\n<script>alert(1)</script>\n```')).toBe(
      '<pre class="md-code"><code>&lt;script&gt;alert(1)&lt;/script&gt;</code></pre>',
    );
  });

  it('runs an unclosed fence to the end of the text', () => {
    expect(renderMini('Try:\n```\nif x:\n    y()')).toBe(
      '<p>Try:</p><pre class="md-code"><code>if x:\n    y()</code></pre>',
    );
  });

  it('keeps an unclosed inline backtick as a literal in a paragraph', () => {
    expect(renderMini('use `x')).toBe('<p>use `x</p>');
  });

  it('renders text before and after a fence', () => {
    expect(renderMini('Before\n```\ncode\n```\nAfter')).toBe(
      '<p>Before</p><pre class="md-code"><code>code</code></pre><p>After</p>',
    );
  });

  it('skips empty parts around a fence', () => {
    expect(renderMini('```\ncode\n```')).toBe('<pre class="md-code"><code>code</code></pre>');
  });

  it('renders inline code in prose next to a fence', () => {
    expect(renderMini('Use `pick()`\n```\nx\n```')).toBe(
      '<p>Use <code>pick()</code></p><pre class="md-code"><code>x</code></pre>',
    );
  });

  it('renders the real hint from level 8', () => {
    const path = fileURLToPath(
      new URL('../../levels/08-only-the-ripe-one.json', import.meta.url),
    );
    const level = JSON.parse(readFileSync(path, 'utf8'));
    const html = renderMini(level.hints[2].en);
    expect(html).toContain('<pre class="md-code"><code>if is_ripe():\n    pick()</code></pre>');
    expect(html.startsWith('<p>Try:</p>')).toBe(true);
  });

  it('returns empty string for non-string input', () => {
    expect(renderMini(null)).toBe('');
    expect(renderMini(42)).toBe('');
    expect(renderMini(undefined)).toBe('');
  });
});
