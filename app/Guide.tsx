import { LockKeyhole } from "lucide-react";
import { useEffect, useState } from "react";
import type { Spot } from "./parking";
import { historySummary, isGatedGarage, levels, unknown } from "./payment";

export default function Guide({
  spot,
  street,
  tier,
  status,
  date,
  time,
  duration,
}: {
  spot?: Spot;
  street?: number;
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
  const showHistory = !facility && tier >= 0;
  useEffect(() => {
    if (!showHistory) return;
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
  }, [street, showHistory]);
  const history =
    showHistory && minutes && historySummary(minutes, date, time, duration);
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
            "Nonpayment activity unknown"
          )}
        </strong>
        <small>
          {gated
            ? "Follow the posted rate and gate instructions."
            : "Street activity doesn’t cover this facility. Check posted rates and gate instructions."}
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
          <div className="scope">Nonpayment ticket activity</div>
          <strong>{status === "loading" ? "Checking…" : level.name}</strong>
        </div>
        <div className="meter" aria-hidden="true">
          {levels.map(({ name }, i) => (
            <i key={name} className={i <= tier ? "lit" : ""} />
          ))}
        </div>
      </div>
      {history ? (
        <div className="evidence">
          <span>
            {history.tickets} {history.tickets === 1 ? "ticket" : "tickets"} on{" "}
            <b>
              {history.active} of {history.days}
            </b>{" "}
            comparable days
          </span>
          <span>
            {history.confidence} confidence · Same weekday &amp; time · 2022–25
          </span>
        </div>
      ) : (
        <p>
          {status === "loading"
            ? "Loading block history…"
            : status === "error"
              ? "Estimate unavailable. Reload to retry."
              : !showHistory
                ? "Too little nonpayment history to rate this block."
                : minutes === null
                  ? "History and confidence unavailable."
                  : "Checking comparable days…"}
        </p>
      )}
      <small>Individual odds unknown. Check posted rates.</small>
    </div>
  );
}
