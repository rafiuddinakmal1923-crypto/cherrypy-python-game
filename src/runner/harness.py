"""Run harness (SDD sections 5.2, 7.2 and 7.4).

Loaded once per Pyodide instance as the module `_robo_harness` by core.js,
after robo.py has been installed as `robo`. `run_all(payload_json)` runs the
student's code once per scenario and returns a JSON string with one Run
result per scenario. Everything the student's code does stays in here; the
page only ever sees plain data.
"""
import ast
import builtins
import contextlib
import json
import linecache
import math
import time
import traceback
import warnings

import robo

FILENAME = "main.py"
STDOUT_CAP = 64 * 1024        # characters kept per scenario; the rest is dropped
STR_VAR_CAP = 64 * 1024       # longest text variable sent back to the page
SAFE_INT = 2 ** 53            # beyond this a JS number loses precision
BLOCKED_MODULES = {"js", "pyodide", "pyodide_js", "_pyodide", "robo", "_robo_harness"}
BLOCKED_MESSAGE = "That module isn't available in this game."


class InputNotSupported(Exception):
    """Raised by input(): the game supplies every value, nothing is typed."""


def _no_input(*args, **kwargs):
    raise InputNotSupported("This game gives you the values, so input() isn't needed here.")


_real_import = builtins.__import__


def _guarded_import(name, globals=None, locals=None, fromlist=(), level=0):
    if level == 0 and name.partition(".")[0] in BLOCKED_MODULES:
        raise ImportError(BLOCKED_MESSAGE, name=name)
    return _real_import(name, globals, locals, fromlist, level)


def _student_builtins():
    """A per-run copy of the builtins. The real module is never changed."""
    b = dict(builtins.__dict__)
    b["input"] = _no_input
    b["__import__"] = _guarded_import
    return b


class _CappedWriter:
    """File-like stdout that keeps at most STDOUT_CAP characters."""

    def __init__(self):
        self.parts = []
        self.size = 0

    def write(self, s):
        s = str(s)
        room = STDOUT_CAP - self.size
        if room > 0:
            piece = s[:room]
            self.parts.append(piece)
            self.size += len(piece)
        return len(s)

    def flush(self):
        pass

    def isatty(self):
        return False

    def getvalue(self):
        return "".join(self.parts)


def _clean(value, depth=0):
    """Turns any value into something json.dumps can carry to JavaScript."""
    if value is None or isinstance(value, (bool, str)):
        return value
    if isinstance(value, int):
        return int(value) if abs(value) <= SAFE_INT else _clean(_as_float(value))
    if isinstance(value, float):
        return value if math.isfinite(value) else None
    if depth > 20:
        return None
    if isinstance(value, dict):
        return {str(k): _clean(v, depth + 1) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [_clean(v, depth + 1) for v in value]
    try:
        return str(value)
    except Exception:
        return None


def _as_float(n):
    try:
        return float(n)
    except OverflowError:
        return None


def _snapshot(g, api):
    """Top-level student variables, the same filter as tools/verify_levels.run().

    Returns (values, types). JSON can't tell 3 from 3.0, so types keeps each
    variable's Python type name (int, float, str, bool) for the var_type rule.
    """
    out = {}
    types = {}
    for k, v in list(g.items()):
        try:
            _snap_one(out, k, v, api)
            if k in out:
                types[k] = "bool" if isinstance(v, bool) else "int" if isinstance(v, int) else "float" if isinstance(v, float) else "str"
        except Exception:
            out.pop(k, None)   # an odd value (e.g. a str subclass that fails) is simply left out
    return out, types


def _snap_one(out, k, v, api):
    if not isinstance(k, str) or k.startswith("_") or k in api:
        return
    if isinstance(v, bool):
        out[k] = bool(v)
    elif isinstance(v, int):
        if abs(v) <= SAFE_INT:
            out[k] = int(v)
        else:
            f = _as_float(v)
            if f is not None and math.isfinite(f):
                out[k] = f
    elif isinstance(v, float):
        if math.isfinite(v):
            out[k] = float(v)
    elif isinstance(v, str):
        out[k] = str.__str__(v)[:STR_VAR_CAP]


def _syntax_error(e):
    return {
        "type": type(e).__name__,
        "message": e.msg,
        "line": e.lineno,
        "col": e.offset,
        "raw": "".join(traceback.format_exception_only(type(e), e)).rstrip("\n"),
    }


def _last_line(e):
    """The final traceback line, without our module names (robo.RowEnd -> RowEnd)."""
    if type(e).__module__ in ("robo", "_robo_harness"):
        text = str(e)
        return f"{type(e).__name__}: {text}" if text else type(e).__name__
    return "".join(traceback.format_exception_only(type(e), e))


def _bare_function(code, api):
    """A game command used without its brackets, e.g. `pick` or `if is_ripe:`.

    Python accepts that silently (the name is just looked at, nothing runs),
    so the student gets no error at all. Returns an error dict for the first
    one found, or None. Names the student assigns, defines or takes as an
    argument are their own variables and are left alone.
    """
    wanted = set(api) & set(getattr(robo, "GAME_FUNCTIONS", ()))
    if not wanted:
        return None
    try:
        tree = ast.parse(code, FILENAME)
    except (SyntaxError, ValueError):
        return None
    called, own, hits = set(), set(), []
    for node in ast.walk(tree):
        if isinstance(node, ast.Call) and isinstance(node.func, ast.Name):
            called.add(id(node.func))
        elif isinstance(node, ast.Name):
            if isinstance(node.ctx, ast.Load):
                if node.id in wanted:
                    hits.append(node)
            else:
                own.add(node.id)
        elif isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
            own.add(node.name)
        elif isinstance(node, ast.arg):
            own.add(node.arg)
        elif isinstance(node, (ast.Import, ast.ImportFrom)):
            own.update((a.asname or a.name).partition(".")[0] for a in node.names)
    hits = [n for n in hits if id(n) not in called and n.id not in own]
    if not hits:
        return None
    first = min(hits, key=lambda n: (n.lineno, n.col_offset))
    return {
        "type": "BareFunction",
        "message": first.id,
        "line": first.lineno,
        "col": first.col_offset + 1,
        "raw": f"BareFunction: {first.id} is used without brackets; write {first.id}()",
    }


def _while_var(code, line=None):
    """The variable a stuck while loop waits on, or None.

    Looks at the while loop that contains `line` (else the first one) and
    returns the first plain variable in its condition that the loop body never
    assigns, e.g. `tank` for `while tank > 0:` with no `tank = ...` inside.
    Game commands such as tank_level() are not variables.
    """
    try:
        tree = ast.parse(code, FILENAME)
    except (SyntaxError, ValueError):
        return None
    loops = [n for n in ast.walk(tree) if isinstance(n, ast.While)]
    if not loops:
        return None
    inside = [n for n in loops if line is not None and n.lineno <= line <= (n.end_lineno or n.lineno)]
    loop = max(inside, key=lambda n: n.lineno) if inside else min(loops, key=lambda n: n.lineno)
    called = {id(n.func) for n in ast.walk(loop.test) if isinstance(n, ast.Call)}
    names = [n for n in ast.walk(loop.test) if isinstance(n, ast.Name) and id(n) not in called
             and n.id not in ("True", "False", "None")]
    names.sort(key=lambda n: (n.lineno, n.col_offset))
    assigned = set()
    for stmt in loop.body:
        for n in ast.walk(stmt):
            if isinstance(n, ast.Name) and isinstance(n.ctx, (ast.Store, ast.Del)):
                assigned.add(n.id)
    for n in names:
        if n.id not in assigned:
            return n.id
    return None


def _runtime_error(e):
    frames = [f for f in traceback.extract_tb(e.__traceback__) if f.filename == FILENAME]
    last = frames[-1] if frames else None
    col = getattr(last, "colno", None) if last else None
    if isinstance(e, getattr(robo, "GameError", ())):
        kind = getattr(e, "key", None) or type(e).__name__
    else:
        kind = type(e).__name__
    if isinstance(e, SyntaxError):
        message = e.msg   # e.g. a SyntaxError raised by eval() inside the student's code
    else:
        message = str(e)
    raw = ""
    if frames:
        raw = "Traceback (most recent call last):\n"
        raw += "".join(traceback.StackSummary.from_list(frames).format())
    raw += _last_line(e)
    return {
        "type": kind,
        "message": message,
        "line": last.lineno if last else None,
        "col": col + 1 if col is not None else None,   # 1-based, like SyntaxError.offset
        "raw": raw.rstrip("\n"),
    }


def _run_one(code, api, scenario):
    t0 = time.perf_counter()
    out = _CappedWriter()
    g = {}
    error = None
    vars_, var_types = {}, {}
    try:
        fns = robo.reset(scenario.get("setup") or {}, api)
        g = {"__name__": "__main__", "__builtins__": _student_builtins()}
        g.update(fns)
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")
            with contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):
                try:
                    compiled = compile(code, FILENAME, "exec")
                except SyntaxError as e:
                    error = _syntax_error(e)
                else:
                    error = _bare_function(code, api)
                    try:
                        if error is None:
                            exec(compiled, g)
                    except BaseException as e:   # SystemExit from exit() too
                        error = _runtime_error(e)
                        if error["type"] in ("NotAtTree", "RowEnd", "ActionLimit"):
                            loop_var = _while_var(code, error.get("line"))
                            if loop_var:
                                error["whileVar"] = loop_var
                        e.__traceback__ = None
        vars_, var_types = _snapshot(g, api)
        actions = _clean(robo.get_actions())
        final_state = _clean(robo.get_state())
    finally:
        g.clear()   # break cycles between student functions and their globals
    return {
        "scenario": scenario.get("id"),
        "ok": error is None,
        "stdout": out.getvalue(),
        "actions": actions,
        "vars": vars_,
        "varTypes": var_types,
        "finalState": final_state,
        "error": error,
        "durationMs": round((time.perf_counter() - t0) * 1000),
    }


def run_all(payload_json):
    """Runs {code, api, scenarios} and returns a JSON list of Run results."""
    p = json.loads(payload_json)
    code = p.get("code") or ""
    api = list(p.get("api") or [])
    # Lets tracebacks show the student's source lines.
    linecache.cache[FILENAME] = (len(code), None, code.splitlines(True), FILENAME)
    results = [_run_one(code, api, s) for s in p.get("scenarios") or []]
    return json.dumps(results, allow_nan=False)
