# Weekly ticket experiment

Run from the repository root using Python 3.9–3.12 and the local daily export from `ingest.py`. Use an OpenMP runtime for LightGBM. On this Mac the project-local libomp under raw/omp is loaded if present.

```sh
python3 -m venv raw/env
. raw/env/bin/activate
pip install -r ml/requirements-training.txt
python ml/features.py
python ml/baselines.py
python ml/boost.py
python ml/median.py
python ml/compare.py
```

The committed context snapshot is reproducible via `python ml/context.py` from [Environment and Climate Change Canada](https://climate.weather.gc.ca/) Toronto City station 6158355 and [Nager.Date](https://date.nager.at/) Canadian national and Ontario dates. Dates are calendar signals only. Weather covers seven days ending Saturday before Monday's forecast, with observation counts for gaps. Snow depth measures snow on the ground. Calendar, weather and five nearest street midpoints within 250 m supplement prior counts. No fee, gate, UI label or full-period activity score enters training.

Each forecast uses only ticket history before its Monday, with at least 30 earlier tickets. Data revisions, reporting delays, a fixed street network and changes to facilities can bias retrospective evaluation. Weeks spanning calendar years are excluded. Train 2022–23, choose Poisson features and early stopping by 2024 MAE, evaluate frozen models on 2025. Models and input matrices are local under raw/. See results.json for scores by location type. Both full models reached the 400-round ceiling.

Median LightGBM lowered 2025 MAE by 14% versus the trailing four weeks, but had higher RMSE and frequently predicts zero. Poisson LightGBM performed best on RMSE and Poisson deviance. Use the median for typical weekly count and Poisson for expected count. Neither estimates personal ticket probability. Garage results cover very few locations. The app still displays historical ranks. Do not tune against these holdout numbers.

## Nonpayment activity by stay

Run `python ingest.py` from the repository root to generate raw/nonpayment.csv.gz, then `python ml/payment.py` in the environment above. The browser evaluates the exported numeric LightGBM trees locally. Scoring needs no service call or GPS reading. The private Python service in `ml/main.py` reads only the saved evaluation report and uses the standard library.

The target is at least one matched fee or meter-activation ticket anywhere on the block between arrival (inclusive) and departure (exclusive). Each eligible block-day gets two uniformly sampled arrival minutes. One uses a 30, 60, 90, 120, 180 or 240 minute duration. The other samples either a 5–24 hour stay or departure at the next selected morning hour (6 am through noon). The feature calculation covers up to 25 overlapping hourly buckets for a full day starting mid-hour. Prior-year blocks need 30 matching tickets. Samples crossing a calendar year are dropped, other overnight stays count both days. The model uses Toronto calendar month, weekday, start hour, duration and prior-year annual, monthly and overlapping hour counts. It also uses distinct ticketing days and counts from the final two consecutive 91-day windows in that historical year. It uses wall-clock minutes, without DST adjustment.

Train on 2023 with 2022 features. Select rounds and tier thresholds on 2024. Test once on 2025 with 2024 features. See payment-results.json. Brier scores measure error on the binary block event. The reference uses training prevalence. Four fixed cutoffs are the 20th, 40th, 60th and 80th percentiles of validation estimates for 201,770 sampled arrivals from 09:00 inclusive to 18:00 exclusive lasting up to four hours. The same boundaries apply to all stays. Ties enter the higher level. The 965,557 simulated windows in the 2025 evaluation include 442,481 stays longer than four hours and 12,477 full days. Observed block event rates were 0.15%, 1.31%, 2.72%, 5.04% and 19.39% respectively. The overall Brier error was 0.05529 versus 0.06466 for a constant prediction. The test mix includes longer stays, so these metrics cannot be compared directly with earlier short-stay evaluations. Sampling includes times when fees may not apply. The model has no vehicle exposure, transaction history, occupancy denominator or matched paid versus unpaid outcomes.

For 2026 and later the UI uses the 2025 profile. Refresh with more recent observations before relying on it for new enforcement patterns. Facilities remain unscored because generic municipal property tickets cannot reliably identify nonpayment.

The same command regenerates public/nonpayment-overall.json and public/nonpayment/0.json through 31.json. The overall file stores the 2022–25 totals and distinct dates by year and the 24 hourly counts for each block with matched nonpayment tickets. It is for historical display only and never enters model training. Each file maps block IDs with 2025 profiles to sorted ticket minutes since Jan 1, 2022 in Toronto wall time, sharded by ID modulo 32. Only the selected block’s shard is fetched. Exact window counts provide supporting context, separate from model inputs. Keep history, model, and report exports together when refreshing.
