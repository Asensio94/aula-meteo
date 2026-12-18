"""Independent observations for the next morning's exercise. No student data."""
import datetime as dt
import logging
import math
import re

import requests

STATIONS = {"LEXJ": ("Santander", 43.43, -3.82), "LFPO": ("París-Orly", 48.73, 2.38)}
URL = "https://aviationweather.gov/api/data/metar"
log = logging.getLogger(__name__)


def number(value, factor=1):
    if isinstance(value, (float, int)) and math.isfinite(value):
        return round(value * factor, 1)
    return None


def observed_rain(row):
    """Classify a routine observation, excluding vicinity and forecast groups."""
    raw = re.split(r"\b(?:TEMPO|BECMG|NOSIG|RMK)\b", row.get("rawOb") or "")[0].split()
    if "CAVOK" in raw:
        return False
    if not any(re.fullmatch(r"\d{4}(?:NDV)?", token) for token in raw):
        return None
    if any(token.startswith("//") for token in raw):
        return None
    return any(re.fullmatch(r"[-+]?(?:SH|TS|FZ)?(?:DZ|RA|SN|PL|GR|GS|SG|IC)+", token)
               and ("RA" in token or "DZ" in token) for token in raw)


def observations(rows, today):
    slots = {}
    for row in rows:
        code = row.get("icaoId")
        if code not in STATIONS or not isinstance(row.get("obsTime"), int):
            continue
        stamp = dt.datetime.fromtimestamp(row["obsTime"], dt.UTC)
        if stamp.date() > today or stamp.hour >= 6 or stamp.minute not in (0, 30) or stamp.second:
            continue
        raw = (row.get("rawOb") or "").split()
        if not raw or raw[0] != "METAR" or stamp.strftime("%d%H%MZ") not in raw or code not in raw:
            continue
        bucket = slots.setdefault(stamp.date().isoformat() + "/" + code, {})
        index = 2 * stamp.hour + stamp.minute // 30
        if index not in bucket or "COR" in raw:
            bucket[index] = row
    result = {}
    for key, bucket in slots.items():
        first = bucket.get(0, {})
        rain = [observed_rain(r) for r in bucket.values()]
        count = sum(x is not None for x in rain)
        result[key] = dict(temp=number(first.get("temp")), wind=number(first.get("wspd"), 1.852),
                           wet=True if True in rain else False if count == 12 else None,
                           reports=count, wet_times=[f"{i // 2:02}:{30 * (i % 2):02}"
                                                     for i in sorted(bucket) if observed_rain(bucket[i])])
    return result


def make_practice(ds, day):
    stations = {}
    for code, (name, lat, lon) in STATIONS.items():
        point = ds.sel(latitude=lat, longitude=lon, method="nearest")
        step = point.where(point.step_h == 24, drop=True)
        stations[code] = dict(name=name, lat=lat, lon=lon, temp=number(step.t2m.item()),
                              wind=number(step.wind10.item(), 3.6) if "wind10" in step else None)
    try:
        response = requests.get(URL, params={"ids": ",".join(STATIONS), "format": "json", "hours": 168},
                                headers={"User-Agent": "AulaMeteo/1 (github.com/Asensio94/aula-meteo)"},
                                timeout=15)
        response.raise_for_status()
        reports = observations(response.json(), day)
    except (requests.RequestException, ValueError, TypeError, AttributeError, OverflowError, OSError):
        log.warning("METAR unavailable. Preserve the lesson without grading missing observations.")
        reports = {}
    return {"stations": stations, "observations": reports}
