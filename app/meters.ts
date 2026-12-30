import type { Spot } from "./parking";

export type MeterWindow = [
  day: number,
  start: number,
  end: number,
  limit: number,
  ...cents: number[],
];
export type MeterInfo = {
  code: string;
  area: string;
  info: string;
  street: string;
  block: string;
  id: number;
  policy: MeterWindow[];
};
export type MeterData = {
  meters: [
    number,
    number,
    string,
    string,
    string,
    string,
    string,
    string,
    number,
  ][];
  facilities: Spot[];
  profiles: Record<string, Record<number, number>>;
  activity: Record<string, number[]>;
  paths: Record<string, number[][][]>;
  policies: MeterWindow[][];
  checked: string;
};

export function prepareMeters(data: MeterData) {
  const streets = Object.keys(data.profiles);
  const ids = new Map(streets.map((name, i) => [name, i]));
  const blocks = new Map<string, number>();
  const meters = data.meters.map(
    ([x, y, name, area, code, info, street, block, policy], i): Spot => {
      const id = ids.get(street)!;
      if (!blocks.has(block)) blocks.set(block, id);
      return {
        kind: "street",
        point: [x, y],
        name,
        number: "meter-" + i,
        meter: {
          code,
          area,
          info,
          street,
          block,
          id,
          policy: data.policies[policy],
        },
      };
    },
  );
  const lines = Object.entries(data.paths).flatMap(([block, paths]) => {
    const id = blocks.get(block)!;
    return paths.map((path) => ({
      id,
      name: streets[id].split(" / ").at(-1)!,
      path,
      block,
    }));
  });
  // Give less common off-street pins priority in crowded viewports.
  return { streets, lines, inventory: [...data.facilities, ...meters] };
}

const normalize = (s: string) =>
  s
    .toLowerCase()
    .replace(/(\d+)(st|nd|rd|th)\b/g, "$1")
    .replace(/\bstreet\b/g, "st")
    .replace(/\bavenue\b/g, "ave")
    .replace(/\beast\b/g, "e")
    .replace(/\bwest\b/g, "w")
    .replace(/[.#,]/g, "")
    .replace(/\s+/g, " ")
    .trim();

export function meterIndex(spots: Spot[]) {
  return spots.map((spot) => {
    const m = spot.meter;
    const address = normalize(spot.name);
    const street = normalize(m?.street.split(" / ").at(-1) ?? "");
    return {
      spot,
      address,
      street,
      text: [address, street, m?.area, m?.code].join(" ").toLowerCase(),
    };
  });
}

export function searchMeters(
  index: ReturnType<typeof meterIndex>,
  query: string,
) {
  const q = normalize(query);
  if (!q) return [];
  const parts = q.split(" ");
  const results: Spot[][] = [[], [], []];
  for (const { spot, address, street, text } of index) {
    if (!parts.every((t) => text.includes(t))) continue;
    const priority =
      spot.meter?.code.toLowerCase() === q
        ? 0
        : street.startsWith(q) || address.startsWith(q)
          ? 1
          : 2;
    if (results[priority].length < 8) results[priority].push(spot);
  }
  return results.flat().slice(0, 8);
}

// Local minute offsets in April 2025. Count only complete comparable stays,
// assigning tickets after midnight to the arrival date.
export function meterSummary(
  minutes: number[],
  date: string,
  time: string,
  duration: number,
) {
  const timed = !!date;
  const [h, m] = time.split(":").map(Number);
  const weekday = new Date(date + "T12:00Z").getUTCDay();
  const first = timed ? ((weekday + 5) % 7) * 1440 + h * 60 + m : 0; // April 1 was Tuesday
  const stride = timed ? 10080 : 1440;
  const length = timed ? duration : 1440;
  const days = Math.floor((30 * 1440 - first - length) / stride) + 1;
  const active = new Set<number>();
  let tickets = 0;
  for (const minute of minutes) {
    const elapsed = minute - first;
    if (elapsed < 0 || elapsed >= days * stride || elapsed % stride >= length)
      continue;
    tickets++;
    active.add(Math.floor(elapsed / stride));
  }
  return { tickets, days, active: active.size };
}

export function meterScores(
  data: MeterData,
  streets: string[],
  date: string,
  time: string,
  duration: number,
) {
  const summaries = streets.map((street) =>
    meterSummary(data.activity[street] ?? [], date, time, duration),
  );
  const eligible = summaries
    .map((s) => s.tickets)
    .filter((n) => n >= 3)
    .sort((a, b) => a - b);
  const tiers: Record<number, number> = {};
  // Mid-ranks keep tied streets together, including in short, sparse windows.
  const ranks = new Map<number, number>();
  for (let i = 0; i < eligible.length;) {
    let end = i + 1;
    while (eligible[end] === eligible[i]) end++;
    ranks.set(eligible[i], Math.round((50 * (i + end)) / eligible.length));
    i = end;
  }
  const results = summaries.map((summary, id) => {
    const rank = eligible.length >= 20 ? ranks.get(summary.tickets) : undefined;
    tiers[id] = rank === undefined ? -1 : Math.min(4, Math.floor(rank / 20));
    return { ...summary, rank };
  });
  return { tiers, results };
}
