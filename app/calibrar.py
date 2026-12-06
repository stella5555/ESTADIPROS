"""
Qasa · Mide con la data oficial qué tan bien acierta el modelo la temperatura mínima de la noche.

Compara, en la validación (16 al 30 de junio de 2024, fechas que el modelo no vio), la mínima nocturna del modelo
y la del GFS solo (interpolado) contra el WRF de 3 km. Guarda app/datos/calibracion.json, que usa la capa de decisión:
  - sesgo y sigma del error de la mínima por banda de altura (para la probabilidad de helada);
  - historial de aciertos: cuántas heladas detecta el modelo y cuántas el GFS solo, y sus falsas alarmas.

Uso:
  python app/calibrar.py --pred data/subs/E12_mezcla_val.npy --modelo "E12"
    --pred: predicción de la mezcla final en la validación, (336, 70, 35, 4), la que guardan train/e11_ridge.py y train/e12_mezcla.py
"""
import argparse
import json
from pathlib import Path

import numpy as np

from heladas import hora_lima, noches
from modelo_e2 import RAIZ, canales_estaticos, interp_gfs

BANDAS = [(0, 3200), (3200, 3600), (3600, 4000), (4000, 4400), (4400, 9000)]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--pred", required=True); ap.add_argument("--modelo", default="")
    ap.add_argument("--data", default=str(RAIZ / "data")); ap.add_argument("--desde_m", type=float, default=3000)
    a = ap.parse_args()
    tr = np.load(Path(a.data) / "train.npz"); st = np.load(Path(a.data) / "static.npz"); dem = st["dem"]
    t = tr["times"].astype(str); val = t >= "2024061600"
    Y = tr["Y"][val]; P = np.load(a.pred); G = interp_gfs(tr["X"][val], canales_estaticos(st)[1])
    assert P.shape == Y.shape, f"la predicción debe ser {Y.shape}, es {P.shape}"
    ns = {d: ix for d, ix in noches(t[val]).items() if len(ix) == 14}       # solo noches completas
    mn = lambda A: np.stack([A[ix, ..., 1].min(0) for ix in ns.values()]) - 273.15
    real, mod, gfs = mn(Y), mn(P), mn(G)
    rmse = lambda e: float(np.sqrt((e ** 2).mean()))
    bandas = []
    for lo, hi in BANDAS:
        m = (dem >= lo) & (dem < hi); e = (mod - real)[:, m]
        bandas.append(dict(desde=lo, hasta=hi, sesgo=round(float(e.mean()), 2), sigma=round(float(e.std()), 2),
                           rmse_modelo=round(rmse(e), 2), rmse_gfs=round(rmse((gfs - real)[:, m]), 2)))
    m = dem >= a.desde_m; e = (mod - real)[:, m]; sesgo = float(e.mean())

    def aciertos(pred):
        hel, al = real[:, m] < 0, pred[:, m] < 0
        return dict(detecta=round(100 * float((al & hel).sum() / hel.sum())), falsas_alarmas=round(100 * float((al & ~hel).sum() / max(al.sum(), 1))))

    out = dict(modelo=a.modelo, validacion="16 al 30 de junio de 2024", noches=len(ns), altura_minima_m=a.desde_m,
               sesgo=round(sesgo, 2), sigma=round(float(e.std()), 2), rmse_modelo=round(rmse(e), 2), rmse_gfs=round(rmse((gfs - real)[:, m]), 2),
               heladas_pct=round(100 * float((real[:, m] < 0).mean()), 1),
               aciertos_modelo=aciertos(mod), aciertos_modelo_sin_sesgo=aciertos(mod - sesgo), aciertos_gfs=aciertos(gfs), bandas=bandas)
    ruta = Path(__file__).resolve().parent / "datos" / "calibracion.json"
    ruta.write_text(json.dumps(out, indent=1, ensure_ascii=False), encoding="utf-8")
    print(json.dumps(out, indent=1, ensure_ascii=False)); print("guardado en", ruta)


if __name__ == "__main__":
    main()
