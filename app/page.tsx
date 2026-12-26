"use client";
import Insights from "./Insights";
import { useEffect, useMemo, useState } from "react";
import {
  LocateFixed,
  Search,
  ChevronUp,
  ChevronDown,
  ParkingSquare,
  X,
} from "lucide-react";
import MapView, { colors, band } from "./MapView";
import { analyze, windowHours, type Road } from "./activity";
import { label, distance, search } from "./streets";
const levels = ["Lower", "Moderate", "Higher", "Unknown"];
export default function Home() {
  const [roads, setRoads] = useState<Road[]>([]);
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
          data.find((r) => r.id === 7929394)?.id ??
            data.reduce((a, b) => (a.total > b.total ? a : b)).id,
        );
      })
      .catch(() => say("Street data unavailable. Reload to retry."));
  }, []);
  const results = useMemo(
    () =>
      date && time ? analyze(roads, windowHours(date, time, duration)) : [],
    [roads, date, time, duration],
  );
  const r = results.find((x) => x.id === id);
  const selected = roads.find((x) => x.id === id);
  function choose(road: Road) {
    select(road.id);
    type("");
    offer([]);
    say("");
    expand(false);
  }
  function pick(x: number, y: number, accuracy = 0) {
    type("");
    offer([]);
    expand(false);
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
  function gps() {
    if (!navigator.geolocation) return say("GPS unavailable. Try search.");
    say("Finding your location…");
    navigator.geolocation.getCurrentPosition(
      ({ coords: c }) => pick(c.longitude, c.latitude, c.accuracy),
      () => say("Location unavailable. Search or tap a street."),
      { timeout: 10000, enableHighAccuracy: true },
    );
  }
  const b = band(r?.score ?? null);
  return (
    <main>
      <MapView
        onDensity={setDensity}
        roads={results}
        selected={selected}
        pick={pick}
      />
      <header>
        <div className="brand">
          <ParkingSquare size={32} />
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
          <button disabled={!roads.length} aria-label="Find my location" onClick={gps}>
            <LocateFixed />
          </button>
        </div>
        {(message || query || choices.length > 0) && (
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
        {density
          ? "Ticket density · green to red · scored blocks"
          : levels.map((l, i) => (
              <span key={l}>
                <i style={{ background: colors[i] }} />
                {l}
              </span>
            ))}
      </nav>
      {r && (
        <section>
          <button
            className="title"
            onClick={() => expand(!expanded)}
            aria-expanded={expanded}
          >
            <strong>{label(r)}</strong>
            {expanded ? <ChevronDown /> : <ChevronUp />}
          </button>
          <article>
            <b style={{ color: r.score === null ? "#687287" : colors[b] }}>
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
              Low confidence · 2025 preview
            </div>
          </article>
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
