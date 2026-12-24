# parkodds

## Local preview

Use Node 22.16 or later. Run `npm ci`, `npm test`, then `npm run dev`. The production command `npm run build` exports the static site to `out/`. MapLibre uses local assets. No keys or billing accounts are required.

## Review one change at a time

The local branch `build/park-odds` is an ordered series. Run `git log --reverse --oneline main..build/park-odds`, then inspect the next change with `git show <hash>`. Each feature builds on earlier commits. The first integrated UI is f95b2b9.

To publish just the first change for review, run `git push origin 1eb2e33:refs/heads/review/01-ingestion` and open a PR against main. After approval, merge using a merge commit to preserve ancestry. Repeat with the next hash and a new review branch. If you use squash merges instead, cherry-pick only the next commit onto a fresh branch from updated origin/main. Pushing the tip directly publishes every ancestor.

## Data and limits

Contains information licensed under the [Open Government Licence – Toronto](https://open.toronto.ca/open-data-licence/). Sources are [Toronto Centreline](https://open.toronto.ca/dataset/toronto-centreline-tcl/) and [Parking Tickets](https://open.toronto.ca/dataset/parking-tickets/). Run `sh download.sh` with Python 3 to refresh. The centreline is a live source and may change.

The 2025 archive contains 2,051,175 rows. Filters retained 1,504,304 and exact street and parity ranges uniquely matched 1,285,540. The preview covers 40,606 road segments. Search returns ranges, not verified civic addresses. No manual precision audit has been performed. Location codes and private-property filtering still need validation.

Scores compare against all segments with at least 30 yearly matches. Windows use Toronto wall-clock hours and approximate partial hours uniformly. The density view weights scored segment midpoints by overlapping whole-hour counts. Data loads in one roughly 11 MB uncompressed file. Profile on real phones before release.

This build uses MapLibre only. Mapbox 3D, global admission controls and provider reconciliation are outstanding. Keep paid services off. No public deployment or user testing has been performed.
