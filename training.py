"""Create a time-ordered panel for forecasting weekly *recorded tickets*."""
import csv
import datetime as dt
import gzip
import json
from collections import Counter, defaultdict
from pathlib import Path

start = dt.date(2022, 1, 1)
dates = [start + dt.timedelta(days=i) for i in range(1461)]
index = {date.strftime("%Y%m%d"): i for i, date in enumerate(dates)}
daily = defaultdict(dict)
with gzip.open("raw/location-days.csv.gz", "rt") as stream:
    for row in csv.DictReader(stream):
        daily[row["location_id"]][index[row["date"]]] = int(row["ticket_count"])

kinds = {"P"+r["number"]: r["kind"] for r in json.load(open("public/facilities.json"))}
rows = Counter()
error = Counter()
with gzip.open("raw/weekly.csv.gz", "wt", compresslevel=3) as stream:
    writer = csv.writer(stream)
    writer.writerow(["split","location_id","kind","week_start","prior_7","prior_28",
                     "prior_91","active_days_28","target_tickets"])
    for key, history in daily.items():
        # Do not select locations using full-period totals or future machine labels.
        if sum(history.values()) < 30:
            continue
        counts = [0]
        active = [0]
        for i in range(len(dates)):
            n = history.get(i,0)
            counts.append(counts[-1]+n)
            active.append(active[-1]+int(n>0))
        for i in range(93, len(dates)-6, 7):  # Mondays after 91 days of history
            if counts[i] < 30 or dates[i].year != dates[i+6].year:
                continue
            split = {2024:"validation", 2025:"test"}.get(dates[i].year,"train")
            prior = counts[i]-counts[i-28]
            target = counts[i+7]-counts[i]
            writer.writerow([split,key,kinds.get(key,"street"),dates[i],counts[i]-counts[i-7],
                             prior,counts[i]-counts[i-91],active[i]-active[i-28],target])
            rows[split] += 1
            if split != "test":
                error[split] += abs(target-prior/4)
print("Rows", dict(rows))
print("Validation MAE for the trailing four-week mean",error["validation"]/rows["validation"])
