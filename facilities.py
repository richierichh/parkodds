"""Export location metadata only, omitting stale rates and hours."""
import json
from pathlib import Path
from urllib.request import urlretrieve

source = Path("raw/green.json")
if not source.exists():
    source.parent.mkdir(exist_ok=True)
    urlretrieve("https://ckan0.cf.opendata.inter.prod-toronto.ca/dataset/b66466c3-69c8-4825-9c8b-04b270069193/resource/8549d588-30b0-482e-b872-b21beefdda22/download/green-p-parking-2019.json", source)
facilities = []
for item in json.loads(source.read_text())["carparks"]:
    facilities.append(dict(
        kind=item["carpark_type"], number=item["id"],
        name=item["address"].split(" - ")[0].strip(),
        point=[float(item["lng"]), float(item["lat"])],
        capacity=item["capacity"], url=item["slug"],
    ))
Path("public/facilities.json").write_text(json.dumps(facilities, indent=2))
