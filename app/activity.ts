export type Road = {
  id: number;
  name: string;
  path: number[][];
  ranges: number[];
  years: number[][];
  counts: Record<number, number>;
  total: number;
  top: string;
};
export function windowHours(date: string, time: string, minutes: number) {
  const [h, m] = time.split(":").map(Number);
  let start = new Date(date + "T12:00Z").getUTCDay() * 1440 + h * 60 + m;
  const hours: [number, number][] = [];
  while (minutes > 0) {
    const span = Math.min(60 - (start % 60), minutes);
    hours.push([Math.floor(start / 60) % 168, span / 60]);
    start += span;
    minutes -= span;
  }
  return hours;
}
export function rank(sorted: number[], value: number) {
  function bound(upper: boolean) {
    let lo = 0,
      hi = sorted.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (sorted[mid] < value || (upper && sorted[mid] === value)) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }
  return Math.round((50 * (bound(false) + bound(true))) / sorted.length);
}
// Sunday-first weekday totals for Jan 2022 through Dec 2025.
const observedDays = [209, 209, 209, 209, 208, 208, 209];
export function expectedCount(
  counts: Record<number, number>,
  hours: [number, number][],
) {
  return hours.reduce(
    (s, [i, w]) =>
      s + ((counts[i] || 0) * w) / observedDays[Math.floor(i / 24)],
    0,
  );
}
export function analyze(roads: Road[], hours: [number, number][]) {
  const values = roads.map((r) => expectedCount(r.counts, hours));
  const reference = values
    .filter((_, i) => roads[i].total >= 120)
    .sort((a, b) => a - b);
  return roads.map((r, i) => {
    const matches = hours.reduce((s, [j]) => s + (r.counts[j] || 0), 0);
    return {
      ...r,
      matches,
      score:
        r.total >= 120 && matches >= 3 && reference.length >= 100
          ? rank(reference, values[i])
          : null,
    };
  });
}
