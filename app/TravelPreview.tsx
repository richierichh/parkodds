import { Car, Footprints, LocateFixed } from "lucide-react";
import { useState } from "react";
import type { Spot } from "./parking";
import { travelEstimate, travelTime } from "./travel";

type Fix = { point: Spot["point"]; accuracy: number };

export default function TravelPreview({
  fix, destination, onFix,
}: {
  fix?: Fix;
  destination: Spot["point"];
  onFix: (fix: Fix) => void;
}) {
  const [status, setStatus] = useState<"idle" | "loading" | "failed">("idle");
  const estimate = travelEstimate(fix?.point, destination);
  function refresh() {
    if (!navigator.geolocation) return setStatus("failed");
    setStatus("loading");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        onFix({ point: [coords.longitude, coords.latitude], accuracy: coords.accuracy });
        setStatus("idle");
      },
      () => setStatus("failed"),
      { timeout: 10000, enableHighAccuracy: true },
    );
  }
  return (
    <div className="travel-preview" aria-live="polite">
      <div>
        <span>
          {estimate ? (
            <>
              <b>{estimate.metres < 1000 ? estimate.metres + " m" :
                (estimate.metres / 1000).toFixed(1) + " km"}</b> straight line from last GPS fix
            </>
          ) : "Distance and travel times"}
        </span>
        <button disabled={status === "loading"} onClick={refresh}>
          <LocateFixed size={15} aria-hidden="true" />
          {status === "loading" ? "Locating…" : estimate ? "Refresh" : "Use location"}
        </button>
      </div>
      {status === "failed" && <small>Location unavailable. Check location permissions and retry.</small>}
      {estimate && fix && (
        <>
          <div className="travel-times">
            <span><Footprints size={16} aria-hidden="true" />Walk ~{travelTime(estimate.walk)}</span>
            <span><Car size={16} aria-hidden="true" />Drive ~{travelTime(estimate.drive)}</span>
          </div>
          <small>Estimates at 4.8 and 24 km/h, excluding detours and traffic. GPS ±{Math.ceil(fix.accuracy)} m.</small>
        </>
      )}
    </div>
  );
}
