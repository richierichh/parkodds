# Weekly ticket experiment

Run from the repository root using Python 3.9–3.12 and the local daily export from `ingest.py`. Use an OpenMP runtime for LightGBM. On this Mac the project-local libomp under raw/omp is loaded if present.

```sh
python3 -m venv raw/env
. raw/env/bin/activate
pip install -r ml/requirements.txt
python ml/features.py
python ml/baselines.py
python ml/boost.py
python ml/median.py
python ml/compare.py
```

The committed context snapshot is reproducible via `python ml/context.py` from [Environment and Climate Change Canada](https://climate.weather.gc.ca/) Toronto City station 6158355 and [Nager.Date](https://date.nager.at/) Canadian national and Ontario dates. Dates are calendar signals only. Weather covers seven days ending Saturday before Monday's forecast, with observation counts for gaps. Snow depth measures snow on the ground. Calendar, weather and five nearest street midpoints within 250 m supplement prior counts. No fee, gate, UI label or full-period activity score enters training.

Each forecast uses only ticket history before its Monday, with at least 30 earlier tickets. Data revisions, reporting delays, a fixed street network and changes to facilities can bias retrospective evaluation. Weeks spanning calendar years are excluded. Train 2022–23, choose Poisson features and early stopping by 2024 MAE, evaluate frozen models on 2025. Models and input matrices are local under raw/. See results.json for scores by location type. Both full models reached the 400-round ceiling.

Median LightGBM lowered 2025 MAE by 14% versus the trailing four weeks, but had higher RMSE and frequently predicts zero. Poisson LightGBM performed best on RMSE and Poisson deviance. Use the median for typical weekly count and Poisson for expected count. Neither estimates personal ticket probability. Garage results cover very few locations. The app still displays historical ranks. Do not tune against these holdout numbers.
