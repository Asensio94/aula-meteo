"""Check the meaning of negative, missing and positive airport reports."""
import datetime as dt
import unittest

from aulameteo.practice import observations

DAY = dt.date(2026, 12, 18)


def report(slot, weather=""):
    stamp = dt.datetime(2026, 12, 18, tzinfo=dt.UTC) + dt.timedelta(minutes=30 * slot)
    return dict(icaoId="LEXJ", obsTime=int(stamp.timestamp()),
                rawOb=f"METAR LEXJ {stamp:%d%H%MZ} 23011KT 9999 {weather} 14/10 Q1014",
                temp=14, wspd=11)


def check(rows):
    return observations(rows, DAY)["2026-12-18/LEXJ"]


class PracticeTest(unittest.TestCase):
    def test_incomplete(self):
        rows = [report(i) for i in range(11)]
        self.assertIsNone(check(rows + [report(0), report(12)])["wet"])
        self.assertIsNone(check(rows + [report(11, "//")])["wet"])
        self.assertIs(check(rows + [report(11, "VCSH")])["wet"], False)

    def test_rain(self):
        obs = check([report(1, "-SHRA"), report(11, "DZ")])
        self.assertTrue(obs["wet"])
        self.assertEqual(obs["wet_times"], ["00:30", "05:30"])
        self.assertIsNone(obs["temp"])
        self.assertIsNone(obs["wind"])

    def test_forecast_and_correction(self):
        obs = check([report(0, "RA"), report(0, "COR"), report(1, "TEMPO RA")])
        self.assertEqual(obs["wet_times"], [])
        self.assertEqual(obs["reports"], 2)
        self.assertEqual(obs["wind"], 20.4)

    def test_missing(self):
        self.assertEqual(observations([{**report(0), "rawOb": None}], DAY), {})
        self.assertIsNone(check([{**report(0), "wspd": None}])["wind"])
