import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import worker, { Quota } from "./worker.mjs";
const db = new DatabaseSync(":memory:");
const ctx = {
  storage: {
    sql: {
      exec: (query, ...args) => {
        const rows = db.prepare(query).all(...args);
        return { toArray: () => rows };
      },
    },
    transactionSync(fn) {
      db.exec("BEGIN");
      try {
        const r = fn();
        db.exec("COMMIT");
        return r;
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    },
    sync: async () => {},
  },
};
const env = {
  MODE: "demo",
  PUBLIC_TOKEN: "pk.local",
  ORIGIN: "https://example.org",
};
let q = new Quota(ctx, env);
const now = Date.now(),
  day = 86400000;
const usage = {
  start: now - 1000,
  end: now + 28 * day,
  actual: 0,
  covered: 0,
  other: 0,
  measured: now - 500,
};
const reserve = "/api/map-admission",
  status = "/api/map-status",
  admin = "/admin/usage";
const browser = crypto.randomUUID();
assert(q.apply("/admin/stop", {}, now).revoke);
assert(!q.apply(admin, { ...usage, covered: 1, actual: 1 }, now).allowed);
assert(q.apply("/admin/read", {}, now).stopped);
assert.equal(q.apply(reserve, { browser }, now).allowed, false);
assert(q.apply(admin, usage, now).allowed);
const permit = q.apply(reserve, { browser }, now);
assert(q.apply(status, permit, now).allowed);
assert(!q.apply(status, permit, now + 7200000).allowed);
q.apply(reserve, { browser }, now);
q.apply(reserve, { browser }, now);
assert(!q.apply(reserve, { browser }, now).allowed);
const replies = await Promise.all(
  Array.from({ length: 150 }, async () =>
    (
      await q.fetch(
        new Request("https://test" + reserve, {
          method: "POST",
          body: JSON.stringify({ browser: crypto.randomUUID() }),
        }),
      )
    ).json(),
  ),
);
assert.equal(replies.filter((x) => x.allowed).length, 122);
q = new Quota(ctx, env);
assert.equal(q.apply("/admin/read", {}, now).issued, 125);
assert(!q.apply(reserve, { browser }, now + day).allowed);
assert(
  q.apply(
    admin,
    { ...usage, actual: 125, covered: 125, measured: now + day },
    now + day,
  ).used === 125,
);
assert(q.apply(reserve, { browser }, now + day).allowed);
assert(
  q.apply(
    admin,
    { ...usage, actual: 3999, covered: 125, measured: now + day },
    now + day,
  ).revoke,
);
assert(!q.apply(admin, usage, now + day).allowed);
assert(
  q.apply(
    admin,
    { ...usage, start: usage.end, end: usage.end + day, measured: usage.end },
    usage.end,
  ).allowed,
);
assert(q.apply("/admin/stop", {}, usage.end).revoke);
assert(!q.apply(reserve, { browser }, usage.end).allowed);
assert(!q.apply(admin, {
  ...usage, start: usage.end, end: usage.end + day, measured: usage.end,
}, usage.end).allowed);
for (const path of [reserve, "/admin/usage"]) {
  assert.equal(
    (
      await worker.fetch(
        new Request("https://test" + path, { method: "POST" }),
        env,
      )
    ).status,
    403,
  );
}
console.log("SQLite quota checks passed");
