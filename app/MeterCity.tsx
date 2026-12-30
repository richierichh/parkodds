"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { Map, NavigationControl, setWorkerUrl } from "maplibre-gl";
import { Search, Navigation, ChevronDown, X } from "lucide-react";
import { rank } from "./activity";
import ParkingSheet from "./ParkingSheet";
const colors = ["#219476", "#d58a2b", "#dd6050", "#b2bfcd"];
const band = (n: number | null) =>
  n === null ? 3 : n < 34 ? 0 : n < 67 ? 1 : 2;

const cities = {
  "New York": {
    id: "ny",
    center: [-73.989, 40.742],
    zone: "America/New_York",
    source: "https://data.cityofnewyork.us/d/m5vz-tzqv",
    inventory: "https://data.cityofnewyork.us/d/693u-uax6",
  },
  "San Francisco": {
    id: "sf",
    center: [-122.411, 37.786],
    zone: "America/Los_Angeles",
    source: "https://data.sf.gov/d/ab4h-6ztd",
    inventory: "https://data.sf.gov/d/8vzz-qzz9",
  },
} as const;
export type City = "Toronto" | keyof typeof cities;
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
        {["Toronto", ...Object.keys(cities)].map((name) => (
          <option key={name}>{name}</option>
        ))}
      </select>
    </label>
  );
}

type Meter = [number, number, string, string, string, string, string];
type Inventory = {
  meters: Meter[];
  profiles: Record<string, Record<number, number>>;
};
const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const periods = [
  "12–4 AM",
  "4–8 AM",
  "8 AM–noon",
  "Noon–4 PM",
  "4–8 PM",
  "8 PM–midnight",
];
const normalize = (s: string) =>
  s
    .toLowerCase()
    .replace(/(\d+)(st|nd|rd|th)\b/g, "$1")
    .replace(/\bstreet\b/g, "st")
    .replace(/\bavenue\b/g, "ave");

export default function MeterCity({
  city,
  picker,
}: {
  city: keyof typeof cities;
  picker: React.ReactNode;
}) {
  const config = cities[city];
  const host = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<Map>();
  const [data, setData] = useState<Inventory>();
  const [selected, select] = useState<number>();
  const [query, type] = useState("");
  const [message, say] = useState("Loading parking meters…");
  const [day, setDay] = useState(0);
  const [period, setPeriod] = useState(0);
  useEffect(() => {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: config.zone,
      weekday: "short",
      hour: "numeric",
      hourCycle: "h23",
    }).formatToParts();
    setDay(days.indexOf(parts.find((p) => p.type === "weekday")!.value));
    setPeriod(
      Math.floor(Number(parts.find((p) => p.type === "hour")!.value) / 4),
    );
    const controller = new AbortController();
    fetch("/" + config.id + ".json", { signal: controller.signal })
      .then((r) => {
        if (!r.ok) throw new Error("Meter data unavailable");
        return r.json();
      })
      .then((d) => {
        setData(d);
        say("");
      })
      .catch(() => {
        if (!controller.signal.aborted)
          say("Meter data unavailable. Reload to retry.");
      });
    setWorkerUrl("/maplibre-gl-worker.mjs");
    const m = new Map({
      container: host.current!,
      attributionControl: { compact: false },
      center: [...config.center],
      zoom: 14,
      style: {
        version: 8,
        sources: {
          osm: {
            type: "raster",
            tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
            tileSize: 256,
            maxzoom: 19,
            attribution:
              '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
          },
        },
        layers: [
          {
            id: "base",
            type: "raster",
            source: "osm",
            paint: { "raster-saturation": -0.75, "raster-opacity": 0.66 },
          },
        ],
      },
    });
    m.addControl(new NavigationControl());
    m.on("load", () => {
      m.addSource("meters", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
      m.addLayer({
        id: "meters",
        type: "circle",
        source: "meters",
        paint: {
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 11, 2, 16, 7],
          "circle-color": ["get", "color"],
          "circle-stroke-color": "white",
          "circle-stroke-width": 1,
        },
      });
      m.addLayer({
        id: "chosen",
        type: "circle",
        source: "meters",
        filter: ["==", ["id"], -1],
        paint: {
          "circle-radius": 10,
          "circle-color": "transparent",
          "circle-stroke-color": "#123862",
          "circle-stroke-width": 3,
        },
      });
      m.on("click", "meters", (e) => choose(Number(e.features![0].id)));
      m.on("mouseenter", "meters", () => {
        m.getCanvas().style.cursor = "pointer";
      });
      m.on("mouseleave", "meters", () => {
        m.getCanvas().style.cursor = "";
      });
      setMap(m);
    });
    return () => {
      controller.abort();
      m.remove();
    };
  }, [config]);

  const scores = useMemo(() => {
    const counts = Object.entries(data?.profiles ?? {}).map(
      ([key, profile]) => {
        let count = 0;
        for (let h = 0; h < 4; h++)
          count += profile[day * 24 + period * 4 + h] ?? 0;
        return { key, count };
      },
    );
    const sorted = counts
      .map((x) => x.count)
      .filter((n) => n >= 3)
      .sort((a, b) => a - b);
    return Object.fromEntries(
      counts.map(({ key, count }) => [
        key,
        {
          count,
          score: count >= 3 && sorted.length >= 20 ? rank(sorted, count) : null,
        },
      ]),
    );
  }, [day, period, data]);
  useEffect(() => {
    if (!map || !data) return;
    map.getSource<import("maplibre-gl").GeoJSONSource>("meters")!.setData({
      type: "FeatureCollection",
      features: data.meters.map(([x, y, , , , , key], id) => ({
        type: "Feature",
        id,
        geometry: { type: "Point", coordinates: [x, y] },
        properties: { color: colors[band(scores[key].score)] },
      })),
    });
  }, [map, data, scores]);
  const meter = selected === undefined ? undefined : data?.meters[selected];
  useEffect(() => {
    if (!map) return;
    map.setFilter("chosen", ["==", ["id"], selected ?? -1]);
    if (meter)
      map.easeTo({
        center: [meter[0], meter[1]],
        zoom: Math.max(16, map.getZoom()),
        offset: innerWidth <= 760 ? [0, -innerHeight * 0.12] : [195, 0],
      });
  }, [meter, map, selected]);
  const searchIndex = useMemo(
    () =>
      data?.meters.map((m) => normalize([m[2], m[3], m[4], m[6]].join(" "))) ??
      [],
    [data],
  );
  const input = normalize(query.trim());
  const terms = input.split(/\s+/);
  const matches: number[] = [];
  const secondary: number[] = [];
  if (input && data) {
    for (let i = 0; i < searchIndex.length && matches.length < 8; i++) {
      if (!terms.every((t) => searchIndex[i].includes(t))) continue;
      const meter = data.meters[i];
      const street = normalize(meter[6].split(" / ").at(-1)!);
      if (
        street.startsWith(input) ||
        meter[4] === input ||
        normalize(meter[2].split(" · ")[0]).startsWith(input)
      ) {
        matches.push(i);
      } else if (secondary.length < 8) secondary.push(i);
    }
    matches.push(...secondary.slice(0, 8 - matches.length));
  }
  function choose(i: number) {
    select(i);
    type("");
    say("");
  }
  function locate() {
    type("");
    if (!data || !navigator.geolocation) return say("Location unavailable.");
    say("Finding your location…");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        let best = 2000,
          index = -1;
        data.meters.forEach(([x, y], i) => {
          const d = Math.hypot(
            (x - coords.longitude) * 86000,
            (y - coords.latitude) * 111000,
          );
          if (d < best) {
            best = d;
            index = i;
          }
        });
        if (index < 0) say("No mapped meter within 2 km. Check your city.");
        else choose(index);
      },
      () => say("Location unavailable. Search a street instead."),
      { timeout: 10000 },
    );
  }
  const result = meter && scores[meter[6]];
  return (
    <main className="us">
      <div id="map" ref={host} />
      <header>
        <div className="brand">
          <span className="wordmark pin street">P</span>
          <span className="brand-name">Park Odds</span>
          {picker}
        </div>
        <div className="search">
          <Search size={20} />
          <input
            aria-label="Street or meter number"
            placeholder="Street or meter"
            value={query}
            onChange={(e) => type(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && matches.length) choose(matches[0]);
              if (e.key === "Escape") type("");
            }}
          />
          <button aria-label="Nearest meter" disabled={!data} onClick={locate}>
            <Navigation
              size={20}
              fill="currentColor"
              strokeWidth={1.7}
              aria-hidden="true"
            />
          </button>
        </div>
        {query.trim() && data ? (
          <aside>
            {matches.length
              ? matches.map((i) => {
                  const m = data.meters[i];
                  return (
                    <button key={i} onClick={() => choose(i)}>
                      {m[2]} · {m[3]} #{m[4]}
                    </button>
                  );
                })
              : "No matching meters"}
          </aside>
        ) : (
          message && <aside role="status">{message}</aside>
        )}
      </header>
      <ParkingSheet
        key={selected}
        label="Street ticket activity"
        title={meter ? meter[2] : "Metered parking"}
      >
        <div className="title">
          {meter ? meter[2] : "Metered parking"}
          {meter && (
            <button aria-label="Close meter" onClick={() => select(undefined)}>
              <X />
            </button>
          )}
        </div>
        {meter ? (
          <p>
            {meter[3]} · Meter #{meter[4]}
            <br />
            {meter[5]}
          </p>
        ) : (
          <p>Select a meter to see ticket activity along its street.</p>
        )}
        <div className="fields">
          <select
            aria-label="Local weekday"
            value={day}
            onChange={(e) => setDay(+e.target.value)}
          >
            {days.map((d, i) => (
              <option key={d} value={i}>
                {d}
              </option>
            ))}
          </select>
          <select
            aria-label="Local time"
            value={period}
            onChange={(e) => setPeriod(+e.target.value)}
          >
            {periods.map((d, i) => (
              <option key={d} value={i}>
                {d}
              </option>
            ))}
          </select>
        </div>
        {result && (
          <article className={"score level-" + band(result.score)}>
            <b>
              {result.score ?? "—"}
              <small>/100</small>
            </b>
            <div>
              <strong>
                {result.score === null ? "Insufficient data" : "Street rank"}
              </strong>
              <br />
              {result.count} matched tickets · April 2025
            </div>
          </article>
        )}
        <div className="meter-key">
          {["Lower", "Moderate", "Higher", "No rank"].map((s, i) => (
            <span key={s}>
              <i style={{ background: colors[i] }} />
              {s}
            </span>
          ))}
        </div>
        <p>
          April 2025 · Local time · Entire street
          {city === "New York" ? " within borough" : ""}. Longer streets can
          rank higher. Follow posted signs.
        </p>
        <details>
          <summary>Coverage and sources</summary>
          Ranks compare streets with at least three matched tickets in this
          window. Street names may be incomplete. Counts don’t indicate
          individual odds or parking availability. Toronto price and payment
          estimates are unavailable here. <a href={config.source}>
            Tickets
          </a> · <a href={config.inventory}>Meters</a>
        </details>
      </ParkingSheet>
    </main>
  );
}
