"""
E40 · Heladas detectadas en la validación (noches del 15 al 29 de junio de 2024): Qasa (E32, el modelo de la app) frente al
GFS interpolado, contra el mapa de 3 km del WRF. Helada = mínima de la noche (6 p. m. a 7 a. m., hora de Lima) <= 0 °C en un píxel.
Necesita E19_hora0_val.npy y E31_hora0_val.npy en la carpeta de salidas (las deja el notebook). Uso: python train/e40_heladas.py
"""
import os, sys, numpy as np, pandas as pd
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import e12_mezcla as M
S = M.SUBS
val = M.val; t = M.t[val]; Y = M.Y[val][..., 1] - 273.15; G = M.Gtr[val][..., 1] - 273.15
Q = (np.load(os.path.join(S, "E19_hora0_val.npy")) + np.load(os.path.join(S, "E31_hora0_val.npy")))[..., 1] / 2 - 273.15
dem = M.st["dem"]; ts = pd.to_datetime(t, format="%Y%m%d%H") - pd.Timedelta(hours=5)        # hora de Lima
noche = (ts - pd.Timedelta(hours=12)).strftime("%Y-%m-%d").values; hl = ts.hour.values; m = (hl >= 18) | (hl <= 7)   # de 6 p. m. a 7 a. m.
N = sorted(set(noche[m])); N = [n for n in N if (m & (noche == n)).sum() >= 12]
mn = lambda A: np.stack([A[m & (noche == n)].min(0) for n in N])
Ym, Gm, Qm = mn(Y), mn(G), mn(Q); print("noches completas:", len(N), N[0], "a", N[-1])
print("RMSE de la mínima nocturna (°C): GFS", round(float(np.sqrt(((Gm - Ym) ** 2).mean())), 2), "· Qasa", round(float(np.sqrt(((Qm - Ym) ** 2).mean())), 2))
for a, b in [(2500, 3500), (3500, 4200), (4200, 4800), (2500, 4800)]:
    z = (dem >= a) & (dem < b); r = Ym[:, z] <= 0; print(f"\n{a}-{b} m · {z.sum()} píxeles · {r.sum()} heladas reales (píxel-noche) de {r.size}")
    for n, P in [("GFS", Gm), ("Qasa", Qm)]:
        p = P[:, z] <= 0; h, f = (p & r).sum(), (p & ~r).sum()
        print(f"  {n:5s} detecta {h:5d} ({100 * h / max(r.sum(), 1):5.1f} %) · se le escapan {r.sum() - h:5d} · falsas alarmas {f:5d} ({100 * f / max(p.sum(), 1):4.1f} % de sus avisos) · error medio de la mínima {np.sqrt(((P[:, z] - Ym[:, z]) ** 2).mean()):.2f} °C · sesgo {(P[:, z] - Ym[:, z]).mean():+.2f}")
    p = Qm[:, z] <= 1.0; h, f = (p & r).sum(), (p & ~r).sum()
    print(f"  Qasa con margen de 1 °C: detecta {100 * h / max(r.sum(), 1):.1f} % · falsas alarmas {100 * f / max(p.sum(), 1):.1f} % de sus avisos")
