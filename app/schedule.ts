const clocks = new Map<string, Intl.DateTimeFormat>();
function clock(timeZone: string) {
  if (!clocks.has(timeZone))
    clocks.set(
      timeZone,
      new Intl.DateTimeFormat("sv-SE", {
        timeZone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      }),
    );
  return clocks.get(timeZone)!;
}

export function localStart(now: number, zone = "America/Toronto") {
  const [date, time] = clock(zone).format(now).split(" ");
  return { date, time };
}

export function upcoming(now: number, zone = "America/Toronto") {
  const quarter = 15 * 60000;
  const start = (Math.floor(now / quarter) + 1) * quarter;
  const days = new Map<string, string[]>();
  // Step through real instants so skipped spring hours are never offered.
  for (let i = 0; i < 31 * 96; i++) {
    const { date, time } = localStart(start + i * quarter, zone);
    if (!days.has(date)) {
      if (days.size === 30) break;
      days.set(date, []);
    }
    const times = days.get(date)!;
    if (!times.includes(time)) times.push(time);
  }
  return days;
}

export function clockLabel(time: string) {
  const [hour, minute] = time.split(":");
  return (+hour % 12 || 12) + ":" + minute + (+hour < 12 ? " AM" : " PM");
}

export const stayLengths = [
  30,
  60,
  90,
  120,
  180,
  240,
  ...Array.from({ length: 20 }, (_, i) => (i + 5) * 60),
];
export function durationLabel(minutes: number) {
  return [
    Math.floor(minutes / 60) ? Math.floor(minutes / 60) + " hr" : "",
    minutes % 60 ? (minutes % 60) + " min" : "",
  ]
    .filter(Boolean)
    .join(" ");
}

// Use the next selected morning checkout in city wall-clock time.
// A 1 am arrival and an 8 am departure belong to the same calendar day.
export function stayWindow(
  date: string,
  time: string,
  length: number | "overnight",
  checkoutHour: number,
) {
  const [hour, minute] = time.split(":").map(Number);
  const start = hour * 60 + minute;
  const duration =
    length === "overnight"
      ? ((checkoutHour * 60 - start + 1439) % 1440) + 1
      : length;
  const end = start + duration;
  const departure = new Date(date + "T00:00:00Z");
  departure.setUTCMinutes(end);
  return {
    duration,
    endDate: departure.toISOString().slice(0, 10),
    endTime: departure.toISOString().slice(11, 16),
  };
}
