import type { Road } from "./activity";
export function label(r: Road) {
  const nums = r.ranges.filter(Boolean);
  return (
    (nums.length ? Math.min(...nums) + "–" + Math.max(...nums) + " " : "") +
    r.name
  );
}
export function center(r: Road) {
  const a = r.path[0],
    b = r.path.at(-1)!;
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as [number, number];
}
export function distance(r: Pick<Road, "path">, x: number, y: number, scale = 80500) {
  let best = Infinity;
  for (let i = 1; i < r.path.length; i++) {
    const a = r.path[i - 1],
      b = r.path[i];
    const u = (a[0] - x) * scale,
      v = (a[1] - y) * 111000;
    const dx = (b[0] - a[0]) * scale,
      dy = (b[1] - a[1]) * 111000;
    const t = Math.max(
      0,
      Math.min(1, -(u * dx + v * dy) / (dx * dx + dy * dy || 1)),
    );
    best = Math.min(best, Math.hypot(u + t * dx, v + t * dy));
  }
  return best;
}
const normalize = (s: string) =>
  s
    .toLowerCase()
    .replace(/&(?:#x20|#32|nbsp);/g, " ")
    .replace(/\s+/g, " ")
    .replace(/\s*[-‐‑‒–—−]\s*/g, "-")
    .replace(/\./g, "")
    .replace(/\bstreet\b/g, "st")
    .replace(/\bavenue\b/g, "ave")
    .replace(/\broad\b/g, "rd")
    .replace(/\bwest\b/g, "w")
    .replace(/\beast\b/g, "e")
    .trim();
export function search(roads: Road[], query: string) {
  const input = normalize(query);
  if (!input) return [];
  const [, first, last, street] = input.match(
    /^(?:(\d+)(?:-(\d+))?\s+)?(.*)$/,
  )!;
  const side = Number(first) % 2 ? 0 : 2;
  const matches: { road: Road; priority: number }[] = [];
  for (const road of roads) {
    const name = normalize(road.name);
    if (!name.includes(street)) continue;
    let priority = name === street ? 2 : name.startsWith(street) ? 1 : 0;
    if (last) {
      // Display labels span both sides, even when their address ranges differ.
      const numbers = road.ranges.filter(Boolean);
      const low = Math.min(...numbers),
        high = Math.max(...numbers);
      if (+first < low || +last > high || +last < +first) continue;
      if (+first === low && +last === high && name === street) priority = 3;
    } else if (first) {
      const start = road.ranges[side],
        end = road.ranges[side + 1];
      if (!start || +first < start || +first > end) continue;
    }
    matches.push({ road, priority });
  }
  return matches
    .sort((a, b) => b.priority - a.priority || b.road.total - a.road.total)
    .slice(0, 8)
    .map(({ road }) => road);
}
