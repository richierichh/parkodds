"""Refresh supported Green P rate schedules from public facility pages."""
import json
import re
import time
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path
from urllib.request import urlopen


class Listing(HTMLParser):
    def __init__(self):
        super().__init__()
        self.parts = []

    def handle_data(self, data):
        self.parts.append(data)


def refresh():
    output = Path("public/rates.json")
    rates = json.loads(output.read_text()) if output.exists() else {}
    today = datetime.now(timezone.utc).date().isoformat()
    previous_count = len(rates)
    updated = failures = 0
    for facility in json.loads(Path("public/facilities.json").read_text()):
        key = facility["number"]
        try:
            with urlopen(facility["url"], timeout=10) as response:
                page = Listing()
                page.feed(response.read().decode("utf-8"))
            text = " ".join(page.parts)
            if not re.search(r"rate\s+information", text, re.I):
                raise ValueError("No rate section")
        except (OSError, ValueError) as error:
            print(key, error)
            failures += 1
            if failures >= 8:
                raise SystemExit("Repeated listing failures. Preserving previous snapshot.")
        else:
            failures = 0
            result = parse(text, key)
            if result:
                rates[key] = dict(result, checked=today)
                updated += 1
            else:
                rates.pop(key, None)
                print(key, "Unsupported schedule")
        time.sleep(1)
    if not updated or len(rates) < previous_count * .7:
        raise SystemExit("Insufficient coverage. Check listing format.")
    output.write_text(json.dumps(rates, indent=2, sort_keys=True) + "\n")
    print(updated, "rates updated")


MONEY = r"\$(\d+(?:\.\d{1,2})?)"
LIMIT = r"(?:no(?:day|night)?maximum|" + MONEY + ")"
DAY = r"daymaximum\(7am-6pm\):" + LIMIT
NIGHT = r"nightmaximum\(6pm-7am\):" + LIMIT


def cents(value):
    return round(float(value) * 100) if value else None


def parse(text, key):
    text = re.sub(r"[\s#]+", "", text.lower().replace("–", "-").replace("—", "-"))
    if not re.search(r"carpark0*" + re.escape(key) + r"(?!\d)", text):
        return None
    body = re.split(r"unless|monthlypermitinformation|carparkmapschematic|electricvehiclecharging", text.partition("rateinformation")[2])[0]
    event = re.search(r"(?:special)?eventrates?(?:\(whenineffect\))?:\$\d+(?:\.\d+)?(?:atentry)?$", body)
    if event:
        body = body[:event.start()]
    body = re.sub(r"(?:nomonthlypermitoptionatthislocation|pleasenote:therearenoelevatorsatthisfacility)$", "", body)
    body = body.replace("mondayto", "monday-").replace("friday:", "friday").replace("sunday:", "sunday")
    body = body.replace("weekendrate:", "weekendrates:").replace("saturday-sundayrate:", "weekendrates:")
    body = body.replace("nightmaximum:", "nightmaximum(6pm-7am):")
    base = re.match(MONEY + r"/halfhourmonday-(sunday|friday)(?:&holidays)?", body)
    if not base or not cents(base[1]):
        return None
    half = cents(base[1])
    body = body[base.end():]
    result = dict(start=420, end=1080)
    if event:
        result["event"] = True
    rolling = re.fullmatch(r"maximum\(any12hrperiod\):" + MONEY, body)
    if rolling and base[2] == "sunday":
        terms = dict(half=half, day=None, night=None)
        return dict(result, weekday=terms, weekend=terms, stayCap=cents(rolling[1]))
    # Some seven-day schedules publish different, but complementary, boundaries.
    if base[2] == "sunday":
        daily = re.fullmatch(
            r"daymaximum\(([1-9]|1[01])am-([1-9]|1[01])pm\):" + LIMIT +
            r"nightmaximum\(\2pm-\1am\):" + LIMIT, body)
        if daily:
            terms = dict(half=half, day=cents(daily[3]), night=cents(daily[4]))
            return dict(start=int(daily[1])*60, end=(12+int(daily[2]))*60,
                        weekday=terms, weekend=terms, **({"event": True} if event else {}))
    standard = re.match(DAY + NIGHT, body)
    if not standard:
        return None
    weekday = dict(half=half, day=cents(standard[1]), night=cents(standard[2]))
    weekend = weekday.copy()
    tail = body[standard.end():]
    if base[2] == "friday":
        separate = re.fullmatch("saturday" + DAY + NIGHT + "sunday" + DAY + NIGHT, tail)
        combined = re.fullmatch(
            r"(?:sat/sun/holidays|saturday-sunday|weekendrates:|saturday&sunday)"
            r"(?:halfhour:" + MONEY + r")?daymaximum(?:\(7am-6pm\))?:"
            + LIMIT + "(?:saturday)?" + NIGHT + "(?:sunday" + NIGHT + ")?",
            tail,
        )
        if separate:
            weekend.update(day=cents(separate[1]), night=cents(separate[2]))
            result["sunday"] = dict(half=half, day=cents(separate[3]), night=cents(separate[4]))
        elif combined:
            weekend.update(half=cents(combined[1]) or half, day=cents(combined[2]), night=cents(combined[3]))
            if "sundaynight" in tail:
                result["sunday"] = dict(weekend, night=cents(combined[4]))
        else:
            return None
    elif tail:
        special = re.fullmatch(r"saturday&sundayspecial\(eachhalfhourforthefirsthour\.normalratesthereafter\):" + MONEY, tail)
        discount = re.fullmatch(r"1/2hourrate\(weekend\):" + MONEY, tail)
        if special:
            result["firstHour"] = cents(special[1])
        elif discount:
            weekend["half"] = cents(discount[1])
        else:
            return None
    return dict(result, weekday=weekday, weekend=weekend)


if __name__ == "__main__":
    refresh()
