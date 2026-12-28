import { useState } from "react";
import { Navigation } from "lucide-react";
import { kinds, type Spot } from "./parking";
import { label } from "./streets";
import type { Road } from "./activity";
import { comparePrices } from "./comparePrices";
import rates from "../public/rates.json";

export default function Prices({
  spots,
  street,
  origin,
  date,
  time,
  minutes,
}: {
  spots: Spot[];
  street?: Road;
  origin: [number, number];
  date: string;
  time: string;
  minutes: number;
}) {
  const [radius, setRadius] = useState(1000);
  const [quotes, setQuotes] = useState<Record<string, string>>({});
  const options = spots.filter((s) => s.kind !== "street");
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
    rates,
    quotes,
    radius,
    date,
    time,
  );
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
        Nearby Green P lots &amp; garages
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
      {street && (
        <label>
          Compare posted street total (CAD){input(streetId, label(street))}
        </label>
      )}
      <p>
        CAD for {minutes} min · Straight-line walk estimates. Check posted rates
        and availability.
      </p>
      {!best && (
        <p role="status">
          {rows.length
            ? "No current estimates. Enter a posted total to compare."
            : "No matches. Try a larger radius."}
        </p>
      )}
      {rows.map((row) => {
        const { spot, metres, posted, estimate, rate } = row;
        const id = spot.number!;
        const total = posted ?? estimate;
        const [lng, lat] = spot.point;
        return (
          <div className={"price-row" + (best === row ? " best" : "")} key={id}>
            <div>
              {best === row && <b className="best-label">Cheapest known option</b>}
              {spot.url ? (
                <a href={spot.url} target="_blank" rel="noopener noreferrer">
                  {spot.name} ↗
                </a>
              ) : (
                <b>{spot.name}</b>
              )}
              <small>
                {kinds[spot.kind]} · {Math.round(metres)} m ·{" "}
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
              {spot.kind !== "street" && (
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
              <a
                href={
                  "https://www.google.com/maps/dir/?api=1&destination=" +
                  lat +
                  "," +
                  lng
                }
                target="_blank"
                rel="noopener noreferrer"
                aria-label={"Navigate to " + spot.name}
              >
                <Navigation size={13} /> Navigate
              </a>
            </div>
          </div>
        );
      })}
    </div>
  );
}
