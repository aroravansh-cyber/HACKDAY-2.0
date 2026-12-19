import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from app import create_app  # noqa: E402
from recommendation import ValidationError, analyze, money  # noqa: E402

BUCKETS = ("emergency", "goals", "savings", "flexible")


def base(**over):
    data = {
        "income": 25000, "fixed_expenses": 6000, "variable_expenses": 9000,
        "savings": 5000, "priority": "balanced",
        "goals": [{"name": "Travel", "target": 30000}],
    }
    data.update(over)
    return data


def total_alloc(result):
    return round(sum(result["allocation"][b]["amount"] for b in BUCKETS), 2)


class EngineTests(unittest.TestCase):
    def test_normal_example_from_brief(self):
        r = analyze(base())
        self.assertEqual(r["summary"]["total_expenses"], 15000)
        self.assertEqual(r["summary"]["remaining"], 10000)
        self.assertEqual(total_alloc(r), 10000)
        self.assertEqual(r["summary"]["status"], "surplus")

    def test_never_over_allocates_or_negative(self):
        for pr in ("balanced", "emergency", "savings", "goals", "spending"):
            for income in (15001, 20000, 25000, 100000, 333333.33):
                r = analyze(base(income=income, priority=pr))
                for b in BUCKETS:
                    self.assertGreaterEqual(r["allocation"][b]["amount"], 0)
                self.assertAlmostEqual(total_alloc(r), r["summary"]["remaining"], places=2)

    def test_priority_changes_distribution(self):
        a = analyze(base(priority="emergency", savings=50000))["allocation"]
        b = analyze(base(priority="goals", savings=50000))["allocation"]
        c = analyze(base(priority="savings", savings=50000))["allocation"]
        self.assertGreater(b["goals"]["amount"], a["goals"]["amount"])
        self.assertGreater(c["savings"]["amount"], b["savings"]["amount"])

    def test_high_expenses_deficit(self):
        r = analyze(base(income=10000, fixed_expenses=8000, variable_expenses=6000))
        self.assertEqual(r["summary"]["status"], "deficit")
        self.assertEqual(r["summary"]["remaining"], -4000)
        self.assertEqual(total_alloc(r), 0)
        self.assertTrue(any(w["level"] == "danger" for w in r["warnings"]))

    def test_break_even(self):
        r = analyze(base(income=15000))
        self.assertEqual(r["summary"]["status"], "break_even")
        self.assertEqual(total_alloc(r), 0)

    def test_zero_income(self):
        r = analyze(base(income=0))
        self.assertEqual(r["summary"]["status"], "no_income")
        self.assertEqual(total_alloc(r), 0)
        self.assertEqual(r["summary"]["expense_ratio"], 0)

    def test_no_savings_warns(self):
        r = analyze(base(savings=0))
        self.assertTrue(any("no existing savings" in w["message"] for w in r["warnings"]))
        self.assertGreater(r["allocation"]["emergency"]["amount"], 0)

    def test_savings_blank_is_zero(self):
        r = analyze(base(savings=""))
        self.assertEqual(r["summary"]["existing_savings"], 0)

    def test_multiple_goals_sum_to_goal_bucket(self):
        goals = [{"name": "Travel", "target": 30000}, {"name": "Laptop", "target": 60000}, {"name": "Gift", "target": None}]
        r = analyze(base(goals=goals, priority="goals"))
        self.assertEqual(len(r["goal_plan"]), 3)
        self.assertAlmostEqual(sum(g["monthly"] for g in r["goal_plan"]), r["allocation"]["goals"]["amount"], places=2)

    def test_goal_never_gets_more_than_its_target(self):
        r = analyze(base(income=200000, goals=[{"name": "Pen", "target": 500}], priority="goals"))
        self.assertLessEqual(r["goal_plan"][0]["monthly"], 500)
        self.assertAlmostEqual(total_alloc(r), r["summary"]["remaining"], places=2)

    def test_emergency_not_overfunded(self):
        r = analyze(base(savings=1_000_000))
        self.assertEqual(r["allocation"]["emergency"]["amount"], 0)

    def test_no_goals_redirects_goal_share(self):
        r = analyze(base(goals=[]))
        self.assertEqual(r["allocation"]["goals"]["amount"], 0)
        self.assertAlmostEqual(total_alloc(r), 10000, places=2)

    def test_notes_keywords(self):
        r = analyze(base(notes="I have a credit card loan"))
        self.assertTrue(any("debt" in x["title"].lower() for x in r["recommendations"]))

    def test_currency_format(self):
        self.assertEqual(money(1234567, "INR"), "\u20b912,34,567")
        self.assertEqual(money(1234567, "USD"), "$1,234,567")
        self.assertEqual(money(10.5, "INR"), "\u20b910.50")

    def test_validation(self):
        bad = [
            base(income=-1), base(income="abc"), base(income=None), base(fixed_expenses=""),
            base(variable_expenses=float("inf")), base(priority="nope"), base(currency="XXX"),
            base(goals=[{"name": "", "target": 100}]), base(goals=[{"name": "A", "target": -5}]),
            base(income=True),
        ]
        for payload in bad:
            with self.assertRaises(ValidationError, msg=str(payload)):
                analyze(payload)
        with self.assertRaises(ValidationError):
            analyze([1, 2])

    def test_no_machine_learning_claim(self):
        self.assertEqual(analyze(base())["engine"], "rule-based")


class ApiTests(unittest.TestCase):
    def setUp(self):
        self.client = create_app().test_client()

    def test_health(self):
        self.assertEqual(self.client.get("/api/health").get_json(), {"status": "ok"})

    def test_analyze_ok(self):
        res = self.client.post("/api/analyze", json=base())
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.get_json()["summary"]["remaining"], 10000)
        self.assertEqual(res.headers["Cache-Control"], "no-store")

    def test_analyze_bad_input(self):
        res = self.client.post("/api/analyze", json=base(income=-5))
        self.assertEqual(res.status_code, 400)
        self.assertIn("income", res.get_json()["fields"])

    def test_analyze_not_json(self):
        self.assertEqual(self.client.post("/api/analyze", data="hello").status_code, 400)

    def test_cors_header(self):
        res = self.client.post("/api/analyze", json=base(), headers={"Origin": "https://example.netlify.app"})
        self.assertIn("Access-Control-Allow-Origin", res.headers)


if __name__ == "__main__":
    unittest.main()
