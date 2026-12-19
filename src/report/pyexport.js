// "Download code (.py)" file (SRS FR-32, AC-07; SDD §10.2).
// Builds ONE Python file with every level's code. It embeds robo.py (pure
// standard-library Python) so move(), pick(), next_customer() and the rest behave
// exactly like in the game. Before each level the file resets Robo's world to that
// level's first scenario and puts the level's game functions in the module globals.
// Code that still has a Python error in the game is kept as comments, so the file
// as a whole always runs.
import roboSource from '../runner/robo.py?raw';

/** Game functions robo.py knows, read from its GAME_FUNCTIONS tuple (print/type stay Python's own). */
const KNOWN_FUNCTIONS = (() => {
  const m = /GAME_FUNCTIONS\s*=\s*\(([^)]*)\)/.exec(roboSource);
  if (!m) return null;
  return new Set(m[1].match(/"([A-Za-z_]\w*)"/g)?.map((s) => s.slice(1, -1)) ?? []);
})();

const WORLD_START = "# ===== Robo's game world (you don't need to change this) =====";
const WORLD_END = "# ===== end of Robo's game world =====";
const BROKEN_NOTE = '# This code still has a problem in the game, so it is kept as comments.';

// Python source never sees these as line breaks, but a text editor might, and NUL breaks compile().
const UNSAFE_IN_COMMENT = /[\u0000-\u001f\u007f\u0085\u2028\u2029]+/g;

/**
 * One line of text that is safe inside a `#` comment: control characters and
 * line separators (newline, CR, NUL, U+2028 ...) become single spaces.
 * @param {unknown} text
 * @returns {string}
 */
function oneLine(text) {
  return String(text ?? '').replace(UNSAFE_IN_COMMENT, ' ').trim();
}

function pyString(s) {
  let out = '"';
  for (const ch of s) {
    const c = ch.codePointAt(0);
    if (ch === '\\') out += '\\\\';
    else if (ch === '"') out += '\\"';
    else if (ch === '\n') out += '\\n';
    else if (ch === '\r') out += '\\r';
    else if (ch === '\t') out += '\\t';
    else if (c < 0x20 || c === 0x7f) out += '\\x' + c.toString(16).padStart(2, '0');
    else if (c === 0x85 || c === 0x2028 || c === 0x2029) out += '\\u' + c.toString(16).padStart(4, '0');
    else out += ch;
  }
  return out + '"';
}

/**
 * Write a JSON-like JavaScript value as a Python literal: true/false/null become
 * True/False/None, strings are double-quoted and escaped, objects become dicts.
 * Non-finite numbers and undefined become None.
 * @param {unknown} value
 * @returns {string}
 */
export function toPyLiteral(value) {
  if (value === null || value === undefined) return 'None';
  if (typeof value === 'boolean') return value ? 'True' : 'False';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : 'None';
  if (typeof value === 'string') return pyString(value);
  if (Array.isArray(value)) return '[' + value.map(toPyLiteral).join(', ') + ']';
  if (typeof value === 'object') {
    const parts = Object.keys(value).map((k) => `${pyString(k)}: ${toPyLiteral(value[k])}`);
    return '{' + parts.join(', ') + '}';
  }
  return 'None';
}

/**
 * Turn code into comments: every line gets "# " in front (blank lines become "#").
 * Line endings are normalised to LF and the result has no trailing newline.
 * @param {string} code
 * @returns {string}
 */
export function commentOut(code) {
  const text = String(code ?? '').replace(/\u0000/g, '').replace(/\r\n?/g, '\n').replace(/\n+$/, '');
  return text.split('\n').map((line) => (line.trim() === '' ? '#' : '# ' + line)).join('\n');
}

// Same rule as fileNamePart in src/store/store.js (that one is private, so it is copied here).
function fileNamePart(s, fallback) {
  const v = String(s ?? '').trim().replace(/\s+/g, '_').replace(/[^A-Za-z0-9_-]/g, '').replace(/_+/g, '_');
  return v || fallback;
}

/**
 * File name for the code download: `CherryPy_<Name>_<Class>.py`. The name and
 * class are cleaned like the backup file name in src/store/store.js
 * (only A-Z a-z 0-9 _ - kept, spaces become _, fallbacks Student and Class).
 * @param {{ name?: string, class?: string }} student
 * @returns {string}
 */
export function pyFileName(student) {
  return `CherryPy_${fileNamePart(student?.name, 'Student')}_${fileNamePart(student?.class, 'Class')}.py`;
}

/**
 * The code that goes into the file for one level entry. A passed level exports the code
 * that passed (`passedCode`, saved by the store when the level was passed), so a later
 * half-finished bonus try cannot break the file. Without `passedCode` (older saves) it
 * falls back to the current code.
 * @param {{ status?: string, code?: string, passedCode?: string } | null | undefined} entry
 * @returns {string}
 */
export function exportCode(entry) {
  if (entry?.status === 'passed' && typeof entry.passedCode === 'string' && entry.passedCode.trim() !== '') {
    return entry.passedCode;
  }
  return typeof entry?.code === 'string' ? entry.code : '';
}

function toIdSet(ids) {
  const set = new Set();
  if (ids == null) return set;
  for (const id of ids) set.add(Number(id));
  return set;
}

function gameApi(api) {
  const names = Array.isArray(api) ? api : [];
  return KNOWN_FUNCTIONS ? names.filter((n) => KNOWN_FUNCTIONS.has(n)) : names.filter((n) => n !== 'print' && n !== 'type');
}

function levelHeader(level) {
  const title = oneLine(level.title?.en ?? level.title ?? `Level ${level.id}`);
  const concept = oneLine(level.concept);
  return `# ===== Level ${level.id}: ${title}${concept ? ` (${concept})` : ''} =====`;
}

/**
 * Build the whole .py file text (LF line endings, ends with a newline).
 * @param {object} args
 * @param {{ name?: string, school?: string, class?: string }} args.student
 * @param {object[]} args.levels level objects (id, title, concept, scenarios, api)
 * @param {{ levels?: Record<string, { code?: string, passedCode?: string, status?: string }> }} args.progress the student's progress object
 * @param {Iterable<number>} [args.okIds] ids of levels whose current code ran without a Python
 *   error in the game; any other level with code is written as comments (none given: all commented)
 * @param {string} [args.dateText] text for the "Exported:" line
 * @param {string} [args.fileName] shown in the "Run it with" line (default: pyFileName(student))
 * @returns {string}
 */
export function buildPy({ student, levels, progress, okIds, dateText, fileName }) {
  const ok = toIdSet(okIds);
  const who = [student?.name, student?.school, student?.class].map(oneLine).filter(Boolean).join(', ');
  const out = [
    '# CherryPy Intro to Python - Robo Pak Abu',
    `# Student: ${who}`,
    `# Exported: ${oneLine(dateText)}`,
    '#',
    `# Run it with:  python ${oneLine(fileName || pyFileName(student))}`,
    "# The first part is Robo's game world, so the game functions",
    '# (move, pick, next_customer, ...) work outside the game.',
    '# Your own code starts at "Level 1" further down.',
    '',
    WORLD_START,
    // The developer docstring at the top of robo.py means nothing to a student (C5-8).
    String(roboSource).replace(/\r\n?/g, '\n').replace(/^"""[\s\S]*?"""\n+/, '').replace(/\n+$/, ''),
    '',
    '_reset_world = reset',
    '',
    '',
    'def _start_level(setup, api):',
    '    globals().update(_reset_world(setup, api))',
    WORLD_END,
    ''
  ];

  const sorted = [...(levels || [])].sort((a, b) => a.id - b.id);
  for (const level of sorted) {
    const entry = progress?.levels?.[level.id] ?? progress?.levels?.[String(level.id)];
    const raw = exportCode(entry);
    if (raw.trim() === '') {
      out.push(`# Level ${level.id}: not started yet`, '');
      continue;
    }
    const code = raw.replace(/\r\n?/g, '\n');
    out.push(levelHeader(level));
    if (ok.has(level.id) && !code.includes('\u0000')) {
      const setup = level.scenarios?.[0]?.setup ?? {};
      out.push(`_start_level(${toPyLiteral(setup)}, ${toPyLiteral(gameApi(level.api))})`);
      out.push(code.replace(/\n+$/, ''));
    } else {
      out.push(BROKEN_NOTE);
      out.push(commentOut(code));
    }
    out.push('');
  }

  out.push('# ===== End =====', '');
  return out.join('\n');
}
