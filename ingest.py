"""Build 2022–25 street and municipal property history plus local ML aggregates."""
import calendar
import csv
import datetime as dt
import gzip
import io
import json
import re
import zipfile
from collections import Counter, defaultdict
from functools import lru_cache
from pathlib import Path

YEARS = range(2022, 2026)
SUFFIX = dict(STREET="ST", AVENUE="AVE", ROAD="RD", BOULEVARD="BLVD",
              DRIVE="DR", PLACE="PL", COURT="CT", CRESCENT="CRES",
              EAST="E", WEST="W", NORTH="N", SOUTH="S")


def normal(text):
    words = text.upper().split("(")[0].replace(".", "").split()
    return " ".join(SUFFIX.get(w, w) for w in words)


def history():
    return dict(counts=Counter(), total=0, years=[[0, 0] for _ in YEARS])


roads = []
index = defaultdict(list)
for d in csv.DictReader(open("raw/roads.csv")):
    if d["FEATURE_CODE_DESC"] not in ("Local", "Collector", "Major Arterial", "Minor Arterial"):
        continue
    path = json.loads(d["geometry"])["coordinates"]
    name = d["LINEAR_NAME_FULL"]
    if not name or len(path) < 2:
        continue
    ranges = [int(d[k] or 0) for k in ("LOW_NUM_ODD","HIGH_NUM_ODD","LOW_NUM_EVEN","HIGH_NUM_EVEN")]
    road = dict(id=int(d["CENTRELINE_ID"]), name=name, ranges=ranges,
                path=[[round(x,5), round(y,5)] for x,y in path], **history())
    roads.append(road)
    index[normal(name)].append(road)

facilities = {}
addresses = defaultdict(list)
for site in json.load(open("public/facilities.json")):
    key = "P" + site["number"]
    facilities[key] = history()
    addresses[normal(site["name"])].append(key)


@lru_cache(maxsize=300000)
def locate(address):
    match = re.fullmatch(r"(\d+) (.+)", normal(address))
    if not match:
        return None
    n = int(match[1])
    i = 0 if n % 2 else 2
    hits = [r for r in index.get(match[2], ()) if 0 < r["ranges"][i] <= n <= r["ranges"][i+1]]
    return hits[0] if len(hits) == 1 else None


# Explicit failure-to-pay or activate a machine. Exclude generic property tickets.
NONPAYMENT = {
    "PARK MACHINE-REQD FEE NOT PAID", "PARKING MACH-NOT USED/NO FEE",
    "MOBILE ZONE - REQ FEE NOT PAID", "PARK-FAIL TO ACTIVATE MACHINE",
    "PARK-FAIL TO ACTIVATE METER", "PARK - METER NOT USED",
    "PARK FAIL TO DEPOSIT FEE METER",
}
events = gzip.open("raw/nonpayment.csv.gz", "wt", compresslevel=2)
event_writer = csv.writer(events)
event_writer.writerow(["street_id", "date", "minute"])
# Each bit records whether this weekday/hour had matches in one of the four years.
year_masks = defaultdict(lambda: bytearray(168))
machines = Counter()
violations = defaultdict(Counter)
report = {}
locations = {r["id"]: r for r in roads}
locations.update(facilities)
export = gzip.open("raw/location-days.csv.gz", "wt", compresslevel=3)
writer = csv.writer(export)
writer.writerow(["location_id", "date", "ticket_count"])
for y in YEARS:
    stats = Counter()
    daily = Counter()
    calendar_days = {}
    file = "raw/tickets.zip" if y == 2025 else f"raw/{y}.zip"
    with zipfile.ZipFile(file) as archive:
        for filename in archive.namelist():
            if not filename.lower().endswith(".csv") or "__MACOSX" in filename:
                continue
            rows = csv.reader(io.TextIOWrapper(archive.open(filename), encoding="latin1"))
            for row in rows:
                if len(row)<2 or row[1].lower()=="date_of_infraction":
                    continue
                if len(row) != 11 or not row[1].isdigit():
                    stats["malformed"] += 1
                    continue
                _, day, _, desc, _, time, where, address, cross, other, _ = row
                if day not in calendar_days:
                    date = dt.datetime.strptime(day, "%Y%m%d").date()
                    if date.year != y:
                        stats["outside_year"] += 1
                        continue
                    calendar_days[day] = (date.isoweekday() % 7) * 24
                stats["records"] += 1
                if (not time.isdigit() or len(time)>4 or int(time)>2359 or int(time)%100>=60
                        or cross.strip() or other.strip()):
                    continue
                where = where.strip()
                if desc == "PARK ON MUNICIPAL PROPERTY":
                    keys = addresses.get(normal(address), ())
                    if where not in ("AT","") or len(keys) != 1:
                        continue
                    key = keys[0]
                    record = facilities[key]
                    stats["facility"] += 1
                else:
                    if where not in ("NR","OPP","AT") or re.search("PRIVATE|LOT|GARAGE|FACILITY|PROPERTY|FIRE ROUTE",desc):
                        continue
                    stats["street_candidates"] += 1
                    record = locate(address)
                    if not record:
                        continue
                    key = record["id"]
                    stats["street"] += 1
                    if desc in ("PARK MACHINE-REQD FEE NOT PAID","PARK-FAIL TO ACTIVATE MACHINE"):
                        machines[key] += 1
                    if desc.strip() in NONPAYMENT:
                        event_writer.writerow([key, day, int(time)//100*60 + int(time)%100])
                    year_masks[key][calendar_days[day]+int(time)//100] |= 1 << (y-YEARS.start)
                    violations[key][desc] += 1
                record["counts"][calendar_days[day]+int(time)//100] += 1
                record["total"] += 1
                daily[key,day] += 1
    if len(calendar_days) != 365 + calendar.isleap(y):
        raise ValueError(f"Incomplete {y}: {len(calendar_days)} days")
    for (key,day), count in daily.items():
        annual = locations[key]["years"][y-YEARS.start]
        annual[0] += count
        annual[1] += 1
        writer.writerow([key,day,count])
    stats["days"] = len(calendar_days)
    report[y] = stats
    print(y, stats, flush=True)
export.close()
events.close()
for road in roads:
    top = violations[road["id"]].most_common(1)
    road["top"] = top[0][0] if top else ""
for name, data in [("roads",roads), ("machines",machines), ("properties",facilities), ("coverage",report)]:
    Path(f"public/{name}.json").write_text(json.dumps(data,separators=(",",":")))

# One hex digit per hour, Sunday first. Keep coverage independent of map geometry.
coverage = {r["id"]: "".join(format(mask,"x") for mask in year_masks[r["id"]])
            for r in roads if r["total"] >= 120}
Path("public/score-years.json").write_text(json.dumps(coverage, separators=(",",":")))
