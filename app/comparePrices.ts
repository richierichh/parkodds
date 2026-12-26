import type { Spot } from "./parking";

type Period = { half: number; day: number | null; night: number | null };
type Rate = {
  checked: string;
  weekday: Period;
  weekend: Period;
  sunday?: Period;
  firstHour?: number;
  event?: boolean;
  stayCap?: number;
  start: number;
  end: number;
};

export function stayCost(
  rate: Rate,
  date: string,
  time: string,
  minutes: number,
) {
  const weekday = new Date(date + "T12:00Z").getUTCDay();
  const [h, m] = time.split(":").map(Number);
  const entry = h * 60 + m;
  let total = 0;
  // Bill each started half-hour once. Overnight caps belong to the evening
  // the period began, including arrivals after midnight.
  const spent = new Map<string, number>();
  for (let elapsed = 0; elapsed < minutes; elapsed += 30) {
    const clock = entry + elapsed;
    const local = clock % 1440;
    const day = local >= rate.start && local < rate.end;
    const index = Math.floor(clock / 1440) - Number(local < rate.start);
    const period = index + ":" + day;
    const weekend = [0, 6].includes((weekday + index + 7) % 7);
    const terms =
      (weekday + index + 7) % 7 === 0 && rate.sunday
        ? rate.sunday
        : weekend
          ? rate.weekend
          : rate.weekday;
    const cap = (day ? terms.day : terms.night) ?? Infinity;
    const price =
      rate.firstHour && [0, 6].includes(weekday) && elapsed < 60
        ? rate.firstHour
        : terms.half;
    const previous = spent.get(period) ?? 0;
    const amount = Math.min(cap - previous, price);
    spent.set(period, previous + amount);
    total += amount;
  }
  return Math.min(total, rate.stayCap ?? Infinity);
}

export function comparePrices(
  spots: Spot[],
  origin: [number, number],
  minutes: number,
  rates: Record<string, Rate>,
  quotes: Record<string, string>,
  radius: number,
  date: string,
  time: string,
  now = Date.now(),
) {
  return spots
    .flatMap((spot) => {
      if (!spot.number || spot.kind === "street") return [];
      const metres = Math.hypot(
        (spot.point[0] - origin[0]) * 80500,
        (spot.point[1] - origin[1]) * 111000,
      );
      if (metres > radius) return [];
      const quote = quotes[spot.number]?.trim();
      const posted =
        quote && /^\d+(\.\d{0,2})?$/.test(quote)
          ? Math.round(Number(quote) * 100)
          : null;
      const rate = rates[spot.number];
      const fresh = rate && now - Date.parse(rate.checked) < 15 * 86400000;
      const estimate = fresh ? stayCost(rate, date, time, minutes) : null;
      return [{ spot, metres, posted, estimate, rate }];
    })
    .sort(
      (a, b) =>
        Number(b.posted !== null) - Number(a.posted !== null) ||
        (a.posted ?? a.estimate ?? Infinity) -
          (b.posted ?? b.estimate ?? Infinity) ||
        a.metres - b.metres,
    );
}
