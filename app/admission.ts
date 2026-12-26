const base = process.env.NEXT_PUBLIC_QUOTA_URL;
const minute = 60000;
export type Lease = {
  id: string;
  expiry: number;
  token: string;
  allowed: true;
};
export async function admit(signal: AbortSignal): Promise<Lease | undefined> {
  if (
    !base ||
    !/^https:\/\/[\w.-]+$/.test(base) ||
    document.hidden ||
    !document.createElement("canvas").getContext("webgl2")
  )
    return;
  const browser =
    sessionStorage.getItem("quota-browser") || crypto.randomUUID();
  sessionStorage.setItem("quota-browser", browser);
  const start = Date.now();
  const response = await fetch(base + "/api/map-admission", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ browser }),
    cache: "no-store",
    signal: AbortSignal.any([signal, AbortSignal.timeout(4000)]),
  });
  if (!response.ok) return;
  const lease = await response.json();
  if (
    lease.allowed === true &&
    lease.token?.startsWith("pk.") &&
    typeof lease.id === "string" &&
    Number.isSafeInteger(lease.expiry) &&
    lease.expiry > Date.now()
  ) {
    return { ...lease, expiry: Math.min(lease.expiry, start + 120 * minute) };
  }
}
export function monitor(lease: Lease, shutdown: () => void) {
  let idle: number;
  const reset = () => {
    clearTimeout(idle);
    idle = window.setTimeout(shutdown, 30 * minute);
  };
  const events = ["pointerdown", "wheel", "keydown", "touchstart"];
  reset();
  for (const e of events) window.addEventListener(e, reset, { passive: true });
  const deadline = setTimeout(shutdown, Math.max(0, lease.expiry - Date.now()));
  const interval = setInterval(async () => {
    try {
      const res = await fetch(base + "/api/map-status", {
        headers: { "X-Lease": lease.id },
        cache: "no-store",
        signal: AbortSignal.timeout(4000),
      });
      if (!res.ok || (await res.json()).allowed !== true) shutdown();
    } catch {
      shutdown();
    }
  }, 5 * minute);
  const hidden = () => {
    if (document.hidden || Date.now() >= lease.expiry) shutdown();
  };
  document.addEventListener("visibilitychange", hidden);
  window.addEventListener("pagehide", shutdown);
  return () => {
    clearInterval(interval);
    clearTimeout(deadline);
    clearTimeout(idle);
    for (const e of events) window.removeEventListener(e, reset);
    document.removeEventListener("visibilitychange", hidden);
    window.removeEventListener("pagehide", shutdown);
  };
}
