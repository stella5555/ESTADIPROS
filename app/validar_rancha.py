"""
Qasa · Mide con la data oficial qué tan bien acierta el modelo la humedad alta, que es de lo que depende la alerta de rancha.

Compara, en la validación (16 al 30 de junio de 2024, fechas que el modelo no vio), la humedad del modelo y la del GFS
solo (interpolado) contra el WRF de 3 km, en las celdas de los sectores. Guarda app/datos/rancha_validacion.json con:
  - horas con humedad >= 90 %: cuántas detecta el modelo, cuántas se le escapan y cuántos de sus avisos son falsos;
  - unidades de tizón por periodo de 12:00 a 12:00 (variedad susceptible): lo observado, el modelo y el GFS solo.
No cambia nada del modelo ni de los umbrales: solo mide. Junio es época seca; en lluvias no hay fechas sin ver.

Uso:
  python app/validar_rancha.py --pred data/subs/E13_hora0_val.npy --modelo "E13"
    --pred: predicción del modelo final en la validación, (336, 70, 35, 4), la misma que usa app/calibrar.py
"""
import argparse
import json
from pathlib import Path

import numpy as np

import rancha as R
from heladas import DATOS, cargar_sectores
from modelo_e2 import RAIZ, canales_estaticos, interp_gfs


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--pred", required=True); ap.add_argument("--modelo", default="")
    ap.add_argument("--data", default=str(RAIZ / "data"))
    a = ap.parse_args()
    tr = np.load(Path(a.data) / "train.npz"); st = np.load(Path(a.data) / "static.npz")
    t = tr["times"].astype(str); val = t >= "2024061600"; tv = t[val]
    Y = tr["Y"][val]; P = np.load(a.pred); G = interp_gfs(tr["X"][val], canales_estaticos(st)[1])
    assert P.shape == Y.shape, f"la predicción debe ser {Y.shape}, es {P.shape}"
    S = cargar_sectores(); fi = [s["fila"] for s in S]; co = [s["columna"] for s in S]
    celda = lambda A, v: np.asarray(A[:, fi, co, v], float)
    obs = np.round(celda(Y, 0)) >= R.HR_ALTA

    def horas(A):
        p = np.round(celda(A, 0)) >= R.HR_ALTA
        ac, es, fa = int((obs & p).sum()), int((obs & ~p).sum()), int((~obs & p).sum()); err = celda(A, 0) - celda(Y, 0)
        return dict(aciertos=ac, se_escapan=es, falsas=fa, detecta_pct=round(100 * ac / max(1, ac + es)), falsas_pct=round(100 * fa / max(1, ac + fa)),
                    rmse_humedad=round(float(np.sqrt((err ** 2).mean())), 1), sesgo_en_horas_humedas=round(float(err[obs].mean()), 1))

    def unidades(A):
        return np.array([[d["u"]["S"] for d in R.periodos(tv, celda(A, 0)[:, k], celda(A, 1)[:, k] - 273.15) if d["completo"]] for k in range(len(S))])

    uo, um, ug = unidades(Y), unidades(P), unidades(G)
    cuenta = lambda u: dict(unidades=int(u.sum()), periodos_con_unidades=int((u > 0).sum()), coinciden_con_lo_observado=int(((u > 0) & (uo > 0)).sum()))
    out = dict(
        modelo=a.modelo or Path(a.pred).stem, validacion="16 al 30 de junio de 2024 (época seca)", sectores=len(S), horas=int(len(tv)),
        humedad_alta_pct=R.HR_ALTA, horas_sector=int(obs.size), horas_humedas_observadas=int(obs.sum()),
        horas_humedas=dict(modelo=horas(P), gfs=horas(G)),
        unidades_de_tizon=dict(resistencia="S", periodos_sector=int(uo.size), observado=dict(unidades=int(uo.sum()), periodos_con_unidades=int((uo > 0).sum())),
                               modelo=cuenta(um), gfs=cuenta(ug)),
        nota="Medido con la data oficial (train.npz) en fechas que el modelo no vio. Junio es época seca y fría: hay pocas horas húmedas y casi "
             "no hay unidades de tizón, así que estas cifras dicen poco de la época de lluvias, que no se pudo medir con fechas sin ver.")
    (DATOS / "rancha_validacion.json").write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    print(json.dumps(out, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
