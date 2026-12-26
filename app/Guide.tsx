import { CreditCard, Info, LockKeyhole } from "lucide-react";
import { useEffect, useState } from "react";
import type { Spot } from "./parking";
import {
  advice,
  isGatedGarage,
  stayTier,
  type Fees,
  type PaymentModel,
} from "./payment";

let pending: Promise<PaymentModel> | undefined;
function loadModel() {
  return (pending ??= fetch("/payment-model.json")
    .then(async (response) => {
      if (!response.ok) throw Error();
      const model = await response.json();
      if (!model.profiles || !model.trees?.length || model.cuts?.length !== 2)
        throw Error();
      return model;
    })
    .catch((e) => {
      pending = undefined;
      throw e;
    }));
}

export default function Guide({
  spot,
  street,
  date,
  time,
  duration,
}: {
  spot?: Spot;
  street?: number;
  date: string;
  time: string;
  duration: number;
}) {
  const facility = !!spot && spot.kind !== "street";
  const gated = isGatedGarage(spot);
  const [model, setModel] = useState<PaymentModel | null>();
  const [fees, setFees] = useState<Fees>("unknown");
  useEffect(() => {
    if (facility) return;
    let active = true;
    loadModel().then(
      (value) => {
        if (active) setModel(value);
      },
      () => {
        if (active) setModel(null);
      },
    );
    return () => {
      active = false;
    };
  }, [facility]);
  const tier =
    !facility && model && street !== undefined
      ? stayTier(model, street, date, time, duration)
      : -1;
  const year = Math.min(2025, Number(date.slice(0, 4)) - 1);
  return (
    <div className={"guide level-" + tier} aria-live="polite">
      {!gated && (
        <label className="fees">
          <span>
            <CreditCard size={16} /> Posted fee for this stay
          </span>
          <select
            value={fees}
            onChange={(e) => setFees(e.target.value as Fees)}
          >
            <option value="unknown">Not checked</option>
            <option value="paid">Fee applies</option>
            <option value="free">Free or covered</option>
          </select>
        </label>
      )}
      <div className="recommendation">
        <strong>
          {gated ? (
            <LockKeyhole size={17} aria-hidden="true" />
          ) : (
            <Info size={17} aria-hidden="true" />
          )}
          {advice(tier, fees, gated)}
        </strong>
        {gated ? (
          <>
            <small>
              You must pay the posted rate. Follow the instructions at the gate.
            </small>
            <a href="https://parking.greenp.com/parking-information/park-modern/">
              Green P entry and exit ↗
            </a>
          </>
        ) : (
          <>
            {tier >= 0 ? (
              <>
                <div
                  className="tiers"
                  aria-label="Nonpayment ticket activity for this stay"
                >
                  {["Low", "Medium", "High"].map((name, i) => (
                    <span
                      key={name}
                      aria-current={tier === i ? "true" : undefined}
                    >
                      {name}
                    </span>
                  ))}
                </div>
                <small>
                  Nonpayment activity · {duration} min · {year} history
                </small>
                <small>
                  Block estimate only. Low activity doesn’t waive a fee.
                </small>
              </>
            ) : (
              <small>
                {facility
                  ? spot?.kind === "garage"
                    ? "Gate status unverified. If this garage is gated, you must pay the posted rate."
                    : "No verified nonpayment data inside this facility."
                  : model === undefined
                    ? "Checking nonpayment activity…"
                    : model === null
                      ? "Estimate unavailable."
                      : "Insufficient nonpayment history for this stay."}
              </small>
            )}
          </>
        )}
      </div>
    </div>
  );
}
