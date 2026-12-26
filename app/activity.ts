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
// Pool the same clock hours across seven days. Add one day at the
// block's overall hourly average so an empty window is not a zero-risk claim.
function pooledActivity(road: Road, hours: [number, number][]) {
  let value = 0;
  for (const [hour, weight] of hours) {
    let count = road.total / 168;
    for (let i = hour % 24; i < 168; i += 24) count += road.counts[i] || 0;
    value += count * weight;
  }
  return value;
}

export function analyze(roads: Road[], hours: [number, number][]) {
  const reference: number[] = [];
  const results = roads.map((r) => {
    let matches = 0,
      ticketMinutes = 0;
    for (const [hour, weight] of hours) {
      const count = r.counts[hour] || 0;
      matches += count;
      ticketMinutes += count * Math.round(weight * 60);
    }
    const weightedMatches = ticketMinutes / 60;
    // Keep estimates out of the weekday reference distribution.
    const value =
      r.total >= 120 && weightedMatches >= 3
        ? expectedCount(r.counts, hours)
        : null;
    if (value !== null) reference.push(value);
    return { ...r, matches, weightedMatches, score: value, estimated: false };
  });
  reference.sort((a, b) => a - b);
  const pooled = hours.length
    ? results.map((r) => (r.total >= 120 ? pooledActivity(r, hours) : null))
    : [];
  const broader = pooled
    .filter((value) => value !== null)
    .sort((a, b) => a - b);
  for (const [index, r] of results.entries()) {
    if (r.total < 120) continue;
    const fallback = pooled[index];
    if (r.score !== null && reference.length >= 100) {
      r.score = rank(reference, r.score);
    } else {
      r.estimated = broader.length >= 100;
      r.score = r.estimated ? rank(broader, fallback) : null;
    }
  }
  return results;
}

// Evidence for the historical rank only. Each hex digit stores one bit per
// year with tickets in that weekday hour, from 2022 (bit 0) to 2025 (bit 3).
export function rankConfidence(
  road: { score: number | null; weightedMatches: number; estimated?: boolean },
  hours: [number, number][],
  coverage?: string,
) {
  if (
    road.estimated ||
    road.score === null ||
    !coverage ||
    !/^[0-9a-f]{168}$/.test(coverage)
  )
    return null;
  let mask = 0;
  for (const [hour, weight] of hours) {
    // A few minutes spilling into another hour shouldn't add years of support.
    if (weight >= 0.25) mask |= parseInt(coverage[hour], 16);
  }
  const years = [1, 2, 4, 8].filter((bit) => mask & bit).length;
  const includes2025 = (mask & 0b1000) !== 0;
  const includes2024OrLater = (mask & 0b1100) !== 0;
  const level =
    road.weightedMatches >= 20 && years >= 3 && includes2025
      ? "High"
      : road.weightedMatches >= 10 && years >= 2 && includes2024OrLater
        ? "Medium"
        : "Low";
  return { level, years };
}
