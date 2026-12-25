"""Synthetic task traces only. Run from the project root with unittest discover."""
import copy
import unittest

from signals import compare, summarize


def session(ms=300, pause=None, context="quiet"):
    return {"reaction": ms, "pause": pause, "context": context}


def reference(n=10):
    return [session(280 + (i % 5) * 10, .18 + (i % 5) * .01) for i in range(n)]


class SummarizeTests(unittest.TestCase):
    taps = [320.1, 300, 289, 2500, 317.7]

    def test_only_summary_no_raw_data(self):
        data = dict(context="quiet", reaction_ms=list(self.taps), speech_ms=15000, pause_ms=2250)
        before = copy.deepcopy(data)
        self.assertEqual(summarize(data), session(318, .15))
        self.assertEqual(data, before)

    def test_optional_speech_and_endpoints(self):
        data = dict(context="noisy", reaction_ms=[80, 200, 300, 10000, 420])
        self.assertEqual(summarize(data), session(context="noisy"))
        self.assertIsNone(summarize(dict(data, speech_ms=None, pause_ms=None))["pause"])
        self.assertEqual(summarize(dict(data, speech_ms=1000, pause_ms=0))["pause"], 0)
        self.assertEqual(summarize(dict(data, speech_ms=120000, pause_ms=120000))["pause"], 1)

    def test_reject_bad_payloads(self):
        valid = dict(context="quiet", reaction_ms=self.taps)
        for data in (None, [], {}, {"reaction_ms": self.taps}, dict(valid, context="busy"),
                     dict(valid, context=[]), dict(valid, raw_audio=b"private"),
                     dict(valid, speech_ms=1000), dict(valid, pause_ms=0),
                     dict(valid, speech_ms=0, pause_ms=0), dict(valid, speech_ms=120001, pause_ms=1),
                     dict(valid, speech_ms=2000, pause_ms=2001), dict(valid, speech_ms=2000, pause_ms=-1),
                     dict(valid, speech_ms=2000, pause_ms=True), dict(valid, speech_ms=2000, pause_ms=float("nan")),
                     dict(valid, reaction_ms="12345"), dict(valid, reaction_ms=self.taps[:-1]),
                     dict(valid, reaction_ms=self.taps + [500])):
            with self.subTest(data=data), self.assertRaises(ValueError):
                summarize(data)
        for bad in (0, -1, 79, 10001, None, True, "120", [], float("nan"), float("inf"), 10**400):
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                summarize(dict(valid, reaction_ms=self.taps[:4] + [bad]))


class CompareTests(unittest.TestCase):
    def test_minimum_excludes_current_and_noisy_history(self):
        for n in (0, 1, 9):
            with self.subTest(n=n):
                result = compare(session(990, .8), reference(n) + [session(context="noisy")])
                self.assertFalse(result["changed"])
                self.assertEqual(result["count"], n)
                self.assertIsNone(result["baseline"])

    def test_current_noise_skips_comparison(self):
        result = compare(session(880, .85, "noisy"), reference(12))
        self.assertFalse(result["changed"])
        self.assertIn("干扰", result["message"])
        self.assertIsNone(result["baseline"])

    def test_one_question_for_two_shifts_and_no_repeat_across_noise(self):
        history = reference()
        before = copy.deepcopy(history)
        current = session(680, .62)
        result = compare(current, history)
        self.assertEqual(history, before)
        self.assertEqual(set(result), {"changed", "message", "baseline", "count"})
        self.assertTrue(result["changed"])
        self.assertEqual(result["message"].count("？"), 1)
        self.assertIn("跳过", result["message"])
        self.assertEqual(result["baseline"], 300)
        self.assertEqual(result["count"], 10)
        history.extend([current, session(context="noisy")])
        repeated = compare(current, history)
        self.assertFalse(repeated["changed"])
        self.assertNotIn("？", repeated["message"])
        self.assertTrue(compare(current, history + [session(300, .20)])["changed"])

    def test_no_fine_grained_claim_or_steady_baseline_alert(self):
        for current, history in ((session(400), reference()), (session(150), reference()),
                                 (session(900, .75), [session(300, .15)] * 11),
                                 (session(535), [session(200), session(400)] * 5),
                                 (session(500), [session(590), session(610)] * 5)):
            with self.subTest(current=current):
                result = compare(current, history)
                self.assertFalse(result["changed"])
                self.assertNotIn("正常", result["message"])

    def test_pause_has_independent_minimum_and_silence_is_not_evidence(self):
        self.assertTrue(compare(session(300, .61), reference())["changed"])
        self.assertTrue(compare(session(900), reference())["changed"])
        self.assertFalse(compare(session(300, 1), reference())["changed"])
        for gap in (None, 1):
            history = reference(9) + [session(320, gap)]
            self.assertFalse(compare(session(300, .75), history)["changed"])

    def test_recent_window_and_robust_baseline(self):
        result = compare(session(680), [session(1000)] * 40 + reference(27) + [session(80)])
        self.assertEqual(result["count"], 28)
        self.assertEqual(result["baseline"], 300)
        self.assertTrue(result["changed"])
        recent_noise = [session(context="noisy")] * 19
        result = compare(session(880), reference(40) + recent_noise)
        self.assertEqual(result["count"], 9)
        self.assertFalse(result["changed"])

    def test_malformed_summaries(self):
        for bad in (None, {}, session(-1), session(True), session(pause=float("nan")),
                    session(pause=1.1), session(context="unknown")):
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                compare(bad, [])
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                compare(session(), [bad])
        with self.assertRaises(ValueError):
            compare(session(), None)


if __name__ == "__main__":
    unittest.main()
