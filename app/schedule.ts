const toronto = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/Toronto",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export function localStart(now: number) {
  const [date, time] = toronto.format(now).split(" ");
  return { date, time };
}

export function upcoming(now: number) {
  const quarter = 15 * 60000;
  const start = (Math.floor(now / quarter) + 1) * quarter;
  const days = new Map<string, string[]>();
  // Step through real instants so skipped spring hours are never offered.
  for (let i = 0; i < 31 * 96; i++) {
    const { date, time } = localStart(start + i * quarter);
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
