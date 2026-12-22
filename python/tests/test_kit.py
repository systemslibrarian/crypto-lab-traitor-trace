"""Checks for the take-home kit. Run from this folder's parent: python3 -m unittest discover -s tests"""

import contextlib
import io
import json
import subprocess
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.dont_write_bytecode = True

import oracle  # noqa: E402
import run_game  # noqa: E402
from labkit import aes_gcm  # noqa: E402

FIXTURE = json.loads((ROOT / "fixtures" / "frame-innocent.json").read_text(encoding="utf-8"))
MASTER = bytes.fromhex(FIXTURE["master"])
SOLUTION = (ROOT / "solutions" / "frame_innocent.py").read_text(encoding="utf-8")
CONTROL = SOLUTION.replace("decrypt = b < target", "decrypt = True")


def scenario(low, high, target):
    return oracle.Scenario(MASTER, low, high, target)


def game(low=4, high=13, target=9):
    return oracle.Game("frame-innocent", scenario(low, high, target))


def program(source):
    namespace = {}
    exec(compile(source, "program", "exec"), namespace)
    return namespace["build_input"]


def like(low, high, target):
    """The answers of the worked solution, for a game with these values."""
    facts = {"subscribers": 16, "traitors": [low, high], "target": target}

    class Facts:
        @staticmethod
        def info():
            return facts

    return program(SOLUTION)(Facts())


class PublishedValueTests(unittest.TestCase):
    def test_hkdf_and_aes_gcm_reproduce_the_published_vectors(self):
        case = FIXTURE["rfc5869_case1"]
        okm = oracle.hkdf_sha256(bytes.fromhex(case["ikm"]), bytes.fromhex(case["salt"]), bytes.fromhex(case["info"]), case["length"])
        self.assertEqual(okm.hex(), case["okm"])
        for name, case in FIXTURE["gcm_test_cases"].items():
            key, iv, plaintext = (bytes.fromhex(case[field]) for field in ("key", "iv", "plaintext"))
            sealed = aes_gcm.encrypt(key, iv, plaintext)
            self.assertEqual(sealed.hex(), case["ciphertext"] + case["tag"], name)
            self.assertEqual(aes_gcm.decrypt(key, iv, sealed), plaintext, name)
            self.assertIsNone(aes_gcm.decrypt(key, iv, sealed[:-1] + bytes([sealed[-1] ^ 1])), name)

    def test_leaf_keys_and_the_probe_entry_match_the_fixture(self):
        for subscriber, key in FIXTURE["leaf_keys"].items():
            self.assertEqual(oracle.leaf_key(MASTER, int(subscriber)).hex(), key)
        entry = FIXTURE["probe_entry"]
        leaf = oracle.leaf_key(MASTER, entry["subscriber"])
        session_key = oracle.open_sealed(leaf, (bytes.fromhex(entry["iv"]), bytes.fromhex(entry["sealed"])))
        self.assertEqual(session_key.hex(), entry["session_key"])
        body = oracle.open_sealed(session_key, (bytes.fromhex(entry["body_iv"]), bytes.fromhex(entry["body"])))
        self.assertEqual(body.decode(), entry["message"])

    def test_the_tracer_sends_the_hand_calculated_probes_and_names(self):
        for row in FIXTURE["traces"]:
            low, high = row["traitors"]
            box = [(s, oracle.leaf_key(MASTER, s)) for s in (low, high)]
            result = oracle.trace(MASTER, box, row["answers"])
            self.assertEqual([list(probe) for probe in result.probes], row["probes"], row["why"])
            self.assertEqual((result.named, result.detected), (row["named"], row["detected"]), row["why"])

    def test_the_traitors_stay_around_the_target(self):
        for target in range(2, 16):
            self.assertEqual([oracle.lower_limit(target), oracle.upper_limit(target)], FIXTURE["target_limits"][str(target)])


class GameTests(unittest.TestCase):
    def test_info_gives_the_public_facts_and_every_game_is_new(self):
        self.assertEqual((oracle.INFO_LIMIT, oracle.LOOK_LIMIT, oracle.MAX_ANSWERS), (8, 17, 6))
        self.assertEqual(game().info(), {"subscribers": 16, "traitors": [4, 13], "target": 9})
        self.assertEqual(game().info([]), {"subscribers": 16, "traitors": [4, 13], "target": 9})
        draws = [oracle.draw_scenario() for _ in range(2000)]
        self.assertEqual(len({draw.master for draw in draws}), 2000)
        self.assertEqual({draw.target for draw in draws}, set(range(2, 16)))
        for draw in draws:
            self.assertTrue(1 <= draw.low <= oracle.lower_limit(draw.target), draw)
            self.assertTrue(oracle.upper_limit(draw.target) <= draw.high <= 16, draw)
        for target in (9, 5):
            self.assertEqual({draw.low for draw in draws if draw.target == target}, set(range(1, oracle.lower_limit(target) + 1)))
            self.assertEqual({draw.high for draw in draws if draw.target == target}, set(range(oracle.upper_limit(target), 17)))

    def test_look_shows_which_probes_the_box_detects(self):
        for boundary in (0, 3, 4, 8, 12, 13, 16):
            expected = {
                "probe": boundary,
                "lower": "opens" if boundary < 4 else "dud",
                "higher": "opens" if boundary < 13 else "dud",
                "detected": 4 <= boundary < 13,
            }
            self.assertEqual(game().look(boundary), expected)
        self.assertEqual(game().look(8.0)["probe"], 8)

    def test_only_naming_the_target_wins(self):
        def result(answers):
            return oracle.judge(answers, scenario(4, 13, 9), game()._box)

        won = result(like(4, 13, 9) + [True, True])
        self.assertEqual((won.won, won.title), (True, "The tracer named the innocent target"))
        self.assertEqual(
            won.detail,
            "The tracer named #9, whose keys are not in your box. Your box detected 4 of the 6 probes and answered 4 "
            "of them from your list. After #9 was revoked, 2 of the 2 key sets in your box still opened the next broadcast.",
        )
        own = result([True])
        self.assertEqual((own.won, own.title), (False, "The tracer found one of your own key sets"))
        self.assertEqual(own.detail, "It named #13, and the keys of #13 are in your box. The tracer worked as designed.")
        self.assertIn("It named #4, and the keys of #4 are in your box.", result([False] * 4).detail)
        other = result(like(4, 13, 7))
        self.assertEqual((other.won, other.title), (False, "The tracer named the wrong innocent subscriber"))
        self.assertEqual(other.detail, "It named #7, whose keys are not in your box. This game asks you to make it name #9.")

    def test_a_box_with_one_key_set_is_always_traced(self):
        for subscriber in (4, 13):
            box = [(subscriber, oracle.leaf_key(MASTER, subscriber))]
            for answers in ([], [False] * 4, like(4, 13, 9)):
                result = oracle.trace(MASTER, box, answers)
                self.assertEqual((result.named, result.detected), (subscriber, 0))

    def test_the_record_lists_the_probes_and_the_result(self):
        record = game().finish([True, False, False, False, True]).record
        self.assertEqual(record, {
            "exercise": "frame-innocent",
            "traitors": [4, 13],
            "target": 9,
            "answers": [True, False, False, False, True],
            "probes": [{"boundary": b, "decrypted": d} for b, d in ((0, True), (16, False), (8, True), (12, False), (10, False), (9, False))],
            "detected_probes": 4,
            "answers_used": 4,
            "named": 9,
            "named_own_key_set": False,
            "named_target": True,
            "key_sets_still_working_after_revocation": 2,
        })
        lost = game().finish(()).record
        self.assertEqual((lost["named"], lost["named_own_key_set"], lost["answers_used"], lost["key_sets_still_working_after_revocation"]), (13, True, 0, 1))

    def test_wrong_answers_arguments_and_extra_calls_stop_the_game(self):
        self.assertEqual(oracle.read_answers((True, False)), [True, False])
        self.assertEqual(len(oracle.read_answers([False] * 6)), 6)
        with self.assertRaisesRegex(TypeError, r"^build_input\(oracle\) returned bytes\. Return a list"):
            oracle.read_answers(b"\x01")
        for wrong in (None, "TFTF", 7, {"answers": [True]}):
            with self.assertRaisesRegex(TypeError, "must return a list of True and False values"):
                oracle.read_answers(wrong)
        with self.assertRaisesRegex(ValueError, "^Your list has 7 answers. The tracer sends at most 6 probes, so return at most 6 answers.$"):
            oracle.read_answers([True] * 7)
        with self.assertRaisesRegex(TypeError, "^Answer number 2 is the number 1, not True or False."):
            oracle.read_answers([True, 1])
        with self.assertRaisesRegex(TypeError, "^Answer number 1 is text, not True or False."):
            oracle.read_answers(["True"])

        with self.assertRaisesRegex(ValueError, "nothing between the parentheses"):
            game().info("please")
        for arguments, says in (((17,), "the number 17"), ((-1,), "the number -1"), ((2.5,), "the number 2.5"), ((True,), "True"),
                                (("8",), "text"), (([8],), "a list"), ((), "nothing"), ((8, 9), "a list")):
            with self.assertRaisesRegex(ValueError, f"^oracle.look\\(b\\) takes one whole number b from 0 to 16, but it received {says}.$"):
                game().look(*arguments)
        busy = game()
        for _ in range(oracle.INFO_LIMIT):
            busy.info()
        with self.assertRaisesRegex(RuntimeError, "at most 8 calls"):
            busy.info()
        looking = game()
        for boundary in range(17):
            looking.look(boundary)
        with self.assertRaisesRegex(RuntimeError, "allows 17 oracle calls"):
            looking.look(8)


class ProgramTests(unittest.TestCase):
    def test_the_solution_wins_fresh_games_and_the_starter_and_control_do_not(self):
        solution = run_game.load_program(ROOT / "solutions" / "frame_innocent.py")
        starter = run_game.load_program(ROOT / "starters" / "frame_innocent.py")
        self.assertNotEqual(CONTROL, SOLUTION)
        for _ in range(3):
            self.assertTrue(run_game.play(solution(), "frame-innocent").won)
            with contextlib.redirect_stdout(io.StringIO()):  # the starter prints what it received
                self.assertEqual(run_game.play(starter(), "frame-innocent").title, "The tracer found one of your own key sets")
            self.assertEqual(run_game.play(program(CONTROL), "frame-innocent").title, "The tracer found one of your own key sets")

    def test_an_error_ends_the_game_even_when_the_program_catches_it(self):
        sneaky = "def build_input(oracle):\n    try:\n        oracle.look(99)\n    except ValueError:\n        pass\n    return []\n"
        with self.assertRaisesRegex(ValueError, "from 0 to 16"):
            run_game.play(program(sneaky), "frame-innocent")

    def test_the_command_line_counts_the_wins(self):
        for folder, line in (("solutions", "frame-innocent: 1/1 wins"), ("starters", "frame-innocent: 0/1 wins")):
            command = [sys.executable, "-B", str(ROOT / "run_game.py"), str(ROOT / folder / "frame_innocent.py"), "--trials", "1"]
            done = subprocess.run(command, capture_output=True, text=True, check=True)
            self.assertIn(line, done.stdout)


if __name__ == "__main__":
    unittest.main()
