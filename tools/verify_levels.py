"""Check every level in levels/*.json against a reference model of the game.

Usage (from the project folder):  python tools/verify_levels.py

For each level: the solution must pass, every wrong sample must fail with its
expectFail reason, the bonus solution must pass the bonus, and the starter code
must not pass. The model mirrors SDD section 7.5 plus the extensions in
docs/LEVELS.md; the JS checker and robo.py must agree with it.
"""
import json, re, sys, os, io, contextlib

# Windows consoles default to cp1252, which can't print the star column.
sys.stdout.reconfigure(encoding="utf-8")

PRICES = {"nasi lemak": 3.0, "teh tarik": 1.5, "durian": 15.0}
MAX_ACTIONS = 500


class GameError(Exception):
    key = "GameError"
class RowEnd(GameError):
    key = "RowEnd"
class NotAtTree(GameError):
    key = "NotAtTree"
class ActionLimit(GameError):
    key = "ActionLimit"


class World:
    def __init__(self, setup):
        self.trees = [{"state": s, "picked": False, "thrown": False} for s in setup.get("trees", [])]
        self.x = setup.get("start", 0)
        self.queue = list(setup.get("customers", []))
        self.tank = setup.get("tank", 0)
        self.actions = []
        self.last_money = None

    def log(self, **a):
        if len(self.actions) >= MAX_ACTIONS:
            raise ActionLimit()
        self.actions.append(a)

    def _here(self):
        if not (0 <= self.x < len(self.trees)):
            raise NotAtTree()
        return self.trees[self.x]

    # Dusun
    def move(self):
        if self.x + 1 >= len(self.trees):
            raise RowEnd()
        self.x += 1
        self.log(t="move", x=self.x)

    def check(self):
        tr = self._here()
        state = "empty" if (tr["picked"] or tr["thrown"]) else tr["state"]
        self.log(t="check", x=self.x, result=state)
        return state

    def is_ripe(self):
        return self.check() == "ripe"

    def pick(self):
        tr = self._here()
        ok = tr["state"] == "ripe" and not tr["picked"]
        if ok:
            tr["picked"] = True
        self.log(t="pick", x=self.x, ok=ok)

    def wait(self):
        self._here(); self.log(t="wait", x=self.x)

    def throw(self):
        tr = self._here()
        ok = tr["state"] == "rotten" and not tr["thrown"]
        if ok:
            tr["thrown"] = True
        self.log(t="throw", x=self.x, ok=ok)

    def water(self):
        self._here(); self.log(t="water", x=self.x)

    def tank_level(self):
        return self.tank

    # Gerai
    def next_customer(self):
        money = self.queue.pop(0) if self.queue else 0
        self.last_money = money
        self.log(t="customer", money=money)
        return money

    def serve(self, item, qty=1):
        price = PRICES.get(str(item).lower(), 0) * qty
        ok = self.last_money is not None and self.last_money >= price
        self.log(t="serve", item=item, qty=qty, ok=ok)

    def give_change(self, amount):
        self.log(t="change", amount=amount)


def run(code, level, setup):
    w = World(setup)
    out = io.StringIO()
    g = {"__builtins__": __builtins__}
    for name in level["api"]:
        if hasattr(w, name):
            g[name] = getattr(w, name)
    err = None
    try:
        with contextlib.redirect_stdout(out):
            exec(compile(code, "main.py", "exec"), g)
    except GameError as e:
        err = e.key
    except Exception as e:
        err = type(e).__name__
    simple = {k: v for k, v in g.items() if not k.startswith("_") and isinstance(v, (int, float, str, bool)) and k not in level["api"]}
    return {"stdout": out.getvalue(), "actions": w.actions, "vars": simple, "x": w.x, "trees": w.trees, "error": err}


def strip_comments(code):
    """Student code with `# comments` removed (a # inside quotes is kept)."""
    out = []
    for line in code.splitlines():
        quote = None
        i = 0
        while i < len(line):
            ch = line[i]
            if quote:
                if ch == "\\":
                    i += 1
                elif ch == quote:
                    quote = None
            elif ch in "\"'":
                quote = ch
            elif ch == "#":
                line = line[:i]
                break
            i += 1
        out.append(line)
    return "\n".join(out)


def _regex_flags(c):
    f = c.get("flags", "")
    return (re.M if "m" in f else 0) | (re.I if "i" in f else 0)


def code_lines(code):
    return len([l for l in code.splitlines() if l.strip() and not l.strip().startswith("#")])


def check_one(c, r, code):
    rule = c["rule"]
    acts = r["actions"]
    if rule == "stdout_contains":
        a, b = r["stdout"], c["text"]
        if c.get("ignoreCase"):
            a, b = a.lower(), b.lower()
        return b in a
    if rule == "stdout_not_empty":
        return r["stdout"].strip() != ""
    if rule == "var_equals":
        if c["name"] not in r["vars"]:
            return False
        v, want = r["vars"][c["name"]], c["value"]
        if isinstance(want, bool) or isinstance(v, bool):
            return type(v) is bool and v == want
        if isinstance(want, (int, float)):
            return isinstance(v, (int, float)) and abs(v - want) <= c.get("tolerance", 0.001)
        if c.get("ignoreCase"):
            return isinstance(v, str) and v.strip().lower() == str(want).lower()
        return v == want
    if rule == "var_type":
        v = r["vars"].get(c["name"], None)
        return v is not None and type(v).__name__ == c["type"]
    if rule == "action_count":
        n = sum(1 for a in acts if a["t"] == c["action"])
        if "equals" in c: return n == c["equals"]
        if "min" in c and n < c["min"]: return False
        if "max" in c and n > c["max"]: return False
        return True
    if rule == "picked_count":
        return sum(1 for a in acts if a["t"] == "pick" and a["ok"]) == c["equals"]
    if rule == "no_bad_picks":
        return not any(a["t"] == "pick" and not a["ok"] for a in acts)
    if rule == "all_ripe_picked":
        return all(tr["picked"] for tr in r["trees"] if tr["state"] == "ripe")
    if rule == "robot_at":
        return r["x"] == c["x"]
    if rule == "code_contains":
        return re.search(c["pattern"], strip_comments(code), _regex_flags(c)) is not None
    if rule == "code_not_contains":
        return re.search(c["pattern"], strip_comments(code), _regex_flags(c)) is None
    if rule == "range_iterations":
        if sum(1 for a in acts if a["t"] == c["action"]) == c["equals"]:
            return True
        m = re.search(r"\brange\(\s*(-?\d+)\s*(?:,\s*(-?\d+)\s*(?:,\s*(-?\d+)\s*)?)?\)", strip_comments(code))
        if not m:
            return True
        two = m.group(2) is not None
        start = int(m.group(1)) if two else 0
        stop = int(m.group(2) if two else m.group(1))
        step = int(m.group(3)) if m.group(3) is not None else 1
        if step == 0:
            return True
        runs = -(-(stop - start) // step) if step > 0 else -(-(start - stop) // -step)
        return max(0, runs) == c["equals"]
    if rule == "serve_item":
        want = str(c["item"]).lower()
        return all(a["t"] != "serve" or str(a["item"]).lower() == want for a in acts)
    if rule == "code_lines_max":
        return code_lines(code) <= c["max"]
    if rule == "changes_equal":
        got = [a["amount"] for a in acts if a["t"] == "change"]
        return len(got) == len(c["values"]) and all(abs(x - y) < 0.001 for x, y in zip(got, c["values"]))
    if rule == "no_bad_sales":
        return not any(a["t"] == "serve" and not a["ok"] for a in acts)
    if rule == "no_missed_sales":
        waiting = False
        stock = 0
        for a in acts:
            if a["t"] == "customer":
                if waiting:
                    return False
                waiting = isinstance(a["money"], (int, float)) and a["money"] >= c["price"] and stock > 0
            elif a["t"] == "pick" and a["ok"]:
                stock += 1
            elif a["t"] == "serve" and a["ok"]:
                waiting = False
                stock = max(0, stock - 1)
        return not waiting
    raise ValueError(f"unknown rule {rule}")


def evaluate(level, code, checks):
    """Returns (passed, first_failure). Errors in any scenario win; then checks in order."""
    results = {s["id"]: run(code, level, s["setup"]) for s in level["scenarios"]}
    for sid, r in results.items():
        if r["error"]:
            return False, r["error"], sid
    for c in checks:
        for s in level["scenarios"]:
            if c.get("scenario") and c["scenario"] != s["id"]:
                continue
            if not check_one(c, results[s["id"]], code):
                return False, c["reason"], s["id"]
    return True, None, None


def stars(level, code):
    """Three independent stars (Passed, Short code, Bonus); returns how many this run earns."""
    ok, _, _ = evaluate(level, code, level["checks"])
    if not ok:
        return 0
    s = 1
    if code_lines(code) <= level["lineTarget"]:
        s += 1
    if evaluate(level, code, level["checks"] + level["bonus"]["checks"])[0]:
        s += 1
    return s



HERE = os.path.dirname(os.path.abspath(__file__))
LEVEL_DIR = os.path.join(HERE, "..", "levels")
index = json.load(open(os.path.join(LEVEL_DIR, "index.json"), encoding="utf-8"))
LEVELS = []
for w in index["worlds"]:
    for fn in w["levels"]:
        LEVELS.append(json.load(open(os.path.join(LEVEL_DIR, fn), encoding="utf-8")))
LEVELS.sort(key=lambda l: l["id"])

problems = []
report = []
for lv in LEVELS:
    lid = lv["id"]
    keys = set(lv["reasons"])
    for c in lv["checks"] + lv["bonus"]["checks"]:
        if c["reason"] not in keys:
            problems.append(f"L{lid}: reason '{c['reason']}' has no message")
    ok, why, sid = evaluate(lv, lv["solution"], lv["checks"])
    if not ok:
        problems.append(f"L{lid}: solution fails ({why} in {sid})")
    st = stars(lv, lv["solution"])
    if st < 2:
        problems.append(f"L{lid}: solution earns {st} stars, expected >= 2 (lines {code_lines(lv['solution'])} vs target {lv['lineTarget']})")
    bst = stars(lv, lv["bonusSolution"])
    if bst < 2 or not evaluate(lv, lv["bonusSolution"], lv["checks"] + lv["bonus"]["checks"])[0]:
        problems.append(f"L{lid}: bonus solution does not pass bonus ({evaluate(lv, lv['bonusSolution'], lv['checks'] + lv['bonus']['checks'])[1:]})")
    st_start = evaluate(lv, lv["starterCode"], lv["checks"])
    if st_start[0]:
        problems.append(f"L{lid}: starter code already passes")
    for w in lv["wrongSamples"]:
        okw, whyw, sidw = evaluate(lv, w["code"], lv["checks"])
        if okw or whyw != w["expectFail"]:
            problems.append(f"L{lid}: wrong sample expected {w['expectFail']} got {'PASS' if okw else whyw} ({sidw})")
    report.append((lid, lv["title"]["en"], st, bst, code_lines(lv["solution"]), lv["lineTarget"], len(lv["wrongSamples"]), st_start[1]))

print(f"{'L':>3} {'title':24} sol★ bon★ lines/target wrongs starter-fails-with")
for r in report:
    print(f"{r[0]:>3} {r[1]:24} {r[2]:>4} {r[3]:>4} {r[4]:>5}/{r[5]:<6} {r[6]:>6} {r[7]}")
mins = {}
for lv in LEVELS:
    sess = 1 if lv["id"] <= 7 else 2 if lv["id"] <= 13 else 3
    mins[sess] = mins.get(sess, 0) + lv["estMinutes"]
print("minutes per session:", mins)
if problems:
    print("\nPROBLEMS:"); [print(" -", p) for p in problems]; sys.exit(1)
print("\nAll levels valid.")

