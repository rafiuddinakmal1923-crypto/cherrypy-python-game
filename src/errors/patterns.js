// Error patterns (SDD 8.2). Each pattern has a message key (the part after
// "err.") and test(error) -> params object when it matches, otherwise null.
// The first pattern that matches wins, so the order below matters.
//
// `error` is already normalised by translate.js: { type, message } are strings.
// Name errors use the pseudo key 'name': translate.js picks name_typo or
// name_undefined once it has looked for a close match.

const CLOSERS = { '(': ')', '[': ']', '{': '}' };

/** @param {string} type @returns {(e: {type: string}) => boolean} */
const isType = (...types) => (e) => types.includes(e.type);

/**
 * Ordered patterns. test() returns a params object (possibly empty) or null.
 * @type {Array<{ key: string, test: (error: {type: string, message: string}) => (object|null) }>}
 */
export const PATTERNS = [
  // Game errors and limits come first: they are identified by type alone.
  { key: 'input_not_supported', test: (e) => (e.type === 'InputNotSupported' ? {} : null) },
  { key: 'row_end', test: (e) => (e.type === 'RowEnd' ? {} : null) },
  { key: 'not_at_tree', test: (e) => (e.type === 'NotAtTree' ? {} : null) },
  { key: 'timeout', test: (e) => (isType('Timeout', 'ActionLimit')(e) ? {} : null) },

  // Indentation.
  {
    key: 'unexpected_indent',
    test: (e) => (/unexpected indent/.test(e.message) ? {} : null),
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
    key: 'unclosed_quote',
    test: (e) =>
      /unterminated (?:triple-quoted )?string literal/.test(e.message) ? {} : null,
  },
  {
    key: 'assign_in_condition',
    test: (e) => (/Maybe you meant '==' /.test(e.message) ? {} : null),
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
  { key: 'zero_division', test: (e) => (e.type === 'ZeroDivisionError' ? {} : null) },
];
