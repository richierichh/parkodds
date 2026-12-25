type Node = number | [number, number, number, number];
export type PaymentModel = {
  trees: Node[][];
  cuts: [number, number];
  profiles: Record<string, Record<string, number[]>>;
};

export function classify(model: PaymentModel, features: number[]) {
  let logit = 0;
  for (const tree of model.trees) {
    let node = tree[0];
    while (typeof node !== "number") {
      const [feature, threshold, left, right] = node;
      node = tree[features[feature] <= threshold ? left : right];
    }
    logit += node;
  }
  return 1 / (1 + Math.exp(-logit));
}

export function stayFeatures(
  stats: number[],
  date: string,
  time: string,
  duration: number,
) {
  const start = new Date(date + "T00:00:00Z");
  const month = start.getUTCMonth() + 1,
    day = start.getUTCDay();
  const [hour, minute] = time.split(":").map(Number);
  let weekly = 0,
    pooled = 0;
  for (let offset = 0; offset * 60 < minute + duration; offset++) {
    const overlap =
      Math.min(60, minute + duration - offset * 60) -
      (offset === 0 ? minute : 0);
    weekly += overlap * stats[(day * 24 + hour + offset) % 168];
    for (let d = 0; d < 7; d++)
      pooled += overlap * stats[d * 24 + ((hour + offset) % 24)];
  }
  return [
    month,
    day,
    hour,
    duration,
    stats.slice(0, 168).reduce((a, b) => a + b, 0),
    stats[167 + month],
    weekly,
    pooled,
  ];
}

export function stayTier(
  model: PaymentModel,
  street: number,
  date: string,
  time: string,
  duration: number,
) {
  if (!date || !time) return -1;
  const year = Math.min(2025, Number(date.slice(0, 4)) - 1);
  const stats = model.profiles[year]?.[street];
  if (!stats) return -1;
  const p = classify(model, stayFeatures(stats, date, time, duration));
  return p < model.cuts[0] ? 0 : p < model.cuts[1] ? 1 : 2;
}

// Only locations present in both Green P Park Modern and our facility inventory.
const gates: Record<string, string> = {
  "26": "37 Queen Street East",
  "34": "20 Dundas Square",
  "42": "91 Via Italia",
  "49": "30 Roehampton Avenue",
  "125": "323 Richmond Street East",
};

export function isGatedGarage(spot?: {
  kind: string;
  number?: string;
  name: string;
}) {
  return (
    spot?.kind === "garage" && !!spot.number && gates[spot.number] === spot.name
  );
}

export type Fees = "unknown" | "paid" | "free";
export function advice(tier: number, fees: Fees, gated: boolean) {
  if (gated) return "Gated garage · Payment required";
  if (fees === "paid") return "Pay the posted rate";
  if (fees === "free") return "No payment needed for this stay";
  if (tier === 0) return "Skip payment only if this stay is free";
  if (tier === 1) return "Check the meter and pay if required";
  if (tier === 2) return "Pay the posted rate unless exempt";
  return "Check the posted hours and rate";
}
