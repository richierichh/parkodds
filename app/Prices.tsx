import { useState } from "react";
import type { Spot } from "./parking";
import { comparePrices } from "./comparePrices";
import rates from "../public/rates.json";

export default function Prices({
  spots,
  origin,
  date,
  time,
  minutes,
}: {
  spots: Spot[];
  origin: [number, number];
  date: string;
  time: string;
  minutes: number;
}) {
  const [radius, setRadius] = useState(1000);
  const [quotes, setQuotes] = useState<Record<string, string>>({});
  const rows = comparePrices(
    spots,
    origin,
    minutes,
    rates,
    quotes,
    radius,
    date,
    time,
  );
  const best = rows.find((row) => row.posted !== null);
  return (
    <div className="prices">
      <label>
        Green P lots & garages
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
      <p>
        Estimates include day and night caps and weekend rates. Check signs for
        holidays, events and restrictions. Distances are straight-line.
      </p>
      <p>
        Check each location and enter the full stay price in CAD. Entered prices
        rank first and reset when you change the stay or destination.
      </p>
      {best && (
        <strong role="status">
          Lowest entered total · ${(best.posted! / 100).toFixed(2)} at{" "}
          {best.spot.name}
        </strong>
      )}
      {!rows.length && (
        <p>No matches. Increase the radius or enable lots and garages.</p>
      )}
      {rows.map(({ spot, metres, estimate, rate }) => {
        const id = spot.number!;
        return (
          <div className="price-row" key={id}>
            <div>
              <a href={spot.url} target="_blank" rel="noopener noreferrer">
                {spot.name} ↗
              </a>
              <small>
                {Math.round(metres)} m ·{" "}
                {estimate === null
                  ? "Rate unknown"
                  : "Est. $" + (estimate / 100).toFixed(2)}
              </small>
              {rate && (
                <small>
                  Checked {rate.checked}
                  {estimate === null ? " · Outdated" : ""}
                  {rate.event ? " · Event rates may apply" : ""}
                </small>
              )}
            </div>
            <input
              aria-label={"Stay total for " + spot.name}
              inputMode="decimal"
              placeholder="$ Total"
              maxLength={8}
              value={quotes[id] ?? ""}
              onChange={(e) => {
                const value = e.target.value;
                if (/^\d*(\.\d{0,2})?$/.test(value))
                  setQuotes({ ...quotes, [id]: value });
              }}
            />
          </div>
        );
      })}
    </div>
  );
}
