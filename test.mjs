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
assert.equal(analyze([...graded.slice(1), ...sparse], [[0, 1]])[0].estimated, true);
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
  advice,
  isGatedGarage,
  stayTier,
  stayFeatures,
} from "./app/payment.ts";
import { readFileSync } from "node:fs";
const feesModel = JSON.parse(readFileSync("public/payment-model.json", "utf8"));
const profile = Array(180).fill(0);
profile[167] = 2;
profile[0] = 1;
profile[1] = 4;
profile[179] = 7;
assert.deepEqual(
  stayFeatures(profile, "2026-12-26", "23:45", 90),
  [12, 6, 23, 90, 7, 7, 150, 150],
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
for (const tier of [-1, 0, 1, 2]) {
  assert.equal(advice(tier, true), "Gated garage · Payment required");

}
assert.equal(stayTier(feesModel, 10864288, "2026-12-24", "05:00", 60), 0);
assert.equal(stayTier(feesModel, 10864288, "2026-12-24", "13:00", 60), 2);

import { comparePrices } from "./app/comparePrices.ts";
const lots = [0, 1, 2, 3].map(i => ({
  number: String(i), kind: "garage", point: [-79 + i * .001, 43],
}));
const terms = {half:300, day:1200, night:900};
const rate = {weekday:terms, weekend:terms, start:420, end:1080, checked:"2026-12-25", firstHour:150};
const compare = quotes => comparePrices(lots, [-79, 43], 90, {0:rate, 1:{...rate,weekday:{...terms,half:100}}}, quotes, 200,"2026-12-28","12:00",Date.parse("2026-12-26"));
assert.deepEqual(compare({}).map(row => row.estimate), [300, 900, null]);
assert.deepEqual(compare({0:"7.50", 2:"0"}).map(row => row.posted), [0, 750, null]);
import {stayCost} from "./app/comparePrices.ts";
assert.equal(stayCost(rate,"2026-12-26","12:00",90),600);
assert.equal(stayCost(rate,"2026-12-28","12:00",240),1200);
assert.equal(stayCost(rate,"2026-12-28","23:00",240),900);
assert.equal(stayCost(rate,"2026-12-28","17:00",240),1500);
assert.equal(comparePrices(lots, [-79,43],60,{0:rate},{},50,"2027-01-15","09:00",Date.parse("2027-01-15"))[0].estimate,null);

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
assert.equal(analyze([...sample, {total: 5, counts: {}}], [[0, 1]]).at(-1).score, null);

import { search, label } from "./app/streets.ts";
const city = JSON.parse(readFileSync("public/roads.json", "utf8"));
for (const query of [
  label(oxford), "64-85 Oxford St", "64 — 85  OXFORD STREET.",
  "64–85 Oxford St&#x20;", "64 Oxford St", "85 Oxford Street",
]) {
  assert.equal(search(city, query)[0]?.id, oxford.id, query);
}
assert.equal(search(city, "78 Oxford Street").some(r => r.id === oxford.id), false);
assert.deepEqual(search(city, "  "), []);

import { localStart, upcoming, clockLabel } from "./app/schedule.ts";
const late = Date.parse("2026-12-26T04:57:00Z");
assert.deepEqual(localStart(late), {date:"2026-12-25",time:"23:57"});
assert.equal(upcoming(late).get("2026-12-26")[0], "00:00");
assert.equal(clockLabel("00:00"), "12:00 AM");
assert.equal(clockLabel("12:15"), "12:15 PM");
assert.equal(upcoming(Date.parse("2026-03-08T06:59Z")).get("2026-03-08")[0],"03:00");

for (const [city,west,south,east,north] of [
  ["ny",-74.3,40.48,-73.68,40.93],
  ["sf",-122.53,37.70,-122.35,37.82],
]) {
  const {meters,profiles}=JSON.parse((await import("node:fs")).readFileSync("public/"+city+".json","utf8"));
  assert.ok(meters.length>10000);
  for (const [x,y,address,,code,,street] of meters) {
    assert.ok(x>=west && x<=east && y>=south && y<=north);
    assert.ok(address && code && Object.hasOwn(profiles,street));
  }
  assert.ok(Object.values(profiles).filter(p=>Object.keys(p).length).length>300);
  for (const profile of Object.values(profiles))
    for (const [hour,count] of Object.entries(profile))
      assert.ok(+hour>=0 && +hour<168 && Number.isInteger(count) && count>0);
}
