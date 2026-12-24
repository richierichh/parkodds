"""Fit the conditional median as an alternative for absolute error."""
import json
from pathlib import Path
from boost import train, panel

if __name__=="__main__":
    data,masks=panel()
    model,result=train(data,masks,slice(None),"regression_l1")
    model.save_model("raw/median.txt")
    print(result)
    Path("raw/median.json").write_text(json.dumps(result,indent=2))
