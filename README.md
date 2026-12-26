# parkodds

## Local preview

Use Node 22.16 or later. Run `npm ci`, `npm test`, then `npm run dev`. The production command `npm run build` exports the static site to `out/`. MapLibre uses local assets. No keys or billing accounts are required.

## Review one change at a time

The local branch `build/park-odds` is an ordered series. Run `git log --reverse --oneline main..build/park-odds`, then inspect the next change with `git show <hash>`. Each feature builds on earlier commits. The first integrated UI is f95b2b9.

To publish just the first change for review, run `git push origin 1eb2e33:refs/heads/review/01-ingestion` and open a PR against main. After approval, merge using a merge commit to preserve ancestry. Repeat with the next hash and a new review branch. If you use squash merges instead, cherry-pick only the next commit onto a fresh branch from updated origin/main. Pushing the tip directly publishes every ancestor.

## Data and limits

Contains information licensed under the [Open Government Licence – Toronto](https://open.toronto.ca/open-data-licence/). Sources are [Toronto Centreline](https://open.toronto.ca/dataset/toronto-centreline-tcl/) and [Parking Tickets](https://open.toronto.ca/dataset/parking-tickets/). Run `sh download.sh` with Python 3 to refresh. The centreline is a live source and may change.

The four archives cover 1,461 days from 2022 through 2025. Of 8,276,581 records, 5,784,475 were street candidates and 5,334,239 matched a unique normalized street and address range. Municipal property tickets are handled separately. See `public/coverage.json` for annual results. A 92.2% match rate measures coverage. Precision has not been audited. Reusing a single street network across historical years can introduce errors where streets changed. Search returns ranges.

Street colors show the historical percentile of ticket counts per comparable weekday among scored Toronto blocks. Direct ranks require at least 120 tickets across four years, 3 weighted matches in the selected window and 100 qualifying blocks. Otherwise, blocks with at least 120 tickets receive a low-confidence estimate. It pools the same clock hours across all seven days and adds one day at the block’s overall hourly average, then ranks against all blocks with at least 120 tickets (minimum 100 blocks). This smoothing is a heuristic. Map colors include both ranks. Ties share the middle rank. Red starts at rank 67. A gray block has insufficient evidence. The rank cannot establish the probability of an individual ticket. Windows use Toronto wall-clock hours and approximate partial hours uniformly. The density view weights scored segment midpoints by overlapping whole-hour counts. The road file is roughly 16 MB uncompressed. Profile on real phones before release.

Confidence describes support for a historical street rank. It is a heuristic independent of the payment model. Medium requires 10 weighted tickets and 2+ years with matches including 2024 or 2025. High requires 20 weighted tickets and 3+ years including 2025. The volume thresholds approximate the median and upper quartile of scored one-hour windows on street parking pins. Other scored windows show Low. For year coverage, only hours with at least 15 minutes of overlap count. Ingestion writes `public/score-years.json` with one hex digit per weekday hour per eligible road, Sunday first. Bits 0–3 record matches in 2022–25. Run `python3 verify.py` after regenerating.

MapLibre runs by default. Optional Mapbox Standard 3D uses the [quota Worker](quota/README.md). Production billing remains disabled. Provider usage reconciliation requires an owner-supplied report. No public deployment or user testing has been performed.

## Parking layers

Use the Street, Garage and Lot legend buttons to filter parking markers at zoom 13 and above. When pins overlap, zoom in to see more. Blue P street pins identify block midpoints with matched 2022–25 parking-machine violations. They are a historical proxy and do not identify individual stalls, all legal curb spaces or current availability. Run `python3 ingest.py` with the source files above to regenerate them.

Violet PG garage and teal PL lot pins come from [Green P Parking 2019](https://open.toronto.ca/dataset/green-p-parking/) under the Toronto licence above. Run `python3 facilities.py` to regenerate. The snapshot excludes private facilities outside Green P and may contain closed or changed locations. Capacity is historical. Facility cards use the closest mapped street within 150 metres for context. The score does not describe parking inside a facility.

## Ticket frequency

One ticketing day means one or more qualifying tickets on a local calendar date. The denominator includes every day in the archives, even if a facility was closed or the parking rules changed. There is no observation of uneventful patrols, parked vehicle exposure, or individual risk. Missing matches cannot establish a lack of enforcement.

Green P histories use 58,130 municipal property tickets matched to a unique normalized facility address with AT or blank location qualifiers and no cross street. There are matches for 138 of 252 facilities, including 16 of 32 garages. Multiple properties may share an address. The match does not establish which stall or garage level was involved.

[Parking Occupancy](https://open.toronto.ca/dataset/parking-occupancy/) supplies quarterly capacity and average daily peak occupancy for 129 facilities matched by both car park number and address. Run `python3 occupancy.py` to regenerate from cached `raw/occ.csv` or download if missing. This context is separate from ticket scoring. Quarterly peaks cannot measure exposure at a specific time.

## Forecasting dataset

Use Python 3.9+ and run `python3 verify.py` after ingestion, then `python3 training.py`. Both compressed CSVs stay under ignored `raw/` and outside the web export.

- `location-days.csv.gz` contains nonzero recorded counts by local date and location. Numeric IDs are Toronto Centreline segments. P-prefixed IDs identify Green P properties.
- `weekly.csv.gz` contains 1,767,954 Monday-start examples for locations with 30 or more cumulative tickets before the target week. It includes zero-ticket weeks. Features cover prior 7, 28 and 91 days and active days in the prior 28 days. The target is recorded tickets during the next seven days starting on the row date.
- Train on 2022–23, validate on 2024 and reserve 2025 for final testing. Weeks spanning calendar years are omitted. This is a rolling one-week forecast with prior observations available at each cutoff. Avoid random splits and full-period scores, current occupancy, or future totals as predictors.
- A trailing four-week mean produced 1.637 tickets per location-week mean absolute error on validation. Compare future models separately for streets and facilities and by traffic volume. The separate [model comparison](ml/README.md) trains offline models. No forecasts are served. The selected cohort excludes sparse locations until they meet the threshold. Closures, underreporting and address changes may appear as zeros.


## Information window

The guide uses a [stay-specific LightGBM classifier](ml/README.md#nonpayment-activity-by-stay) for relative nonpayment activity on the selected block. Dates, start times and duration affect the result. The all-violation historical rank remains separate. Now follows Toronto time each minute. Schedule for later offers 30 dates at 15-minute intervals and switches back to Now at the selected start. Five exact number and address matches from [Green P Park Modern](https://parking.greenp.com/parking-information/park-modern/) override the scale. Other sites may also have gates. The guide cannot determine whether payment is required. Check posted rates, signs and gate instructions.

Click the location crosshair to fly to the GPS fix. The dot marks the fix while the ring approximates reported accuracy. Reduced motion skips the animation. GPS coordinates remain in browser memory.

## Cheapest mode

The initial snapshot uses public Green P facility listings checked December 25, 2026 UTC via web search. Source links are in public/facilities.json by facility number. Dates record when the listing was checked. Search indexes may lag. The facility inventory is still from 2019.

Run `python3 -B -m unittest test_rates` and `python3 -B refresh_rates.py` to refresh public/rates.json. The weekly GitHub Actions workflow needs the default branch, Actions write access and a branch that accepts bot commits. Rebuild and deploy the static app after updates. Direct requests were blocked during local testing. Repeated failures stop the refresh without replacing the snapshot. Entries expire after 15 days.

Prices in cents use started half-hours, applying each interval to its starting period. Overnight periods use the preceding evening’s schedule through 7 am. Weekend first-hour discounts use arrival day. Rolling 12-hour caps apply to the entire supported stay (up to four hours). Holidays, special events, changing restrictions, DST transitions and availability are not modeled. Unsupported schedules show no estimate. User-entered totals take precedence.

## New York and San Francisco

The city selector loads separate static meter maps with OpenStreetMap raster tiles (network required). New York uses [DOT meters](https://data.cityofnewyork.us/d/693u-uax6) and [FY2025 violations](https://data.cityofnewyork.us/d/m5vz-tzqv). San Francisco uses [SFMTA meters](https://data.sf.gov/d/8vzz-qzz9) and [citations](https://data.sf.gov/d/ab4h-6ztd). Run `python3 us_data.py` to rebuild both files. Downloads are cached under `raw/us/`. Move that directory aside to download fresh inventories.

The sample covers April 2025 in city local time. New York excludes agency V and matches normalized streets within borough. San Francisco uses numbered citation addresses. Unmatched addresses and unusable times are omitted. Each dot represents an on-street meter inventory record. All meters on a matched street share its count across the selected weekday and four-hour period. The percentile requires three tickets and 20 qualifying streets in the city. Counts are sensitive to street length, naming differences and traffic. They measure neither individual risk nor available spaces. Toronto models, prices and garages are excluded.
