import assert from "node:assert/strict";
import { windowHours, rank, analyze, rankConfidence } from "./app/activity.ts";
assert.deepEqual(windowHours("2026-12-26", "23:45", 90), [
  [167, 0.25],
  [0, 1],
  [1, 0.25],
]);
assert.equal(rank([0, 1, 1, 2], 1), 50);
assert.equal(analyze([{ total: 60, counts: {} }], [[0, 1]])[0].score, null);
import { expectedCount } from "./app/activity.ts";
assert.equal(
  expectedCount({ 0: 209, 96: 208 }, [
    [0, 0.5],
    [96, 1],
  ]),
  1.5,
);
const sample = Array.from({ length: 100 }, () => ({
  total: 120,
  counts: { 0: 3 },
}));
assert.equal(analyze(sample, [[0, 1]])[0].score, 50);
// Sparse blocks used to push even the quietest scored block into red.
const graded = sample.map((r, i) => ({ ...r, counts: { 0: i + 3 } }));
const sparse = Array.from({ length: 1000 }, () => ({
  total: 120,
  counts: { 0: 2 },
}));
const ranked = analyze([...graded, ...sparse], [[0, 1]]);
assert.deepEqual(
  [ranked[0].score, ranked[49].score, ranked[99].score],
  [1, 50, 100],
);
assert.equal(ranked[100].estimated, true);
assert.equal(ranked[0].estimated, false);
assert.equal(
  analyze([...graded.slice(1), ...sparse], [[0, 1]])[0].estimated,
  true,
);
const halfHour = analyze(
  [...graded, ...sample.map(() => ({ total: 120, counts: { 0: 6 } }))],
  [[0, 0.5]],
);
assert.equal(halfHour[0].matches, 3);
assert.equal(halfHour[0].weightedMatches, 1.5);
assert.equal(halfHour[0].estimated, true);
assert.notEqual(halfHour[3].score, null);
const evidence = (weightedMatches, digit) =>
  rankConfidence(
    { score: 50, weightedMatches },
    [[0, 1]],
    digit?.padEnd(168, "0"),
  );
assert.equal(evidence(9, "f").level, "Low");
assert.equal(evidence(10, "5").level, "Medium");
assert.equal(evidence(20, "7").level, "Medium");
assert.equal(evidence(20, "b").level, "High");
assert.equal(evidence(60, "3").level, "Low");
assert.equal(evidence(60, "8").level, "Low");
assert.equal(evidence(60), null);
assert.equal(evidence(60, "z"), null);
assert.equal(rankConfidence(ranked[100], [[0, 1]], "f".repeat(168)), null);
const weekend = "c".padEnd(167, "0") + "6";
const supported = { score: 30, weightedMatches: 21 };
assert.deepEqual(
  rankConfidence(supported, windowHours("2026-12-26", "23:45", 60), weekend),
  { level: "High", years: 3 },
);
assert.deepEqual(
  rankConfidence(supported, windowHours("2026-12-26", "23:59", 60), weekend),
  { level: "Medium", years: 2 },
);
assert.equal(
  analyze([...sample, { total: 119, counts: { 0: 5 } }], [[0, 1]]).at(-1).score,
  null,
);

import {
  activityTier,
  levels,
  unknown,
  historySummary,
  overallSummary,
  overallTiers,
  mapTiers,
  isGatedGarage,
  stayTier,
  stayFeatures,
} from "./app/payment.ts";
import { readFileSync } from "node:fs";
const feesModel = JSON.parse(readFileSync("public/payment-model.json", "utf8"));
const overall = JSON.parse(
  readFileSync("public/nonpayment-overall.json", "utf8"),
);
const overview = overallTiers(overall);
assert.equal(new Set(Object.values(overview)).size, 5);
const byDays = new Map();
for (const [id, block] of Object.entries(overall)) {
  const { tickets, active } = overallSummary(block);
  assert.equal(block.hours.length, 24);
  assert.equal(
    block.hours.reduce((a, b) => a + b, 0),
    tickets,
  );
  assert.equal(id in overview, tickets >= 30 && block.years[3][0] > 0);
  if (id in overview) {
    if (byDays.has(active)) assert.equal(overview[id], byDays.get(active));
    byDays.set(active, overview[id]);
  }
}
assert.deepEqual(
  [...byDays.entries()].sort(([a], [b]) => a - b).map(([, n]) => n),
  [...byDays.values()].sort(),
);
assert.equal(overview[10864288], 0);
assert.deepEqual(overallSummary(overall[10864288]), {
  tickets: 107,
  active: 60,
  days: 1461,
  confidence: "High",
});
assert.equal(feesModel.maxMinutes, 1440);
assert.equal(stayTier(feesModel, 10864288, "2026-12-26", "23:45", 1441), -1);
assert.equal(stayTier(feesModel, 10864288, "2026-12-26", "23:45", 0), -1);
const fullDay = stayFeatures(Array(183).fill(1), "2026-12-26", "23:45", 1440);
assert.equal(fullDay[6], 1440);
assert.equal(fullDay[7], 7 * 1440);
assert.deepEqual(
  historySummary([1439, 1440, 1441, 2850, 2865], "2026-12-26", "23:45", 1440),
  { tickets: 4, active: 1, days: 209, confidence: "Low" },
);
const profile = Array(183).fill(0);
profile[167] = 2;
profile[0] = 1;
profile[1] = 4;
profile[179] = 7;
assert.deepEqual(
  stayFeatures(profile, "2026-12-26", "23:45", 90),
  [12, 6, 23, 90, 7, 7, 150, 150, 0, 0, 0],
);
assert.equal(stayTier(feesModel, -123, "2026-12-24", "12:30", 60), -1);
const garages = JSON.parse(
  readFileSync("public/facilities.json", "utf8"),
).filter(isGatedGarage);
assert.deepEqual(garages.map((g) => g.number).sort(), [
  "125",
  "26",
  "34",
  "42",
  "49",
]);
assert.equal(isGatedGarage({ ...garages[0], name: "Other address" }), false);
assert.equal(isGatedGarage({ ...garages[0], kind: "surface" }), false);
assert.equal(isGatedGarage(undefined), false);
assert.equal(new Set([...levels, unknown].map((x) => x.color)).size, 6);
assert.equal(activityTier(0, feesModel.cuts), 0);
feesModel.cuts.forEach((cut, i) =>
  assert.equal(activityTier(cut, feesModel.cuts), i + 1),
);
assert.equal(activityTier(NaN, feesModel.cuts), -1);
assert.equal(stayTier(feesModel, 10864288, "2026-12-24", "05:00", 60), 0);
const daytime = mapTiers(feesModel, "2026-12-24", "13:00", 60);
assert.equal(daytime[10864288], 3);
assert.equal(new Set(Object.values(daytime)).size, 5);
assert.deepEqual(mapTiers(null, "2026-12-24", "13:00", 60), {});
for (const [id, tier] of Object.entries(daytime)) {
  assert.equal(stayTier(feesModel, +id, "2026-12-24", "13:00", 60), tier);
  assert.ok(stayTier(feesModel, +id, "2026-12-24", "13:00", 120) >= tier);
}
import { stayWindow, stayLengths, durationLabel } from "./app/schedule.ts";
assert.deepEqual(stayWindow("2026-12-31", "20:15", "overnight", 8), {
  duration: 705,
  endTime: "08:00",
  endDate: "2027-01-01",
});
assert.deepEqual(stayWindow("2026-12-31", "01:30", "overnight", 8), {
  duration: 390,
  endTime: "08:00",
  endDate: "2026-12-31",
});
assert.equal(stayWindow("2026-12-31", "08:00", "overnight", 8).duration, 1440);
assert.equal(stayWindow("2026-12-31", "23:00", 1440, 8).endTime, "23:00");
assert.equal(durationLabel(705), "11 hr 45 min");
assert.ok(stayLengths.includes(300) && stayLengths.includes(1440));
for (const id of Object.keys(daytime)) {
  const short = stayTier(feesModel, +id, "2026-12-26", "23:45", 240);
  const night = stayTier(feesModel, +id, "2026-12-26", "23:45", 495);
  const full = stayTier(feesModel, +id, "2026-12-26", "23:45", 1440);
  assert.ok(short >= 0 && short <= night && night <= full && full <= 4);
}
const week = 7 * 1440;
assert.deepEqual(
  historySummary(
    [1424, 1425, 1450, 1484, 1485, week + 1425],
    "2026-12-26",
    "23:45",
    60,
  ),
  { tickets: 4, days: 209, active: 2, confidence: "Low" },
);
assert.equal(
  historySummary([1461 * 1440 - 1], "2026-12-23", "23:45", 60).days,
  208,
);
assert.equal(
  historySummary([1461 * 1440 - 1], "2026-12-23", "23:45", 60).tickets,
  0,
);
assert.equal(
  historySummary([0, week, 2 * week, 170 * week], "2026-12-26", "00:00", 30)
    .confidence,
  "Medium",
);
assert.equal(
  historySummary(
    Array.from({ length: 10 }, (_, i) => 20 * i * week),
    "2026-12-26",
    "00:00",
    30,
  ).confidence,
  "High",
);
let histories = 0;
for (let chunk = 0; chunk < 32; chunk++) {
  const shard = JSON.parse(
    readFileSync("public/nonpayment/" + chunk + ".json", "utf8"),
  );
  for (const [id, minutes] of Object.entries(shard)) {
    assert.equal(+id % 32, chunk);
    const stats = feesModel.profiles[2025][id];
    assert.equal(overallSummary(overall[id]).tickets, minutes.length);
    assert.equal(
      overallSummary(overall[id]).active,
      new Set(minutes.map((m) => Math.floor(m / 1440))).size,
    );
    assert.deepEqual(overall[id].years[3], [
      stats.slice(0, 168).reduce((a, b) => a + b, 0),
      stats[180],
    ]);
    const latest = minutes.filter((m) => m >= 1096 * 1440);
    assert.equal(
      latest.length,
      stats.slice(0, 168).reduce((a, b) => a + b, 0),
    );
    assert.equal(
      new Set(latest.map((m) => Math.floor(m / 1440))).size,
      stats[180],
    );
    if (+id === 10864288)
      assert.deepEqual(historySummary(minutes, "2026-12-24", "13:00", 60), {
        tickets: 2,
        active: 2,
        days: 208,
        confidence: "Low",
      });
    histories++;
  }
}
assert.equal(histories, Object.keys(daytime).length);
const report = JSON.parse(readFileSync("ml/payment-results.json", "utf8"));
assert.equal(report.observed_by_tier.length, 5);
assert.ok(
  report.observed_by_tier.every((value, i, all) => !i || value > all[i - 1]),
);

import { comparePrices } from "./app/comparePrices.ts";
const lots = [0, 1, 2, 3].map((i) => ({
  number: String(i),
  kind: "garage",
  point: [-79 + i * 0.001, 43],
}));
const terms = { half: 300, day: 1200, night: 900 };
const rate = {
  weekday: terms,
  weekend: terms,
  start: 420,
  end: 1080,
  checked: "2026-12-25",
  firstHour: 150,
};
const compare = (quotes) =>
  comparePrices(
    lots,
    [-79, 43],
    90,
    { 0: rate, 1: { ...rate, weekday: { ...terms, half: 100 } } },
    quotes,
    200,
    "2026-12-28",
    "12:00",
    Date.parse("2026-12-26"),
  );
assert.deepEqual(
  compare({}).map((row) => row.estimate),
  [300, 900, null],
);
assert.deepEqual(
  compare({ 0: "7.50", 2: "0" }).map((row) => row.posted),
  [0, null, 750],
);
const streetQuote = { number: "street-1", kind: "street", point: [-79, 43] };
assert.equal(
  comparePrices(
    [streetQuote],
    [-79, 43],
    60,
    { "street-1": rate },
    { "street-1": "0" },
    100,
    "2026-12-26",
    "09:00",
  )[0].estimate,
  null,
);
assert.equal(
  comparePrices(
    [streetQuote],
    [-79, 43],
    60,
    {},
    { "street-1": "3.25" },
    100,
    "2026-12-26",
    "09:00",
  )[0].posted,
  325,
);
import { stayCost } from "./app/comparePrices.ts";
assert.equal(stayCost(rate, "2026-12-28", "19:00", 780), 1500);
assert.equal(stayCost(rate, "2026-12-28", "07:00", 1440), 2100);
const capped = {
  ...rate,
  weekday: { ...terms, day: null, night: null },
  stayCap: 1000,
};
assert.equal(stayCost(capped, "2026-12-28", "19:00", 720), 1000);
assert.equal(stayCost(capped, "2026-12-28", "19:00", 721), 1300);
assert.equal(stayCost(capped, "2026-12-28", "19:00", 1440), 2000);
assert.equal(stayCost(rate, "2026-12-26", "12:00", 90), 600);
assert.equal(stayCost(rate, "2026-12-28", "12:00", 240), 1200);
assert.equal(stayCost(rate, "2026-12-28", "23:00", 240), 900);
assert.equal(stayCost(rate, "2026-12-28", "17:00", 240), 1500);
assert.equal(
  comparePrices(
    lots,
    [-79, 43],
    60,
    { 0: rate },
    {},
    50,
    "2027-01-15",
    "09:00",
    Date.parse("2027-01-15"),
  )[0].estimate,
  null,
);

// Oxford St, Thursday at 8:21 pm. Zero Thursday tickets, substantial history.
const oxfordHours = windowHours("2026-12-24", "20:21", 60);
const oxford = analyze(
  JSON.parse(readFileSync("public/roads.json", "utf8")),
  oxfordHours,
).find((road) => road.id === 10586164);
assert.equal(oxford.matches, 0);
assert.equal(oxford.estimated, true);
assert.equal(oxford.score, 49);
assert.equal(rankConfidence(oxford, oxfordHours, "f".repeat(168)), null);
assert.equal(
  analyze([...sample, { total: 5, counts: {} }], [[0, 1]]).at(-1).score,
  null,
);

import { search, label } from "./app/streets.ts";
const city = JSON.parse(readFileSync("public/roads.json", "utf8"));
for (const query of [
  label(oxford),
  "64-85 Oxford St",
  "64 — 85  OXFORD STREET.",
  "64–85 Oxford St&#x20;",
  "64 Oxford St",
  "85 Oxford Street",
]) {
  assert.equal(search(city, query)[0]?.id, oxford.id, query);
}
assert.equal(
  search(city, "78 Oxford Street").some((r) => r.id === oxford.id),
  false,
);
assert.deepEqual(search(city, "  "), []);

import { localStart, upcoming, clockLabel } from "./app/schedule.ts";
const late = Date.parse("2026-12-26T04:57:00Z");
assert.deepEqual(localStart(late), { date: "2026-12-25", time: "23:57" });
assert.equal(upcoming(late).get("2026-12-26")[0], "00:00");
assert.equal(clockLabel("00:00"), "12:00 AM");
assert.equal(clockLabel("12:15"), "12:15 PM");
assert.equal(
  upcoming(Date.parse("2026-03-08T06:59Z")).get("2026-03-08")[0],
  "03:00",
);

for (const [city, west, south, east, north] of [
  ["ny", -74.3, 40.48, -73.68, 40.93],
  ["sf", -122.53, 37.7, -122.35, 37.82],
]) {
  const { meters, profiles } = JSON.parse(
    (await import("node:fs")).readFileSync("public/" + city + ".json", "utf8"),
  );
  assert.ok(meters.length > 10000);
  for (const [x, y, address, , code, , street] of meters) {
    assert.ok(x >= west && x <= east && y >= south && y <= north);
    assert.ok(address && code && Object.hasOwn(profiles, street));
  }
  assert.ok(
    Object.values(profiles).filter((p) => Object.keys(p).length).length > 300,
  );
  for (const profile of Object.values(profiles))
    for (const [hour, count] of Object.entries(profile))
      assert.ok(
        +hour >= 0 && +hour < 168 && Number.isInteger(count) && count > 0,
      );
}

import { travelEstimate, travelTime } from "./app/travel.ts";
const start = [-79.38, 43.65];
assert.equal(travelEstimate(undefined, start), null);
assert.equal(travelEstimate([NaN, 43], start), null);
assert.deepEqual(travelEstimate(start, start), {
  metres: 0,
  walk: 0,
  drive: 0,
});
assert.deepEqual(travelEstimate(start, [-79.38, 43.66]), {
  metres: 1112,
  walk: 14,
  drive: 3,
});
assert.deepEqual(travelEstimate(start, [-79.37, 43.65]), {
  metres: 805,
  walk: 11,
  drive: 3,
});
assert.equal(travelTime(60), "1 hr");
assert.equal(travelTime(81), "1 hr 21 min");

import { meterCost } from "./app/comparePrices.ts";
import {
  meterIndex,
  meterScores,
  meterSummary,
  prepareMeters,
  searchMeters,
} from "./app/meters.ts";
assert.deepEqual(localStart(late, "America/Los_Angeles"), {
  date: "2026-12-25",
  time: "20:57",
});
assert.equal(
  upcoming(Date.parse("2026-03-08T09:59Z"), "America/Los_Angeles").get(
    "2026-03-08",
  )[0],
  "03:00",
);
const tuesday = "2026-12-29";
const overnight = [1439, 1440, 1469, 1470, 7 * 1440 + 1439];
assert.deepEqual(meterSummary(overnight, tuesday, "23:30", 60), {
  tickets: 4,
  active: 2,
  days: 5,
});
assert.deepEqual(meterSummary([43199], "2026-12-30", "23:30", 60), {
  tickets: 0,
  active: 0,
  days: 4,
});
assert.deepEqual(meterSummary(overnight, "", "", 0), {
  tickets: 5,
  active: 3,
  days: 30,
});
const names = Array.from({ length: 20 }, (_, i) => String(i));
const samples = {
  activity: Object.fromEntries(names.map((n) => [n, [10, 20, 30]])),
};
assert.equal(meterScores(samples, names, "", "", 0).tiers[0], 2);
assert.equal(meterScores(samples, names.slice(1), "", "", 0).tiers[0], -1);
const step = [[2, 480, 1140, 120, 200, 300]];
assert.equal(meterCost(step, tuesday, "09:15", 90), 350);
assert.equal(meterCost(step, tuesday, "09:15", 121), null);
assert.equal(meterCost(step, tuesday, "18:45", 30), null);
assert.equal(meterCost(step, "2026-12-30", "09:15", 60), null);
const hourly = [
  [2, 480, 720, 240, 300],
  [2, 720, 900, 240, 400],
];
assert.equal(meterCost(hourly, tuesday, "11:30", 60), 350);
assert.equal(
  meterCost([hourly[0], [2, 750, 900, 240, 400]], tuesday, "11:30", 90),
  null,
);
assert.equal(meterCost([...hourly, hourly[1]], tuesday, "11:30", 90), null);
assert.equal(meterCost(hourly, tuesday, "23:30", 90), null);
for (const city of ["ny", "sf"]) {
  const data = JSON.parse(
    (await import("node:fs")).readFileSync("public/" + city + ".json", "utf8"),
  );
  const { inventory, lines, streets } = prepareMeters(data);
  assert.ok(lines.length > 1000);
  assert.ok(lines.every((line) => streets[line.id] && line.path.length >= 2));
  assert.ok(
    inventory.some((s) => s.kind === "garage") &&
      inventory.some((s) => s.kind === "surface"),
  );
  assert.equal(new Set(inventory.map((s) => s.number)).size, inventory.length);
  assert.ok(
    Object.values(data.activity)
      .flat()
      .every((n) => Number.isInteger(n) && n >= 0 && n < 30 * 1440),
  );
  const priced = inventory.filter((s) => s.meter?.policy.length);
  assert.ok(priced.length > 10000);
  const spot = priced[0];
  assert.equal(searchMeters(meterIndex(inventory), spot.meter.code)[0], spot);
  const expired = Date.parse(data.checked) + 16 * 86400000;
  assert.equal(
    comparePrices(
      [spot],
      spot.point,
      60,
      {},
      {},
      500,
      tuesday,
      "11:00",
      expired,
      data.checked,
    )[0].estimate,
    null,
  );
}
