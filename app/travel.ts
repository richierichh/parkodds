type Point = [number, number];

export function travelEstimate(origin: Point | undefined, destination: Point) {
  if (!origin || ![...origin, ...destination].every(Number.isFinite)) return null;
  const rad = Math.PI / 180;
  const [lng, lat] = origin;
  const [x, y] = destination;
  const a = Math.sin((y - lat) * rad / 2) ** 2 +
    Math.cos(lat * rad) * Math.cos(y * rad) * Math.sin((x - lng) * rad / 2) ** 2;
  const metres = 12742000 * Math.asin(Math.min(1, Math.sqrt(a)));
  // Same walking pace as Cheapest, with a fixed urban driving speed.
  return {
    metres: Math.round(metres),
    walk: Math.ceil(metres / 80),
    drive: Math.ceil(metres / 400),
  };
}

export function travelTime(minutes: number) {
  if (minutes < 60) return minutes + " min";
  const rest = minutes % 60;
  return Math.floor(minutes / 60) + " hr" + (rest ? " " + rest + " min" : "");
}
