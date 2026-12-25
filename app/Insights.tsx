import type { Road } from "./activity";
export default function Insights({
  road: r,
}: {
  road: Road & { matches: number };
}) {
  const hours = Array.from({ length: 24 }, (_, h) =>
    Array.from({ length: 7 }, (_, d) => r.counts[d * 24 + h] || 0).reduce(
      (a, b) => a + b,
    ),
  );
  return (
    <footer>
      <strong>{r.matches} matched tickets in overlapping weekday hours</strong>
      <p>
        Jan 2022 – Dec 2025 · {r.total.toLocaleString()} total on this block
      </p>
      {r.total > 0 && (
        <>
          <strong>Tickets by hour · all days</strong>
          <div className="chart">
            {hours.map((n, h) => (
              <div
                key={h}
                title={h + ":00 · " + n}
                style={{ height: (100 * n) / Math.max(...hours) + "%" }}
              />
            ))}
          </div>
          <div className="axis">
            <span>12 am</span>
            <span>6 am</span>
            <span>Noon</span>
            <span>6 pm</span>
          </div>
          <p>Most common violation · {r.top}</p>
        </>
      )}
      <details>
        <summary>Method, sources & privacy</summary>
        <p>
          We rank Toronto blocks with at least 120 tickets overall and 3 in the
          selected weekday and time window. Partial hours count proportionally.
          At least 100 blocks must qualify. Ties share the middle rank. Red
          means the block ranks 67 or higher among those blocks. The rank does
          not estimate your chance of a ticket.
        </p>
        <p>
          Street ranges approximate both curbs. Normalized street names and
          unique ranges matched 92.2% of filtered records. Accuracy is
          unaudited. GPS stays on this device. Municipal property tickets are
          counted separately at unique Green P addresses. An address match
          cannot identify the exact stall or establish that a ticket was issued
          inside a garage.
        </p>
        <a href="https://open.toronto.ca/open-data-licence/">
          Contains information licensed under the Open Government Licence –
          Toronto
        </a>{" "}
        · Parking Tickets and Toronto Centreline
      </details>
    </footer>
  );
}
