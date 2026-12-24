import { CreditCard, Info } from "lucide-react";
import { useEffect, useState } from "react";
import type { Spot } from "./parking";
import { advice, stayTier, type Fees, type PaymentModel } from "./payment";

// Only locations present in both Green P Park Modern and our facility inventory.
const gates: Record<string, string> = {
  "26": "37 Queen Street East",
  "34": "20 Dundas Square",
  "42": "91 Via Italia",
  "49": "30 Roehampton Avenue",
  "125": "323 Richmond Street East",
};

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
  const gated = facility && gates[spot.number!] === spot.name;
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
          <Info size={17} aria-hidden="true" />
          {advice(tier, fees, gated)}
        </strong>
        {gated ? (
          <a href="https://parking.greenp.com/parking-information/park-modern/">
            Green P entry and exit ↗
          </a>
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
                  ? "No verified nonpayment data inside this facility."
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
