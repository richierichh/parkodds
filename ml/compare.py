"""Compare frozen estimators on identical rows. No further tuning here."""
from pathlib import Path
import json
import numpy as np
from baselines import metrics, predict
from boost import panel, lgb

d,masks=panel()
validation=json.loads(Path("raw/validation.json").read_text())
selected=min(validation,key=lambda k:validation[k]["mae"])
models=np.load("raw/baselines.npz")
assert np.array_equal(d["names"],models["names"])
report={"poisson_variants_2024":validation,"selected_poisson":selected,
        "median_2024":json.loads(Path("raw/median.json").read_text())}
for split in ("validation","test"):
    mask=masks[split]
    x,y=d["X"][mask],d["y"][mask]
    kinds=d["kinds"][d["location"][mask]]
    estimates=predict(x,d["names"],models)
    for label,name in [("lightgbm_poisson",selected),("lightgbm_median","median")]:
        booster=lgb.Booster(model_file=f"raw/{name}.txt")
        assert booster.feature_name()==d["names"][:booster.num_feature()].tolist()
        estimates[label]=np.maximum(0,booster.predict(x[:,:booster.num_feature()],num_threads=4))
    report[split]={}
    for group in ("all","street","garage","surface"):
        idx=np.ones(len(y),bool) if group=="all" else kinds==group
        scores={k:metrics(y[idx],v[idx]) for k,v in estimates.items()}
        report[split][group]=dict(rows=int(idx.sum()),locations=len(np.unique(d["location"][mask][idx])),scores=scores)
        print(split,group,idx.sum(),{k:round(v["mae"],4) for k,v in scores.items()})
Path("ml/results.json").write_text(json.dumps(report,indent=2,allow_nan=False)+"\n")
