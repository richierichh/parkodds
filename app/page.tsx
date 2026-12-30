"use client";
import {
  clockLabel,
  localStart,
  upcoming,
  stayLengths,
  durationLabel,
  stayWindow,
} from "./schedule";
import {
  cities,
  MeterGuide,
  MeterHistory,
  CityPicker,
  type City,
} from "./MeterCity";
import {
  prepareMeters,
  meterIndex,
  searchMeters,
  meterScores,
  type MeterData,
} from "./meters";
import Prices from "./Prices";
import TravelPreview from "./TravelPreview";
import Directions from "./Directions";
import Guide from "./Guide";
import ParkingSheet from "./ParkingSheet";
import { parking, kinds, pinLabels, type Kind, type Spot } from "./parking";
import Frequency, { Capacity } from "./Frequency";
import Insights from "./Insights";
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useState,
} from "react";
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
import MapView, { ParkingLayers } from "./MapView";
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
  const picker = <CityPicker city={city} change={setCity} />;
  return (
    <main>
      <MapView initialCenter={cities[city].center}>
        <ParkingCity key={city} city={city} picker={picker} />
      </MapView>
    </main>
  );
}

function ParkingCity({ picker, city }: { picker: React.ReactNode; city: City }) {
  const config = cities[city];
  const us = city !== "Toronto";
  const [data, setData] = useState<MeterData>();
  const meters = useMemo(() => data && prepareMeters(data), [data]);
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
  const inventory = useMemo(
    () => (us ? (meters?.inventory ?? []) : parking(roads)),
    [roads, us, meters],
  );
  const ready = us ? !!meters : roads.length > 0;
  const spots = useMemo(
    () => inventory.filter((s) => visible[s.kind]),
    [inventory, visible],
  );
  const index = useMemo(() => (us ? meterIndex(spots) : []), [spots, us]);
  const [id, select] = useState<number>();
  const [query, type] = useState("");
  const [nearbyChoices, offer] = useState<Road[]>([]);
  const matches = useMemo(() => searchMeters(index, query), [index, query]);
  const choices = useMemo(
    () => (query.trim() ? search(roads, query) : nearbyChoices),
    [query, roads, nearbyChoices],
  );
  const [message, say] = useState("Loading " + city + " parking…");
  const [now, setNow] = useState(0);
  const [scheduled, setScheduled] = useState<{ date: string; time: string }>();
  const days = useMemo(
    () => (scheduled ? upcoming(now, config.zone) : null),
    [now, !!scheduled],
  );
  const { date, time } =
    scheduled ?? (now ? localStart(now, config.zone) : { date: "", time: "" });
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function tick() {
      clearTimeout(timer);
      const instant = Date.now();
      setNow(instant);
      setScheduled((value) => {
        if (!value) return value;
        const current = localStart(instant, config.zone);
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
    if (us || !showStay || model !== undefined) return;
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
    if (us) {
      const controller = new AbortController();
      fetch("/" + config.id + ".json", { signal: controller.signal })
        .then((response) => {
          if (!response.ok) throw Error();
          return response.json();
        })
        .then((payload) => {
          if (
            !payload.meters?.length ||
            !payload.paths ||
            !payload.policies ||
            !payload.activity ||
            !payload.facilities
          )
            throw Error();
          setData(payload);
          say("");
        })
        .catch(() => {
          if (!controller.signal.aborted)
            say("Parking data unavailable. Reload to retry.");
        });
      return () => controller.abort();
    }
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
  const scoreDate = showStay ? date : "";
  const scoreTime = showStay ? time : "";
  const scores = useMemo(
    () =>
      meters &&
      meterScores(data, meters.streets, scoreDate, scoreTime, duration),
    [data, meters, scoreDate, scoreTime, duration],
  );
  const tiers = useMemo(
    () =>
      scores?.tiers ??
      (showStay ? mapTiers(model, date, time, duration) : overallLevels),
    [scores, showStay, overallLevels, model, date, time, duration],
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
    if (us) {
      const scale = 111320 * Math.cos((y * Math.PI) / 180);
      const radius = accuracy ? 2000 : 45;
      let best = radius;
      let nearest: Spot | undefined;
      // Prefer a meter on the tapped curb even when another block's pin is closer.
      let block: string | undefined;
      if (!accuracy && visible.street) {
        let closest = 15;
        for (const line of meters?.lines ?? []) {
          const d = distance(line, x, y, scale);
          if (d < closest) {
            closest = d;
            block = line.block;
          }
        }
      }
      if (block) best = 500;
      for (const s of spots) {
        if (block && s.meter?.block !== block) continue;
        const d = Math.hypot(
          (s.point[0] - x) * scale,
          (s.point[1] - y) * 111000,
        );
        if (d < best) {
          nearest = s;
          best = d;
        }
      }
      if (nearest) return openSpot(nearest);
      setPickedPoint([x, y]);
      say("");
      return;
    }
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
        if (
          Math.abs(c.longitude - config.center[0]) > 0.5 ||
          Math.abs(c.latitude - config.center[1]) > 0.4
        ) {
          if (!startup)
            say("Outside " + city + ". Check your city or search instead.");
          return;
        }
        pick(c.longitude, c.latitude, c.accuracy || 1);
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
    if (!ready || !navigator.geolocation || !navigator.permissions?.query)
      return;
    // A delayed GPS fix should never override a search, tap or pan.
    const controller = new AbortController();
    const { signal } = controller;
    const cancel = () => controller.abort();
    for (const event of ["pointerdown", "keydown", "wheel"])
      window.addEventListener(event, cancel, { signal, passive: true });
    navigator.permissions
      .query({ name: "geolocation" })
      .then((permission) => {
        if (signal.aborted) return;
        const check = () => {
          if (permission.state === "granted") autoLocate(signal);
        };
        permission.addEventListener("change", check, { signal });
        check();
      })
      .catch(() => {
        // Browsers without geolocation permission queries use the location button.
      });
    return cancel;
  }, [ready]);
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
      top = Math.max(
        0,
        end.offsetTop + end.offsetHeight + 14 - panel.clientHeight,
      );
    panel.scrollTo({ top, behavior });
  }, [expanded, timed, cheap, !!scheduled, length === "overnight"]);
  return (
    <>
      <ParkingLayers
        initialCenter={config.center}
        city={city}
        gpsFix={gpsFix}
        pickedPoint={pickedPoint}
        location={location}
        spots={spots}
        spot={spot}
        openSpot={openSpot}
        tiers={tiers}
        showPrices={cheap}
        roads={us ? (visible.street ? (meters?.lines ?? []) : []) : roads}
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
            aria-label={us ? "Street or meter number" : "Toronto address"}
            placeholder={us ? "Street or meter" : "Search address"}
            value={query}
            onKeyDown={(e) => {
              if (e.key === "Escape") type("");
              if (
                e.key === "Enter" &&
                !e.nativeEvent.isComposing &&
                query.trim() &&
                (choices.length || matches.length)
              ) {
                if (us) openSpot(matches[0]);
                else choose(choices[0]);
              }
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
            disabled={!ready}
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
              (query && !choices.length && !matches.length
                ? us
                  ? "No matching parking"
                  : "No matching street range"
                : "")}
            {matches.map((s) => (
              <button key={s.number} onClick={() => openSpot(s)}>
                {s.name}
                {s.meter && " · " + s.meter.area + " #" + s.meter.code}
              </button>
            ))}
            {choices.map((c) => (
              <button
                key={c.id}
                onClick={() => {
                  const point = !query ? pickedPoint : undefined;
                  choose(c);
                  if (point) setPickedPoint(point);
                }}
              >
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
          className={
            Object.values(visible).includes(false) ? "filtered" : undefined
          }
        >
          <SlidersHorizontal size={20} aria-hidden="true" />
        </button>
        <div
          id="parking-filters"
          className="parking-key"
          popover="auto"
          role="group"
          aria-label="Parking types"
        >
          <strong>Parking types</strong>
          {(Object.keys(kinds) as Kind[]).map((k) => (
            <button
              key={k}
              aria-pressed={visible[k]}
              onClick={() => {
                toggle({ ...visible, [k]: !visible[k] });
                if (spot?.kind === k) {
                  if ((us || spot.kind !== "street") && cheap)
                    setPickedPoint(spot.point);
                  setSpot(undefined);
                }
              }}
            >
              <span aria-hidden="true" className={"badge pin " + k}>
                {pinLabels[k]}
              </span>
              {city === "New York" && k === "garage"
                ? "Garage or lot"
                : kinds[k]}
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
          aria-label={
            us
              ? "Meter ticket frequency"
              : "Ticketing frequency for unpaid parking"
          }
        >
          <strong>Ticketing frequency</strong>
          <small>
            {showStay ? "My stay" : "Historical trends"} ·{" "}
            {us ? "Meter tickets" : "Unpaid parking"}
          </small>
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
          <TravelPreview
            fix={gpsFix}
            destination={pickedPoint}
            onFix={locate}
          />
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
            {us && spot && (
              <button
                className="close-spot"
                aria-label={spot.meter ? "Close meter" : "Close facility"}
                onClick={() => {
                  setSpot(undefined);
                  setFocusGPS(false);
                  expand(false);
                }}
              >
                <X size={19} />
              </button>
            )}
            {spot?.meter ? title.split(" · ")[0] : title}
            {spot?.meter && title.includes(" · ") && (
              <small>{title.split(" · ")[1]}</small>
            )}
            {spot?.meter && (
              <small>
                {spot.meter.area} · Meter #{spot.meter.code} · {spot.meter.info}
              </small>
            )}
            {location && <small>GPS ±{Math.ceil(location.accuracy)} m</small>}
          </h1>
          {!us && !cheap && facility && <ParkingInfo spot={spot} />}
          {!cheap && !facility && (
            <div
              className="rating-view"
              role="group"
              aria-label="Ticketing period"
            >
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
          {!cheap && us && spot && (
            <MeterGuide city={city} spot={spot} scores={scores} timed={timed} />
          )}
          {!cheap && !us && (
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
                  Now · {clockLabel(localStart(now, config.zone).time)}
                </button>
                <button
                  aria-pressed={!!scheduled}
                  onClick={() => {
                    if (!scheduled)
                      setScheduled(
                        localStart(
                          (Math.floor(now / 900000) + 1) * 900000,
                          config.zone,
                        ),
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
              spots={us ? spots : inventory}
              meterChecked={data?.checked}
              selected={spot}
              city={city}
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
              <TravelPreview
                fix={gpsFix}
                destination={destination!}
                onFix={locate}
              />
              <Directions
                point={destination!}
                name={
                  spot?.name ?? (pickedPoint ? "selected point" : label(r!))
                }
              />
              {(!us || !facility) && (
                <button
                  className="trends disclosure"
                  aria-expanded={expanded}
                  onClick={() => expand(!expanded)}
                >
                  <ChartNoAxesColumn aria-hidden="true" />
                  Ticket history
                  <ChevronRight aria-hidden="true" />
                </button>
              )}
              {expanded && (
                <div className="history">
                  {us && spot?.meter ? (
                    <MeterHistory
                      city={city}
                      data={data}
                      street={spot.meter.street}
                    />
                  ) : (
                    <>
                      <Frequency
                        road={r}
                        spot={spot}
                        block={overall?.[street]}
                      />
                      <Insights facility={facility} />
                    </>
                  )}
                </div>
              )}
              <button className="compare-link" onClick={compare}>
                Compare nearby parking{" "}
                <ArrowRight size={18} aria-hidden="true" />
              </button>
            </>
          )}
        </ParkingSheet>
      )}
    </>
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
