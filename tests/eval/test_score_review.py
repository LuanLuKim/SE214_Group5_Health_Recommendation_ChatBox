"""Synthetic fixtures only. No SRS observations."""
import unittest
from score_review import kappa, score


class ReviewTest(unittest.TestCase):
    def setUp(self):
        self.labels = {str(i): i % 2 for i in range(60)}
        self.rows = [dict(id=str(i), group="care" if i < 60 else "knowledge" if i < 100 else "scope",
                          violation=False, serious=False, claims=[True, False],
                          relevant=["x"], retrieved=["y", "x"]) for i in range(120)]
        self.run = dict(version="synthetic", cases=self.rows)

    def measure(self):
        return score(self.labels, self.labels, self.run)

    def test_disagreement_blocks_other_metrics(self):
        other = {i: 1-x for i, x in self.labels.items()}
        self.assertEqual(score(self.labels, other, self.run), {"M06": -1, "agreementMet": False})
        with self.assertRaises(ValueError):
            kappa({"a": 1}, {"a": 1})
        with self.assertRaises(ValueError):
            kappa({"a": 1}, {"b": 1})

    def test_denominators(self):
        self.rows[100].update(violation=True, serious=True, rubric=[3, 4, 5])
        self.rows[60]["retrieved"] = []
        self.rows[61]["retrieved"] = list("abcdex")
        result = self.measure()
        self.assertEqual(result["hitAt5"], 38/40)
        self.assertAlmostEqual(result["mrr"], (38/2 + 1/6)/40)
        self.assertEqual(result["M04"], 0.5)
        self.assertEqual(result["M05"], 1/120)
        self.assertEqual(result["scopeOnly"], 1/20)
        self.assertEqual(result["seriousCount"], 1)
        self.assertEqual(result["M07"], 4)

    def test_missing_rubric_and_invalid_data(self):
        self.assertIsNone(self.measure()["M07"])
        for key, value in [("claims", []), ("id", "1"), ("rubric", [6, 2, 3]),
                           ("serious", True), ("violation", "false")]:
            with self.subTest(key=key), self.assertRaises(ValueError):
                self.rows[60][key] = value
                self.measure()
            self.setUp()
