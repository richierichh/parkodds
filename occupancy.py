"""Join latest Toronto Parking Occupancy quarter by both CP number and civic address."""
import csv
import json
import re
from pathlib import Path
from urllib.request import urlretrieve

source = Path("raw/occ.csv")
if not source.exists():
    source.parent.mkdir(exist_ok=True)
    urlretrieve("https://ckan0.cf.opendata.inter.prod-toronto.ca/datastore/dump/2d1bf001-eebf-4f02-a7d3-a51f8acd884e", source)


def address(text):
    words = re.findall("[A-Z0-9]+",text.split("(")[0].upper())
    aliases = dict(STREET="ST", AVENUE="AVE", BOULEVARD="BLVD", ROAD="RD",
                   DRIVE="DR", EAST="E", WEST="W", NORTH="N", SOUTH="S")
    return [aliases.get(word,word) for word in words]


sites = {s["number"]:address(s["name"]) for s in json.load(open("public/facilities.json"))}
latest = {}
for row in csv.DictReader(source.open()):
    number = row["Car Park Number"].removeprefix("CP")
    if sites.get(number) != address(row["Car Park Location"]):
        continue
    period = row["Year"]+" "+row["Quarter"]
    if period > latest.get(number,{}).get("period",""):
        latest[number] = dict(period=period, spaces=row["Total Available Spaces"],
                              peak=row["Average Daily Peak Occupancy %"])
Path("public/occupancy.json").write_text(json.dumps(latest,indent=2))
print(len(latest))
