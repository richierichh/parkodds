"""Build weekly examples in chronological order from the sparse ticket export."""
import csv
import datetime as dt
import gzip
import json
import numpy as np
from spatial import neighbours, nearby_features

START = dt.date(2022, 1, 1)
DAYS = 1461


def load():
    roads = json.load(open("public/roads.json"))
    sites = json.load(open("public/facilities.json"))
    keys = [str(r["id"]) for r in roads] + ["P"+s["number"] for s in sites]
    kinds = np.array(["street"]*len(roads) + [s["kind"] for s in sites])
    locations = {key:i for i,key in enumerate(keys)}
    dates = {(START+dt.timedelta(days=i)).strftime("%Y%m%d"):i for i in range(DAYS)}
    daily = np.zeros((len(keys),DAYS), dtype=np.int32)
    with gzip.open("raw/location-days.csv.gz","rt") as stream:
        reader = csv.reader(stream)
        next(reader)
        for key, date, n in reader:
            daily[locations[key],dates[date]] = int(n)
    return np.array(keys), kinds, daily


def calendar_features(context, i):
    # Allow a full day for delayed weather observations. Calendar dates are known.
    history = context[i-8:i-1]
    angle = 2*np.pi*(START+dt.timedelta(days=i)).timetuple().tm_yday/365.25
    return dict(season_sin=np.sin(angle), season_cos=np.cos(angle),
                holidays=context[i:i+7,0].sum(), prior_holidays=context[i-7:i,0].sum(),
                temp_observed=np.isfinite(history[:,1]).sum(),
                mean_temp=np.nan_to_num(history[:,1]).sum()/max(1,np.isfinite(history[:,1]).sum()),
                precip_observed=np.isfinite(history[:,2]).sum(),
                precipitation=np.nansum(history[:,2]),
                depth_observed=np.isfinite(history[:,3]).sum(),
                max_snow_depth=np.nan_to_num(history[:,3]).max())


def build():
    keys, kinds, daily = load()
    adj = neighbours()
    context = np.genfromtxt("ml/context.csv", delimiter=",", skip_header=1, usecols=(1,2,3,4))
    totals = np.zeros(len(keys), dtype=np.int64)
    blocks = []
    previous = 0
    for i in range(93,DAYS-6,7):
        date = START+dt.timedelta(days=i)
        if date.year != (date+dt.timedelta(days=6)).year:
            continue
        totals += daily[:,previous:i].sum(axis=1)
        previous = i
        eligible = np.flatnonzero(totals>=30)
        hist = daily[eligible,i-91:i]
        seven = hist[:,-7:].sum(axis=1)
        month = hist[:,-28:].sum(axis=1)
        quarter = hist.sum(axis=1)
        x = dict(prior_7=seven, prior_28=month, prior_91=quarter,
                 active_days_28=(hist[:,-28:]>0).sum(axis=1),
                 garage=kinds[eligible]=="garage", lot=kinds[eligible]=="surface",
                 prior_weeks_2_4=(month-seven)/3, prior_weeks_5_13=(quarter-month)/9,
                 weekend_28=hist[:,-28:].reshape(-1,4,7)[:,:,5:].sum(axis=(1,2)),
                 active_days_7=(hist[:,-7:]>0).sum(axis=1),
                 days_since=np.where(quarter>0,(hist[:,::-1]>0).argmax(axis=1),91))
        for name,value in calendar_features(context,i).items():
            x[name] = np.full(len(eligible),value)
        x.update(nearby_features(adj, eligible, daily, i))
        target = daily[eligible,i:i+7].sum(axis=1)
        blocks.append(np.column_stack([eligible,np.full(len(eligible),i),target,*x.values()]).astype("f4"))
    matrix = np.concatenate(blocks)
    assert np.isfinite(matrix).all()
    np.savez("raw/panel.npz", location=matrix[:,0].astype(int), day=matrix[:,1].astype(int),
             y=matrix[:,2], X=matrix[:,3:], names=list(x), keys=keys, kinds=kinds)
    print(matrix.shape, list(x))


if __name__=="__main__":
    build()
