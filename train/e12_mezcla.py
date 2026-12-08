"""
E12 · Mezcla robusta al cambio de estación: redes (anom y res) + ridges (anom y res, kernel RBF y lineal).

Por qué: el test es julio (época seca) y el train termina en junio. E11 se eligió solo con la validación de la
segunda quincena de junio, y en Kaggle ganó la mitad de lo esperado. Aquí cada pieza se evalúa con dos validaciones:
  - normal: train hasta el 15 de junio, val del 16 al 30 de junio;
  - a 1 mes: train hasta el 15 de mayo, misma val (simula que julio queda lejos del train).
Los pesos por variable minimizan la suma de los errores cuadráticos relativos en las dos.

Piezas:
  red_anom  redes de v6 (E9, E7, E8, E6), objetivo anomalía de la climatología por hora
  red_res   redes de v7, objetivo corrección del GFS interpolado (e2_train.py --target res)
  rid_{anom,res}_{rbf,lin}  ridge con kernel sobre el GFS de t-6 a t+6 recortado al entorno del valle (como E11),
                            con más peso a las horas recientes (vida media TAU = 60 días)

Uso:
  python train/e12_mezcla.py --solo-ridge        # calcula y guarda los ridges (data/subs/e12_ridges.npz)
  python train/e12_mezcla.py --v6 data/kaggle_v6 --v7 data/kaggle_v7   # mezcla y submission E12_mezcla.csv
  python train/e12_mezcla.py --final data/kaggle_final --nombre E16_mezcla   # suma las redes del entrenamiento final
  python train/e12_mezcla.py --final data/kaggle_final --piezas rid_anom_rbf,rid_anom_lin,rid_res_rbf,red_A,red_P --nombre E18_mezcla
                                                 # la mezcla final (E19 con el modelo de las 00 UTC): solo ridges y redes del entrenamiento final
  python train/e12_mezcla.py --piezas red_anom,rid_anom_rbf,rid_anom_lin --nombre E12_soloanom
                                                 # misma receta sin las piezas 'res' (para comparar con E11)
Guarda también {nombre}_val.npy (la mezcla en la validación normal), que usa app/calibrar.py.
"""
import argparse, json, os, sys

import numpy as np
import torch, torch.nn.functional as Fn

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import e2_train as E2

DATA, SUBS = E2.DATA, E2.SUBS   # data/ y data/subs en local; /kaggle/input y /kaggle/working en Kaggle; ESTADIPROS_SALIDAS manda
CFG = ["E9", "E7", "E8", "E6"]
OFFS = [-6, -4, -3, -2, -1, 0, 1, 2, 3, 4, 6]
ROWS, COLS, HS, ANCHO, TAU = slice(2, 15), slice(1, 11), 30.0, 2.0, 60.0
CORTE_VAL, CORTE_GAP = "2024061600", "2024051600"
TAU_V = {}   # vida media propia por variable (E37: RH con 30 días, porque la humedad del WRF se separa del GFS mes a mes con la estación seca)
CACHE = os.path.join(SUBS, "e12_ridges.npz")

tr = np.load(os.path.join(DATA, "train.npz")); te = np.load(os.path.join(DATA, "test.npz")); st = np.load(os.path.join(DATA, "static.npz"))
Xtr, Xte, Y = tr["X"].astype(np.float64), te["X"].astype(np.float64), tr["Y"].astype(np.float64)
t, tte = tr["times"].astype(str), te["times"].astype(str); N = len(t)
h, hte = E2.hour(t), E2.hour(tte); val = t >= CORTE_VAL
import pandas as pd
TS = pd.to_datetime(t, format="%Y%m%d%H")
E2.OFFS = OFFS; Wtr, Wte = E2.windows(t), E2.windows(tte)
climv = np.stack([Y[~val][h[~val] == k].mean(0) for k in range(24)])
CR = np.sqrt(((climv[h[val]] - Y[val]) ** 2).mean((0, 1, 2)))   # denominador fijo de la métrica en val
rel = lambda P: np.sqrt(((P - Y[val]) ** 2).mean((0, 1, 2))) / CR


def interp(Xs):
    wlat, wlon, glat, glon = st["wrf_lats"], st["wrf_lons"], st["gfs_lats"], st["gfs_lons"]
    LAT, LON = np.meshgrid(wlat, wlon, indexing="ij")
    gy = (LAT - glat[0]) / (glat[-1] - glat[0]) * 2 - 1; gx = (LON - glon[0]) / (glon[-1] - glon[0]) * 2 - 1
    G = torch.tensor(np.stack([gx, gy], -1)[None], dtype=torch.float64)
    x = torch.tensor(Xs).permute(0, 3, 1, 2)
    return Fn.grid_sample(x, G.expand(len(Xs), -1, -1, -1), align_corners=True).permute(0, 2, 3, 1).numpy()


Gtr, Gte = interp(Xtr), interp(Xte)

# Entradas derivadas para los ridges con kernel por variable (E24). Todas salen del GFS oficial:
#   e = presión de vapor (humedad absoluta), dep = depresión del punto de rocío, vel = rapidez del viento (en t-1, t, t+1);
#   ic_RH, ic_T, ic_U, ic_V = el GFS de la primera hora del mismo día UTC (el WRF arranca cada día a las 00 UTC desde el GFS).
EXTRA = ["e", "dep", "vel", "ic_RH", "ic_T", "ic_U", "ic_V"]
I3 = [OFFS.index(o) for o in (-1, 0, 1)]
primera = lambda tt: pd.Series(np.arange(len(tt))).groupby(pd.Series(tt).str[:8].values).transform("min").values
PRIM, PRIMte = primera(t), primera(tte)   # índice de la primera hora de cada día


def derivadas(X):
    """[RH %, T K, U, V] -> [presión de vapor hPa, depresión del punto de rocío K, rapidez del viento m/s] (fórmula de Magnus)."""
    T = X[..., 1]; e = np.clip(X[..., 0], 1, 100) / 100 * 6.112 * np.exp(17.67 * (T - 273.15) / (T - 29.65)); L = np.log(e / 6.112)
    return np.stack([e, (T - 273.15) - 243.5 * L / (17.67 - L), np.hypot(X[..., 2], X[..., 3])], -1)


def ajustar(trn, objetivo, kind, Xq, hq, Gq, pesos=None, v=None, extra=None, ICq=None):
    """Ridge con kernel entrenado con trn; devuelve una función lambda_relativa -> predicción de la consulta.
    Con pesos y v, el kernel es propio de la variable objetivo v y solo se predice esa variable. pesos = [RH, T, U, V del GFS,
    hora, tramo medio de la ventana (t±2 a t±4), tramo lejano (t±6)]; el tramo cercano (t-1 a t+1) vale 1.
    extra = {nombre de EXTRA: peso} suma entradas derivadas al kernel; ICq = GFS de la primera hora del día de cada consulta."""
    wv = np.ones(7); wv[:len(pesos or [])] = pesos or []
    wo = np.array([1.0 if abs(o) <= 1 else wv[5] if abs(o) <= 4 else wv[6] for o in OFFS])[None, :, None, None, None]
    if objetivo == "anom":
        c = np.stack([Y[trn][h[trn] == k].mean(0) for k in range(24)]); Btr, Bq = c[h], c[hq]
    else:
        c = np.stack([(Y - Gtr)[trn][h[trn] == k].mean(0) for k in range(24)]); Btr, Bq = Gtr + c[h], Gq + c[hq]
    A = Y - Btr; asd = A[trn].std((0, 1, 2)); An = (A / asd).reshape(N, -1) if v is None else (A[..., v] / asd[v]).reshape(N, -1)
    mu = Xtr[trn].mean((0, 1, 2)); sd = Xtr[trn].std((0, 1, 2)); extra = {k: a for k, a in (extra or {}).items() if a}
    if extra: Zt = derivadas(Xtr[trn]); mz, sz = Zt.mean((0, 1, 2)), Zt.std((0, 1, 2)); del Zt

    def feats(Xw, hh, Xic):
        ang = 2 * np.pi * hh / 24; n = len(Xw)
        hora = np.stack([np.sin(ang), np.cos(ang), np.sin(2 * ang), np.cos(2 * ang)], 1) * HS * wv[4]
        cols = [(((Xw - mu) / sd) * wv[:4] * wo)[:, :, ROWS, COLS].reshape(n, -1), hora]
        if extra:
            Zw = (derivadas(Xw[:, I3]) - mz) / sz; Xi = (Xic - mu) / sd
            cols += [Zw[:, :, ROWS, COLS, j].reshape(n, -1) * extra[k] for j, k in enumerate(EXTRA[:3]) if k in extra]
            cols += [Xi[:, ROWS, COLS, c].reshape(n, -1) * extra[k] for c, k in enumerate(EXTRA[3:]) if k in extra]
        return np.concatenate(cols, 1)

    Ftr = feats(Xtr[Wtr[trn]], h[trn], Xtr[PRIM[trn]]); mf = Ftr.mean(0); Ftr -= mf; Fq = feats(Xq, hq, ICq) - mf
    K = Ftr @ Ftr.T; Kq = Fq @ Ftr.T
    if kind == "rbf":
        sq = np.diag(K); sv = (Fq ** 2).sum(1)
        D = sq[:, None] + sq[None] - 2 * K; Dq = sv[:, None] + sq[None] - 2 * Kq; med = np.median(D)
        K, Kq = np.exp(-D / (ANCHO * med)), np.exp(-Dq / (ANCHO * med))
    # Peso por antigüedad: exp(-edad / TAU) respecto de la última hora del train (junio pesa más, se parece más a julio).
    # Ridge ponderado en forma dual: alfa = W^1/2 (W^1/2 K W^1/2 + lambda I)^-1 W^1/2 y
    edad = (TS[trn].max() - TS[trn]).total_seconds().values / 86400; w = np.exp(-edad / TAU_V.get(v, TAU)); s = np.sqrt(w)
    ym = (w[:, None] * An[trn]).sum(0) / w.sum()
    ev, U = np.linalg.eigh(s[:, None] * K * s[None]); KU = (Kq * s[None]) @ U; UtY = U.T @ (s[:, None] * (An[trn] - ym))

    def pred(lr):
        R = KU @ (UtY / (ev + lr * ev.max())[:, None]) + ym
        if v is not None:
            P = Bq[..., v] + R.reshape(-1, 70, 35) * asd[v]; return np.clip(P, 0, 100) if v == 0 else P
        P = Bq + R.reshape(-1, 70, 35, 4) * asd
        P[..., 0] = np.clip(P[..., 0], 0, 100); return P
    return pred


def ridges(pesos=None, cache=CACHE):
    """Para cada ridge: lambda por variable elegido con las dos validaciones; predicciones normal, a 1 mes y test.
    pesos = {ridge: {variable: {"pesos": [RH, T, U, V, hora]}}} (de train/e20_ridge_pesos.py): un kernel por variable objetivo."""
    out, lams = {}, {}
    LR = list(np.geomspace(1e-3, 1e6, 28) / 1e3)
    relv = lambda P, v: np.sqrt(((P - Y[val][..., v]) ** 2).mean()) / CR[v]
    for obj in ("anom", "res"):
        for kind in ("rbf", "lin"):
            n = f"rid_{obj}_{kind}"
            if pesos is not None:
                if n not in pesos: continue
                P3, lb = [[], [], []], []
                for v in range(4):
                    w = pesos[n][E2.VARS[v]]["pesos"]; x = pesos[n][E2.VARS[v]].get("extra"); icv = Xtr[PRIM[val]]
                    pn = ajustar(~val, obj, kind, Xtr[Wtr[val]], h[val], Gtr[val], w, v, x, icv)
                    pg = ajustar(t < CORTE_GAP, obj, kind, Xtr[Wtr[val]], h[val], Gtr[val], w, v, x, icv)
                    l = LR[int(np.argmin([relv(pn(q), v) ** 2 + relv(pg(q), v) ** 2 for q in LR]))]; lb.append(l)
                    P3[0].append(pn(l)); P3[1].append(pg(l)); del pn, pg
                    P3[2].append(ajustar(np.ones(N, bool), obj, kind, Xte[Wte], hte, Gte, w, v, x, Xte[PRIMte])(l))
                Pn, Pg, Pt = (np.stack(q, -1) for q in P3)
                out[n] = (Pn, Pg, Pt); lams[n] = lb
                print(f"{n:14s} val normal {1 - rel(Pn).mean():.4f} {rel(Pn).round(3)} · a 1 mes {1 - rel(Pg).mean():.4f} {rel(Pg).round(3)} (kernel por variable)", flush=True)
                continue
            pn = ajustar(~val, obj, kind, Xtr[Wtr[val]], h[val], Gtr[val])
            pg = ajustar(t < CORTE_GAP, obj, kind, Xtr[Wtr[val]], h[val], Gtr[val])
            rn = np.array([rel(pn(l)) for l in LR]); rg = np.array([rel(pg(l)) for l in LR])
            lb = [LR[i] for i in (rn ** 2 + rg ** 2).argmin(0)]
            sel = lambda f: np.stack([f(lb[v])[..., v] for v in range(4)], -1)
            Pn, Pg = sel(pn), sel(pg); del pn, pg
            pt = ajustar(np.ones(N, bool), obj, kind, Xte[Wte], hte, Gte); Pt = sel(pt); del pt
            out[n] = (Pn, Pg, Pt); lams[n] = lb
            print(f"{n:14s} val normal {1 - rel(Pn).mean():.4f} {rel(Pn).round(3)} · a 1 mes {1 - rel(Pg).mean():.4f} {rel(Pg).round(3)}", flush=True)
    np.savez_compressed(cache, **{f"{n}__{i}": a[i].astype(np.float32) for n, a in out.items() for i in range(3)},
                        lams=json.dumps(lams))
    return out


def simplex(Q, iters=4000):
    """min w'Qw con w >= 0 y suma 1 (gradiente proyectado)."""
    k = len(Q); w = np.ones(k) / k; lr = 0.5 / (np.abs(Q).sum(1).max() + 1e-12)
    for _ in range(iters):
        w = w - lr * 2 * Q @ w
        u = np.sort(w)[::-1]; css = np.cumsum(u) - 1; r = np.nonzero(u - css / (np.arange(k) + 1) > 0)[0][-1]
        w = np.maximum(w - css[r] / (r + 1), 0)
    return w


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--solo-ridge", action="store_true")
    ap.add_argument("--v6", default=os.path.join(DATA, "kaggle_v6")); ap.add_argument("--v7", default=os.path.join(DATA, "kaggle_v7"))
    ap.add_argument("--recalcular", action="store_true")
    ap.add_argument("--piezas", default="")          # lista separada por comas; vacío = todas
    ap.add_argument("--nombre", default="E12_mezcla")
    ap.add_argument("--pesos", action="store_true")  # ridges con un kernel por variable (pesos de train/e20_ridge_pesos.py, en la carpeta de salidas)
    ap.add_argument("--final", default="")           # carpeta(s, separadas por comas) con las salidas del entrenamiento final y de la segunda ronda (planes final y r2 de e2_train.py)
    ap.add_argument("--tau-rh", type=float, default=0)   # vida media de los ridges solo para RH (0 = la general, TAU)
    a = ap.parse_args()
    cache = CACHE.replace(".npz", "_w.npz") if a.pesos else CACHE
    if a.tau_rh: TAU_V[0] = a.tau_rh; cache = cache.replace(".npz", f"_rh{a.tau_rh:g}.npz")
    if a.solo_ridge or a.recalcular or not os.path.exists(cache):
        pes = None
        if a.pesos:
            import glob
            pes = {os.path.basename(f)[8:-5]: json.load(open(f)) for f in glob.glob(os.path.join(SUBS, "ridge_w_*.json"))}
            pes = {f"rid_{k}": q for k, q in pes.items()}; print("ridges con kernel por variable:", sorted(pes))
        piezas = ridges(pes, cache)
        if a.solo_ridge: return
    else:
        z = np.load(cache); piezas = {}
        for k in z.files:
            if "__" in k: n, i = k.split("__"); piezas.setdefault(n, [None] * 3)[int(i)] = z[k].astype(np.float64)
    ld = lambda f: np.load(f).astype(np.float64)
    pedidas = a.piezas.split(",") if a.piezas else None   # las redes de v6 y v7 solo se cargan si entran a la mezcla
    if pedidas is None or "red_anom" in pedidas:
        piezas["red_anom"] = (np.mean([ld(f"{a.v6}/{k}val_s0_val.npy") for k in CFG], 0),
                              np.mean([ld(f"{a.v7}/{k}anomgap_s0_val.npy") for k in CFG], 0),
                              ld(f"{a.v6}/E6789_red_v6_test.npy"))
    if pedidas is None or "red_res" in pedidas:
        piezas["red_res"] = (np.mean([ld(f"{a.v7}/{k}resval_s0_val.npy") for k in CFG], 0),
                             np.mean([ld(f"{a.v7}/{k}resgap_s0_val.npy") for k in CFG], 0),
                             np.mean([ld(f"{a.v7}/{k}resfull_s{s}_test.npy") for k in CFG for s in range(3)], 0))
    if a.final:   # red_A = maestras (variantes de v10) · red_P = alumnas (pseudo-etiquetas de las maestras) · red_Q = alumnas de la mezcla
        import glob
        for e in "APQRW":   # R y W: alumnas y maestras de la corrida r3 (weight decay 0.2)
            f = [sorted(x for d in a.final.split(",") for x in glob.glob(f"{d}/E?{e}{pat}.npy")) for pat in ("val_s?_val", "gap_s?_val", "full_s?_test")]
            if all(f):
                piezas[f"red_{e}"] = tuple(np.mean([ld(x) for x in g], 0) for g in f)
                print(f"red_{e}: {len(f[0])} redes en validación normal, {len(f[1])} a 1 mes, {len(f[2])} en el test")
    if pedidas: piezas = {n: piezas[n] for n in pedidas}
    nombres = list(piezas)
    for n in nombres:
        Pn, Pg, _ = piezas[n]
        print(f"{n:14s} normal {1 - rel(Pn).mean():.4f} · a 1 mes {1 - rel(Pg).mean():.4f}")
    W = []
    for v in range(4):
        En = [(piezas[n][0][..., v] - Y[val][..., v]).ravel() / CR[v] for n in nombres]
        Eg = [(piezas[n][1][..., v] - Y[val][..., v]).ravel() / CR[v] for n in nombres]
        Q = np.array([[En[i] @ En[j] + Eg[i] @ Eg[j] for j in range(len(nombres))] for i in range(len(nombres))]) / len(En[0])
        W.append(simplex(Q))
    mezcla = lambda i: np.stack([sum(W[v][j] * piezas[n][i][..., v] for j, n in enumerate(nombres)) for v in range(4)], -1)
    Pn, Pg, Pt = mezcla(0), mezcla(1), mezcla(2)
    for P in (Pn, Pg, Pt): P[..., 0] = np.clip(P[..., 0], 0, 100)
    print("\npesos por variable (RH, T, U, V):")
    for j, n in enumerate(nombres): print(f"  {n:14s}", [round(float(W[v][j]), 3) for v in range(4)])
    print(f"MEZCLA {a.nombre} · val normal {1 - rel(Pn).mean():.4f} {rel(Pn).round(4)} · a 1 mes {1 - rel(Pg).mean():.4f} {rel(Pg).round(4)}")
    E2.SUBS, E2.DATA = SUBS, DATA
    E2.write_sub(Pt.astype(np.float32), tte, a.nombre)
    np.save(os.path.join(SUBS, f"{a.nombre}_test.npy"), Pt.astype(np.float32))
    np.save(os.path.join(SUBS, f"{a.nombre}_val.npy"), Pn.astype(np.float32))
    np.save(os.path.join(SUBS, f"{a.nombre}gap_val.npy"), Pg.astype(np.float32))   # la mezcla en la validación a 1 mes (maestra de la ronda siguiente)
    json.dump({"piezas": nombres, "pesos_por_variable": [[float(x) for x in w] for w in W],
               "val_normal": float(1 - rel(Pn).mean()), "val_1mes": float(1 - rel(Pg).mean())},
              open(os.path.join(SUBS, "E12_config.json" if a.nombre == "E12_mezcla" else f"{a.nombre}_config.json"), "w"), indent=1)


if __name__ == "__main__":
    main()
