"use client";
import { clockLabel, localStart, upcoming } from "./schedule";
import MeterCity, { CityPicker, type City } from "./MeterCity";
import Prices from "./Prices";
import Directions from "./Directions";
import Guide from "./Guide";
import { parking, kinds, pinLabels, type Kind, type Spot } from "./parking";
import Frequency, { Capacity } from "./Frequency";
import Insights from "./Insights";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  LocateFixed,
  Search,
  ChevronUp,
  ChevronDown,
  X,
  CalendarDays,
  Clock3,
  Hourglass,
  ChartNoAxesColumn,
  ArrowRight,
} from "lucide-react";
import MapView from "./MapView";
import { levels, unknown, mapTiers, overallTiers, type OverallHistory, type PaymentModel } from "./payment";
import { type Road } from "./activity";
import { center, label, distance, search } from "./streets";
export default function Home() {
  const [city, setCity] = useState<City>("Toronto");
  const picker = <CityPicker city={city} change={setCity} />;
  return city === "Toronto" ? (
    <Toronto picker={picker} />
  ) : (
    <MeterCity key={city} city={city} picker={picker} />
  );
}

function Toronto({ picker }: { picker: React.ReactNode }) {
  const [gpsFix, locate] = useState<{
    point: [number, number];
    accuracy: number;
  }>();
  const [focusGPS, setFocusGPS] = useState(false);
  const location = focusGPS ? gpsFix : undefined;
  const [pickedPoint, setPickedPoint] = useState<[number, number]>();
  const [roads, setRoads] = useState<Road[]>([]);
  const [model, setModel] = useState<PaymentModel | null>();
  const [spot, setSpot] = useState<Spot>();
  const [visible, toggle] = useState<Record<Kind, boolean>>({
    street: true,
    garage: true,
    surface: true,
  });
  const inventory = useMemo(() => parking(roads), [roads]);
  const spots = useMemo(
    () => inventory.filter((s) => visible[s.kind]),
    [inventory, visible],
  );
  const [id, select] = useState<number>();
  const [query, type] = useState("");
  const [nearbyChoices, offer] = useState<Road[]>([]);
  const choices = useMemo(
    () => (query.trim() ? search(roads, query) : nearbyChoices),
    [query, roads, nearbyChoices],
  );
  const [message, say] = useState("Loading Toronto streets…");
  const [now, setNow] = useState(0);
  const [scheduled, setScheduled] = useState<{ date: string; time: string }>();
  const days = useMemo(
    () => (scheduled ? upcoming(now) : null),
    [now, !!scheduled],
  );
  const { date, time } =
    scheduled ?? (now ? localStart(now) : { date: "", time: "" });
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function tick() {
      clearTimeout(timer);
      const instant = Date.now();
      setNow(instant);
      setScheduled((value) => {
        if (!value) return value;
        const current = localStart(instant);
        return value.date + value.time <= current.date + current.time
          ? undefined
          : value;
      });
      timer = setTimeout(tick, 60000 - (instant % 60000));
    }
    tick();
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
  const [duration, setDuration] = useState(60);
  const [cheap, setCheap] = useState(false);
  const [expanded, expand] = useState(false);
  useEffect(() => {
    fetch("/payment-model.json")
      .then((response) => {
        if (!response.ok) throw Error();
        return response.json();
      })
      .then((data) => {
        if (
          !data.trees?.length ||
          !data.profiles?.[2025] ||
          data.cuts?.length !== 4
        )
          throw Error();
        setModel(data);
      })
      .catch(() => setModel(null));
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
  const [overall, setOverall] = useState<OverallHistory | null>();
  const [timed, setTimed] = useState(false);
  const showStay = cheap || timed;
  useEffect(() => {
    fetch("/nonpayment-overall.json")
      .then(response => {
        if (!response.ok) throw Error();
        return response.json();
      })
      .then(setOverall)
      .catch(() => setOverall(null));
  }, []);
  const overallLevels = useMemo(() => overallTiers(overall ?? {}), [overall]);
  const tiers = useMemo(
    () => (showStay ? mapTiers(model, date, time, duration) : overallLevels),
    [showStay, overallLevels, model, date, time, duration],
  );
  const source = showStay ? model : overall;
  const r = roads.find((road) => road.id === id);
  const facility = spot && spot.kind !== "street";
  const street = !facility && r ? r.id : undefined;
  const compare = () => {
    setCheap(true);
    if (pickedPoint) {
      offer([]);
      say("");
    }
    expand(false);
  };
  function choose(road: Road) {
    setFocusGPS(false);
    setPickedPoint(undefined);
    setSpot(undefined);
    select(road.id);
    type("");
    offer([]);
    say("");
    expand(false);
  }
  function pick(x: number, y: number, accuracy = 0) {
    setFocusGPS(false);
    type("");
    offer([]);
    expand(false);
    setSpot(undefined);
    const nearby = roads
      .map((road) => ({ road, d: distance(road, x, y) }))
      .filter((a) => a.d <= Math.max(22, Math.min(accuracy, 70)))
      .sort((a, b) => a.d - b.d);
    if (nearby.length === 1) {
      choose(nearby[0].road);
      setPickedPoint([x, y]);
      return;
    }
    select(undefined);
    setPickedPoint([x, y]);
    if (cheap) {
      say("");
      return;
    }
    offer(nearby.map((x) => x.road));
    say(
      (accuracy ? "GPS ±" + Math.ceil(accuracy) + " m · " : "") +
        (nearby.length
          ? "Choose your street"
          : "No supported street nearby. Try search."),
    );
  }
  const openSpot = useCallback((s: Spot) => {
    setFocusGPS(false);
    setPickedPoint(undefined);
    setSpot(s);
    type("");
    offer([]);
    say("");
    expand(false);
    select(s.road?.id);
  }, []);
  function gps() {
    if (!navigator.geolocation) return say("GPS unavailable. Try search.");
    say("Finding your location…");
    navigator.geolocation.getCurrentPosition(
      ({ coords: c }) => {
        pick(c.longitude, c.latitude, c.accuracy);
        setFocusGPS(true);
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
  }, [id, spot, !!r, cheap, pickedPoint]);
  useEffect(() => {
    const panel = document.querySelector("section");
    if (!panel) return;
    const behavior = matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "instant"
      : "smooth";
    panel.scrollTo({ top: expanded ? panel.scrollHeight : 0, behavior });
  }, [expanded]);
  return (
    <main>
      <MapView
        gpsFix={gpsFix}
        pickedPoint={pickedPoint}
        location={location}
        spots={spots}
        spot={spot}
        openSpot={openSpot}
        tiers={tiers}
        roads={roads}
        selected={facility ? undefined : r}
        pick={pick}
      />
      <header>
        <div className="brand">
          <span aria-hidden="true" className="wordmark pin street">
            P
          </span>
          <span className="brand-name">Park Odds</span>
          {picker}
        </div>
        <div className="search">
          <Search size={20} aria-hidden="true" />
          <input
            aria-label="Toronto address"
            placeholder="Search address or street"
            value={query}
            onKeyDown={(e) => {
              if (
                e.key === "Enter" &&
                !e.nativeEvent.isComposing &&
                query.trim() &&
                choices.length
              )
                choose(choices[0]);
            }}
            onChange={(e) => {
              const q = e.target.value;
              type(q);
              say("");
              offer([]);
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
            disabled={!roads.length}
            aria-label="Find my location"
            onClick={gps}
          >
            <LocateFixed />
          </button>
        </div>
        {(message || query || choices.length > 0) && (
          <aside role="status">
            {message ||
              (query && !choices.length ? "No matching street range" : "")}
            {choices.map((c) => (
              <button key={c.id} onClick={() => {
                const point = !query ? pickedPoint : undefined;
                choose(c);
                if (point) setPickedPoint(point);
              }}>
                {label(c)}
              </button>
            ))}
          </aside>
        )}
      </header>
      <nav aria-label="Parking filters and map legend">
        <div className="parking-key">
          {(Object.keys(kinds) as Kind[]).map((k) => (
            <button
              key={k}
              aria-pressed={visible[k]}
              onClick={() => {
                toggle({ ...visible, [k]: !visible[k] });
                if (spot?.kind === k) {
                  if (spot.kind !== "street" && cheap) setPickedPoint(spot.point);
                  setSpot(undefined);
                }
              }}
            >
              <span aria-hidden="true" className={"badge pin " + k}>
                {pinLabels[k]}
              </span>
              {kinds[k]}
            </button>
          ))}
        </div>
        <div
          className="legend activity-legend"
          aria-label="Ticketing frequency for unpaid parking"
        >
          <strong>{showStay ? "My stay" : "Historical trends"}</strong>
          {[...levels, unknown].map(({ name, color }) => (
            <span key={name}>
              <i style={{ background: color }} />
              {name}
            </span>
          ))}
        </div>
      </nav>
      {pickedPoint && !cheap && !spot && !r && (
        <section aria-label="Nearby parking">
          <Directions point={pickedPoint} name="selected point" />
          <button className="compare-link" onClick={compare}>
            Compare nearby parking <ArrowRight size={17} />
          </button>
        </section>
      )}
      {(spot || r || (pickedPoint && cheap)) && (
        <section
          key={JSON.stringify([cheap, spot?.number, id])}
          aria-label="Parking details"
        >
          <div className="modes" role="group" aria-label="Parking mode">
            <button
              aria-pressed={!cheap}
              onClick={() => {
                setCheap(false);
                expand(false);
              }}
            >
              Gamble
            </button>
            <button aria-pressed={cheap} onClick={compare}>
              Cheapest
            </button>
          </div>
          {cheap || facility ? (
            <strong>
              {spot?.name ??
                (r
                  ? label(r)
                  : location
                    ? "Near my location"
                    : "Near selected point")}
            </strong>
          ) : (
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
          )}
          {!cheap && facility && <ParkingInfo spot={spot} />}
          {!cheap && !facility && (
            <div className="rating-view" role="group" aria-label="Ticketing period">
              {["Historical trends", "My parking stay"].map((name, i) => (
                <button
                  key={name}
                  aria-pressed={timed === (i === 1)}
                  onClick={() => {
                    setTimed(i === 1);
                    expand(false);
                  }}
                >
                  {name}
                </button>
              ))}
            </div>
          )}
          {!cheap && (
            <Guide
              key={street ?? spot?.number}
              spot={spot}
              street={street}
              timed={timed}
              block={overall?.[street]}
              tier={tiers[street] ?? -1}
              status={
                source === undefined ? "loading" : source ? "ready" : "error"
              }
              date={date}
              time={time}
              duration={duration}
            />
          )}
          {(cheap || (timed && !facility)) && <>
          <div className="schedule">
            <button
              aria-pressed={!scheduled}
              onClick={() => setScheduled(undefined)}
            >
              <Clock3 size={15} /> Now · {clockLabel(localStart(now).time)}
            </button>
            <button
              aria-pressed={!!scheduled}
              onClick={() => {
                if (!scheduled)
                  setScheduled(
                    localStart((Math.floor(now / 900000) + 1) * 900000),
                  );
              }}
            >
              <CalendarDays size={15} /> Schedule for later
            </button>
          </div>
          <div className={scheduled ? "fields" : "fields immediate"}>
            {scheduled && days && (
              <>
                <label>
                  <span>
                    <CalendarDays size={14} /> Date
                  </span>
                  <select
                    value={date}
                    onChange={(e) => {
                      const next = e.target.value;
                      const options = days.get(next)!;
                      setScheduled({
                        date: next,
                        time: options.includes(time) ? time : options[0],
                      });
                    }}
                  >
                    {Array.from(days.keys(), (day) => (
                      <option key={day} value={day}>
                        {new Date(day + "T12:00Z").toLocaleDateString("en-US", {
                          weekday: "short",
                          month: "short",
                          day: "numeric",
                          timeZone: "UTC",
                        })}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span>
                    <Clock3 size={14} /> Start
                  </span>
                  <select
                    value={time}
                    onChange={(e) =>
                      setScheduled({ date, time: e.target.value })
                    }
                  >
                    {days.get(date)?.map((t) => (
                      <option key={t} value={t}>
                        {clockLabel(t)}
                      </option>
                    ))}
                  </select>
                </label>
              </>
            )}
            <label>
              <span>
                <Hourglass size={14} /> Stay
              </span>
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
          </>}
          {cheap ? (
            <Prices
              key={JSON.stringify([
                date,
                time,
                duration,
                location?.point,
                pickedPoint,
              ])}
              spots={inventory}
              street={street !== undefined ? r : undefined}
              origin={
                location?.point ?? spot?.point ?? pickedPoint ?? center(r!)
              }
              date={date}
              time={time}
              minutes={duration}
            />
          ) : (
            <>
              <Directions
                point={spot?.point ?? pickedPoint ?? center(r!)}
                name={spot?.name ?? (pickedPoint ? "selected point" : label(r!))}
              />
              <button className="compare-link" onClick={compare}>
                Compare nearby parking <ArrowRight size={17} />
              </button>
              <button
                className="trends"
                aria-expanded={expanded}
                onClick={() => expand(!expanded)}
              >
                <ChartNoAxesColumn size={17} />
                Ticket history
              </button>
              {expanded && (
                <div className="history">
                  <Frequency road={r} spot={spot} block={overall?.[street]} />
                  <Insights facility={facility} />
                </div>
              )}
            </>
          )}
        </section>
      )}
    </main>
  );
}

function ParkingInfo({ spot }: { spot: Spot }) {
  return (
    <div className="spot-info">
      <a href={spot.url} target="_blank" rel="noopener noreferrer">
        Green P {kinds[spot.kind]} #{spot.number} ↗
      </a>{" "}
      · <Capacity spot={spot} />
    </div>
  );
}
