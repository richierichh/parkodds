function unavailable() {
  return Response.json({ status: "unavailable" }, { status: 503 });
}

export async function GET() {
  const base = process.env.ML_URL;
  if (!base) return unavailable();

  try {
    const response = await fetch(new URL("/status", base), {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return unavailable();
    const { rounds, tiers } = await response.json();
    if (
      !Number.isSafeInteger(rounds) || rounds < 1 ||
      !Number.isSafeInteger(tiers) || tiers < 2
    ) return unavailable();
    return Response.json({ status: "ok", rounds, tiers });
  } catch {
    return unavailable();
  }
}
