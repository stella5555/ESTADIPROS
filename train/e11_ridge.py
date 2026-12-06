"""
E11 · Red (ensamble v6 de e2_train.py) + ridge con kernel, mezclados por variable. Solo data oficial.

Idea: un ridge (regresión lineal regularizada) del GFS alrededor del valle a la anomalía WRF de cada píxel
es el downscaling estadístico clásico. Comete errores distintos a los de la red, así que el promedio
ponderado de los dos baja el RMSE de las 4 variables.

  - Entrada del ridge: GFS normalizado en las horas t-6, t-4, t-3, t-2, t-1, t, t+1, t+2, t+3, t+4, t+6,
    recortado a las filas 2-14 y columnas 1-10 (el entorno del dominio WRF), más la hora del día (seno y coseno, x30).
  - Salida: anomalía respecto de la climatología por hora, dividida por su desviación estándar (como en e2_train.py).
  - Dos kernels: RBF (no lineal, ancho = 2 x mediana de las distancias) y lineal. Lambda elegido por variable en validación.
  - Pesos de la mezcla (red, rbf, lineal) elegidos por variable en validación (corte desde 2024061600).
  - Para el test, el ridge se reentrena con todo el train usando las mismas lambdas relativas.

Necesita las salidas del plan v6 de Kaggle (e2_train.py sin argumentos) en --nn:
  {E9,E7,E8,E6}val_s0_val.npy   predicciones de validación (un modelo por configuración)
  E6789_red_v6_test.npy         promedio de las 20 corridas full en el test, o los {k}full_s{s}_test.npy

Uso:
  python train/e11_ridge.py --nn data/kaggle_v6           # -> data/subs/E11_red_ridge.csv
El notebook train/submission_notebook.ipynb corre toda la cadena (redes + ridge + mezcla) de principio a fin.
"""
import argparse, json, os, sys

import numpy as np
import pandas as pd

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import e2_train as E2   # mismas funciones windows() y hour() del entrenamiento

DATA = E2.DATA   # data oficial: /kaggle/input/... en Kaggle, data/ en local
CFG = ["E9", "E7", "E8", "E6"]
OFFS = [-6, -4, -3, -2, -1, 0, 1, 2, 3, 4, 6]
ROWS, COLS, HS, ANCHO = slice(2, 15), slice(1, 11), 30.0, 2.0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--nn", default=os.path.join(DATA, "kaggle_v6"))
    ap.add_argument("--out", default=E2.SUBS)
    ap.add_argument("--semillas", type=int, default=5)   # corridas full por configuración
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)

    tr = np.load(os.path.join(DATA, "train.npz")); te = np.load(os.path.join(DATA, "test.npz"))
    Xtr, Xte, Y = tr["X"].astype(np.float64), te["X"].astype(np.float64), tr["Y"].astype(np.float64)
    t, tte = tr["times"].astype(str), te["times"].astype(str); N = len(t)
    h, hte = E2.hour(t), E2.hour(tte); val = t >= "2024061600"
    E2.OFFS = OFFS; Wtr, Wte = E2.windows(t), E2.windows(tte)

    def ridges(trn, Xq, hq, lam_rel=None):
        """Ajusta ridge rbf y lineal con las muestras trn del train y predice la consulta Xq (ventanas)."""
        clim = np.stack([Y[trn][h[trn] == k].mean(0) for k in range(24)])
        asd = (Y - clim[h])[trn].std((0, 1, 2)); An = ((Y - clim[h]) / asd).reshape(N, -1)
        mu = Xtr[trn].mean((0, 1, 2)); sd = Xtr[trn].std((0, 1, 2))

        def feats(Xw, hh):
            ang = 2 * np.pi * hh / 24
            hora = np.stack([np.sin(ang), np.cos(ang), np.sin(2 * ang), np.cos(2 * ang)], 1) * HS
            return np.c_[((Xw - mu) / sd)[:, :, ROWS, COLS].reshape(len(Xw), -1), hora]

        Ftr = feats(Xtr[Wtr[trn]], h[trn]); mf = Ftr.mean(0); Ftr -= mf; Fq = feats(Xq, hq) - mf
        G = Ftr @ Ftr.T; Gq = Fq @ Ftr.T; out = {}
        for kind in ("rbf", "lin"):
            if kind == "rbf":
                sq = np.diag(G); sv = (Fq ** 2).sum(1)
                D = sq[:, None] + sq[None] - 2 * G; Dq = sv[:, None] + sq[None] - 2 * Gq; med = np.median(D)
                K, Kq = np.exp(-D / (ANCHO * med)), np.exp(-Dq / (ANCHO * med))
            else:
                K, Kq = G, Gq
            ev, U = np.linalg.eigh(K); ym = An[trn].mean(0); UtY = U.T @ (An[trn] - ym)
            rels = list(np.geomspace(1e-3, 1e6, 28) / 1e3) if lam_rel is None else lam_rel[kind]
            out[kind] = {}
            for lr in rels:
                P = clim[hq] + ((Kq @ (U @ (UtY / (ev + lr * ev.max())[:, None])) + ym).reshape(-1, 70, 35, 4)) * asd
                P[..., 0] = np.clip(P[..., 0], 0, 100); out[kind][lr] = P
        return out

    # 1) Validación: lambda por variable y pesos de mezcla por variable
    climv = np.stack([Y[~val][h[~val] == k].mean(0) for k in range(24)])
    cr = np.sqrt(((climv[h[val]] - Y[val]) ** 2).mean((0, 1, 2)))
    rel = lambda P: np.sqrt(((P - Y[val]) ** 2).mean((0, 1, 2))) / cr
    Pnn = np.mean([np.load(os.path.join(a.nn, f"{k}val_s0_val.npy")).astype(np.float64) for k in CFG], 0)
    ov = ridges(~val, Xtr[Wtr[val]], h[val])
    lam, Pv = {}, {}
    for kind in ov:
        lam[kind] = [min(ov[kind], key=lambda l: rel(ov[kind][l])[v]) for v in range(4)]
        Pv[kind] = np.stack([ov[kind][lam[kind][v]][..., v] for v in range(4)], -1)
        print(f"ridge {kind} val: {1 - rel(Pv[kind]).mean():.4f}", rel(Pv[kind]).round(4), flush=True)
    ws = np.round(np.arange(0, 1.0001, 0.05), 2); w = []
    for v in range(4):
        w.append(min((rel(p * Pnn + q * Pv["rbf"] + (1 - p - q) * Pv["lin"])[v], p, q)
                     for p in ws for q in ws if p + q <= 1.0001)[1:])
    mezcla = lambda Pn, Pr, Pl: np.stack([w[v][0] * Pn[..., v] + w[v][1] * Pr[..., v] + (1 - sum(w[v])) * Pl[..., v]
                                          for v in range(4)], -1)
    s_nn, s_mix = 1 - rel(Pnn).mean(), 1 - rel(mezcla(Pnn, Pv["rbf"], Pv["lin"])).mean()
    print(f"red sola val: {s_nn:.4f} | mezcla val: {s_mix:.4f}")
    np.save(os.path.join(a.out, "E11_red_ridge_val.npy"), mezcla(Pnn, Pv["rbf"], Pv["lin"]).astype(np.float32))   # para app/calibrar.py
    print("pesos (red, rbf, lineal) RH, T, U, V:", [(float(p), float(q), round(float(1 - p - q), 2)) for p, q in w], flush=True)

    # 2) Test: ridge con todo el train y las mismas lambdas relativas; red = promedio de las corridas full de v6
    ot = ridges(np.ones(N, bool), Xte[Wte], hte, lam_rel={k: sorted(set(lam[k])) for k in lam})
    Pt = {k: np.stack([ot[k][lam[k][v]][..., v] for v in range(4)], -1) for k in ot}
    f = os.path.join(a.nn, "E6789_red_v6_test.npy")
    Pnt = (np.load(f).astype(np.float64) if os.path.exists(f) else
           np.mean([np.load(os.path.join(a.nn, f"{k}full_s{s}_test.npy")).astype(np.float64) for k in CFG for s in range(a.semillas)], 0))
    P = mezcla(Pnt, Pt["rbf"], Pt["lin"]); P[..., 0] = np.clip(P[..., 0], 0, 100)
    E2.SUBS, E2.DATA = a.out, DATA
    E2.write_sub(P.astype(np.float32), tte, "E11_red_ridge")
    np.save(os.path.join(a.out, "E11_red_ridge_test.npy"), P.astype(np.float32))
    json.dump({"offs": OFFS, "filas": [2, 14], "columnas": [1, 10], "hora_x": HS, "rbf_ancho": ANCHO,
               "lambda_rel": {k: [float(x) for x in v] for k, v in lam.items()},
               "pesos_red_rbf_lin": [[float(p), float(q), round(1 - p - q, 2)] for p, q in w],
               "val_red": float(s_nn), "val_mezcla": float(s_mix)},
              open(os.path.join(a.out, "E11_config.json"), "w"), indent=1)


if __name__ == "__main__":
    main()
