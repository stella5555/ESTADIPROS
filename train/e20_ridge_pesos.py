"""
E20 · Un kernel por variable objetivo para los ridges de la mezcla. Solo data oficial.

En E11 y E12 las cuatro variables del GFS (RH, T, U, V) y todas las horas de la ventana pesan igual en la distancia entre
situaciones, y las cuatro variables objetivo comparten ese kernel. Pero para predecir T en 3 km lo que importa es la T del
GFS; para el viento, el viento. Las variables que no aportan solo meten ruido en la distancia, y más cuando cambia la estación.

Aquí cada variable objetivo busca sus propios pesos: uno por variable del GFS, uno para la hora del día y uno por tramo de la
ventana (horas cercanas t-1..t+1 fijo en 1, medias t±2..t±4, lejanas t±6). Búsqueda por coordenadas desde pesos iguales; el
criterio suma el error cuadrático relativo de las dos validaciones (normal y a 1 mes), como en e12_mezcla.py.

Segunda etapa (E24): con esos pesos fijos, prueba sumar al kernel entradas derivadas del mismo GFS (EXTRA de e12_mezcla.py):
presión de vapor, depresión del punto de rocío y rapidez del viento en t-1..t+1, y el GFS de la primera hora del día por
variable (el WRF arranca cada día a las 00 UTC desde el GFS). Cada una entra solo si mejora el mismo criterio.

Uso:
  python train/e20_ridge_pesos.py                      # -> ridge_w_{anom_rbf,anom_lin,res_rbf}.json en la carpeta de salidas (unos 85 min de CPU)
  python train/e20_ridge_pesos.py --sin-extra          # solo la primera etapa (50 min); así se armó la maestra E23
  python train/e20_ridge_pesos.py --solo-extra         # solo la segunda etapa, partiendo de los json que ya existen (35 min)
  python train/e20_ridge_pesos.py --rapido             # prueba rápida de la cadena (5 min)
  python train/e12_mezcla.py --pesos --final ...       # la mezcla usa esos pesos
"""
import json, os, sys, time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import e12_mezcla as M

np = M.np; Y, h, val, V = M.Y, M.h, M.val, M.E2.VARS
LAMS = list(np.geomspace(1e-6, 1e0, 13)); TRAMOS = [[-1, 0, 1], [-4, -3, -2, 2, 3, 4], [-6, 6]]
FACTORES, VUELTAS = (0.0, 0.4, 0.7, 1.5, 2.5), 3
FACTORES_X, VUELTAS_X = (0.0, 0.5, 1.0, 2.0), 2   # segunda etapa: peso de cada entrada derivada
RIDGES = [("anom", "rbf"), ("anom", "lin"), ("res", "rbf")]


def gram(trn):
    """Productos internos por grupo de entradas (variable del GFS x tramo de la ventana, y la hora): train-train y validación-train."""
    mu = M.Xtr[trn].mean((0, 1, 2)); sd = M.Xtr[trn].std((0, 1, 2)); n, nq = int(trn.sum()), int(val.sum())
    Xt = ((M.Xtr[M.Wtr[trn]] - mu) / sd)[:, :, M.ROWS, M.COLS]; Xq = ((M.Xtr[M.Wtr[val]] - mu) / sd)[:, :, M.ROWS, M.COLS]
    def hora(hh): a = 2 * np.pi * hh / 24; return np.stack([np.sin(a), np.cos(a), np.sin(2 * a), np.cos(2 * a)], 1) * M.HS
    grupos = {}
    for c in range(4):
        for g, tramo in enumerate(TRAMOS):
            i = [M.OFFS.index(o) for o in tramo]; grupos[c, g] = (Xt[:, i][..., c].reshape(n, -1), Xq[:, i][..., c].reshape(nq, -1))
    grupos["hora"] = (hora(h[trn]), hora(h[val])); out = {}
    Z = M.derivadas(M.Xtr); Zn = (Z - Z[trn].mean((0, 1, 2))) / Z[trn].std((0, 1, 2)); Xn = (M.Xtr - mu) / sd
    for j, k in enumerate(M.EXTRA[:3]):
        f = lambda m: Zn[M.Wtr[m][:, M.I3]][:, :, M.ROWS, M.COLS, j].reshape(int(m.sum()), -1); grupos[k] = (f(trn), f(val))
    for c, k in enumerate(M.EXTRA[3:]):
        f = lambda m: Xn[M.PRIM[m]][:, M.ROWS, M.COLS, c].reshape(int(m.sum()), -1); grupos[k] = (f(trn), f(val))
    for k, (Ft, Fq) in grupos.items():
        mf = Ft.mean(0); Ft = Ft - mf; Fq = Fq - mf; out[k] = (Ft @ Ft.T, Fq @ Ft.T, (Fq ** 2).sum(1))
    edad = (M.TS[trn].max() - M.TS[trn]).total_seconds().values / 86400
    return out, np.sqrt(np.exp(-edad / M.TAU))


def objetivo(trn, obj, s):
    if obj == "anom": c = np.stack([Y[trn][h[trn] == k].mean(0) for k in range(24)]); Btr, Bq = c[h], c[h[val]]
    else: c = np.stack([(Y - M.Gtr)[trn][h[trn] == k].mean(0) for k in range(24)]); Btr, Bq = M.Gtr + c[h], M.Gtr[val] + c[h[val]]
    A = (Y - Btr)[trn]; asd = A.std((0, 1, 2)); An = A / asd; w = s ** 2; ym = (w[:, None, None, None] * An).sum(0) / w.sum()
    return dict(An=An - ym, ym=ym, asd=asd, Bq=Bq)


def main():
    global FACTORES, VUELTAS, LAMS, FACTORES_X, VUELTAS_X
    if "--rapido" in sys.argv: FACTORES, VUELTAS, LAMS, FACTORES_X, VUELTAS_X = (0.0,), 1, LAMS[::3], (1.0,), 1   # prueba rápida de la cadena
    if "--sin-extra" in sys.argv: VUELTAS_X = 0   # solo la primera etapa (pesos del kernel), sin entradas derivadas
    cortes = {"n": ~val, "g": M.t < M.CORTE_GAP}; G = {k: gram(c) for k, c in cortes.items()}; Yv = Y[val]
    for obj, kind in RIDGES:
        T = {k: objetivo(c, obj, G[k][1]) for k, c in cortes.items()}

        def evalua(p, v, x={}):
            """p = [RH, T, U, V, hora, tramo medio, tramo lejano] · x = {entrada derivada: peso}. Devuelve el RMSE relativo de v
            (normal, a 1 mes) y el lambda elegido."""
            wt = [1.0, p[5], p[6]]; r = {}
            for k, (gr, s) in G.items():
                pes = {(c, g): (p[c] * wt[g]) ** 2 for c in range(4) for g in range(3)}; pes["hora"] = p[4] ** 2
                pes.update({k: a ** 2 for k, a in x.items()})
                K, Kq, sv = (sum(a * gr[q][i] for q, a in pes.items() if a) for i in range(3))
                if kind == "rbf":
                    sq = np.diag(K); Dm = sq[:, None] + sq[None] - 2 * K; Dq = sv[:, None] + sq[None] - 2 * Kq; med = np.median(Dm)
                    K, Kq = np.exp(-Dm / (M.ANCHO * med)), np.exp(-Dq / (M.ANCHO * med))
                d = T[k]; ev, U = np.linalg.eigh(s[:, None] * K * s[None]); KU = (Kq * s[None]) @ U
                UtY = U.T @ (s[:, None] * d["An"][..., v].reshape(len(s), -1)); e = []
                for l in LAMS:
                    P = d["Bq"][..., v] + ((KU @ (UtY / (ev + l * ev.max())[:, None])).reshape(-1, 70, 35) + d["ym"][..., v]) * d["asd"][v]
                    if v == 0: P = np.clip(P, 0, 100)
                    e.append(np.sqrt(((P - Yv[..., v]) ** 2).mean()) / M.CR[v])
                r[k] = np.array(e)
            i = int((r["n"] ** 2 + r["g"] ** 2).argmin()); return float(r["n"][i]), float(r["g"][i]), float(LAMS[i])

        res = {}; crit = lambda x: x[0] ** 2 + x[1] ** 2; ruta = os.path.join(M.SUBS, f"ridge_w_{obj}_{kind}.json")
        previo = json.load(open(ruta)) if "--solo-extra" in sys.argv else None
        for v in range(4):
            t0 = time.time(); p = [1.0] * 7; b = b0 = evalua(p, v)
            if previo: p = previo[V[v]]["pesos"]; b = evalua(p, v)
            for _ in range(0 if previo else VUELTAS):
                antes = list(p)
                for c in range(7):
                    for f in FACTORES:
                        if f == 0 and (c == 4 or p[c] == 0 or (c < 4 and not any(q > 0 for i, q in enumerate(p[:4]) if i != c))): continue
                        q = list(p); q[c] = p[c] * f
                        if q == p: continue
                        e = evalua(q, v)
                        if crit(e) < crit(b) - 1e-6: b, p = e, q
                if p == antes: break
            p = [round(float(q), 4) for q in p]; b1 = b = evalua(p, v); x = {}
            for _ in range(VUELTAS_X):   # segunda etapa: entradas derivadas
                cambio = False
                for k in M.EXTRA:
                    for f in FACTORES_X:
                        if f == x.get(k, 0.0): continue
                        q = dict(x); q[k] = f; e = evalua(p, v, q)
                        if crit(e) < crit(b) - 1e-6: b, x, cambio = e, q, True
                if not cambio: break
            x = {k: a for k, a in x.items() if a}
            res[V[v]] = dict(pesos=p, extra=x, normal=b[0], gap=b[1], lam=b[2], normal0=b0[0], gap0=b0[1], normal1=b1[0], gap1=b1[1])
            print(f"rid_{obj}_{kind} {V[v]:2s} · pesos iguales: {b0[0]:.4f} · {b0[1]:.4f} -> [RH T U V hora medio lejano] {np.round(p, 2)}: {b1[0]:.4f} · {b1[1]:.4f}"
                  f" -> con {x}: {b[0]:.4f} · {b[1]:.4f} ({time.time() - t0:.0f} s)", flush=True)
        json.dump(res, open(ruta, "w"), indent=1)


if __name__ == "__main__":
    main()
