"""Build city meter inventories and April 2025 street-level ticket profiles."""
import csv, json, re, subprocess
from pathlib import Path
from collections import Counter, defaultdict
from datetime import date
from urllib.parse import urlencode

cache = Path("raw/us")
cache.mkdir(parents=True, exist_ok=True)

def rows(city, dataset, file, **params):
    domain = "sf.gov" if city == "sf" else "cityofnewyork.us"
    path = cache / (city + file + ".csv")
    if not path.exists():
        query = urlencode({"$"+k:v for k,v in params.items()})
        tmp = path.with_suffix(".part")
        subprocess.run(["curl","--compressed","-fsSL","--retry","3",
            f"https://data.{domain}/resource/{dataset}.csv?{query}", "-o", str(tmp)],check=True)
        tmp.replace(path)
    with path.open() as source:
        count = 0
        for row in csv.DictReader(source):
            count += 1
            yield row
        if not 0 < count < params["limit"]:
            raise ValueError(path)

def tickets(city):
    sf = city == "sf"
    field = "citation_issued_datetime" if sf else "issue_date"
    fields = "citation_location,citation_issued_datetime" if sf else "violation_county,street_name,issue_date,violation_time"
    for start,end in zip([1,8,15,22,29],[8,15,22,29,31]):
        until = f"2025-04-{end:02}" if end < 31 else "2025-05-01"
        where = f"{field} >= '2025-04-{start:02}' and {field} < '{until}'"
        if not sf:
            where += " and issuing_agency != 'V'"
        yield from rows(city,"ab4h-6ztd" if sf else "m5vz-tzqv",str(start),select=fields,where=where,limit=600000)

boroughs = {code:name for name,codes in {
    "Manhattan":"NY MN", "Brooklyn":"K BK KINGS", "Queens":"Q QN QNS",
    "Bronx":"BX BRONX", "Staten Island":"R ST RICH"
}.items() for code in codes.split()}
words = dict(zip("STREET AVENUE ROAD BOULEVARD PLACE DRIVE WEST EAST NORTH SOUTH".split(),
                 "ST AVE RD BLVD PL DR W E N S".split()))

def normalize(name):
    name = re.sub(r"\b0*(\d+)(?:ST|ND|RD|TH)?\b",r"\1",name.upper().replace(".",""))
    return " ".join(words.get(w,w) for w in name.split())

def build(city):
    sf = city == "sf"
    meters, profiles = [], defaultdict(Counter)
    for r in rows(city,"8vzz-qzz9" if sf else "693u-uax6","meters",limit=100000):
        if sf:
            if r["active_meter_flag"] not in ("M","P") or r["on_offstreet_type"] != "ON":
                continue
            name = re.sub("^0(?=[0-9])","",r["street_name"])
            area = r["analysis_neighborhood"]
            address = (r["street_num"]+" "+name).strip()
            code, info = r["post_id"], r["cap_color"]+" cap"
            x,y = r["longitude"],r["latitude"]
        else:
            if r["status"] != "Active" or r["facility"] != "On Street":
                continue
            name,area = r["on_street"],r["borough"]
            address = name+" · "+r["from_street"]+" to "+r["to_street"]
            code,info = r["meter_number"],r["meter_hours"]
            x,y = r["long"],r["lat"]
        if not (name and x and y and code):
            continue
        key = ("" if sf else area+" / ")+normalize(name)
        profiles[key]
        meters.append([round(float(x),6),round(float(y),6),address,area,code,info,key])
    for r in tickets(city):
        if sf:
            stamp = r["citation_issued_datetime"]
            hour = int(stamp[11:13])
            street = re.fullmatch(r"\d+\s+(.+)",r["citation_location"].strip())
            if not street:
                continue
            key = normalize(street[1])
        else:
            stamp = r["issue_date"]
            t = r["violation_time"]
            if not re.fullmatch(r"(0[1-9]|1[0-2])[0-5]\d[AP]",t):
                continue
            hour = int(t[:2])%12 + 12*(t[-1]=="P")
            key = boroughs.get(r["violation_county"].upper(),"")+" / "+normalize(r["street_name"])
        if key in profiles:
            profiles[key][date.fromisoformat(stamp[:10]).weekday()*24+hour] += 1
    print(city,len(meters),len(profiles),sum(map(bool,profiles.values())),sum(sum(p.values()) for p in profiles.values()))
    Path("public/"+city+".json").write_text(json.dumps(dict(meters=meters,profiles=profiles),separators=(",",":")))

if __name__ == "__main__":
    for city in ["ny","sf"]:
        build(city)
