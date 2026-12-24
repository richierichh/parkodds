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
export function distance(r: Road, x: number, y: number) {
  let best = Infinity;
  for (let i = 1; i < r.path.length; i++) {
    const a = r.path[i - 1],
      b = r.path[i];
    const u = (a[0] - x) * 80500,
      v = (a[1] - y) * 111000;
    const dx = (b[0] - a[0]) * 80500,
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
    .replace(/\./g, "")
    .replace(/\bstreet\b/g, "st")
    .replace(/\bavenue\b/g, "ave")
    .replace(/\broad\b/g, "rd")
    .replace(/\bwest\b/g, "w")
    .replace(/\beast\b/g, "e")
    .trim();
export function search(roads: Road[], query: string) {
  const [, num, s] = normalize(query).match(/^(?:(\d+)\s+)?(.*)$/)!;
  const i = Number(num) % 2 ? 0 : 2;
  return roads
    .filter(
      (r) =>
        normalize(r.name).startsWith(s) &&
        (!num ||
          (r.ranges[i] > 0 && +num >= r.ranges[i] && +num <= r.ranges[i + 1])),
    )
    .sort((a, b) => b.total - a.total)
    .slice(0, 8);
}
