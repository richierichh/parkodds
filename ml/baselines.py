"""Count regression with a log link and train-only NB2 dispersion estimate."""
import numpy as np
from scipy.special import xlogy


def panel():
    data = dict(np.load("raw/panel.npz"))
    day = data["day"]
    masks = {"train":day<730, "validation":(day>=730)&(day<1096), "test":day>=1096}
    assert [m.sum() for m in masks.values()] == [556351,559337,652266]
    return data, masks


def metrics(y, pred):
    # Floor only for the log term of Poisson deviance; MAE uses raw estimates.
    mu = np.maximum(pred,1e-6)
    return {"mae":float(np.mean(np.abs(y-pred))),
            "rmse":float(np.sqrt(np.mean((y-pred)**2))),
            "deviance":float(2*np.mean(xlogy(y,y/mu)-y+mu))}


def fit(x, y, alpha=0, initial=None):
    beta = np.zeros(x.shape[1]) if initial is None else initial.copy()
    if initial is None:
        beta[0] = np.log(y.mean())
    # Iteratively reweighted least squares with tiny diagonal stabilization.
    for _ in range(80):
        eta = x @ beta
        mu = np.exp(np.clip(eta,-20,20))
        weights = mu/(1+alpha*mu)
        gram = (x.T*weights) @ x
        delta = np.linalg.solve(gram+np.eye(len(beta))*1e-6, x.T @ ((y-mu)/(1+alpha*mu)))
        beta += delta/max(1,np.max(np.abs(delta))*2)
        if np.abs(delta).max() < 1e-6:
            return beta
    raise RuntimeError("IRLS did not converge")


def design(x,names):
    x=x.astype(float)
    for i,name in enumerate(names):
        if name.startswith(("prior_","nearby_","weekend_")):
            x[:,i]=np.log1p(x[:,i])
    return np.column_stack([np.ones(len(x)),x])


def predict(x,names,models):
    z=design(x,names)
    return {"rolling_28":x[:,1]/4, **{k:np.exp(z@models[k]) for k in ("poisson","negative_binomial")}}


if __name__=="__main__":
    d,m=panel()
    x=design(d["X"][m["train"]],d["names"])
    y=d["y"][m["train"]]
    beta=fit(x,y)
    mu=np.exp(x@beta)
    alpha=max(0,(((y-mu)**2-y).sum()/(mu**2).sum()))
    nb=fit(x,y,alpha,beta)
    models=dict(poisson=beta,negative_binomial=nb,alpha=alpha,names=d["names"])
    np.savez("raw/baselines.npz",**models)
    print("NB2 alpha",alpha)
    valid=m["validation"]
    for name,p in predict(d["X"][valid],d["names"],models).items():
        print(name,metrics(d["y"][valid],p))
