import type { City } from "./MeterCity";
import { useState } from "react";
import Directions from "./Directions";
import { kinds, type Spot } from "./parking";
import { label } from "./streets";
import type { Road } from "./activity";
import { durationLabel } from "./schedule";
import { comparePrices } from "./comparePrices";
import rates from "../public/rates.json";

export default function Prices({
  spots,
  meterChecked,
  selected,
  city,
  street,
  origin,
  date,
  time,
  minutes,
}: {
  spots: Spot[];
  meterChecked?: string;
  selected?: Spot;
  city: City;
  street?: Road;
  origin: [number, number];
  date: string;
  time: string;
  minutes: number;
}) {
  const [radius, setRadius] = useState(1000);
  const [quotes, setQuotes] = useState<Record<string, string>>({});
  const [limit, setLimit] = useState(20);
  const us = city !== "Toronto";
  const options = us ? spots : spots.filter((s) => s.kind !== "street");
  const streetId = "street-" + street?.id;
  if (street && quotes[streetId])
    options.push({
      kind: "street",
      name: label(street),
      number: streetId,
      point: origin,
    });
  const rows = comparePrices(
    options,
    origin,
    minutes,
    us ? {} : rates,
    quotes,
    radius,
    date,
    time,
    Date.now(),
    meterChecked,
  );
  const seen = new Set<string>();
  const displayed = us
    ? rows.filter(({ spot, estimate, posted }) => {
        if (!spot.meter || posted !== null) return true;
        const key = spot.meter.block + "/" + estimate;
        if (seen.has(key) && spot !== selected) return false;
        seen.add(key);
        return true;
      })
    : rows;
  const best = rows.find((row) => row.posted !== null || row.estimate !== null);
  function input(id: string, name: string) {
    return (
      <input
        aria-label={"Stay total for " + name}
        inputMode="decimal"
        pattern="[0-9]+([.][0-9]{0,2})?"
        maxLength={8}
        placeholder="$ Total"
        value={quotes[id] ?? ""}
        onChange={(e) => setQuotes({ ...quotes, [id]: e.target.value })}
      />
    );
  }
  return (
    <div className="prices">
      <label>
        {us ? "Nearby parking" : "Nearby Green P lots & garages"}
        <select
          aria-label="Search radius"
          value={radius}
          onChange={(e) => setRadius(+e.target.value)}
        >
          {[500, 1000, 2000, 5000].map((m) => (
            <option key={m} value={m}>
              {m < 1000 ? "500 m" : m / 1000 + " km"}
            </option>
          ))}
        </select>
      </label>
      {us && selected && (
        <label>
          Posted total here (USD){input(selected.number!, selected.name)}
        </label>
      )}
      {street && (
        <label>
          Compare posted street total (CAD){input(streetId, label(street))}
        </label>
      )}
      <p>
        {us ? "USD" : "CAD"} for {durationLabel(minutes)} · Straight-line walk
        estimates. Check posted rates and availability.
      </p>
      {us && (
        <p>
          Passenger meter rates checked {meterChecked}. One nearby meter per
          block and price. Special rates may apply. Enter posted totals for
          facilities or unpriced stays.
        </p>
      )}
      {!best && (
        <p role="status">
          {rows.length
            ? "No current estimates. Enter a posted total to compare."
            : "No matches. Try a larger radius."}
        </p>
      )}
      {displayed.slice(0, us ? limit : undefined).map((row) => {
        const { spot, metres, posted, estimate, rate } = row;
        const id = spot.number!;
        const total = posted ?? estimate;
        return (
          <div className={"price-row" + (best === row ? " best" : "")} key={id}>
            <div>
              {best === row && (
                <b className="best-label">Cheapest known option</b>
              )}
              {spot.url ? (
                <a href={spot.url} target="_blank" rel="noopener noreferrer">
                  {spot.name} ↗
                </a>
              ) : (
                <b>{spot.name}</b>
              )}
              <small>
                {spot.meter
                  ? "Meter #" + spot.meter.code
                  : city === "New York" && spot.kind === "garage"
                    ? "Garage or lot"
                    : kinds[spot.kind]}{" "}
                · {Math.round(metres)} m ·{" "}
                {metres < 40
                  ? "At destination"
                  : "~" + Math.ceil(metres / 80) + " min walk"}
              </small>
              {rate && (
                <small>
                  Checked {rate.checked}
                  {estimate === null ? " · Outdated" : ""}
                  {rate.event ? " · Event rates may apply" : ""}
                </small>
              )}
              {(us ? spot !== selected : spot.kind !== "street") && (
                <details>
                  <summary>Enter posted total</summary>
                  {input(id, spot.name)}
                </details>
              )}
            </div>
            <div className="price-actions">
              <b>
                {total === null ? "Unknown" : "$" + (total / 100).toFixed(2)}
              </b>
              <small>
                {posted !== null
                  ? "Entered"
                  : estimate !== null
                    ? "Estimate"
                    : "Check rate"}
              </small>
              <Directions point={spot.point} name={spot.name} compact />
            </div>
          </div>
        );
      })}
      {us && displayed.length > limit && (
        <button className="compare-link" onClick={() => setLimit(limit + 20)}>
          Show more parking
        </button>
      )}
    </div>
  );
}
