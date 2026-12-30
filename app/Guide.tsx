import { Info, LockKeyhole } from "lucide-react";
import { useEffect, useState } from "react";
import type { Spot } from "./parking";
import {
  historySummary,
  overallSummary,
  isGatedGarage,
  levels,
  unknown,
  type BlockHistory,
} from "./payment";

export default function Guide({
  spot,
  street,
  timed,
  block,
  tier,
  status,
  date,
  time,
  duration,
}: {
  spot?: Spot;
  street?: number;
  timed: boolean;
  block?: BlockHistory;
  tier: number;
  status: "loading" | "ready" | "error";
  date: string;
  time: string;
  duration: number;
}) {
  const facility = !!spot && spot.kind !== "street";
  const gated = isGatedGarage(spot);
  const level = levels[tier] ?? unknown;
  const [minutes, setMinutes] = useState<number[] | null>();
  const showHistory = timed && !facility && tier >= 0;
  useEffect(() => {
    if (!showHistory || minutes !== undefined) return;
    const controller = new AbortController();
    fetch("/nonpayment/" + (street % 32) + ".json", {
      signal: controller.signal,
    })
      .then((response) => {
        if (!response.ok) throw Error();
        return response.json();
      })
      .then((data) => {
        if (!controller.signal.aborted)
          setMinutes(Array.isArray(data[street]) ? data[street] : null);
      })
      .catch(() => {
        if (!controller.signal.aborted) setMinutes(null);
      });
    return () => controller.abort();
  }, [street, showHistory, minutes]);
  const history =
    !timed && block && tier >= 0
      ? overallSummary(block)
      : showHistory && minutes && historySummary(minutes, date, time, duration);
  if (facility)
    return (
      <div className="guide recommendation">
        <strong>
          {gated ? (
            <>
              <LockKeyhole size={17} />
              Gated garage · Payment required
            </>
          ) : (
            "No rating for this facility"
          )}
        </strong>
        <small>
          {gated
            ? "Follow the posted rate and gate instructions."
            : "Check posted rates and gate instructions."}
        </small>
        {gated && (
          <a href="https://parking.greenp.com/parking-information/park-modern/">
            Green P entry and exit ↗
          </a>
        )}
      </div>
    );
  return (
    <div
      className="activity"
      aria-live="polite"
      style={{ "--activity": level.color } as React.CSSProperties}
    >
      <div className="activity-head">
        <div>
          <div className="scope">Ticketing frequency</div>
          <strong className={tier < 0 ? "unrated" : undefined}>
            {status === "loading" ? "Checking…" : status === "error"
              ? "Unavailable" : tier < 0 ? "Insufficient data" : level.name}
          </strong>
          <div className="scope">For unpaid parking · 2022–25</div>
        </div>
        <ActivityDial tier={tier} />
      </div>
      {history ? (
        <>
          <dl className="evidence">
            <div>
              <dt>Tickets</dt>
              <dd>{history.tickets.toLocaleString()}</dd>
            </div>
            <div>
              <dt>Days with tickets</dt>
              <dd>{history.active.toLocaleString()} of {history.days.toLocaleString()}</dd>
            </div>
            <div>
              <dt>Data reliability</dt>
              <dd>{history.confidence}</dd>
            </div>
          </dl>
          {timed && <p>Counts include only the same weekday and time window.</p>}
        </>
      ) : (
        <p>
          {status === "loading"
            ? "Loading block history…"
            : status === "error"
              ? "Estimate unavailable. Reload to retry."
              : !showHistory
                ? "Too few tickets to rate this block for this period."
                : minutes === null
                  ? "Ticket counts and data reliability unavailable."
                  : "Checking comparable days…"}
        </p>
      )}
      <small>
        <Info size={14} aria-hidden="true" />
        Your odds are unknown. Check posted rates.
      </small>
    </div>
  );
}

// Each segment corresponds to one map level. Leave the needle off when
// there is no estimate, so missing data never reads as the lowest level.
export function ActivityDial({ tier }: { tier: number }) {
  return (
    <svg className="dial" viewBox="0 0 112 68" aria-hidden="true">
      {levels.map(({ name, color }, i) => (
        <path
          key={name}
          transform={`rotate(${i * 36} 56 58)`}
          d="M 9.26 53.09 A 47 47 0 0 1 15.3 34.5"
          fill="none"
          stroke={tier < 0 ? unknown.color : color}
          strokeWidth="7.5"
          strokeLinecap="round"
        />
      ))}
      {tier >= 0 && (
        <g
          className="needle"
          style={{ transform: `rotate(${(tier - 2) * 36}deg)` }}
        >
          <path d="M51.4 57 L54.7 22 Q56 19 57.3 22 L60.6 57Z" />
          <circle cx="56" cy="58" r="6.4" />
          <circle cx="56" cy="58" r="2.25" fill="white" />
        </g>
      )}
    </svg>
  );
}
