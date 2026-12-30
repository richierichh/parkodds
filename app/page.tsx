"use client";
import {
  clockLabel,
  localStart,
  upcoming,
  stayLengths,
  durationLabel,
  stayWindow,
} from "./schedule";
import MeterCity, { CityPicker, type City } from "./MeterCity";
import Prices from "./Prices";
import TravelPreview from "./TravelPreview";
import Directions from "./Directions";
import Guide from "./Guide";
import ParkingSheet from "./ParkingSheet";
import { parking, kinds, pinLabels, type Kind, type Spot } from "./parking";
import Frequency, { Capacity } from "./Frequency";
import Insights from "./Insights";
import InfoScreen from "./InfoScreen";
import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import {
  Navigation,
  Search,
  Check,
  Info,
  SlidersHorizontal,
  ChevronRight,
  X,
  ChartNoAxesColumn,
  ArrowRight,
} from "lucide-react";
import MapView from "./MapView";
import {
  levels,
  unknown,
  mapTiers,
  overallTiers,
  type OverallHistory,
  type PaymentModel,
} from "./payment";
import type { Road } from "./activity";
import { center, label, distance, search } from "./streets";
export default function Home() {
  const [city, setCity] = useState<City>("Toronto");
  const info = useRef<HTMLDialogElement>(null);
  const brand = (
    <div className="brand">
      <button
        className="brand-link"
        aria-label="About Park Odds"
        aria-haspopup="dialog"
        title="About Park Odds"
        onClick={() => info.current?.showModal()}
      >
        <span aria-hidden="true" className="wordmark pin street">P</span>
        <span className="brand-name">Park Odds</span>
      </button>
      <CityPicker city={city} change={setCity} />
    </div>
  );
  return (
    <>
      {city === "Toronto" ? (
        <Toronto brand={brand} />
      ) : (
        <MeterCity key={city} city={city} brand={brand} />
      )}
      <InfoScreen dialog={info} changeCity={setCity} />
    </>
  );
}

function Toronto({ brand }: { brand: React.ReactNode }) {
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
  const [overall, setOverall] = useState<OverallHistory | null>();
  const [timed, setTimed] = useState(false);
  const [length, setLength] = useState<number | "overnight">(60);
  const [checkout, setCheckout] = useState(8);
  const { duration, endDate, endTime } = date
    ? stayWindow(date, time, length, checkout)
    : { duration: 60, endDate: "", endTime: "" };
  const [cheap, setCheap] = useState(false);
  const [expanded, expand] = useState(false);
  const showStay = timed || cheap;
  useEffect(() => {
    if (!showStay || model !== undefined) return;
    fetch("/payment-model.json")
      .then((response) => {
        if (!response.ok) throw Error();
        return response.json();
      })
      .then((data) => {
        if (
          !data.trees?.length ||
          !data.profiles?.[2025] ||
          data.cuts?.length !== 4 ||
          data.maxMinutes !== 1440
        )
          throw Error();
        setModel(data);
      })
      .catch(() => setModel(null));
  }, [showStay, model]);
  useEffect(() => {
    fetch("/nonpayment-overall.json")
      .then((response) => {
        if (!response.ok) throw Error();
        return response.json();
      })
      .then(setOverall)
      .catch(() => setOverall(null));
    fetch("/roads.json")
      .then((r) => r.json())
      .then((data: Road[]) => {
        setRoads(data);
        say("");
      })
      .catch(() => say("Street data unavailable. Reload to retry."));
  }, []);
  const overallLevels = useMemo(() => overallTiers(overall ?? {}), [overall]);
  const tiers = useMemo(
    () => (showStay ? mapTiers(model, date, time, duration) : overallLevels),
    [showStay, overallLevels, model, date, time, duration],
  );
  const source = showStay ? model : overall;
  const r = roads.find((road) => road.id === id);
  const title =
    spot?.name ??
    (r ? label(r) : location ? "Near my location" : "Near selected point");
  const destination = spot?.point ?? pickedPoint ?? (r && center(r));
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
  function gps(startup?: AbortSignal) {
    if (!navigator.geolocation) return say("GPS unavailable. Try search.");
    if (!startup) say("Finding your location…");
    navigator.geolocation.getCurrentPosition(
      ({ coords: c }) => {
        if (startup?.aborted) return;
        pick(c.longitude, c.latitude, c.accuracy);
        setFocusGPS(true);
        locate({ point: [c.longitude, c.latitude], accuracy: c.accuracy });
      },
      () => {
        if (!startup) say("Location unavailable. Search or tap a street.");
      },
      { timeout: 10000, enableHighAccuracy: true },
    );
  }
  const autoLocate = useEffectEvent((signal: AbortSignal) => gps(signal));
  useEffect(() => {
    if (!roads.length || !navigator.geolocation || !navigator.permissions?.query) return;
    // A delayed GPS fix should never override a search, tap or pan.
    const controller = new AbortController();
    const { signal } = controller;
    const cancel = () => controller.abort();
    for (const event of ["pointerdown", "keydown", "wheel"])
      window.addEventListener(event, cancel, { signal, passive: true });
    navigator.permissions.query({ name: "geolocation" }).then((permission) => {
      if (signal.aborted) return;
      const check = () => {
        if (permission.state === "granted") autoLocate(signal);
      };
      permission.addEventListener("change", check, { signal });
      check();
    }).catch(() => {
      // Browsers without geolocation permission queries use the location button.
    });
    return cancel;
  }, [roads.length]);
  useEffect(() => {
    const panel = document.querySelector<HTMLElement>(".sheet-content");
    if (!panel) return;
    const behavior = matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "instant"
      : "smooth";
    const trigger = panel.querySelector<HTMLElement>(".trends");
    const end = panel.querySelector<HTMLElement>(".stay-end");
    // On short screens keep the checkout time in view as the form grows.
    let top = 0;
    if (expanded && trigger) top = trigger.offsetTop - 8;
    else if (end)
      top = Math.max(0, end.offsetTop + end.offsetHeight + 14 - panel.clientHeight);
    panel.scrollTo({ top, behavior });
  }, [expanded, timed, cheap, !!scheduled, length === "overnight"]);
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
        showPrices={cheap}
        roads={roads}
        selected={facility ? undefined : r}
        pick={pick}
      />
      <header>
        {brand}
        <div className="search">
          <Search size={20} aria-hidden="true" />
          <input
            aria-label="Toronto address"
            placeholder="Search address"
            value={query}
            onKeyDown={(e) => {
              if (e.key === "Escape") type("");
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
            onClick={() => gps()}
          >
            <Navigation
              size={20}
              fill="currentColor"
              strokeWidth={1.7}
              aria-hidden="true"
            />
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
      <nav className="map-tools" aria-label="Parking filters and map legend">
        <button
          aria-label="Parking filters"
          title="Parking filters"
          popoverTarget="parking-filters"
          className={Object.values(visible).includes(false) ? "filtered" : undefined}
        >
          <SlidersHorizontal size={20} aria-hidden="true" />
        </button>
        <div id="parking-filters" className="parking-key" popover="auto" role="group" aria-label="Parking types">
          <strong>Parking types</strong>
          {(Object.keys(kinds) as Kind[]).map((k) => (
            <button
              key={k}
              aria-pressed={visible[k]}
              onClick={() => {
                toggle({ ...visible, [k]: !visible[k] });
                if (spot?.kind === k) {
                  if (spot.kind !== "street" && cheap)
                    setPickedPoint(spot.point);
                  setSpot(undefined);
                }
              }}
            >
              <span aria-hidden="true" className={"badge pin " + k}>
                {pinLabels[k]}
              </span>
              {kinds[k]}
              {visible[k] && <Check size={17} aria-hidden="true" />}
            </button>
          ))}
        </div>
        <button
          aria-label="Ticketing frequency legend"
          title="Ticketing frequency legend"
          popoverTarget="parking-legend"
        >
          <Info size={21} aria-hidden="true" />
        </button>
        <div
          id="parking-legend"
          popover="auto"
          className="legend"
          role="group"
          aria-label="Ticketing frequency for unpaid parking"
        >
          <strong>Ticketing frequency</strong>
          <small>{showStay ? "My stay" : "Historical trends"} · Unpaid parking</small>
          {[...levels, unknown].map(({ name, color }) => (
            <span key={name}>
              <i style={{ background: color }} />
              {name}
            </span>
          ))}
        </div>
      </nav>
      {pickedPoint && !cheap && !spot && !r && (
        <ParkingSheet
          key={String(pickedPoint)}
          label="Nearby parking"
          title="Nearby parking"
        >
          <TravelPreview fix={gpsFix} destination={pickedPoint} onFix={locate} />
          <Directions point={pickedPoint} name="selected point" />
          <button className="compare-link" onClick={compare}>
            Compare nearby parking <ArrowRight size={17} />
          </button>
        </ParkingSheet>
      )}
      {(spot || r || (pickedPoint && cheap)) && (
        <ParkingSheet
          key={JSON.stringify([cheap, spot?.number, id, pickedPoint])}
          label="Parking details"
          title={title}
        >
          <div className="modes segment" role="group" aria-label="Parking mode">
            <button
              aria-pressed={!cheap}
              onClick={() => {
                setCheap(false);
                expand(false);
              }}
            >
              Ticket Trends
            </button>
            <button aria-pressed={cheap} onClick={compare}>
              Cheapest Parking
            </button>
          </div>
          <h1 className="title">
            {title}
            {location && <small>GPS ±{Math.ceil(location.accuracy)} m</small>}
          </h1>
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
          {(cheap || (timed && !facility)) && (
            <>
              <div className="schedule" role="group" aria-label="Arrival">
                <button
                  aria-pressed={!scheduled}
                  onClick={() => setScheduled(undefined)}
                >
                  Now · {clockLabel(localStart(now).time)}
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
                  Schedule for later
                </button>
              </div>
              <div className={scheduled ? "fields" : "fields immediate"}>
                {scheduled && days && (
                  <>
                    <label>
                      <span>Date</span>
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
                            {new Date(day + "T12:00Z").toLocaleDateString(
                              "en-US",
                              {
                                weekday: "short",
                                month: "short",
                                day: "numeric",
                                timeZone: "UTC",
                              },
                            )}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      <span>Start</span>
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
                  <span>Duration</span>
                  <select
                    value={length}
                    onChange={(e) =>
                      setLength(
                        e.target.value === "overnight"
                          ? "overnight"
                          : +e.target.value,
                      )
                    }
                  >
                    <option value="overnight">Overnight</option>
                    {stayLengths.map((m) => (
                      <option key={m} value={m}>
                        {durationLabel(m)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              {endDate && (
                <div className="stay-end">
                  {length === "overnight" ? (
                    <label>
                      Leave at
                      <select
                        value={checkout}
                        onChange={(e) => setCheckout(+e.target.value)}
                      >
                        {[6, 7, 8, 9, 10, 11, 12].map((h) => (
                          <option key={h} value={h}>
                            {clockLabel(h + ":00")}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : (
                    <span>
                      Until {clockLabel(endTime)}
                      {endDate !== date ? " next day" : ""}
                    </span>
                  )}
                  {length === "overnight" && (
                    <span>
                      {endDate === date ? "Same day" : "Next day"} ·{" "}
                      {durationLabel(duration)}
                    </span>
                  )}
                </div>
              )}
            </>
          )}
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
              <TravelPreview fix={gpsFix} destination={destination!} onFix={locate} />
              <Directions
                point={destination!}
                name={spot?.name ?? (pickedPoint ? "selected point" : label(r!))}
              />
              <button
                className="trends disclosure"
                aria-expanded={expanded}
                onClick={() => expand(!expanded)}
              >
                <ChartNoAxesColumn aria-hidden="true" />
                Ticket history
                <ChevronRight aria-hidden="true" />
              </button>
              {expanded && (
                <div className="history">
                  <Frequency road={r} spot={spot} block={overall?.[street]} />
                  <Insights facility={facility} />
                </div>
              )}
              <button className="compare-link" onClick={compare}>
                Compare nearby parking <ArrowRight size={18} aria-hidden="true" />
              </button>
            </>
          )}
        </ParkingSheet>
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
