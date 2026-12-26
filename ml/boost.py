"""Select by 2024 MAE only. The 2025 labels are reserved for comparison."""
import ctypes
import json
from pathlib import Path
import numpy as np
from baselines import panel, metrics

if Path("raw/omp/lib/libomp.dylib").exists():
    ctypes.CDLL("raw/omp/lib/libomp.dylib")
import lightgbm as lgb


def train(data, masks, columns, objective="poisson"):
    x = data["X"][:,columns]
    names = data["names"][columns].tolist()
    def dataset(split, reference=None):
        mask = masks[split]
        return lgb.Dataset(x[mask], label=data["y"][mask], feature_name=names, reference=reference)
    train_set = dataset("train")
    params = dict(objective=objective, metric="l1", learning_rate=.06, num_leaves=31,
                  min_data_in_leaf=150, lambda_l2=5, num_threads=4, seed=42,
                  deterministic=True, force_col_wise=True, verbosity=-1)
    model = lgb.train(params,train_set,num_boost_round=400,
                      valid_sets=[dataset("validation",train_set)],
                      callbacks=[lgb.early_stopping(30,verbose=False)])
    mask = masks["validation"]
    scores = metrics(data["y"][mask],np.maximum(0,model.predict(x[mask],num_threads=4)))
    return model,dict(iterations=model.best_iteration,**scores)


if __name__=="__main__":
    d,m=panel()
    results={}
    for name,cols in [("full",slice(None)),("history",slice(0,11)),("history_calendar_weather",slice(0,21))]:
        model,results[name]=train(d,m,cols)
        model.save_model(f"raw/{name}.txt")
        print(name,results[name],flush=True)
    Path("raw/validation.json").write_text(json.dumps(results,indent=2))
