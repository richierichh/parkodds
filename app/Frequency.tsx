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
  hours,
}: {
  road?: Road;
  spot?: Spot;
  hours: [number, number][];
}) {
  const facility = spot && spot.kind !== "street";
  const data = facility ? records["P" + spot.number] : road;
  if (!data) return null;
  const days = data.years.reduce((sum, [, d]) => sum + d, 0);
  const windowMatches = hours.reduce(
    (sum, [h]) => sum + (data.counts[h] || 0),
    0,
  );
  const scope = facility
    ? "Municipal property at this address"
    : "All violations on this block";
  return (
    <div className="frequency">
      <div className="scope">{scope} · 2022–25</div>
      {days ? (
        <>
          <strong>
            {data.total.toLocaleString()}{" "}
            {data.total === 1 ? "ticket" : "tickets"} on {days.toLocaleString()}{" "}
            of 1,461 days
          </strong>
          <details key={spot?.name ?? road?.id}>
            <summary>
              <span>By year</span> · {windowMatches.toLocaleString()} in
              selected weekday hours
            </summary>
            <table>
              <thead>
                <tr>
                  <th>Year</th>
                  <th>Tickets</th>
                  <th>Days with tickets</th>
                </tr>
              </thead>
              <tbody>
                {data.years.map(([count, n], i) => (
                  <tr key={i}>
                    <td>{2022 + i}</td>
                    <td>{count.toLocaleString()}</td>
                    <td>
                      <span
                        style={{
                          width: (100 * n) / (i === 2 ? 366 : 365) + "%",
                        }}
                      />
                      {n}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p>
              Annual totals cover all hours. Selected hours include whole
              overlapping hours across all four years. A day counts once even
              with multiple tickets. {facility ? "Address match only. " : ""}
              Tickets don’t measure officer visits.
            </p>
          </details>
        </>
      ) : (
        <strong>Frequency unknown · no matching records</strong>
      )}
    </div>
  );
}
