import type { Road } from "./activity";
export default function Insights({ road: r }: { road: Road }) {
  const hours = Array.from({ length: 24 }, (_, h) =>
    Array.from({ length: 7 }, (_, d) => r.counts[d * 24 + h] || 0).reduce(
      (a, b) => a + b,
    ),
  );
  return (
    <footer>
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
          The five levels compare nonpayment ticket activity on this block with
          2024 stays starting between 9 am and 6 pm. The model uses the selected
          month, weekday, time and duration, plus ticket history from 2025.
          Blocks need 30 nonpayment tickets that year.
        </p>
        <p>
          Comparable days use the same weekday, start minute and duration in
          2022–25, including days when parking may have been free. Confidence
          describes the amount of evidence. Medium needs tickets on four such
          days across two years including 2024 or 2025. High needs ten across
          three years including 2025. Otherwise it’s low. We don’t observe
          patrols or the number of unpaid stays.
        </p>
        <p>
          Street ranges approximate both curbs. Normalized street names and
          unique ranges matched 92.2% of filtered records. Accuracy is
          unaudited. Navigate opens an external map with the destination. Municipal property tickets are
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
