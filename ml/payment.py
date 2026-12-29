"""Predict at least one matched fee ticket on a block during a stay."""
import csv
import datetime as dt
import gzip
import json
from collections import defaultdict
from pathlib import Path
import numpy as np
from boost import lgb

SHORT_STAYS = [30, 60, 90, 120, 180, 240]
LONG_STAYS = np.arange(5, 25) * 60
FEATURES = ["month", "weekday", "start_hour", "duration", "annual",
            "month_count", "window_minutes_weighted", "all_days_weighted",
            "ticket_days", "last_91_days", "previous_91_days"]


def read():
    events = defaultdict(lambda: defaultdict(list))
    with gzip.open("raw/nonpayment.csv.gz", "rt") as stream:
        for row in csv.DictReader(stream):
            date = row["date"]
            year = int(date[:4])
            day = (dt.date(year,int(date[4:6]),int(date[6:]))-dt.date(year,1,1)).days
            events[year][row["street_id"]].append(day*1440+int(row["minute"]))
    return events


def calendar(year):
    start = dt.date(year,1,1)
    days = (dt.date(year+1,1,1)-start).days
    months = np.array([(start+dt.timedelta(days=i)).month for i in range(days)])
    weekday = (start.weekday()+1)%7
    return months, weekday


def profiles(events, year):
    # Eligibility and every location statistic are fixed before the target year.
    months, weekday = calendar(year)
    result = {}
    for street, times in events[year].items():
        if len(times)<30:
            continue
        minutes = np.array(times)
        index = ((minutes//1440+weekday)%7)*24+minutes%1440//60
        end = len(months) * 1440
        recent = int(np.sum(minutes >= end - 91 * 1440))
        previous = int(np.sum(minutes >= end - 182 * 1440)) - recent
        result[street] = (np.bincount(index, minlength=168).tolist()+
                          np.bincount(months[minutes//1440],minlength=13)[1:].tolist()+
                          [len(np.unique(minutes//1440)), recent, previous])
    return result


def examples(events, year, history):
    rng = np.random.default_rng(year)
    months, weekday = calendar(year)
    # Uniform sampling of windows, including empty days. End exclusive.
    starts = np.arange(len(months))*1440
    extended = np.random.default_rng(year + 10000)
    chunks = []
    for key, vector in history.items():
        times = np.sort(np.asarray(events[year].get(key,[]),dtype=int))
        start = starts+rng.integers(1440,size=len(starts))
        duration = rng.choice(SHORT_STAYS,size=len(starts))
        # Keep the original short sample intact. Also draw one longer stay
        # per block-day, alternating whole-hour stays and morning departures.
        arrival = extended.integers(1440, size=len(starts))
        checkout = extended.integers(6, 13, size=len(starts)) * 60
        overnight = (checkout - arrival - 1) % 1440 + 1
        extra = np.where(extended.random(len(starts)) < .5, overnight,
                         extended.choice(LONG_STAYS, size=len(starts)))
        start = np.concatenate([start, starts + arrival])
        duration = np.concatenate([duration, extra])
        valid = start+duration <= len(months)*1440
        start, duration = start[valid], duration[valid]
        label = np.searchsorted(times,start+duration)>np.searchsorted(times,start)
        chunks.append(np.column_stack([start,duration,label]))
    rows = np.concatenate(chunks)
    start, duration, y = rows.T
    # Reuse each block vector across its sampled days.
    repeats = [len(c) for c in chunks]
    keys = np.repeat(np.arange(len(history)),repeats)
    stats = np.array(list(history.values()))
    hours = stats[:,:168]
    daytime = hours.reshape(-1,7,24).sum(axis=1)
    month = months[start//1440]
    dow = (weekday+start//1440)%7
    h = start%1440//60
    weekly = np.zeros(len(rows),dtype=int)
    pooled = weekly.copy()
    for offset in range(25):
        length = np.clip(start%60+duration-offset*60,0,60)
        if offset==0:
            length -= start%60
        weekly += length*hours[keys,(dow*24+h+offset)%168]
        pooled += length*daytime[keys,(h+offset)%24]
    x = np.column_stack([month,dow,h,duration,hours.sum(axis=1)[keys],
                         stats[keys,167+month],weekly,pooled,stats[keys,180:183]])
    return x.astype("f4"),y


def flatten(node, output):
    index = len(output)
    output.append(None)
    if "leaf_value" in node:
        output[index] = node["leaf_value"]
    else:
        assert node["decision_type"]=="<="
        output[index] = [node["split_feature"],node["threshold"],
                         flatten(node["left_child"],output),flatten(node["right_child"],output)]
    return index


def export_overall(events):
    """Per-block history for all times, independent of the selected stay."""
    streets = set().union(*(year.keys() for year in events.values()))
    overall = {}
    for street in sorted(streets):
        years = []
        hours = [0] * 24
        for year in range(2022, 2026):
            minutes = events[year].get(street, [])
            years.append([len(minutes), len({m // 1440 for m in minutes})])
            for minute in minutes:
                hours[minute // 60 % 24] += 1
        overall[street] = dict(years=years, hours=hours)
    Path("public/nonpayment-overall.json").write_text(json.dumps(overall, separators=(",", ":")))


def export_history(events, streets):
    # Keep exact timestamps off the map's critical path. Each selected street
    # loads one shard of wall-clock minutes since the start of 2022.
    folder = Path("public/nonpayment")
    folder.mkdir(exist_ok=True)
    shards = [{} for _ in range(32)]
    for street in streets:
        times = []
        for year in range(2022, 2026):
            offset = (dt.date(year, 1, 1) - dt.date(2022, 1, 1)).days * 1440
            times.extend(offset + t for t in events[year].get(street, []))
        shards[int(street) % len(shards)][street] = sorted(times)
    for i, shard in enumerate(shards):
        (folder / f"{i}.json").write_text(json.dumps(shard, separators=(",", ":")))


def main():
    events = read()
    history = {year:profiles(events,year) for year in range(2022,2026)}
    x,y = examples(events,2023,history[2022])
    vx,vy = examples(events,2024,history[2023])
    train = lgb.Dataset(x,label=y,feature_name=FEATURES)
    valid = lgb.Dataset(vx,label=vy,reference=train)
    model = lgb.train(dict(objective="binary",metric="binary_logloss",learning_rate=.07,
        num_leaves=20,min_data_in_leaf=200,lambda_l2=4,num_threads=4,verbosity=-1,
        deterministic=True,force_col_wise=True,seed=42,monotone_constraints=[0,0,0,1,0,0,1,1,0,0,0]),
        train,num_boost_round=180,valid_sets=[valid],callbacks=[lgb.early_stopping(15,verbose=False)])
    # One fixed reference for every stay so longer stays cannot drop a tier.
    # Daytime is a comparison cohort, not a claim about chargeable hours.
    daytime = (vx[:,2] >= 9) & (vx[:,2] < 18) & (vx[:,3] <= 240)
    cuts = np.quantile(model.predict(vx[daytime],num_threads=4),[.2,.4,.6,.8])
    assert np.all(np.diff(cuts) > 0)
    tx,ty = examples(events,2025,history[2024])
    p = model.predict(tx,num_threads=4)
    tier = np.searchsorted(cuts,p,side="right")
    long = tx[:,3] > 240
    report = dict(long_stays=int(long.sum()), long_brier=float(np.mean((p[long]-ty[long])**2)),
                  full_day_stays=int((tx[:,3] == 1440).sum()),
                  daytime_validation_rows=int(daytime.sum()), training_rows=len(y), validation_rows=len(vy),test_rows=len(ty),
                  rounds=model.best_iteration, brier=float(np.mean((p-ty)**2)),
                  constant_brier=float(np.mean((y.mean()-ty)**2)),
                  observed_by_tier=[float(ty[tier==i].mean()) for i in range(5)],
                  counts_by_tier=[int(sum(tier==i)) for i in range(5)])
    print(report, cuts)
    trees = []
    for info in model.dump_model()["tree_info"]:
        tree = []
        flatten(info["tree_structure"],tree)
        trees.append(tree)
    Path("ml/payment-results.json").write_text(json.dumps(report,indent=2)+"\n")
    export_overall(events)
    export_history(events, history[2025])
    export = dict(maxMinutes=1440,trees=trees,cuts=cuts.tolist(),profiles={k:v for k,v in history.items() if k>=2023})
    Path("public/payment-model.json").write_text(json.dumps(export,separators=(",",":")))
    Path("raw/payment-check.json").write_text(json.dumps([[row.tolist(),float(pred)] for row,pred in zip(tx[::500],p[::500])]))


if __name__=="__main__":
    main()
