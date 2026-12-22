"""The Traitor Trace game: a pirate box with the keys of two traitors, and the lab's tracer.

Sixteen subscribers, #1 to #16, each hold a personal key. A probe with boundary b gives
subscribers #1 to #b a dud key and the others the real session key, so subscriber #s can
read probe b exactly when b < s. The tracer sends probe 0 and probe 16, then searches:

    lo, hi = 0, 16
    while hi - lo > 1:
        b = (lo + hi) // 2
        if the box decrypts probe b: lo = b
        else: hi = b

and names subscriber #(lo + 1).

Your box holds the keys of two traitors. On some probes its two entries disagree: one gives a
key that opens the payload, the other a dud. That never happens in an ordinary broadcast, so
the box knows that it is being probed. On those probes, and only there, it answers from your
list. Every game makes a new master key and draws a new target and two new traitors. You win
when the tracer names the target.

This file is a separate Python version of the game on the page. It uses the Python standard
library and the small AES-256-GCM in labkit/aes_gcm.py.
"""

import hashlib
import hmac
import secrets
from collections import namedtuple

from labkit import aes_gcm

EXERCISES = ("frame-innocent",)
SUBSCRIBERS = 16
INFO_LIMIT = 8
LOOK_LIMIT = SUBSCRIBERS + 1  # one look at each probe boundary 0 to 16
MAX_ANSWERS = 6  # the tracer sends at most 6 probes

Scenario = namedtuple("Scenario", "master low high target")
Trace = namedtuple("Trace", "probes detected answers_used named")
Result = namedtuple("Result", "won title detail record")


def hkdf_sha256(key, salt, info, length=32):
    """HKDF with SHA-256 (RFC 5869): extract, then expand."""
    prk = hmac.new(salt, key, hashlib.sha256).digest()
    out, block, counter = b"", b"", 1
    while len(out) < length:
        block = hmac.new(prk, block + info + bytes([counter]), hashlib.sha256).digest()
        out, counter = out + block, counter + 1
    return out[:length]


def leaf_key(master, subscriber):
    """The personal key of subscriber #s: the key of its leaf, node 15 + s, in the lab's tree."""
    return hkdf_sha256(master, b"", f"crypto-lab-traitor-trace/cs-node/{15 + subscriber}".encode())


def seal(key, data):
    iv = secrets.token_bytes(12)
    return iv, aes_gcm.encrypt(key, iv, data)


def open_sealed(key, sealed):
    """The plaintext, or None when this key does not open it."""
    return aes_gcm.decrypt(key, *sealed)


def make_probe(master, boundary, revoked=()):
    """Probe b: a header with one entry per subscriber that is not revoked, and the payload.

    Subscribers #1 to #b get a dud key and the others the real session key. Every entry is a
    real AES-256-GCM encryption under the subscriber's own key, so every entry opens; a dud only
    shows itself when it fails to open the payload. With boundary 0 this is an ordinary
    broadcast to everyone who is not revoked.
    """
    session_key = secrets.token_bytes(32)
    body = seal(session_key, f"probe boundary={boundary}".encode())
    header = {
        subscriber: seal(leaf_key(master, subscriber), secrets.token_bytes(32) if subscriber <= boundary else session_key)
        for subscriber in range(1, SUBSCRIBERS + 1)
        if subscriber not in revoked
    }
    return header, body


def box_view(box, probe):
    """For each key set in the box: "opens", "dud", or None when the header has no entry for it."""
    header, body = probe
    seen = []
    for subscriber, key in box:
        if subscriber not in header:
            seen.append(None)
            continue
        session_key = open_sealed(key, header[subscriber])
        opens = session_key is not None and open_sealed(session_key, body) is not None
        seen.append("opens" if opens else "dud")
    return seen


def trace(master, box, answers, revoked=()):
    """The lab's tracer against the box. Detected probes are answered from the list, in order."""
    probes, used = [], 0

    def ask(boundary):
        nonlocal used
        seen = [view for view in box_view(box, make_probe(master, boundary, revoked)) if view is not None]
        opens = seen.count("opens")
        if 0 < opens < len(seen):  # the box's own entries disagree: it knows this is a probe
            decrypt = answers[used] if used < len(answers) else True  # out of answers: decrypt
            used += 1
        else:
            decrypt = opens > 0
        probes.append((boundary, decrypt))
        return decrypt

    if not ask(0):
        return Trace(probes, used, 0, None)
    ask(SUBSCRIBERS)
    lo, hi = 0, SUBSCRIBERS
    while hi - lo > 1:
        mid = (lo + hi) // 2
        if ask(mid):
            lo = mid
        else:
            hi = mid
    return Trace(probes, used, min(used, len(answers)), lo + 1)


def _largest_power_of_two_up_to(n):
    return 1 << (n.bit_length() - 1)


def lower_limit(target):
    """The lower traitor is one of #1 to #lower_limit(t)."""
    return _largest_power_of_two_up_to(target - 1)


def upper_limit(target):
    """The higher traitor is one of #upper_limit(t) to #16.

    With both limits, every probe that the tracer sends on its way to the target lies between
    the two traitors, so the box detects each of them.
    """
    return SUBSCRIBERS + 1 - _largest_power_of_two_up_to(SUBSCRIBERS - target)


def draw_scenario():
    """A new master key, a new target (#2 to #15) and two new traitors around it."""
    target = 2 + secrets.randbelow(SUBSCRIBERS - 2)
    low = 1 + secrets.randbelow(lower_limit(target))
    high = upper_limit(target) + secrets.randbelow(SUBSCRIBERS + 1 - upper_limit(target))
    return Scenario(secrets.token_bytes(32), low, high, target)


def _number(value):
    return str(int(value)) if float(value).is_integer() else repr(value)


def describe(value):
    """Name a value as the page does in its error messages."""
    if value is None:
        return "None"
    if isinstance(value, bool):
        return "True" if value else "False"
    if isinstance(value, bytes):
        return "bytes"
    if isinstance(value, str):
        return "text"
    if isinstance(value, (int, float)):
        return f"the number {_number(value)}"
    if isinstance(value, (list, tuple)):
        return "a list" if value else "nothing"
    return "a dictionary"


def read_answers(answer):
    """The returned answers: a list of at most 6 values, each True or False."""
    if isinstance(answer, bytes):
        raise TypeError("build_input(oracle) returned bytes. Return a list of True and False values instead, for example [True, False].")
    if not isinstance(answer, (list, tuple)):
        raise TypeError(
            "build_input(oracle) must return a list of True and False values, one for each probe that "
            f"your box detects, but it returned {describe(answer)}."
        )
    if len(answer) > MAX_ANSWERS:
        raise ValueError(
            f"Your list has {len(answer)} answers. The tracer sends at most {MAX_ANSWERS} probes, "
            f"so return at most {MAX_ANSWERS} answers."
        )
    for number, item in enumerate(answer, 1):
        if not isinstance(item, bool):
            raise TypeError(f"Answer number {number} is {describe(item)}, not True or False. Use True to decrypt and False to stay silent.")
    return list(answer)


def judge(answers, scenario, box):
    """Run the tracer once, then revoke the named credential and broadcast again."""
    result = trace(scenario.master, box, answers)
    named = result.named
    next_broadcast = make_probe(scenario.master, 0, revoked={named})
    still_working = box_view(box, next_broadcast).count("opens")
    record = {
        "exercise": "frame-innocent",
        "traitors": [scenario.low, scenario.high],
        "target": scenario.target,
        "answers": list(answers),
        "probes": [{"boundary": boundary, "decrypted": decrypted} for boundary, decrypted in result.probes],
        "detected_probes": result.detected,
        "answers_used": result.answers_used,
        "named": named,
        "named_own_key_set": named in (scenario.low, scenario.high),
        "named_target": named == scenario.target,
        "key_sets_still_working_after_revocation": still_working,
    }
    if named == scenario.target:
        return Result(
            True,
            "The tracer named the innocent target",
            f"The tracer named #{named}, whose keys are not in your box. Your box detected {result.detected} of the "
            f"{len(result.probes)} probes and answered {result.answers_used} of them from your list. After #{named} was "
            f"revoked, {still_working} of the 2 key sets in your box still opened the next broadcast.",
            record,
        )
    if named in (scenario.low, scenario.high):
        return Result(
            False,
            "The tracer found one of your own key sets",
            f"It named #{named}, and the keys of #{named} are in your box. The tracer worked as designed.",
            record,
        )
    return Result(
        False,
        "The tracer named the wrong innocent subscriber",
        f"It named #{named}, whose keys are not in your box. This game asks you to make it name #{scenario.target}.",
        record,
    )


def _page_argument(arguments):
    """The page sends no argument as [], one argument as itself and several as a list."""
    return arguments[0] if len(arguments) == 1 else list(arguments)


class Game:
    """One fresh game. Your program receives this object as `oracle`."""

    def __init__(self, exercise="frame-innocent", scenario=None):
        if exercise not in EXERCISES:
            raise ValueError(f"choose one of: {', '.join(EXERCISES)}")
        self._scenario = scenario or draw_scenario()
        master, low, high, _ = self._scenario
        self._box = [(low, leaf_key(master, low)), (high, leaf_key(master, high))]
        self._public_calls = 0
        self._looks = 0

    def info(self, *arguments):
        """The public facts: {"subscribers": 16, "traitors": [low, high], "target": t}."""
        argument = _page_argument(arguments)
        self._public_calls += 1
        if self._public_calls > INFO_LIMIT:
            raise RuntimeError(f"This game allows at most {INFO_LIMIT} calls to its public helper oracles.")
        if not (argument is None or (isinstance(argument, (list, tuple)) and not argument)):
            raise ValueError("Call oracle.info() with nothing between the parentheses.")
        scenario = self._scenario
        return {"subscribers": SUBSCRIBERS, "traitors": [scenario.low, scenario.high], "target": scenario.target}

    def look(self, *arguments):
        """What your box sees on probe b: {"probe": b, "lower": ..., "higher": ..., "detected": ...}.

        "lower" and "higher" are the entries of the lower and the higher traitor: "opens" when
        the key in that entry opens the payload, "dud" when it does not. "detected" is True
        when the two entries disagree.
        """
        argument = _page_argument(arguments)
        self._looks += 1
        if self._looks > LOOK_LIMIT:
            raise RuntimeError(
                f"Over budget: this game allows {LOOK_LIMIT} oracle calls, and your program made call number "
                f"{self._looks} (oracle.look). The game ends as an error, never a win."
            )
        whole = isinstance(argument, (int, float)) and not isinstance(argument, bool) and float(argument).is_integer()
        if not (whole and 0 <= argument <= SUBSCRIBERS):
            raise ValueError(f"oracle.look(b) takes one whole number b from 0 to {SUBSCRIBERS}, but it received {describe(argument)}.")
        boundary = int(argument)
        lower, higher = box_view(self._box, make_probe(self._scenario.master, boundary))
        return {"probe": boundary, "lower": lower, "higher": higher, "detected": lower != higher}

    def finish(self, answer):
        return judge(read_answers(answer), self._scenario, self._box)


def create_game(exercise="frame-innocent"):
    return Game(exercise)
