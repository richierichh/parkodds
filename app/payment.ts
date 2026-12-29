type Node = number | [number, number, number, number];
export type PaymentModel = {
  maxMinutes: number;
  trees: Node[][];
  cuts: [number, number, number, number];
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
    ...stats.slice(180, 183),
  ];
}

export function stayTier(
  model: PaymentModel,
  street: number,
  date: string,
  time: string,
  duration: number,
) {
  if (!date || !time || !(duration > 0 && duration <= model.maxMinutes))
    return -1;
  const year = Math.min(2025, Number(date.slice(0, 4)) - 1);
  const stats = model.profiles[year]?.[street];
  if (stats?.length !== 183) return -1;
  const p = classify(model, stayFeatures(stats, date, time, duration));
  return activityTier(p, model.cuts);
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

export const levels = [
  { name: "Very low", color: "#008463" },
  { name: "Low", color: "#80bb36" },
  { name: "Moderate", color: "#efb91a" },
  { name: "High", color: "#f47a21" },
  { name: "Very high", color: "#db354c" },
];
export const unknown = { name: "Unknown", color: "#9caec0" };

export function activityTier(p: number, cuts: number[]) {
  if (!Number.isFinite(p) || cuts.length !== levels.length - 1) return -1;
  const index = cuts.findIndex((cut) => p < cut);
  return index < 0 ? cuts.length : index;
}

export function mapTiers(
  model: PaymentModel,
  date: string,
  time: string,
  duration: number,
) {
  const tiers: Record<number, number> = {};
  const year = Math.min(2025, Number(date.slice(0, 4)) - 1);
  if (model && date && time) {
    for (const id of Object.keys(model.profiles[year] ?? {}))
      tiers[+id] = stayTier(model, +id, date, time, duration);
  }
  return tiers;
}

// Count comparable stays, not calendar dates of issue. A stay crossing
// midnight belongs to its arrival day. Exclude incomplete final windows.
export function historySummary(
  minutes: number[],
  date: string,
  time: string,
  duration: number,
) {
  const [h, m] = time.split(":").map(Number);
  const weekday = new Date(date + "T00:00:00Z").getUTCDay();
  const first = ((weekday + 1) % 7) * 1440 + h * 60 + m; // Jan 1 2022 was Saturday
  const week = 7 * 1440;
  const days = Math.floor((1461 * 1440 - first - duration) / week) + 1;
  let tickets = 0;
  const active = new Set<number>(),
    years = new Set<number>();
  for (const minute of minutes) {
    const elapsed = minute - first;
    const i = Math.floor(elapsed / week);
    if (elapsed < 0 || i >= days || elapsed % week >= duration) continue;
    tickets++;
    active.add(i);
    years.add(
      new Date(Date.UTC(2022, 0, 1, 0, first + i * week)).getUTCFullYear(),
    );
  }
  const confidence = evidenceLevel(active.size, years);
  return { tickets, days, active: active.size, confidence };
}

function evidenceLevel(days: number, years: Set<number>) {
  return days >= 10 && years.size >= 3 && years.has(2025)
    ? "High"
    : days >= 4 && years.size >= 2 && (years.has(2024) || years.has(2025))
      ? "Medium"
      : "Low";
}

export type BlockHistory = { years: [number, number][]; hours: number[] };
export type OverallHistory = Record<number, BlockHistory>;

export function overallSummary(block: BlockHistory) {
  const years = new Set<number>();
  let tickets = 0,
    active = 0;
  block.years.forEach(([count, days], i) => {
    tickets += count;
    active += days;
    if (days) years.add(2022 + i);
  });
  return {
    tickets,
    active,
    days: 1461,
    confidence: evidenceLevel(active, years),
  };
}

// Compare distinct nonpayment ticket dates, so one burst of tickets counts
// only once. Tied blocks always share a level, even at a quintile boundary.
export function overallTiers(history: OverallHistory) {
  const eligible: [number, number][] = [];
  for (const [id, block] of Object.entries(history)) {
    const { tickets, active } = overallSummary(block);
    if (tickets >= 30 && block.years[3][0] > 0) eligible.push([+id, active]);
  }
  const tiers: Record<number, number> = {};
  if (!eligible.length) return tiers;
  eligible.sort((a, b) => a[1] - b[1]);
  const cuts = levels
    .slice(1)
    .map(
      (_, i) =>
        eligible[Math.floor(((i + 1) * eligible.length) / levels.length)][1],
    );
  for (const [id, days] of eligible) tiers[id] = activityTier(days, cuts);
  return tiers;
}
