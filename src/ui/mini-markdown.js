// Tiny Markdown subset for level text (UI.md §4.3): `inline code` spans and
// fenced ``` code blocks. Nothing else is Markdown. Output only ever contains
// p, br, code and pre tags, and all text is escaped, so it is safe for innerHTML.

const ESCAPES = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/**
 * Escape the characters that are special in HTML text and attribute values.
 * @param {string} s
 * @returns {string}
 */
export function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (ch) => ESCAPES[ch]);
}

/**
 * Render one paragraph of text: escape it, turn `code` spans into code
 * elements and newlines into line breaks. A lone backtick, or an empty pair
 * of backticks, stays literal.
 * @param {string} text
 * @returns {string} HTML
 */
export function renderInline(text) {
  if (typeof text !== 'string') return '';
  return escapeHtml(text)
    .replace(/`([^`\n]+)`/g, '<code>$1</code>')
    .replace(/\n/g, '<br>');
}

const OPEN_FENCE = /^```[ \t]*[\w+.#-]*[ \t]*$/;
const CLOSE_FENCE = /^```[ \t]*$/;

/**
 * Render level text: fenced blocks become pre/code, the text between them
 * becomes paragraphs. An unclosed fence runs to the end of the text.
 * @param {string} text
 * @returns {string} HTML
 */
export function renderMini(text) {
  if (typeof text !== 'string') return '';
  const lines = text.split(/\r?\n/);
  const out = [];
  let prose = [];

  const flushProse = () => {
    const chunk = prose.join('\n').trim();
    if (chunk) out.push(`<p>${renderInline(chunk)}</p>`);
    prose = [];
  };

  let i = 0;
  while (i < lines.length) {
    if (OPEN_FENCE.test(lines[i])) {
      flushProse();
      const body = [];
      i++;
      while (i < lines.length && !CLOSE_FENCE.test(lines[i])) {
        body.push(lines[i]);
        i++;
      }
      i++; // skip the closing fence (or step past the end when unclosed)
      out.push(`<pre class="md-code"><code>${escapeHtml(body.join('\n'))}</code></pre>`);
    } else {
      prose.push(lines[i]);
      i++;
    }
  }
  flushProse();
  return out.join('');
}
