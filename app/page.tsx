"use client";
import Guide from "./Guide";
import { parking, kinds, type Kind, type Spot } from "./parking";
import Frequency, { Capacity } from "./Frequency";
import Insights from "./Insights";
import { useCallback, useEffect, useMemo, useState } from "react";
import { LocateFixed, Search, ChevronUp, ChevronDown, X } from "lucide-react";
import MapView, { colors, band } from "./MapView";
import { analyze, windowHours, type Road } from "./activity";
import { label, distance, search } from "./streets";
const levels = ["Lower", "Moderate", "Higher", "Unknown"];
export default function Home() {
  const [location, locate] = useState<{
    point: [number, number];
    accuracy: number;
  }>();
  const [roads, setRoads] = useState<Road[]>([]);
  const [spot, setSpot] = useState<Spot>();
  const [visible, toggle] = useState<Record<Kind, boolean>>({
    street: true,
    garage: true,
    surface: true,
  });
  const spots = useMemo(
    () => parking(roads).filter((s) => visible[s.kind]),
    [roads, visible],
  );
  const [id, select] = useState<number>();
  const [query, type] = useState("");
  const [choices, offer] = useState<Road[]>([]);
  const [message, say] = useState("Loading Toronto streets…");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [duration, setDuration] = useState(60);
  const [density, setDensity] = useState(false);
  const [expanded, expand] = useState(false);
  useEffect(() => {
    const [d, t] = new Date()
      .toLocaleString("sv-SE", { timeZone: "America/Toronto", hour12: false })
      .split(" ");
    setDate(d);
    setTime(t.slice(0, 5));
    fetch("/roads.json")
      .then((r) => r.json())
      .then((data: Road[]) => {
        setRoads(data);
        say("");
        select(
          data.find((r) => r.id === 10864288)?.id ??
            data.reduce((a, b) => (a.total > b.total ? a : b)).id,
        );
      })
      .catch(() => say("Street data unavailable. Reload to retry."));
  }, []);
  const hours = useMemo(
    () => (date && time ? windowHours(date, time, duration) : []),
    [date, time, duration],
  );
  const results = useMemo(
    () => (hours.length ? analyze(roads, hours) : []),
    [roads, hours],
  );
  const r = results.find((x) => x.id === id);
  const selected = roads.find((x) => x.id === id);
  function choose(road: Road) {
    locate(undefined);
    setSpot(undefined);
    select(road.id);
    type("");
    offer([]);
    say("");
    expand(false);
  }
  function pick(x: number, y: number, accuracy = 0) {
    locate(undefined);
    type("");
    offer([]);
    expand(false);
    setSpot(undefined);
    const nearby = roads
      .map((road) => ({ road, d: distance(road, x, y) }))
      .filter((a) => a.d <= Math.max(22, Math.min(accuracy, 70)))
      .sort((a, b) => a.d - b.d);
    if (nearby.length === 1) choose(nearby[0].road);
    else {
      select(undefined);
      offer(nearby.map((x) => x.road));
    }
    say(
      (accuracy ? "GPS ±" + Math.ceil(accuracy) + " m · " : "") +
        (nearby.length > 1
          ? "Choose your street"
          : nearby.length
            ? ""
            : "No supported street nearby. Try search."),
    );
  }
  const openSpot = useCallback(
    (s: Spot) => {
      locate(undefined);
      setSpot(s);
      type("");
      offer([]);
      say("");
      expand(false);
      let closest = s.road;
      if (!closest) {
        let best = 150;
        for (const road of roads) {
          const d = distance(road, ...s.point);
          if (d < best) {
            best = d;
            closest = road;
          }
        }
      }
      select(closest?.id);
    },
    [roads],
  );
  function gps() {
    if (!navigator.geolocation) return say("GPS unavailable. Try search.");
    say("Finding your location…");
    navigator.geolocation.getCurrentPosition(
      ({ coords: c }) => {
        pick(c.longitude, c.latitude, c.accuracy);
        locate({ point: [c.longitude, c.latitude], accuracy: c.accuracy });
      },
      () => say("Location unavailable. Search or tap a street."),
      { timeout: 10000, enableHighAccuracy: true },
    );
  }
  useEffect(() => {
    const element = document.querySelector("section");
    const update = () =>
      document.documentElement.style.setProperty(
        "--sheet",
        (element?.clientHeight ?? 0) + "px",
      );
    update();
    const observer = new ResizeObserver(update);
    if (element) observer.observe(element);
    return () => observer.disconnect();
  }, [id, spot, !!r]);
  const b = band(r?.score ?? null);
  return (
    <main>
      <MapView
        location={location}
        spots={spots}
        spot={spot}
        openSpot={openSpot}
        onDensity={setDensity}
        roads={results}
        selected={selected}
        pick={pick}
      />
      <header>
        <div className="brand">
          <span aria-hidden="true" className="wordmark">
            P
          </span>
          Park Odds <small>TORONTO</small>
        </div>
        <div className="search">
          <Search />
          <input
            aria-label="Toronto address"
            placeholder="Search address or street"
            value={query}
            onChange={(e) => {
              const q = e.target.value;
              type(q);
              say("");
              offer(q.trim() ? search(roads, q) : []);
            }}
          />
          {query && (
            <button
              aria-label="Clear"
              onClick={() => {
                type("");
                offer([]);
              }}
            >
              <X />
            </button>
          )}
          <button
            aria-pressed={!!location}
            aria-label="Find my location"
            onClick={gps}
          >
            <LocateFixed />
          </button>
        </div>
        {((message && (!location || !selected)) ||
          query ||
          choices.length > 0) && (
          <aside role="status">
            {message ||
              (query && !choices.length ? "No matching street range" : "")}
            {choices.map((c) => (
              <button key={c.id} onClick={() => choose(c)}>
                {label(c)}
              </button>
            ))}
          </aside>
        )}
      </header>
      <nav>
        <div className="parking-key">
          {(Object.keys(kinds) as Kind[]).map((k) => (
            <button
              key={k}
              aria-pressed={visible[k]}
              onClick={() => {
                toggle({ ...visible, [k]: !visible[k] });
                if (spot?.kind === k) setSpot(undefined);
              }}
            >
              <span aria-hidden="true" className={"badge " + k}>
                {k === "garage" ? "PG" : k === "surface" ? "PL" : "P"}
              </span>
              {kinds[k]}
            </button>
          ))}
        </div>
        {density
          ? "Ticket density · Zoom in for parking icons"
          : levels.map((l, i) => (
              <span key={l}>
                <i style={{ background: colors[i] }} />
                {l}
              </span>
            ))}
      </nav>
      {spot && !r && (
        <section key={spot?.name ?? id}>
          <strong>{spot.name}</strong>
          <ParkingInfo spot={spot} />
          <Guide
            key={JSON.stringify([
              spot?.kind,
              spot?.number,
              undefined,
              date,
              time,
              duration,
            ])}
            spot={spot}
            street={undefined}
            date={date}
            time={time}
            duration={duration}
          />
          <Frequency spot={spot} hours={hours} />
          <p>No nearby street score available.</p>
        </section>
      )}
      {r && (
        <section key={spot?.name ?? id}>
          <button
            className="title"
            onClick={() => expand(!expanded)}
            aria-expanded={expanded}
          >
            <strong>
              {spot?.name ?? label(r)}
              {location && (
                <small> GPS ±{Math.ceil(location.accuracy)} m</small>
              )}
            </strong>
            {expanded ? <ChevronDown /> : <ChevronUp />}
          </button>
          {spot && <ParkingInfo spot={spot} />}
          <div className="fields">
            <label>
              Toronto date
              <input
                type="date"
                value={date}
                onChange={(e) => e.target.value && setDate(e.target.value)}
              />
            </label>
            <label>
              Start
              <input
                type="time"
                value={time}
                onChange={(e) => e.target.value && setTime(e.target.value)}
              />
            </label>
            <label>
              Stay
              <select
                value={duration}
                onChange={(e) => setDuration(+e.target.value)}
              >
                {[30, 60, 90, 120, 180, 240].map((m) => (
                  <option key={m} value={m}>
                    {m % 60 ? m + " min" : m / 60 + " hr"}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <Guide
            key={JSON.stringify([
              spot?.kind,
              spot?.number,
              r.id,
              date,
              time,
              duration,
            ])}
            spot={spot}
            street={r.id}
            date={date}
            time={time}
            duration={duration}
          />
          <Frequency road={r} spot={spot} hours={hours} />
          {spot && spot.kind !== "street" && (
            <div className="nearby">Nearby street score only · {label(r)}</div>
          )}
          <article>
            <b>
              {r.score ?? "—"}
              <small>/100</small>
            </b>
            <div>
              <strong>
                {r.score === null
                  ? "Insufficient data"
                  : levels[b] + " activity"}
              </strong>
              <br />
              All violations · 2022–25 · Low confidence
            </div>
          </article>
          <p>
            Historical rank, not ticket probability. Follow posted signs.{" "}
            <a href="https://www.toronto.ca/services-payments/streets-parking-transportation/parking/">
              City parking rules ↗
            </a>
          </p>
          {expanded && <Insights road={r} />}
        </section>
      )}
    </main>
  );
}

function ParkingInfo({ spot }: { spot: Spot }) {
  if (spot.kind === "street")
    return (
      <div className="spot-info">
        Street · {spot.count} matched parking-machine tickets in 2022–25. Block
        estimate only. Check current signs.
      </div>
    );
  return (
    <div className="spot-info">
      <a href={spot.url} target="_blank" rel="noopener noreferrer">
        Green P {kinds[spot.kind]} #{spot.number} ↗
      </a>{" "}
      · <Capacity spot={spot} />
    </div>
  );
}
