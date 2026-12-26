const minute = 60000,
  day = 86400000;
const deny = { allowed: false };
const number = (n) => Number.isSafeInteger(n) && n >= 0;
const validId = (s) => typeof s === "string" && /^[a-f0-9-]{36}$/i.test(s);
const limits = { demo: [125, 4000], standard: [1250, 40000] };
export class Quota {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.sql = ctx.storage.sql;
    for (const ddl of [
      "CREATE TABLE IF NOT EXISTS budget(id INTEGER PRIMARY KEY, body TEXT)",
      "CREATE TABLE IF NOT EXISTS leases(id TEXT PRIMARY KEY, browser TEXT, issued INTEGER, expiry INTEGER)",
      "CREATE INDEX IF NOT EXISTS burst ON leases(browser,issued)",
      "CREATE INDEX IF NOT EXISTS expiry ON leases(expiry)",
    ])
      this.sql.exec(ddl);
  }
  apply(path, input, now) {
    const sql = this.sql;
    const row = sql.exec("SELECT body FROM budget WHERE id=1").toArray()[0];
    let b = row ? JSON.parse(row.body) : null;
    const save = () =>
      sql.exec("INSERT OR REPLACE INTO budget VALUES (1,?)", JSON.stringify(b));
    const stop = () => {
      b.stopped = true;
      save();
      sql.exec("DELETE FROM leases");
      return { ...deny, revoke: true };
    };
    if (path === "/admin/read") return b || deny;
    if (path === "/admin/stop") {
      b ??= {};
      return stop();
    }
    const mode = this.env.MODE;
    if (!Object.hasOwn(limits, mode)) return deny;
    const [daily, cap] = limits[mode];
    const today = Math.floor(now / day);
    if (path === "/admin/usage") {
      const { start, end, measured, actual, covered, other } = input;
      if (
        ![start, end, measured, actual, covered, other].every(number) ||
        start > now ||
        end <= now ||
        end - start > 32 * day ||
        measured < start ||
        measured > now ||
        now - measured > day ||
        covered > actual
      )
        return deny;
      if (!b || (b.stopped && b.end === undefined) || start >= b.end) {
        if (covered !== 0) return deny;
        sql.exec("DELETE FROM leases");
        b = {
          start,
          end,
          mode,
          issued: 0,
          today,
          daily: b?.today === today ? b.daily : 0,
          actual: 0,
          covered: 0,
          measured: 0,
        };
      }
      if (
        b.stopped ||
        b.mode !== mode ||
        start !== b.start ||
        end !== b.end ||
        actual < b.actual ||
        covered < b.covered ||
        covered > b.issued ||
        measured < b.measured
      )
        return deny;
      Object.assign(b, { actual, covered, other, measured });
      save();
    }
    if (
      !b ||
      b.stopped ||
      b.mode !== mode ||
      now < b.start ||
      now >= b.end ||
      now < b.measured ||
      now - b.measured > day
    )
      return deny;
    const used = b.actual + b.issued - b.covered + b.other;
    if (used >= cap) return stop();
    if (path === "/admin/usage") return { allowed: true, used };
    if (path === "/api/map-status") {
      if (!validId(input.id)) return deny;
      return {
        allowed: !!sql
          .exec("SELECT id FROM leases WHERE id=? AND expiry>?", input.id, now)
          .toArray().length,
      };
    }
    if (
      path !== "/api/map-admission" ||
      !validId(input.browser) ||
      !this.env.PUBLIC_TOKEN?.startsWith("pk.")
    )
      return deny;
    if (today > b.today) {
      b.daily = 0;
      b.today = today;
    }
    if (today !== b.today || b.daily >= daily) return deny;
    if (used + 1 >= cap) return stop();
    sql.exec("DELETE FROM leases WHERE expiry<=?", now);
    if (
      sql
        .exec(
          "SELECT count(*) AS n FROM leases WHERE browser=? AND issued>?",
          input.browser,
          now - 10 * minute,
        )
        .toArray()[0].n >= 3
    )
      return deny;
    const id = crypto.randomUUID();
    const expiry = Math.min(now + 120 * minute, b.end, b.measured + day);
    if (expiry <= now + minute) return deny;
    b.issued++;
    b.daily++;
    save();
    sql.exec(
      "INSERT INTO leases VALUES(?,?,?,?)",
      id,
      input.browser,
      now,
      expiry,
    );
    return { allowed: true, id, expiry, token: this.env.PUBLIC_TOKEN };
  }
  async fetch(request) {
    const path = new URL(request.url).pathname;
    const input =
      request.method === "GET"
        ? { id: request.headers.get("X-Lease") }
        : await request.json();
    const result = this.ctx.storage.transactionSync(() =>
      this.apply(path, input, Date.now()),
    );
    await this.ctx.storage.sync();
    if (result.revoke) {
      const { ACCOUNT, TOKEN_ID, REVOKE_KEY } = this.env;
      if (ACCOUNT && TOKEN_ID && REVOKE_KEY) {
        const response = await fetch(
          "https://api.mapbox.com/tokens/v2/" +
            encodeURIComponent(ACCOUNT) +
            "/" +
            encodeURIComponent(TOKEN_ID) +
            "?access_token=" +
            encodeURIComponent(REVOKE_KEY),
          { method: "DELETE" },
        );
        if (!response.ok) throw Error("Provider shutdown failed");
      } else console.error("Revoke the dedicated token manually");
      return Response.json(deny);
    }
    return Response.json(result);
  }
}

export default {
  async fetch(req, env) {
    const path = new URL(req.url).pathname;
    const headers = {
      "Cache-Control": "no-store",
      "Access-Control-Allow-Origin": env.ORIGIN,
      "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type,X-Lease",
      Vary: "Origin",
    };
    const reject = () => Response.json(deny, { status: 403, headers });
    try {
      if (path.startsWith("/admin/")) {
        if (
          !env.ADMIN_KEY ||
          req.headers.get("Authorization") !== "Bearer " + env.ADMIN_KEY ||
          req.method !== "POST"
        )
          return reject();
      } else {
        if (!env.ORIGIN || req.headers.get("Origin") !== env.ORIGIN)
          return reject();
        if (req.method === "OPTIONS") return new Response(null, { headers });
        if (!(
          (path === "/api/map-admission" && req.method === "POST") ||
          (path === "/api/map-status" && req.method === "GET")
        ))
          return reject();
      }
      const stub = env.QUOTA.get(env.QUOTA.idFromName("global"));
      const res = await stub.fetch(req);
      return Response.json(await res.json(), { headers });
    } catch {
      return reject();
    }
  },
};
