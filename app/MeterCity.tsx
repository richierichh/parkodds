import { useState } from "react";
import { ChevronDown, Info } from "lucide-react";
import { ActivityDial } from "./Guide";
import { HourlyChart } from "./Frequency";
import { levels, unknown } from "./payment";
import type { Spot } from "./parking";
import type { MeterData, meterScores } from "./meters";

export const cities = {
  Toronto: { id: "to", center: [-79.3802, 43.6561], zone: "America/Toronto" },
  "New York": {
    id: "ny",
    center: [-73.989, 40.742],
    zone: "America/New_York",
    facilities: "https://data.cityofnewyork.us/d/w7w3-xahh",
    rates: "https://data.cityofnewyork.us/d/e7yp-wx55",
    source: "https://data.cityofnewyork.us/d/m5vz-tzqv",
    inventory: "https://data.cityofnewyork.us/d/693u-uax6",
  },
  "San Francisco": {
    id: "sf",
    center: [-122.411, 37.786],
    zone: "America/Los_Angeles",
    facilities: "https://data.sf.gov/d/vqzx-t7c4",
    rates: "https://data.sf.gov/d/qq7v-hds4",
    source: "https://data.sf.gov/d/ab4h-6ztd",
    inventory: "https://data.sf.gov/d/8vzz-qzz9",
  },
} as const;
export type City = keyof typeof cities;
export function CityPicker({
  city,
  change,
}: {
  city: City;
  change: (city: City) => void;
}) {
  return (
    <label className="city-picker">
      <span aria-hidden="true">{city}</span>
      <ChevronDown size={14} aria-hidden="true" />
      <select
        className="city"
        aria-label="City"
        value={city}
        onChange={(e) => change(e.target.value as City)}
      >
        {Object.keys(cities).map((name) => (
          <option key={name}>{name}</option>
        ))}
      </select>
    </label>
  );
}

type USCity = Exclude<City, "Toronto">;

export function MeterGuide({
  city,
  spot,
  scores,
  timed,
}: {
  city: USCity;
  spot: Spot;
  scores: ReturnType<typeof meterScores>;
  timed: boolean;
}) {
  const meter = spot.meter;
  if (!meter)
    return (
      <div className="guide recommendation">
        <strong>
          {spot.capacity
            ? spot.capacity + " listed spaces"
            : "Capacity unavailable"}
        </strong>
        <p>
          Street ticket history excludes facilities. Check posted rates and
          entry requirements.
        </p>
        <a
          href={
            spot.kind === "surface" && city === "New York"
              ? cities[city].inventory
              : cities[city].facilities
          }
        >
          Facility inventory ↗
        </a>
      </div>
    );
  const tier = scores.tiers[meter.id];
  const level = levels[tier] ?? unknown;
  const result = scores.results[meter.id];
  return (
    <div
      className="activity"
      aria-live="polite"
      style={{ "--activity": level.color } as React.CSSProperties}
    >
      <div className="activity-head">
        <div>
          <div className="scope">Meter ticket frequency</div>
          <strong className={tier < 0 ? "unrated" : undefined}>
            {tier < 0 ? "Insufficient data" : level.name}
          </strong>
          <div className="scope">
            Entire street{city === "New York" ? " in borough" : ""} · April 2025
          </div>
        </div>
        <ActivityDial tier={tier} />
      </div>
      <dl className="evidence">
        <div>
          <dt>Tickets</dt>
          <dd>{result.tickets.toLocaleString()}</dd>
        </div>
        <div>
          <dt>Days with tickets</dt>
          <dd>
            {result.active} of {result.days}
          </dd>
        </div>
        <div>
          <dt>Street rank</dt>
          <dd>{result.rank == null ? "—" : result.rank + "/100"}</dd>
        </div>
      </dl>
      {timed && (
        <p>
          Same weekday and hours in {city} local time. The sample covers only
          one month.
        </p>
      )}
      <small>
        <Info size={14} />
        Your odds are unknown. Check posted signs.
      </small>
    </div>
  );
}

export function MeterHistory({
  city,
  data,
  street,
}: {
  city: USCity;
  data: MeterData;
  street: string;
}) {
  const [all, setAll] = useState(false);
  const hours = Array<number>(24).fill(0);
  if (all) {
    for (const [hour, count] of Object.entries(data.profiles[street]))
      hours[+hour % 24] += count;
  } else {
    for (const minute of data.activity[street] ?? [])
      hours[Math.floor(minute / 60) % 24]++;
  }
  const total = hours.reduce((a, b) => a + b, 0);
  const config = cities[city];
  return (
    <div className="frequency">
      <div className="scope-tabs" role="group" aria-label="Ticket category">
        <button aria-pressed={!all} onClick={() => setAll(false)}>
          Meter tickets
        </button>
        <button aria-pressed={all} onClick={() => setAll(true)}>
          All violations
        </button>
      </div>
      <div className="scope">{street} · All hours · April 2025</div>
      <strong>{total.toLocaleString()} matched tickets</strong>
      {total > 0 && <HourlyChart key={String(all)} hours={hours} />}
      <footer>
        <details>
          <summary>How it works &amp; sources</summary>
          <p>
            The map ranks streets by{" "}
            {city === "New York"
              ? "expired meter and receipt display"
              : "parking meter"}{" "}
            tickets. At least 20 streets must each have three or more matches in
            the selected period. Longer streets can rank higher. A single month
            gives limited evidence.
          </p>
          <a href={config.source}>Tickets</a> ·{" "}
          <a href={config.inventory}>Meters</a> ·{" "}
          <a href={config.rates}>Rates</a> ·{" "}
          <a href={config.facilities}>Facilities</a>
          {city === "San Francisco" && (
            <>
              {" "}
              · <a href="https://data.sf.gov/d/3psu-pn9h">Streets</a>
            </>
          )}
        </details>
      </footer>
    </div>
  );
}
