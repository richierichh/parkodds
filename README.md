# parkodds

## Local preview

Use Node 22.16 or later. Run `npm ci`, `npm test`, then `npm run dev`. The default map needs no API keys. Run `npm run build` for the Next.js production build. It prerenders the homepage and keeps the model status route dynamic.

## Vercel Services

Use the repository root as the Vercel project root. [Vercel Services](https://vercel.com/docs/services) is in beta. The root `vercel.json` sends every public path to the Next.js service `app`. The Python service `ml` has no public route.

Run `vercel dev --local` from the repository root to start both services. In a second terminal, run `node test-services.mjs http://localhost:3000` with the URL printed by the CLI. The test checks the report against the map model and verifies that the Python status path is private.

`GET /api/model-status` calls the private `GET /status` endpoint using the server-side `ML_URL` binding supplied by Vercel. Leave this variable unset in local files and project settings. The response reports the training rounds and activity levels in `ml/payment-results.json`. It returns 503 if the report or binding is unavailable, including when running `npm run dev` alone.

Scoring still runs in the browser with `/payment-model.json`. Neither GPS coordinates nor parking selections go to the Python service. [Training](ml/README.md) runs offline. The optional [Mapbox quota worker](quota/README.md) remains separate.

## Review one change at a time

The local branch `build/park-odds` is an ordered series. Run `git log --reverse --oneline main..build/park-odds`, then inspect the next change with `git show <hash>`. Each feature builds on earlier commits. The first integrated UI is f95b2b9.

To publish just the first change for review, run `git push origin 1eb2e33:refs/heads/review/01-ingestion` and open a PR against main. After approval, merge using a merge commit to preserve ancestry. Repeat with the next hash and a new review branch. If you use squash merges instead, cherry-pick only the next commit onto a fresh branch from updated origin/main. Pushing the tip directly publishes every ancestor.

## Data and limits

Contains information licensed under the [Open Government Licence – Toronto](https://open.toronto.ca/open-data-licence/). Sources are [Toronto Centreline](https://open.toronto.ca/dataset/toronto-centreline-tcl/) and [Parking Tickets](https://open.toronto.ca/dataset/parking-tickets/). Run `sh download.sh` with Python 3 to refresh. The centreline is a live source and may change.

The four archives cover 1,461 days from 2022 through 2025. Of 8,276,581 records, 5,784,475 were street candidates and 5,334,239 matched a unique normalized street and address range. Municipal property tickets are handled separately. See `public/coverage.json` for annual results. A 92.2% match rate measures coverage. Precision has not been audited. Reusing a single street network across historical years can introduce errors where streets changed. Search returns ranges.

Toronto streets, pins and the Gamble card use the same five levels of nonpayment ticket activity. Green through red means Very low, Low, Moderate, High and Very high. Gray means Unknown. New York and San Francisco retain separate historical ranks.

- Overall opens first. It groups eligible blocks into fifths by the number of dates with at least one nonpayment ticket in 2022–25. A single busy patrol day counts once. Blocks need 30 tickets across the archive and at least one in 2025. Ties stay together. This gives 1,822 rated street pins, independent of the clock.
- Time & duration uses the stay model for blocks with 30 or more matching tickets in 2025. The supporting counts use the same weekday, start minute and duration in 2022–25. Windows are start-inclusive and end-exclusive. Overnight windows count once on the arrival date. Incomplete final windows are dropped.
- Data breakdown shows annual tickets, distinct ticket dates and interactive hourly counts across all hours. Street users can switch between nonpayment and all violations. Facilities show municipal property tickets at the address.

Confidence describes historical support. Medium needs four ticketing days across at least two years including 2024 or 2025. High needs ten across at least three years including 2025. Other scored windows show Low. Missing data, patrol frequency, parking occupancy and personal odds cannot be inferred from a low activity level.

MapLibre runs by default. Optional Mapbox Standard 3D uses the [quota Worker](quota/README.md). Production billing remains disabled. Provider usage reconciliation requires an owner-supplied report. No public deployment or user testing has been performed.

## Parking layers

Use the Street, Garage and Lot legend buttons to filter parking markers at zoom 13 and above. When pins overlap, zoom in to see more. Color-coded P street pins identify block midpoints with matched 2022–25 parking-machine violations. They are a historical proxy and do not identify individual stalls, all legal curb spaces or current availability. Run `python3 ingest.py` with the source files above to regenerate them.

Violet PG garage and teal PL lot pins come from [Green P Parking 2019](https://open.toronto.ca/dataset/green-p-parking/) under the Toronto licence above. Run `python3 facilities.py` to regenerate. The snapshot excludes private facilities outside Green P and may contain closed or changed locations. Capacity is historical. Facility cards keep their own property history separate from nearby streets.

## Ticket frequency

One ticketing day means one or more qualifying tickets on a local calendar date. The denominator includes every day in the archives, even if a facility was closed or the parking rules changed. There is no observation of uneventful patrols, parked vehicle exposure, or individual risk. Missing matches cannot establish a lack of enforcement.

Green P histories use 58,130 municipal property tickets matched to a unique normalized facility address with AT or blank location qualifiers and no cross street. There are matches for 138 of 252 facilities, including 16 of 32 garages. Multiple properties may share an address. The match does not establish which stall or garage level was involved.

[Parking Occupancy](https://open.toronto.ca/dataset/parking-occupancy/) supplies quarterly capacity and average daily peak occupancy for 129 facilities matched by both car park number and address. Run `python3 occupancy.py` to regenerate from cached `raw/occ.csv` or download if missing. This context is separate from ticket scoring. Quarterly peaks cannot measure exposure at a specific time.

## Forecasting dataset

Use Python 3.9+ and run `python3 verify.py` after ingestion, then `python3 training.py`. Both compressed CSVs stay under ignored `raw/` and outside the public assets.

- `location-days.csv.gz` contains nonzero recorded counts by local date and location. Numeric IDs are Toronto Centreline segments. P-prefixed IDs identify Green P properties.
- `weekly.csv.gz` contains 1,767,954 Monday-start examples for locations with 30 or more cumulative tickets before the target week. It includes zero-ticket weeks. Features cover prior 7, 28 and 91 days and active days in the prior 28 days. The target is recorded tickets during the next seven days starting on the row date.
- Train on 2022–23, validate on 2024 and reserve 2025 for final testing. Weeks spanning calendar years are omitted. This is a rolling one-week forecast with prior observations available at each cutoff. Avoid random splits and full-period scores, current occupancy, or future totals as predictors.
- A trailing four-week mean produced 1.637 tickets per location-week mean absolute error on validation. Compare future models separately for streets and facilities and by traffic volume. The separate [model comparison](ml/README.md) trains offline models. No forecasts are served. The selected cohort excludes sparse locations until they meet the threshold. Closures, underreporting and address changes may appear as zeros.


## Information window

The Time & duration tab uses a [stay-specific LightGBM classifier](ml/README.md#nonpayment-activity-by-stay) for relative nonpayment activity on the selected block. Dates, start times and duration affect the result. The browser loads one of 32 static history files for the selected scored block. Now follows Toronto time each minute. Schedule for later offers 30 dates at 15-minute intervals and switches back to Now at the selected start. Stay lengths range from 30 minutes to 24 hours. Overnight ends at the next occurrence of the chosen hour between 6 am and noon, defaulting to 8 am. The panel shows same-day or next-day departure. These options do not establish that a stay is permitted. Five exact number and address matches from [Green P Park Modern](https://parking.greenp.com/parking-information/park-modern/) override the scale. Other sites may also have gates. The guide cannot determine whether payment is required. Check posted rates, signs and gate instructions.

Click the location crosshair to fly to the GPS fix. The dot marks the fix while the ring approximates reported accuracy. Reduced motion skips the animation. GPS coordinates remain in browser memory.

## Cheapest mode

The snapshot supports 112 public Green P facility listings checked December 25, 2026 UTC, including schedules with nonstandard day boundaries and separate weekend maximums. Source links are in public/facilities.json by facility number. Dates record when the listing was checked. Search indexes may lag. The facility inventory is still from 2019.

Run `python3 -B -m unittest test_rates` and `python3 -B refresh_rates.py` to refresh public/rates.json. The weekly GitHub Actions workflow needs the default branch, Actions write access and a branch that accepts bot commits. Rebuild and deploy the app after updates. Direct requests were blocked during local testing. Repeated failures stop the refresh without replacing the snapshot. Entries expire after 15 days.

Prices in cents use started half-hours, applying each interval to its starting period. Overnight periods use the preceding evening’s schedule until the facility’s morning boundary. Weekend first-hour discounts use arrival day. For schedules with an “any 12 hours” cap, estimates restart the cap every 12 hours from arrival. Holidays, special events, changing restrictions, DST transitions and availability are not modeled. Unsupported schedules show no estimate. The list compares all nearby Green P facilities regardless of map pin visibility. Entered totals override estimates for that individual location. The selected street can be included by entering its posted stay total. Prices sort together in CAD, with unknowns last and distance breaking ties. “Lowest known total” excludes missing prices. Walking times are rough straight-line estimates at 80 m/min. Navigate opens a Google Maps directions link with only the destination coordinates. No routing API or key is needed.

## New York and San Francisco

All three cities share a single map and quota lease. Set `NEXT_PUBLIC_QUOTA_URL` to the [admission worker](quota/README.md) origin at build time for Mapbox Standard. Without admission, MapLibre shows the local parking overlays and uses OpenStreetMap tiles for context in the US. Changing cities resets the search, selection, filters and stay.

New York combines [DOT meters](https://data.cityofnewyork.us/d/693u-uax6), [ParkNYC block faces and rates](https://data.cityofnewyork.us/d/e7yp-wx55), [licensed facilities](https://data.cityofnewyork.us/d/w7w3-xahh) and [FY2025 violations](https://data.cityofnewyork.us/d/m5vz-tzqv). The licence category combines garages and lots. Separate lot pins represent named DOT off-street meter groups. San Francisco combines [meters](https://data.sf.gov/d/8vzz-qzz9), [street centerlines](https://data.sf.gov/d/3psu-pn9h), [meter policies](https://data.sf.gov/d/qq7v-hds4), [off-street facilities](https://data.sf.gov/d/vqzx-t7c4) and [citations](https://data.sf.gov/d/ab4h-6ztd).

Ticket history covers April 2025 in each city’s local time. All meters on a street share a rank. New York matches within borough, excludes agency V and uses codes 37 and 38 for meter tickets. San Francisco uses numbered addresses and codes TRC7.2.23A and TRC7.2.23B. The chart can also show all matched violations. Stays count only complete windows matching the selected weekday, start minute and duration. Overnight tickets belong to the arrival date. Levels use the mid-rank of meter ticket counts among streets with three or more matches. At least 20 streets must qualify. Street length, missing addresses and traffic affect counts. The sample cannot establish personal odds or facility ticket history.

Cheapest Parking compares filtered locations in USD. Estimates prorate supported passenger schedules by minute, using elapsed hours in New York and local rate bands for grey and green caps in San Francisco. Unknowns include gaps, stays over the time limit, expired snapshots and facilities without posted totals. Special events, holidays and availability are outside the estimate. Verify posted signs before parking.

Run `python3 us_data.py --refresh` to refresh rates, geometry and inventory in `public/ny.json` and `public/sf.json`. Rates expire after 15 days. The Green P workflow only refreshes Toronto. Without the flag, downloaded files under `raw/us/` are reused. Ticket downloads are cached separately for the fixed historical month. Run `npm test` after rebuilding.
