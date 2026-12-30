import { useEffect, useState, type RefObject } from "react";
import { ArrowRight, ChevronDown, ChevronRight, X } from "lucide-react";
import type { City } from "./MeterCity";
import { levels, unknown } from "./payment";

const seenKey = "park-odds.welcome-seen";

export default function InfoScreen({
  dialog,
  changeCity,
}: {
  dialog: RefObject<HTMLDialogElement | null>;
  changeCity: (city: City) => void;
}) {
  const [tab, setTab] = useState(0);
  useEffect(() => {
    try {
      if (localStorage.getItem(seenKey)) return;
    } catch {
      // The guide is still usable when browser storage is disabled.
    }
    dialog.current?.showModal();
  }, [dialog]);

  function dismiss() {
    setTab(0);
    const screen = dialog.current!;
    screen.querySelectorAll("details").forEach((item) => {
      item.open = false;
    });
    screen.querySelector(".info-body")?.scrollTo(0, 0);
    try {
      localStorage.setItem(seenKey, "1");
    } catch {
      // A future visit may show the welcome screen again.
    }
  }

  return (
    <dialog
      ref={dialog}
      className="info-screen"
      aria-label="About Park Odds"
      onClose={dismiss}
    >
      <div className="info-body" tabIndex={-1}>
        <div className="info-hero">
          <button
            className="info-close"
            aria-label="Close guide"
            onClick={() => dialog.current?.close()}
          >
            <X size={19} aria-hidden="true" />
          </button>
          <div className="info-brand">Park Odds</div>
          <h1>
            Park smarter.
            <br />
            <span>Spend less.</span>
          </h1>
        </div>
        <div className="info-tabs" role="tablist" aria-label="About Park Odds">
          {["Overview", "In the Works"].map((name, index) => (
            <button
              key={name}
              role="tab"
              id={"guide-tab-" + index}
              aria-controls={"guide-panel-" + index}
              aria-selected={tab === index}
              tabIndex={tab === index ? 0 : -1}
              onClick={() => setTab(index)}
              onKeyDown={(event) => {
                if (
                  !["ArrowLeft", "ArrowRight", "Home", "End"].includes(
                    event.key,
                  )
                )
                  return;
                event.preventDefault();
                const next =
                  event.key === "Home"
                    ? 0
                    : event.key === "End"
                      ? 1
                      : 1 - index;
                setTab(next);
                document.getElementById("guide-tab-" + next)?.focus();
              }}
            >
              {name}
            </button>
          ))}
        </div>
        <div
          role="tabpanel"
          id="guide-panel-0"
          aria-labelledby="guide-tab-0"
          hidden={tab !== 0}
        >
          <div className="info-features">
            <div>
              <span className="ticket-art" aria-hidden="true" />
              <div>
                <h2>Ticket Trends</h2>
                <p>
                  Tap a Toronto street to see its history of tickets for unpaid
                  parking.
                </p>
              </div>
            </div>
            <div>
              <span className="meter-art" aria-hidden="true" />
              <div>
                <h2>Cheapest Parking</h2>
                <p>
                  Set your stay length to compare prices at nearby Green&nbsp;P
                  lots and garages.
                </p>
              </div>
            </div>
          </div>
          <div className="info-topics">
            <Topic title="How to read the map">
              <p>
                Search for an address or tap a pin. In Toronto, street colors
                show how often the city issued tickets for unpaid parking
                compared with other blocks.
              </p>
              <div className="info-scale">
                {[...levels, unknown].map(({ name, color }) => (
                  <span key={name}>
                    <i style={{ background: color }} />
                    {name}
                  </span>
                ))}
              </div>
              <p>
                Gray means there isn’t enough data to rate the block. Choose{" "}
                <b>My parking stay</b> to see an estimate for your arrival time
                and duration.
              </p>
              <p>
                Use the map filters to show or hide street parking, garages
                and lots. The color key helps you compare nearby blocks.
              </p>
            </Topic>
            <Topic title="Cities &amp; data sources">
              <p>Use the city menu beside the Park Odds logo to switch maps.</p>
              <p>
                <b>Toronto</b> uses{" "}
                <a
                  target="_blank"
                  rel="noopener noreferrer"
                  href="https://open.toronto.ca/dataset/parking-tickets/"
                >
                  2022–25 parking tickets
                </a>
                , the{" "}
                <a
                  target="_blank"
                  rel="noopener noreferrer"
                  href="https://open.toronto.ca/dataset/toronto-centreline-tcl/"
                >
                  Toronto Centreline
                </a>{" "}
                and{" "}
                <a
                  target="_blank"
                  rel="noopener noreferrer"
                  href="https://open.toronto.ca/dataset/green-p-parking/"
                >
                  Green P facilities
                </a>
                . The stay estimate uses 2025 ticket history. Price comparisons
                are available in Toronto only.
              </p>
              <p>
                <b>New York</b> and <b>San Francisco</b> show street rankings
                for April 2025. Select a meter, weekday and time to compare
                ticket counts across streets.
              </p>
              <p>
                New York{" "}
                <a
                  target="_blank"
                  rel="noopener noreferrer"
                  href="https://data.cityofnewyork.us/d/693u-uax6"
                >
                  meters
                </a>{" "}
                and{" "}
                <a
                  target="_blank"
                  rel="noopener noreferrer"
                  href="https://data.cityofnewyork.us/d/m5vz-tzqv"
                >
                  tickets
                </a>
                <br />
                San Francisco{" "}
                <a
                  target="_blank"
                  rel="noopener noreferrer"
                  href="https://data.sf.gov/d/8vzz-qzz9"
                >
                  meters
                </a>{" "}
                and{" "}
                <a
                  target="_blank"
                  rel="noopener noreferrer"
                  href="https://data.sf.gov/d/ab4h-6ztd"
                >
                  tickets
                </a>
              </p>
            </Topic>
            <Topic title="Common questions">
              <p>
                <b>Does green mean parking is free?</b>
                <br />
                No. The colors reflect ticket history. Your personal odds are
                unknown. Always check posted signs, rates and time limits.
              </p>
              <p>
                <b>Can I include a street price?</b>
                <br />
                Yes. Select a Toronto street and enter the posted total for
                your stay in the price comparison.
              </p>
              <p>
                <b>Can I reserve a space?</b>
                <br />
                No. Park Odds compares estimated prices. Check availability and
                event rates with the facility before you park.
              </p>
            </Topic>
            <Topic title="Location &amp; privacy">
              <p>
                You can search without sharing your location. With permission,
                Park Odds uses your location to find nearby parking and estimate
                travel times. You can turn this off in your browser’s site
                settings.
              </p>
              <p>
                Map providers receive requests for the area you view. Opening
                directions sends your destination to Apple Maps or Google Maps.
              </p>
              <p>
                This browser remembers when you close the welcome screen. Tap
                the Park Odds logo to reopen it anytime.
              </p>
            </Topic>
          </div>
        </div>
        <div
          role="tabpanel"
          id="guide-panel-1"
          aria-labelledby="guide-tab-1"
          hidden={tab !== 1}
          className="city-preview"
        >
          <h2>Preview the meter maps</h2>
          <p>
            We’re expanding beyond Toronto, starting with April 2025 ticket data.
          </p>
          {(["New York", "San Francisco"] as const).map((city) => (
            <button
              key={city}
              onClick={() => {
                dialog.current?.close();
                changeCity(city);
              }}
            >
              <span
                className={city === "New York" ? "ny-art" : "sf-art"}
                aria-hidden="true"
              />
              <span>
                {city === "New York" ? "New York City" : city}
                <small>Explore meter map</small>
              </span>
              <ChevronRight size={18} aria-hidden="true" />
            </button>
          ))}
          <p>
            Tap a meter and choose a weekday and time to compare its street
            with others in the city. Stay estimates and price comparisons are
            available only in Toronto.
          </p>
        </div>
      </div>
      <form method="dialog" className="info-actions">
        <button className="compare-link">
          Explore the Map <ArrowRight size={19} aria-hidden="true" />
        </button>
        <p>Tap the Park Odds logo to reopen this guide.</p>
      </form>
    </dialog>
  );
}

function Topic({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <details
      name="guide"
      onToggle={({ currentTarget }) => {
        if (currentTarget.open)
          currentTarget.scrollIntoView({ block: "nearest" });
      }}
    >
      <summary>
        {title} <ChevronDown aria-hidden="true" />
      </summary>
      {children}
    </details>
  );
}
