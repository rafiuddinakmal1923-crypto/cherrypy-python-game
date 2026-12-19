// Error patterns (SDD 8.2). Each pattern has a message key (the part after
// "err.") and test(error) -> params object when it matches, otherwise null.
// The first pattern that matches wins, so the order below matters.
//
// `error` is already normalised by translate.js: { type, message } are strings.
// Name errors use the pseudo key 'name': translate.js picks name_typo or
// name_undefined once it has looked for a close match.

const CLOSERS = { '(': ')', '[': ']', '{': '}' };

/**
 * The offending source line of a SyntaxError, read from its traceback text
 * (the line printed under `File "main.py", line N`). '' when not available.
 * @param {{raw?: string}} e
 * @returns {string}
 */
function sourceLine(e) {
  const lines = String(e.raw ?? '').split('\n');
  const i = lines.findIndex((l) => /^\s*File ".*", line \d+/.test(l));
  return i >= 0 && lines[i + 1] != null ? lines[i + 1] : '';
}

const KEYWORDS = new Set([
  'and', 'as', 'assert', 'break', 'class', 'continue', 'def', 'del', 'elif', 'else', 'except', 'finally',
  'for', 'from', 'global', 'if', 'import', 'in', 'is', 'lambda', 'nonlocal', 'not', 'or', 'pass', 'raise',
  'return', 'try', 'while', 'with', 'yield', 'True', 'False', 'None',
]);

/** A source line with quoted text and any trailing comment removed. */
function bareLine(e) {
  return sourceLine(e).replace(/(["']).*?\1/g, '""').replace(/#.*$/, '');
}

/** Words separated by single or more spaces, none of them a Python keyword; null otherwise. */
function plainWords(text) {
  const words = text.trim().split(/\s+/);
  return words.length >= 2 && words.every((w) => /^[A-Za-z_]\w*$/.test(w) && !KEYWORDS.has(w)) ? words : null;
}

/**
 * Ordered patterns. test() returns a params object (possibly empty) or null.
 * @type {Array<{ key: string, test: (error: {type: string, message: string}) => (object|null) }>}
 */
export const PATTERNS = [
  // Game errors and limits come first: they are identified by type alone.
  { key: 'input_not_supported', test: (e) => (e.type === 'InputNotSupported' ? {} : null) },
  { key: 'row_end', test: (e) => (e.type === 'RowEnd' ? {} : null) },
  { key: 'not_at_tree', test: (e) => (e.type === 'NotAtTree' ? {} : null) },
  // Timeout: translate.js turns it into timeout_while on levels whose concept is `while`.
  { key: 'timeout', test: (e) => (e.type === 'Timeout' ? {} : null) },
  { key: 'action_limit', test: (e) => (e.type === 'ActionLimit' ? {} : null) },
  // A game command used without brackets (found before the code runs, harness.py).
  {
    key: 'bare_function',
    test: (e) => (e.type === 'BareFunction' && e.message ? { name: e.message } : null),
  },

  // Indentation.
  {
    key: 'unexpected_indent',
    test: (e) => (/unexpected indent/.test(e.message) ? {} : null),
  },
  {
    // The block is missing altogether (e.g. `if x:` is the last line): Python
    // then reports the opener's own line, so name that line as the one to fix.
    key: 'need_block',
    test: (e) => {
      const m = /expected an indented block after .* on line (\d+)/.exec(e.message);
      return m && Number(m[1]) === e.line ? {} : null;
    },
  },
  {
    key: 'need_indent',
    test: (e) => (/expected an indented block/.test(e.message) ? {} : null),
  },
  {
    key: 'indent_mismatch',
    test: (e) =>
      e.type === 'TabError' ||
      /unindent does not match|inconsistent use of tabs/.test(e.message)
        ? {}
        : null,
  },

  // Syntax.
  {
    key: 'unclosed_bracket',
    test: (e) => {
      const m = /'([(\[{])' was never closed/.exec(e.message);
      return m ? { close: CLOSERS[m[1]] } : null;
    },
  },
  {
    key: 'print_no_brackets',
    test: (e) => (/Missing parentheses in call to 'print'/.test(e.message) ? {} : null),
  },
  {
    // Curly quotes, full-width brackets and similar look-alikes.
    key: 'bad_char',
    test: (e) => {
      const m = /invalid character '(.+?)' \(U\+[0-9A-Fa-f]+\)/u.exec(e.message);
      return m ? { char: m[1] } : null;
    },
  },
  {
    // Non-breaking spaces and other invisible characters.
    key: 'bad_hidden_char',
    test: (e) => (/invalid non-printable character/.test(e.message) ? {} : null),
  },
  {
    key: 'unmatched_bracket',
    test: (e) => {
      const m = /unmatched '([)\]}])'/.exec(e.message);
      return m ? { char: m[1] } : null;
    },
  },
  {
    key: 'mismatched_bracket',
    test: (e) => {
      const m = /closing parenthesis '(.)' does not match opening parenthesis '(.)'/.exec(e.message);
      return m ? { close: m[1], open: m[2], expect: CLOSERS[m[2]] ?? m[1] } : null;
    },
  },
  {
    key: 'unclosed_quote',
    test: (e) =>
      /unterminated (?:triple-quoted )?string literal/.test(e.message) ? {} : null,
  },
  {
    key: 'assign_in_condition',
    test: (e) => (/Maybe you meant '==' /.test(e.message) ? {} : null),
  },
  {
    // `print("Total: RM" total)`: the text already has quotes, only the comma is missing (C5-2).
    key: 'missing_comma',
    test: (e) => (/Perhaps you forgot a comma/.test(e.message) && /["']/.test(sourceLine(e)) ? {} : null),
  },
  {
    // `else is_ripe():`: else never asks a question (C5-3).
    key: 'else_condition',
    test: (e) => (e.type === 'SyntaxError' && /^\s*else\s+(?!if\b)[^\s:]/.test(sourceLine(e)) ? {} : null),
  },
  {
    // `print(Nasi Lemak)`, `print("a" 3)`: words without quotes or a missing comma.
    key: 'forgot_comma',
    test: (e) => (/Perhaps you forgot a comma/.test(e.message) ? {} : null),
  },
  {
    // `elif:` with no question after it.
    key: 'elif_no_condition',
    test: (e) =>
      e.type === 'SyntaxError' && e.message === 'invalid syntax' && /^\s*elif\s*:/.test(sourceLine(e)) ? {} : null,
  },
  {
    // `else:` / `elif` that does not line up with its `if` just says "invalid syntax".
    key: 'else_alignment',
    test: (e) =>
      e.type === 'SyntaxError' && e.message === 'invalid syntax' && /^\s*(?:else|elif)\b/.test(sourceLine(e))
        ? {}
        : null,
  },
  {
    // `nasi_lemak x 2`: a letter x used as the times sign.
    key: 'times_sign',
    test: (e) => {
      if (e.type !== 'SyntaxError' || e.message !== 'invalid syntax') return null;
      const m = /([A-Za-z0-9_.)\]]+)\s+[xX]\s+([A-Za-z0-9_.(\[]+)/.exec(sourceLine(e));
      return m ? { a: m[1], b: m[2] } : null;
    },
  },
  {
    // `else if x:` (from other languages): Python writes `elif`.
    key: 'else_if',
    test: (e) => (e.type === 'SyntaxError' && /^\s*else\s+if\b/.test(sourceLine(e)) ? {} : null),
  },
  {
    // `If`, `Else`, `For`, `While`: Python keywords are all lowercase.
    key: 'capital_keyword',
    test: (e) => {
      if (e.type !== 'SyntaxError') return null;
      const m = /^\s*(If|Elif|Else|For|While|Print)\b/.exec(sourceLine(e));
      return m ? { word: m[1], kw: m[1].toLowerCase() } : null;
    },
  },
  {
    // `money => bill`: the equals sign comes second in `>=`.
    key: 'bad_gte',
    test: (e) => (e.type === 'SyntaxError' && /=>/.test(bareLine(e)) ? {} : null),
  },
  {
    key: 'bad_lte',
    test: (e) => (e.type === 'SyntaxError' && /=</.test(bareLine(e)) ? {} : null),
  },
  {
    // `kuih mod per_box`: the remainder sign is `%`.
    key: 'mod_sign',
    test: (e) => {
      if (e.type !== 'SyntaxError') return null;
      const m = /([A-Za-z0-9_.)\]]+)\s+mod\s+([A-Za-z0-9_.(\[]+)/.exec(bareLine(e));
      return m ? { a: m[1], b: m[2] } : null;
    },
  },
  {
    // `nasi lemak = 3`: a space inside a variable name.
    key: 'space_in_name',
    test: (e) => {
      if (e.type !== 'SyntaxError') return null;
      const m = /^\s*([A-Za-z_][\w ]*?)\s*=(?!=)/.exec(bareLine(e));
      const words = m && plainWords(m[1]);
      return words ? { name: words.join('_') } : null;
    },
  },
  {
    // `dish = Teh Tarik`: text without quotes.
    key: 'text_no_quotes',
    test: (e) => {
      if (e.type !== 'SyntaxError') return null;
      const m = /^\s*([A-Za-z_]\w*)\s*=(?!=)\s*(.+?)\s*$/.exec(bareLine(e));
      const words = m && plainWords(m[2]);
      return words ? { name: m[1], text: words.join(' ') } : null;
    },
  },
  {
    // `total = nasi lemak * 2`: two names side by side, most likely one name with a space in it.
    key: 'space_in_name',
    test: (e) => {
      if (e.type !== 'SyntaxError' || e.message !== 'invalid syntax') return null;
      const m = /(?<![\w.])([A-Za-z_]\w*)[ \t]+([A-Za-z_]\w*)(?![\w(])/.exec(bareLine(e));
      return m && !KEYWORDS.has(m[1]) && !KEYWORDS.has(m[2]) ? { name: `${m[1]}_${m[2]}` } : null;
    },
  },
  {
    key: 'missing_colon',
    test: (e) => (e.type === 'SyntaxError' && /expected ':'/.test(e.message) ? {} : null),
  },

  // Names: the translator decides between name_typo and name_undefined.
  {
    key: 'name',
    test: (e) => {
      if (e.type !== 'NameError') return null;
      const m = /name '([^']+)' is not defined/.exec(e.message);
      return m ? { name: m[1] } : null;
    },
  },

  // Runtime errors.
  {
    key: 'text_plus_number',
    test: (e) => {
      if (e.type !== 'TypeError') return null;
      if (/can only concatenate str/.test(e.message)) return {};
      const m = /unsupported operand type\(s\) for \+=?: '(\w+)' and '(\w+)'/.exec(e.message);
      return m && (m[1] === 'str' || m[2] === 'str') ? {} : null;
    },
  },
  {
    // `for i in 5:` - a number where range(5) is needed.
    key: 'for_number',
    test: (e) => {
      if (e.type !== 'TypeError' || !/'int' object is not iterable/.test(e.message)) return null;
      const m = /\bfor\s+([A-Za-z_]\w*)\s+in\s+([A-Za-z0-9_]+)\s*:/.exec(sourceLine(e));
      return m ? { var: m[1], what: m[2] } : null;
    },
  },
  { key: 'index_error', test: (e) => (e.type === 'IndexError' ? {} : null) },
  { key: 'recursion', test: (e) => (e.type === 'RecursionError' ? {} : null) },
  { key: 'zero_division', test: (e) => (e.type === 'ZeroDivisionError' ? {} : null) },
];
