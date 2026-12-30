"""Build city meter inventories and April 2025 street-level ticket profiles."""
import csv, json, re, subprocess, sys
from pathlib import Path
from collections import Counter, defaultdict
from datetime import date, datetime, timedelta

from urllib.parse import urlencode

csv.field_size_limit(5_000_000)

cache = Path("raw/us")
cache.mkdir(parents=True, exist_ok=True)

def rows(city, dataset, file, **params):
    domain = "sf.gov" if city == "sf" else "cityofnewyork.us"
    path = cache / (city + file + ".csv")
    refresh = "--refresh" in sys.argv and file in {"policy", "blocks", "meters", "garages", "facilities"}
    if refresh or not path.exists():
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

def meter_tickets(city):
    sf = city == "sf"
    field = "citation_issued_datetime" if sf else "issue_date"
    category = ("violation in ('TRC7.2.23A','TRC7.2.23B')" if sf else
                "issuing_agency != 'V' and violation_code in (37,38)")
    return rows(city, "ab4h-6ztd" if sf else "m5vz-tzqv", "meterTickets",
        select=("citation_location,citation_issued_datetime" if sf else
                "violation_county,street_name,issue_date,violation_time"),
        where=f"{field} >= '2025-04-01' and {field} < '2025-05-01' and {category}",
        limit=300000)

def facilities(city):
    sf = city == "sf"
    source = (rows(city, "vqzx-t7c4", "facilities", limit=500) if sf else
        rows(city, "w7w3-xahh", "garages", limit=10000,
             select="license_nbr,detail,address_building,address_street_name,address_borough,latitude,longitude",
             where="business_category='Garage & Parking Lot' and license_status in ('Active','Ready for Renewal')"))
    for row in source:
        if sf:
            x, y = row["main_entrance_long"], row["main_entrance_lat"]
            name = row["facility_name"] + " · " + row["street_address"]
            kind = "garage" if row["facility_type"] == "G" else "surface"
            capacity, number = row["capacity"], row["osp_id"]
        else:
            x, y = row["longitude"], row["latitude"]
            name = " ".join((row["address_building"]+" "+row["address_street_name"]).split())
            name += " · " + row["address_borough"]
            match = re.search(r"Vehicle Capacity: (\d+)", row["detail"])
            capacity, number = match[1] if match else "", row["license_nbr"]
            # NYC issues one combined licence for both types.
            kind = "garage"
        if not x or not y:
            continue
        x, y = round(float(x), 6), round(float(y), 6)
        if not ((-122.53 < x < -122.35 and 37.7 < y < 37.82) if sf else
                (-74.3 < x < -73.68 and 40.48 < y < 40.93)):
            continue
        yield dict(kind=kind, name=name, point=[x,y], number="facility-"+number, capacity=capacity)

def ny_policy(row):
    # Passenger rates only. Skip ambiguous schedules and special billing rules.
    limit = re.fullmatch(r"(\d+) Hours?", row["all_vehicl"])
    rate = row["all_vehi_2"]
    if not limit or not re.fullmatch(
        r"\$[\d.]+ (?:per Hour|1st Hour(?: / \$[\d.]+ 2nd Hour(?: / \$[\d.]+ (?:3rd Hour|Add'l Hours))?)?)", rate):
        return []
    prices = [round(float(n)*100) for n in re.findall(r"\$([\d.]+)", rate)]
    if len(prices) < int(limit[1]) and not ("per Hour" in rate or "Add'l" in rate):
        return []
    days = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"]
    def minutes(t):
        d = datetime.strptime(t, "%I:%M %p" if ":" in t else "%I %p")
        return d.hour * 60 + d.minute
    windows = []
    for span in row["all_vehi_1"].split(", "):
        match = re.fullmatch(r"([A-Za-z]+)(?:-([A-Za-z]+))? ([0-9:]+ [AP]M)-([0-9:]+ [AP]M)", span)
        if not match or match[1] not in days or (match[2] and match[2] not in days):
            return []
        for day in range(days.index(match[1]), days.index(match[2] or match[1])+1):
            windows.append([day, minutes(match[3]), minutes(match[4]) or 1440, int(limit[1])*60, *prices])
    return windows

def sf_policies():
    today = date.today()
    policies = defaultdict(list)
    # Only retain standard operating periods in force throughout the scheduling horizon.
    for r in rows("sf","qq7v-hds4","policy",limit=1000000,
            select="postid,dayofweek,starttime,endtime,hourlyrate,timelimitminutes",
            where=f"scheduletype='OP' AND enddate>'{today+timedelta(days=32)}' AND startdate<'{today}'"):
        if not r["hourlyrate"] or not r["timelimitminutes"]:
            continue
        day = ["Su","Mo","Tu","We","Th","Fr","Sa"].index(r["dayofweek"])
        start,end = [int(t.split(":")[0])*60+int(t.split(":")[1]) for t in (r["starttime"],r["endtime"])]
        policies[r["postid"]].append([day,start,end,int(r["timelimitminutes"]),round(float(r["hourlyrate"])*100)])
    return policies

def simplify(points):
    # Keep curb geometry within roughly half a metre of the source line.
    x, y = points[0]
    dx, dy = points[-1][0]-x, points[-1][1]-y
    length = dx*dx + dy*dy
    best, split = 0.000004**2, None
    for i, (a,b) in enumerate(points[1:-1], 1):
        t = max(0, min(1, ((a-x)*dx+(b-y)*dy)/length)) if length else 0
        distance = (a-x-t*dx)**2 + (b-y-t*dy)**2
        if distance > best:
            best, split = distance, i
    if split is None:
        return [points[0],points[-1]]
    return simplify(points[:split+1])[:-1] + simplify(points[split:])

def lines(wkt):
    for part in re.findall(r"\(([^()]+)\)", wkt):
        points = [[round(float(n),6) for n in xy.split()] for xy in part.split(",")]
        yield simplify(points)

def build(city):
    sf = city == "sf"
    blocks = {r["cnn" if sf else "pay_by_cel"]: r
              for r in rows(city, "3psu-pn9h" if sf else "e7yp-wx55", "blocks", limit=50000)
              if not sf or r["active"] == "true"}
    prices = sf_policies() if sf else {k:ny_policy(r) for k,r in blocks.items()}
    paths, policies, indices = {}, [], {}
    lots = defaultdict(list)
    meters, profiles = [], defaultdict(Counter)
    for r in rows(city,"8vzz-qzz9" if sf else "693u-uax6","meters",limit=100000):
        if not sf and r["facility"] == "Off Street" and r["status"] == "Active":
            if r["parking_facility_name"] and r["long"] and r["lat"]:
                lots[r["parking_facility_name"]].append([float(r["long"]),float(r["lat"])])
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
        block = r["street_seg_ctrln_id" if sf else "pay_by_cell_number"]
        if block and block in blocks and block not in paths:
            paths[block] = list(lines(blocks[block]["line" if sf else "the_geom"]))
        windows = prices.get(code if sf else block, [])
        if sf and r["cap_color"] not in ("Grey", "Green"):
            windows = []
        policy = tuple(sorted(map(tuple, windows)))
        if policy not in indices:
            indices[policy] = len(policies)
            policies.append(policy)
        meters.append([round(float(x),6),round(float(y),6),address,area,code,info,key,block,indices[policy]])
    sites = list(facilities(city))
    for name, points in lots.items():
        point = [round(sum(axis)/len(points),6) for axis in zip(*points)]
        sites.append(dict(kind="surface", name=name, number="lot-"+name, point=point))
    def parse(r):
        if sf:
            stamp = r["citation_issued_datetime"]
            minute = int(stamp[11:13])*60 + int(stamp[14:16])
            street = re.fullmatch(r"\d+\s+(.+)",r["citation_location"].strip())
            if not street:
                return None
            key = normalize(street[1])
        else:
            stamp = r["issue_date"]
            t = r["violation_time"]
            if not re.fullmatch(r"(0[1-9]|1[0-2])[0-5]\d[AP]",t):
                return None
            minute = (int(t[:2])%12 + 12*(t[-1]=="P"))*60 + int(t[2:4])
            key = boroughs.get(r["violation_county"].upper(),"")+" / "+normalize(r["street_name"])
        if key in profiles:
            return key, date.fromisoformat(stamp[:10]), minute
    for r in tickets(city):
        record = parse(r)
        if record:
            key, day, minute = record
            profiles[key][day.weekday()*24+minute//60] += 1
    activity = defaultdict(list)
    for r in meter_tickets(city):
        record = parse(r)
        if record:
            key, day, minute = record
            activity[key].append((day.day-1)*1440 + minute)
    for counts in activity.values():
        counts.sort()
    rate_file = cache / ("sfpolicy.csv" if sf else "nyblocks.csv")
    checked = date.fromtimestamp(rate_file.stat().st_mtime)
    print(city, len(sites), "facilities", len(paths), "blocks", len(activity), "meter profiles",
          sum(bool(policies[m[-1]]) for m in meters), "priced meters")
    print(city,len(meters),len(profiles),sum(map(bool,profiles.values())),sum(sum(p.values()) for p in profiles.values()))
    Path("public/"+city+".json").write_text(json.dumps(dict(meters=meters,profiles=profiles,
        activity=activity,paths=paths,policies=policies,facilities=sites,checked=checked.isoformat()),separators=(",",":")))

if __name__ == "__main__":
    for city in ["ny","sf"]:
        build(city)
