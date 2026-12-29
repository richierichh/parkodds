import type { Spot } from "./parking";

export default function Directions({
  point: [lng, lat],
  name,
  compact = false,
}: Pick<Spot, "point" | "name"> & { compact?: boolean }) {
  const destination = lat + "," + lng;
  return (
    <div className="directions">
      {!compact && <b>Get directions</b>}
      <a
        href={"https://maps.apple.com/?daddr=" + destination + "&dirflg=d"}
        target="_blank"
        rel="noopener noreferrer"
        title="Apple Maps"
        aria-label={"Get directions to " + name + " in Apple Maps"}
      >
        <svg viewBox="0 0 32 32" aria-hidden="true">
          <rect width="32" height="32" rx="8" fill="#e7e9eb" />
          <path d="M0 8Q0 0 8 0H20L5 16H0Z" fill="#71d681" />
          <path d="M32 9V24Q32 32 24 32H18Z" fill="#76cbff" />
          <path d="M0 11L32 21M6 32L23 0" stroke="white" strokeWidth="6" />
          <path d="M0 11L32 21" stroke="#ffc746" strokeWidth="3" />
          <circle cx="15" cy="17" r="11" fill="#147aff" stroke="white" strokeWidth="2" />
          <path fill="white" d="M15 9L21 24L15 21L9 24Z" />
        </svg>
        {!compact && "Apple"}
      </a>
      <a
        href={"https://www.google.com/maps/dir/?api=1&destination=" + destination}
        target="_blank"
        rel="noopener noreferrer"
        title="Google Maps"
        aria-label={"Get directions to " + name + " in Google Maps"}
      >
        <svg viewBox="0 0 32 32" aria-hidden="true">
          <path fill="#34a853" d="M6 16Q8 20 12 25L15 31Q16 33 17 31L20 25Q29 15 27 9Z" />
          <path fill="#4285f4" d="M6 17Q2 8 9 3L17 11Z" />
          <path fill="#ea4335" d="M9 3Q14 -1 21 2L16 12Z" />
          <path fill="#fbbc04" d="M6 17L20 2Q24 3 26 7L10 22Z" />
          <path fill="#34a853" d="M15 18L26 7Q30 14 21 23Z" />
          <circle cx="16" cy="12" r="4.5" fill="white" />
        </svg>
        {!compact && "Google"}
      </a>
    </div>
  );
}
