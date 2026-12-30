import { useState } from "react";
import { clockLabel } from "./schedule";
import type { BlockHistory } from "./payment";
import properties from "../public/properties.json";
import occupancy from "../public/occupancy.json";
import type { Spot } from "./parking";
import type { Road } from "./activity";

type History = Pick<Road, "total" | "years" | "counts">;
const records: Record<string, History> = properties;
const reports: Record<
  string,
  { period: string; spaces: string; peak: string }
> = occupancy;

export function Capacity({ spot }: { spot: Spot }) {
  const report = reports[spot.number!];
  return report ? (
    <>
      {report.spaces} spaces · {report.peak} average daily peak occupancy (
      {report.period})
    </>
  ) : (
    <>
      {spot.capacity || "Unknown"} spaces listed in 2019. Verify before
      visiting.
    </>
  );
}

export default function Frequency({
  road,
  spot,
  block,
}: {
  road?: Road;
  spot?: Spot;
  block?: BlockHistory;
}) {
  const [all, setAll] = useState(false);
  const facility = spot && spot.kind !== "street";
  const data = facility ? records["P" + spot.number] : road;
  if (!data) return null;
  const fees = !facility && !all ? block : undefined;
  const years = fees?.years ?? data.years;
  const total = years.reduce((sum, [count]) => sum + count, 0);
  const days = years.reduce((sum, [, n]) => sum + n, 0);
  const hours =
    fees?.hours ??
    Array.from({ length: 24 }, (_, hour) => {
      let count = 0;
      for (let h = hour; h < 168; h += 24) count += data.counts[h] || 0;
      return count;
    });
  return (
    <div className="frequency">
      {!facility && block && (
        <div className="scope-tabs" role="group" aria-label="Ticket category">
          <button aria-pressed={!all} onClick={() => setAll(false)}>
            Unpaid parking
          </button>
          <button aria-pressed={all} onClick={() => setAll(true)}>
            All violations
          </button>
        </div>
      )}
      <div className="scope">
        {facility
          ? "Municipal property at this address"
          : fees
            ? "Tickets for unpaid parking"
            : "All violations on this block"}{" "}
        · All hours · 2022–25
      </div>
      {days ? (
        <>
          <strong>
            {total.toLocaleString()} {total === 1 ? "ticket" : "tickets"} on{" "}
            {days.toLocaleString()} of 1,461 days
          </strong>
          <table>
            <caption>By year</caption>
            <thead>
              <tr>
                <th>Year</th>
                <th>Tickets</th>
                <th>Days with tickets</th>
              </tr>
            </thead>
            <tbody>
              {years.map(([count, n], i) => (
                <tr key={i}>
                  <td>{2022 + i}</td>
                  <td>{count.toLocaleString()}</td>
                  <td>
                    <span
                      style={{ width: (100 * n) / (i === 2 ? 366 : 365) + "%" }}
                    />
                    {n}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <HourlyChart key={fees ? "fees" : "all"} hours={hours} />
        </>
      ) : (
        <strong>No matching tickets recorded</strong>
      )}
    </div>
  );
}

export function HourlyChart({ hours }: { hours: number[] }) {
  const peak = Math.max(...hours);
  const [index, select] = useState(hours.indexOf(peak));
  const description = (h: number) =>
    clockLabel(h + ":00") +
    " · " +
    hours[h].toLocaleString() +
    (hours[h] === 1 ? " ticket" : " tickets");
  return (
    <>
      <div className="chart-title">
        <b>Tickets by hour</b>
        <span aria-live="polite">{description(index)}</span>
      </div>
      <div className="chart" role="group" aria-label="Tickets by hour">
        {hours.map((n, h) => (
          <button
            key={h}
            title={description(h)}
            aria-label={description(h)}
            aria-pressed={h === index}
            onClick={() => select(h)}
            onFocus={() => select(h)}
          >
            <span style={{ height: (100 * n) / peak + "%" }} />
          </button>
        ))}
      </div>
      <div className="axis" aria-hidden="true">
        <span>12 am</span>
        <span>6 am</span>
        <span>Noon</span>
        <span>6 pm</span>
      </div>
    </>
  );
}
