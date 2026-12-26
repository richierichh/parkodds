"""Download Toronto City climate observations and Ontario calendar dates."""
import csv
import datetime as dt
import json
from pathlib import Path
from subprocess import run

cache = Path("raw/context")
cache.mkdir(parents=True, exist_ok=True)


def fetch(name, url):
    path = cache / name
    if not path.exists():
        run(["curl", "--retry", "2", "-fsSL", url, "-o", str(path)], check=True)
    return path.read_text(encoding="utf-8-sig")


output = []
for year in range(2022, 2026):
    holidays = json.loads(fetch(f"calendar{year}.json",
        f"https://date.nager.at/api/v3/PublicHolidays/{year}/CA"))
    calendar = {h["date"] for h in holidays if h["global"] or "CA-ON" in (h["counties"] or [])}
    weather = fetch(f"weather{year}.csv",
        "https://climate.weather.gc.ca/climate_data/bulk_data_e.html?"
        f"format=csv&stationID=31688&Year={year}&Month=1&Day=1&timeframe=2&submit=Download+Data")
    for row in csv.DictReader(weather.splitlines()):
        date = row["Date/Time"]
        if row["Climate ID"] != "6158355" or not date.startswith(str(year)):
            raise ValueError(date)
        output.append([date, int(date in calendar), row["Mean Temp (°C)"],
                       row["Total Precip (mm)"], row["Snow on Grnd (cm)"]])
expected = [(dt.date(2022,1,1) + dt.timedelta(days=i)).isoformat() for i in range(1461)]
if [r[0] for r in output] != expected:
    raise ValueError("Incomplete or repeated days")
with open("ml/context.csv", "w", newline="") as stream:
    writer = csv.writer(stream, lineterminator="\n")
    writer.writerow(["date","holiday","temperature_c","precipitation_mm","snow_depth_cm"])
    writer.writerows(output)
