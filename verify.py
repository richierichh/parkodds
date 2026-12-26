"""Validate the published histories against the sparse daily export."""
import collections
import csv
import gzip
import json

roads = json.load(open("public/roads.json"))
properties = json.load(open("public/properties.json"))
report = json.load(open("public/coverage.json"))
entities = {str(r["id"]): r for r in roads}
assert len(entities) == len(roads)
entities.update(properties)
annual = collections.defaultdict(lambda: [0,0])
with gzip.open("raw/location-days.csv.gz", "rt") as data:
    for key, date, count in csv.reader(data):
        if key == "location_id":
            continue
        assert key in entities and int(count)>0
        entry = annual[key, int(date[:4])]
        entry[0] += int(count)
        entry[1] += 1
for key, item in entities.items():
    assert item["total"] == sum(item["counts"].values()) == sum(t for t,d in item["years"])
    for y, pair in enumerate(item["years"], 2022):
        assert pair == annual[key,y]
        assert 0 <= pair[1] <= min(pair[0],report[str(y)]["days"])
for i, stats in enumerate(report.values()):
    assert sum(r["years"][i][0] for r in roads) == stats["street"]
    assert sum(r["years"][i][0] for r in properties.values()) == stats["facility"]
print("Verified",len(entities),"locations")
