import unittest
from refresh_rates import parse

BASE = """Carpark 0150 Rate Information $3/half hour Monday – Sunday & Holidays
Day Maximum (7am – 6pm): $12.00 Night Maximum (6pm – 7am): $9.00"""


class RateTests(unittest.TestCase):
    def test_weekend(self):
        result = parse(BASE + """ Saturday & Sunday special (Each half hour for
        the first hour. Normal rates thereafter): $1.50 Unless""", "150")
        self.assertEqual(result["firstHour"], 150)
        self.assertEqual(result["weekday"], dict(day=1200, night=900, half=300))

    def test_invalid(self):
        self.assertIsNone(parse(BASE, "15"))
        self.assertIsNone(parse(BASE + " No overnight parking", "150"))
        self.assertIsNone(parse("No rate information", "150"))

    def test_separate_days(self):
        result = parse(BASE.replace("Sunday & Holidays", "Friday") +
                       " Weekend Rates: Day Maximum : $7.00 Night Maximum (6pm – 7am): $8.00", "150")
        self.assertEqual(result["weekend"]["night"], 800)
        self.assertEqual(result["weekday"]["night"], 900)

    def test_custom_boundaries(self):
        schedule = BASE.replace("7am", "9am")
        self.assertEqual(parse(schedule, "150")["start"], 540)
        self.assertIsNone(parse(schedule.replace("6pm", "5pm", 1), "150"))

    def test_weekend_heading(self):
        schedule = BASE.replace("Sunday & Holidays", "Friday")
        result = parse(schedule + " Saturday – Sunday Day Maximum (7am – 6pm): NO MAXIMUM Night Maximum (6pm – 7am): $8", "150")
        self.assertEqual(result["weekend"], dict(half=300, day=None, night=800))
