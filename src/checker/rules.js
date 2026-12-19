// Check rules (SDD §6.3 and LEVELS.md "Extensions"). Each rule is a pure function
// (check, result, code) -> boolean. They mirror tools/verify_levels.py and never
// throw on missing data: a missing finalState, actions, vars or stdout counts as empty.

const TOLERANCE = 0.001;

/**
 * Count non-blank, non-comment lines of student code.
 * @param {string} code
 * @returns {number}
 */
export function codeLines(code) {
  return String(code ?? '')
    .split(/\r?\n/)
    .filter((line) => {
      const s = line.trim();
      return s !== '' && !s.startsWith('#');
    }).length;
}

const actionsOf = (r) => (Array.isArray(r?.actions) ? r.actions : []);
const varsOf = (r) => (r?.vars && typeof r.vars === 'object' ? r.vars : {});
const stdoutOf = (r) => (typeof r?.stdout === 'string' ? r.stdout : '');
const isNum = (v) => typeof v === 'number';

/** Python type name of a variable, from varTypes when present, else inferred from the JS value. */
function pyType(result, name) {
  const declared = result?.varTypes?.[name];
  if (declared) return declared;
  const v = varsOf(result)[name];
  if (typeof v === 'boolean') return 'bool';
  if (typeof v === 'string') return 'str';
  if (isNum(v)) return Number.isInteger(v) ? 'int' : 'float';
  return null;
}

function deepEqual(a, b) {
  if (a === b) return true;
  if (isNum(a) && isNum(b)) return Math.abs(a - b) <= TOLERANCE;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((x, i) => deepEqual(x, b[i]));
  }
  if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b)) {
    const ka = Object.keys(a);
    const kb = Object.keys(b);
    return ka.length === kb.length && ka.every((k) => k in b && deepEqual(a[k], b[k]));
  }
  return false;
}

/** Walk a dotted path through finalState; `length` on an array gives its length. */
function readPath(root, path) {
  let cur = root;
  for (const seg of String(path).split('.')) {
    if (cur === null || cur === undefined) return { found: false };
    if (Array.isArray(cur) && seg === 'length') {
      cur = cur.length;
    } else if (typeof cur === 'object' && Object.prototype.hasOwnProperty.call(cur, seg)) {
      cur = cur[seg];
    } else {
      return { found: false };
    }
  }
  return { found: true, value: cur };
}

/** @type {Record<string, (check: object, result: object, code: string) => boolean>} */
export const RULES = {
  stdout_contains(c, r) {
    let a = stdoutOf(r);
    let b = String(c.text ?? '');
    if (c.ignoreCase) {
      a = a.toLowerCase();
      b = b.toLowerCase();
    }
    return a.includes(b);
  },

  stdout_not_empty(c, r) {
    return stdoutOf(r).trim() !== '';
  },

  stdout_equals(c, r) {
    return stdoutOf(r).trimEnd() === String(c.text ?? '').trimEnd();
  },

  var_equals(c, r) {
    const vars = varsOf(r);
    if (!Object.prototype.hasOwnProperty.call(vars, c.name)) return false;
    const v = vars[c.name];
    const want = c.value;
    if (typeof want === 'boolean' || typeof v === 'boolean') {
      return typeof v === 'boolean' && v === want;
    }
    if (isNum(want)) {
      return isNum(v) && Math.abs(v - want) <= (c.tolerance ?? TOLERANCE);
    }
    if (c.ignoreCase) {
      return typeof v === 'string' && v.trim().toLowerCase() === String(want).toLowerCase();
    }
    return v === want;
  },

  var_type(c, r) {
    const vars = varsOf(r);
    if (!Object.prototype.hasOwnProperty.call(vars, c.name)) return false;
    return pyType(r, c.name) === c.type;
  },

  action_count(c, r) {
    const n = actionsOf(r).filter((a) => a.t === c.action).length;
    if ('equals' in c) return n === c.equals;
    if ('min' in c && n < c.min) return false;
    if ('max' in c && n > c.max) return false;
    return true;
  },

  picked_count(c, r) {
    return actionsOf(r).filter((a) => a.t === 'pick' && a.ok).length === c.equals;
  },

  no_bad_picks(c, r) {
    return !actionsOf(r).some((a) => a.t === 'pick' && !a.ok);
  },

  all_ripe_picked(c, r) {
    const trees = Array.isArray(r?.finalState?.trees) ? r.finalState.trees : [];
    return trees.every((tr) => tr.state !== 'ripe' || tr.picked === true);
  },

  robot_at(c, r) {
    const x = r?.finalState?.robot?.x;
    return x !== undefined && x === c.x;
  },

  state_equals(c, r) {
    if (!r?.finalState) return false;
    const { found, value } = readPath(r.finalState, c.path);
    return found && deepEqual(value, c.value);
  },

  code_contains(c, r, code) {
    return new RegExp(c.pattern).test(String(code ?? ''));
  },

  code_lines_max(c, r, code) {
    return codeLines(code) <= c.max;
  },

  changes_equal(c, r) {
    const got = actionsOf(r)
      .filter((a) => a.t === 'change')
      .map((a) => a.amount);
    const want = Array.isArray(c.values) ? c.values : [];
    if (got.length !== want.length) return false;
    return got.every((x, i) => isNum(x) && isNum(want[i]) && Math.abs(x - want[i]) < TOLERANCE);
  },

  no_bad_sales(c, r) {
    return !actionsOf(r).some((a) => a.t === 'serve' && !a.ok);
  },

  // Every customer whose money covers `price` is served before the next customer is called
  // (or before the run ends): catches `money > 15` when a customer has exactly RM15.
  no_missed_sales(c, r) {
    const price = Number(c.price);
    let waiting = false;
    for (const a of actionsOf(r)) {
      if (a.t === 'customer') {
        if (waiting) return false;
        waiting = isNum(a.money) && a.money >= price;
      } else if (a.t === 'serve' && a.ok) {
        waiting = false;
      }
    }
    return !waiting;
  },
};

/**
 * Evaluate one check against one scenario's run result.
 * @param {{rule: string}} check
 * @param {object} result run result for one scenario
 * @param {string} code student code
 * @returns {boolean}
 */
export function checkOne(check, result, code) {
  const rule = Object.prototype.hasOwnProperty.call(RULES, check?.rule) ? RULES[check.rule] : null;
  if (!rule) throw new Error(`Unknown check rule: ${check?.rule}`);
  return rule(check, result, code);
}
