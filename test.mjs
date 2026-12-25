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
assert.equal(ranked[100].score, null);
assert.equal(analyze([...graded.slice(1), ...sparse], [[0, 1]])[0].score, null);
const halfHour = analyze(
  [...graded, ...sample.map(() => ({ total: 120, counts: { 0: 6 } }))],
  [[0, 0.5]],
);
assert.equal(halfHour[0].matches, 3);
assert.equal(halfHour[0].weightedMatches, 1.5);
assert.equal(halfHour[0].score, null);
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
assert.equal(advice(0, "paid", false), "Pay the posted rate");
assert.equal(advice(2, "free", false), "No payment needed for this stay");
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
  for (const fee of ["unknown", "free", "paid"]) {
    assert.equal(advice(tier, fee, true), "Gated garage · Payment required");
  }
}
assert.equal(stayTier(feesModel, 10864288, "2026-12-24", "05:00", 60), 0);
assert.equal(stayTier(feesModel, 10864288, "2026-12-24", "13:00", 60), 2);
