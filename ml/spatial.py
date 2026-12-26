"""Nearby street histories with a fixed street network and no future counts."""
import json
import numpy as np
from scipy.spatial import cKDTree


def neighbours():
    roads = json.load(open("public/roads.json"))
    sites = json.load(open("public/facilities.json"))
    midpoints = [np.mean([r["path"][0],r["path"][-1]],axis=0) for r in roads]
    xy = np.array(midpoints+[s["point"] for s in sites])*[80500,111000]
    distances, ids = cKDTree(xy[:len(roads)]).query(xy,k=6,distance_upper_bound=250)
    valid = (ids!=np.arange(len(xy))[:,None]) & np.isfinite(distances)
    return np.where(valid & (valid.cumsum(axis=1)<=5),ids,-1)


def nearby_features(adj, eligible, daily, i):
    ids = adj[eligible]
    month = daily[:,i-28:i]
    values = {}
    for days in (7,28):
        totals = month[:,-days:].sum(axis=1)
        values[f"nearby_{days}"] = np.where(ids>=0,totals[ids],0).sum(axis=1)
    values["neighbors"] = (ids>=0).sum(axis=1)
    return values
