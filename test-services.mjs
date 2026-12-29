import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const base = process.argv[2];
if (!base) throw new Error("Pass the local URL printed by vercel dev --local");
const model = JSON.parse(readFileSync("public/payment-model.json", "utf8"));

const result = await fetch(new URL("/api/model-status", base));
assert.equal(result.status, 200, "Next.js could not reach the private model report");
assert.deepEqual(await result.json(), {
  status: "ok",
  rounds: model.trees.length,
  tiers: model.cuts.length + 1,
});

for (const path of ["/status", "/ml/status"]) {
  const response = await fetch(new URL(path, base), { redirect: "manual" });
  assert.equal(response.status, 404, path + " should not expose the Python service");
}
console.log("Verified the model report, app binding and private routes.");
