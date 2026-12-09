"""
E13 · E11 + un modelo dedicado a las 00 UTC. Solo data oficial.

Hallazgo: en el train, el WRF de 3 km salta de golpe entre las 23 y las 00 UTC (RH cambia 12 puntos y T 2.2 K de una
hora a la siguiente; en el resto del día, la mitad o menos). El WRF arranca cada día a las 00 UTC desde el GFS, así que
a esa hora el mapa de 3 km es casi una función directa del GFS de esa misma hora. Kaggle evalúa las 00 UTC: es 1 de las
8 horas del test (00, 03, ..., 21).

Las redes y los ridges de E11 tratan todas las horas igual y a las 00 UTC fallan mucho más de lo necesario. Aquí:
  - a las 00 UTC se usa un ridge con kernel entrenado SOLO con las 00 UTC del train: entrada = GFS de esa hora
    (grilla completa de 17x13), salida = corrección sobre el GFS interpolado más su sesgo medio a esa hora;
  - en las demás horas la predicción es la de E11, sin cambios.
Kernel (RBF o lineal), regularización y peso de mezcla con las redes: por variable, elegidos en validación.

Necesita las salidas de train/e11_ridge.py en --e11 (E11_red_ridge_val.npy y E11_red_ridge_test.npy) y las de las redes
v6 en --nn (para probar la mezcla con las redes a las 00 UTC).

Uso:
  python train/e11_ridge.py --nn data/kaggle_v6 --out data/subs/e11
  python train/e13_hora0.py --e11 data/subs/e11 --nn data/kaggle_v6     # -> data/subs/E13_hora0.csv
"""
import argparse, json, os, sys

import numpy as np
import torch, torch.nn.functional as Fn

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import e2_train as E2

DATA = E2.DATA
CFG = ["E9", "E7", "E8", "E6"]
HORA, ANCHO = 0, 2.0
LAMBDAS = [float(x) for x in np.geomspace(1e-5, 1e1, 13)]


def interp(Xs, st):
    """GFS interpolado (bilineal) a la malla de 3 km, igual que en e2_train.py."""
    LAT, LON = np.meshgrid(st["wrf_lats"], st["wrf_lons"], indexing="ij"); glat, glon = st["gfs_lats"], st["gfs_lons"]
    gy = (LAT - glat[0]) / (glat[-1] - glat[0]) * 2 - 1; gx = (LON - glon[0]) / (glon[-1] - glon[0]) * 2 - 1
    G = torch.tensor(np.stack([gx, gy], -1)[None], dtype=torch.float64)
    return Fn.grid_sample(torch.tensor(Xs).permute(0, 3, 1, 2), G.expand(len(Xs), -1, -1, -1), align_corners=True).permute(0, 2, 3, 1).numpy()


def dedicado(Xa, Ya, Ga, Xq, Gq):
    """Ridge con kernel entrenado con las muestras (Xa, Ya) de una sola hora. Devuelve f(kernel, lambda) -> predicción de Xq."""
    mu = Xa.mean((0, 1, 2)); sd = Xa.std((0, 1, 2)); rc = (Ya - Ga).mean(0)
    Ftr = ((Xa - mu) / sd).reshape(len(Xa), -1); mf = Ftr.mean(0); Ftr = Ftr - mf; Fq = ((Xq - mu) / sd).reshape(len(Xq), -1) - mf
    Res = (Ya - Ga - rc).reshape(len(Xa), -1); G = Ftr @ Ftr.T; Gq_ = Fq @ Ftr.T; sq = np.diag(G)
    D = sq[:, None] + sq[None] - 2 * G; Dq = (Fq ** 2).sum(1)[:, None] + sq[None] - 2 * Gq_; med = np.median(D)
    piezas = {}
    for kind, (K, Kq) in {"lin": (G, Gq_), "rbf": (np.exp(-D / (ANCHO * med)), np.exp(-Dq / (ANCHO * med)))}.items():
        ev, U = np.linalg.eigh(K); piezas[kind] = (ev, Kq @ U, U.T @ Res)

    def pred(kind, lam):
        ev, KU, UtY = piezas[kind]
        P = Gq + rc + (KU @ (UtY / (ev + lam * ev.max())[:, None])).reshape(-1, 70, 35, 4)
        P[..., 0] = np.clip(P[..., 0], 0, 100); return P
    return pred


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--e11", default=os.path.join(DATA, "subs", "e11")); ap.add_argument("--nn", default=os.path.join(DATA, "kaggle_v6"))
    ap.add_argument("--out", default=E2.SUBS); ap.add_argument("--semillas", type=int, default=5)
    # Para poner el modelo de las 00 UTC encima de otra mezcla: --base es el prefijo de sus archivos _val.npy y _test.npy en --e11
    ap.add_argument("--base", default="E11_red_ridge"); ap.add_argument("--nombre", default="E13_hora0")
    # Redes que se mezclan a las 00 UTC: "" = las de v6 · "P" = las alumnas del entrenamiento final (E7Pval_s0, E7Pfull_s0, ...)
    ap.add_argument("--etapa", default="")
    a = ap.parse_args(); os.makedirs(a.out, exist_ok=True)
    tr = np.load(os.path.join(DATA, "train.npz")); te = np.load(os.path.join(DATA, "test.npz")); st = np.load(os.path.join(DATA, "static.npz"))
    X, Y, Xte = tr["X"].astype(np.float64), tr["Y"].astype(np.float64), te["X"].astype(np.float64)
    t, tte = tr["times"].astype(str), te["times"].astype(str); h, hte = E2.hour(t), E2.hour(tte)
    val = t >= "2024061600"; hv = h[val]; Yv = Y[val]
    clim = np.stack([Y[~val][h[~val] == k].mean(0) for k in range(24)])

    def score(P, m):   # métrica de la competencia sobre las horas m de la validación
        r = np.sqrt(((P[m] - Yv[m]) ** 2).mean((0, 1, 2))) / np.sqrt(((clim[hv[m]] - Yv[m]) ** 2).mean((0, 1, 2)))
        return 1 - r.mean(), r

    # 1) Validación: modelo dedicado entrenado con las 00 UTC anteriores al 16 de junio
    ia, ib = np.where(~val & (h == HORA))[0], np.where(val & (h == HORA))[0]
    f = dedicado(X[ia], Y[ia], interp(X[ia], st), X[ib], interp(X[ib], st))
    cr0 = np.sqrt(((clim[HORA] - Y[ib]) ** 2).mean((0, 1, 2))); rel0 = lambda P: np.sqrt(((P - Y[ib]) ** 2).mean((0, 1, 2))) / cr0
    op = {(k, l): rel0(f(k, l)) for k in ("lin", "rbf") for l in LAMBDAS}
    eleg = [min(op, key=lambda c: op[c][v]) for v in range(4)]
    Pd = np.stack([f(*eleg[v])[..., v] for v in range(4)], -1)
    en_val = np.isin(np.where(val)[0], ib)
    Pnn = np.mean([np.load(os.path.join(a.nn, f"{k}{a.etapa}val_s0_val.npy")).astype(np.float64) for k in CFG], 0)[en_val]
    ws = np.round(np.arange(0, 0.51, 0.05), 2)
    w = [float(min(ws, key=lambda p: rel0(p * Pnn + (1 - p) * Pd)[v])) for v in range(4)]
    P0 = np.stack([w[v] * Pnn[..., v] + (1 - w[v]) * Pd[..., v] for v in range(4)], -1)
    print(f"00 UTC en validación ({len(ia)} días de train, {len(ib)} de val) · RMSE relativo [RH T U V]")
    print("  redes           ", rel0(Pnn).round(3)); print("  ridge dedicado  ", rel0(Pd).round(3), "kernel y lambda:", [(k, round(l, 5)) for k, l in eleg])
    print("  dedicado + redes", rel0(P0).round(3), "peso de las redes:", w, flush=True)

    E11v = np.load(os.path.join(a.e11, f"{a.base}_val.npy")).astype(np.float64); E13v = E11v.copy(); E13v[en_val] = P0
    print("  E11 a las 00 UTC", rel0(E11v[en_val]).round(3))
    todas, tres = np.ones(len(hv), bool), hv % 3 == 0
    s11, s13 = score(E11v, todas), score(E13v, todas); k11, k13 = score(E11v, tres), score(E13v, tres)
    print(f"validación, todas las horas:        E11 {s11[0]:.4f} -> E13 {s13[0]:.4f}   {s13[1].round(4)}")
    print(f"validación, horas que evalúa Kaggle: E11 {k11[0]:.4f} -> E13 {k13[0]:.4f}   {k13[1].round(4)}", flush=True)
    np.save(os.path.join(a.out, f"{a.nombre}_val.npy"), E13v.astype(np.float32))

    # 2) Test: se reajusta con todas las 00 UTC del train y se reemplazan solo las 00 UTC del test
    ia, ib = np.where(h == HORA)[0], np.where(hte == HORA)[0]
    f = dedicado(X[ia], Y[ia], interp(X[ia], st), Xte[ib], interp(Xte[ib], st))
    Pd = np.stack([f(*eleg[v])[..., v] for v in range(4)], -1)
    red = os.path.join(a.nn, "E6789_red_v6_test.npy")
    Pnt = (np.load(red).astype(np.float64) if os.path.exists(red) and not a.etapa else
           np.mean([np.load(os.path.join(a.nn, f"{k}{a.etapa}full_s{s}_test.npy")).astype(np.float64) for k in CFG for s in range(a.semillas)], 0))[ib]
    P = np.load(os.path.join(a.e11, f"{a.base}_test.npy")).astype(np.float64)
    antes = P[ib].copy()
    P[ib] = np.stack([w[v] * Pnt[..., v] + (1 - w[v]) * Pd[..., v] for v in range(4)], -1); P[..., 0] = np.clip(P[..., 0], 0, 100)
    print(f"test: {len(ib)} horas de las 00 UTC reemplazadas ({len(ia)} días de train) · cambio medio absoluto [RH T U V]:", np.abs(P[ib] - antes).mean((0, 1, 2)).round(2))
    E2.SUBS = a.out
    E2.write_sub(P.astype(np.float32), tte, a.nombre); np.save(os.path.join(a.out, f"{a.nombre}_test.npy"), P.astype(np.float32))
    json.dump({"etapa": a.etapa, "hora_utc": HORA, "ancho_rbf": ANCHO, "kernel": [k for k, _ in eleg], "lambda_rel": [l for _, l in eleg], "peso_redes": w,
               "val_e11": float(s11[0]), "val_e13": float(s13[0]), "val_e11_cada3h": float(k11[0]), "val_e13_cada3h": float(k13[0])},
              open(os.path.join(a.out, "E13_config.json" if a.nombre == "E13_hora0" else f"{a.nombre}_config.json"), "w"), indent=1)


if __name__ == "__main__":
    main()
