"""Robo game API (SDD section 7.5 and docs/LEVELS.md "Extensions").

Plain Python 3, standard library only. Loaded once into Pyodide as the module
`robo` and reused for every run: call reset(setup, allowed_api) before each run
to build a fresh world, then read get_actions() / get_state() afterwards.

Every game action appends one dict to the action log and counts toward the
500-action limit. print() and tank_level() are not actions.
"""

MAX_ACTIONS = 500
PRICES = {"nasi lemak": 3.0, "teh tarik": 1.5, "durian": 15.0}
GAME_FUNCTIONS = (
    "move", "check", "is_ripe", "pick", "wait", "throw", "water",
    "tank_level", "next_customer", "serve", "give_change",
)


class GameError(Exception):
    """Base class for errors Robo reports in a friendly way."""
    key = "GameError"


class RowEnd(GameError):
    key = "RowEnd"

    def __init__(self, msg="Robo can't walk past the last tree. If you're using a loop, check that it stops."):
        super().__init__(msg)


class NotAtTree(GameError):
    key = "NotAtTree"

    def __init__(self, msg="Robo is at the gate. Use move() to walk to a tree first."):
        super().__init__(msg)


class ActionLimit(GameError):
    key = "ActionLimit"

    def __init__(self, msg="Robo did more than 500 actions, so the run was stopped."):
        super().__init__(msg)


class _World:
    def __init__(self, setup):
        setup = setup or {}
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

    def here(self):
        if not (0 <= self.x < len(self.trees)):
            raise NotAtTree()
        return self.trees[self.x]


_world = _World({})


def reset(setup, allowed_api):
    """Build a fresh world and return {name: function} for the allowed game functions."""
    global _world
    _world = _World(setup)
    return {name: _FUNCS[name] for name in (allowed_api or []) if name in _FUNCS}


def get_actions():
    """Return the action log of the current world."""
    return [dict(a) for a in _world.actions]


def get_state():
    """Return the final state of the current world."""
    w = _world
    return {
        "robot": {"x": w.x},
        "trees": [dict(t) for t in w.trees],
        "basket": [a["x"] for a in w.actions if a["t"] == "pick" and a["ok"]],
        "tank": w.tank,
        "queue": list(w.queue),
        "lastMoney": w.last_money,
    }


# --- Dusun (orchard) -------------------------------------------------------

def move():
    """Walk Robo one tree forward."""
    w = _world
    if w.x + 1 >= len(w.trees):
        raise RowEnd()
    w.x += 1
    w.log(t="move", x=w.x)


def check():
    """Look at the tree: returns "ripe", "raw", "rotten" or "empty"."""
    w = _world
    tr = w.here()
    state = "empty" if (tr["picked"] or tr["thrown"]) else tr["state"]
    w.log(t="check", x=w.x, result=state)
    return state


def is_ripe():
    """True if the durian on this tree is ripe."""
    return check() == "ripe"


def pick():
    """Pick the durian on this tree."""
    w = _world
    tr = w.here()
    ok = tr["state"] == "ripe" and not tr["picked"]
    if ok:
        tr["picked"] = True
    w.log(t="pick", x=w.x, ok=ok)


def wait():
    """Let the durian on this tree ripen a little."""
    w = _world
    w.here()
    w.log(t="wait", x=w.x)


def throw():
    """Throw away the rotten durian on this tree."""
    w = _world
    tr = w.here()
    ok = tr["state"] == "rotten" and not tr["thrown"]
    if ok:
        tr["thrown"] = True
    w.log(t="throw", x=w.x, ok=ok)


def water():
    """Water this tree."""
    w = _world
    w.here()
    w.log(t="water", x=w.x)


def tank_level():
    """Litres of water left in the tank."""
    return _world.tank


# --- Gerai (stall) ---------------------------------------------------------

def next_customer():
    """Call the next customer; returns how much money they have (0 if nobody is waiting)."""
    w = _world
    money = w.queue.pop(0) if w.queue else 0
    w.last_money = money
    w.log(t="customer", money=money)
    return money


def serve(item, qty=1):
    """Serve `qty` of `item` to the current customer."""
    w = _world
    price = PRICES.get(str(item).lower(), 0) * qty
    ok = w.last_money is not None and w.last_money >= price
    w.log(t="serve", item=item, qty=qty, ok=ok)


def give_change(amount):
    """Give the customer their change."""
    _world.log(t="change", amount=amount)


_FUNCS = {name: globals()[name] for name in GAME_FUNCTIONS}
