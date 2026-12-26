import assert from "node:assert/strict";
import { windowHours, rank, analyze } from "./app/activity.ts";
assert.deepEqual(windowHours("2026-12-26", "23:45", 90), [
  [167, 0.25],
  [0, 1],
  [1, 0.25],
]);
assert.equal(rank([0, 1, 1, 2], 1), 50);
assert.equal(analyze([{ total: 60, counts: {} }], [[0, 1]])[0].score, null);
