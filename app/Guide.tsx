import type { Spot } from "./parking";
import properties from "../public/properties.json";

// Only locations present in both Green P Park Modern and our facility inventory.
const gates: Record<string, string> = {
  "26": "37 Queen Street East",
  "34": "20 Dundas Square",
  "42": "91 Via Italia",
  "49": "30 Roehampton Avenue",
  "125": "323 Richmond Street East",
};
export default function Guide({
  spot,
  score,
}: {
  spot?: Spot;
  score: number | null;
}) {
  const facility = spot && spot.kind !== "street";
  if (facility && gates[spot.number!] === spot.name)
    return (
      <div className="guide">
        <strong>Gated · Pay as directed</strong>
        <a href="https://parking.greenp.com/parking-information/park-modern/">
          Green P entry and exit ↗
        </a>
      </div>
    );
  let tier = score === null ? -1 : score <= 33 ? 0 : score <= 66 ? 1 : 2;
  if (facility) {
    const data = (
      properties as Record<string, { total: number; years: number[][] }>
    )["P" + spot.number];
    const days = data?.years.reduce((n, y) => n + y[1], 0);
    tier = !data || data.total < 30 ? -1 : days <= 48 ? 0 : days < 209 ? 1 : 2;
  }
  const action = [
    "Don’t pay if posted as free",
    "Skip payment at your own risk",
    "Pay the posted rate",
  ];
  return (
    <div className="guide">
      <strong>
        {tier < 0 ? "Unknown · Check posted rates" : action[tier]}
      </strong>
      <div className="tiers" aria-label="Historical ticket activity">
        {["Low", "Medium", "High"].map((name, i) => (
          <span key={name} aria-current={tier === i ? "true" : undefined}>
            {name}
          </span>
        ))}
      </div>
      <small>
        {facility
          ? "Address frequency · all hours"
          : "Street activity · selected hours"}{" "}
        · Pay when required
      </small>
    </div>
  );
}
