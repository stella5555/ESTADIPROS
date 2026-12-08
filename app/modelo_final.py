"""
ESTADIPROS · El modelo final completo para el producto: el mismo de la submission de Kaggle.

    from modelo_final import ModeloFinal
    m = ModeloFinal("models/modelo_final.json")
    Y, t = m.predecir(X, times)     # X: (H, 17, 13, 4) GFS físico · Y: (H, 70, 35, 4), fila 0 = sur

La submission es una mezcla por variable de varias piezas, y aquí se arma con las mismas piezas y pesos:
  - redes: ensambles de train/e2_train.py (promedio de varias configuraciones y semillas), con objetivo
    "anom" (corrigen la climatología por hora) o "res" (corrigen el GFS interpolado);
  - ridges: regresiones ridge con kernel de train/e11_ridge.py y train/e12_mezcla.py;
  - hora0 (opcional, E13): a las 00 UTC, cuando el WRF arranca desde el GFS, un ridge entrenado solo con esa hora
    reemplaza la mezcla (train/e13_hora0.py). En las demás horas no cambia nada.

El archivo JSON dice qué piezas hay y cuánto pesa cada una en RH, T, U y V:

    {"dir_pesos": ".",                                   # carpeta de los .pt, relativa al JSON
     "redes":  {"red_anom": {"target": "anom", "miembros": [{"pesos": "E9full_s0.pt", "arch": "res", "offs": "..."}]}},
     "ridges": {"offs": [...], "filas": [2, 15], "columnas": [1, 11], "hora_x": 30.0, "ancho": 2.0,
                "piezas": {"rid_anom_rbf": {"objetivo": "anom", "kernel": "rbf", "lambdas": [..4..], "tau": 60.0}}},
     "pesos":  {"red_anom": [..4..], "rid_anom_rbf": [..4..]},
     "hora0":  {"hora_utc": 0, "ancho_rbf": 2.0, "kernel": [..4..], "lambda_rel": [..4..], "peso_redes": [..4..], "red": "red_anom"}}

Los ridges no tienen pesos como una red: su solución depende de todas las horas del train. Por eso se ajustan
una vez con data/train.npz (alrededor de 1 minuto) y se guardan en models/ridges_<nombre>.npz (y hora0_<nombre>.npz).
Las siguientes veces la app solo lee esos archivos. Es el mismo cálculo de los scripts de train/, con todo el train.
"""
import json
from pathlib import Path

import numpy as np
import pandas as pd

from modelo_e2 import E2, RAIZ, ModeloE2, canales_estaticos, interp_gfs, stats

import torch

VARS = ["RH", "T", "U", "V"]
EXTRA = ["e", "dep", "vel", "ic_RH", "ic_T", "ic_U", "ic_V"]   # entradas derivadas del GFS (E24), igual que en train/e12_mezcla.py
_REDES = {}   # redes ya cargadas, por archivo de pesos: varias recetas pueden compartirlas


def derivadas(X):
    """[RH %, T K, U, V] -> [presión de vapor hPa, depresión del punto de rocío K, rapidez del viento m/s] (fórmula de Magnus)."""
    T = X[..., 1]; e = np.clip(X[..., 0], 1, 100) / 100 * 6.112 * np.exp(17.67 * (T - 273.15) / (T - 29.65)); L = np.log(e / 6.112)
    return np.stack([e, (T - 273.15) - 243.5 * L / (17.67 - L), np.hypot(X[..., 2], X[..., 3])], -1)


def primera_del_dia(times):
    """Índice de la primera hora del mismo día UTC para cada hora (el WRF arranca cada día a las 00 UTC desde el GFS)."""
    return pd.Series(np.arange(len(times))).groupby(pd.Series(times).str[:8].values).transform("min").values


class Ridges:
    """Ridges con kernel sobre el GFS recortado al entorno del valle. Todas las piezas comparten las variables de entrada.
    Una pieza puede traer "pesos" (E20): 4 listas, una por variable objetivo, con [RH, T, U, V del GFS, hora, tramo medio de la
    ventana, tramo lejano]. Entonces cada variable objetivo tiene su propio kernel (train/e20_ridge_pesos.py).
    Con "extra" (E24), 4 diccionarios {entrada derivada: peso}: el kernel de esa variable suma esas entradas (ver EXTRA)."""

    def __init__(self, cfg, cache, data_dir=RAIZ / "data", static_path=None, avisar=print):
        self.cfg = cfg
        self.offs = [int(v) for v in cfg["offs"]]
        self.filas, self.cols = slice(*cfg["filas"]), slice(*cfg["columnas"])
        self.hs, self.ancho = float(cfg["hora_x"]), float(cfg["ancho"])
        self.hay_extra = any(any(x for x in p.get("extra", [])) for p in cfg["piezas"].values())
        self.i3 = [self.offs.index(o) for o in (-1, 0, 1)]
        static_path = static_path or Path(data_dir) / "static.npz"
        self.grid = canales_estaticos(np.load(static_path))[1]
        firma = json.dumps(cfg, sort_keys=True)
        cache = Path(cache)
        if cache.exists():
            z = np.load(cache)
            if str(z["firma"]) == firma:
                self.d = {k: z[k] for k in z.files if k != "firma"}
                return
        avisar("Ajustando los ridges con data/train.npz (solo la primera vez, alrededor de 1 minuto)...")
        self.d = self._ajustar(Path(data_dir))
        np.savez(cache, firma=firma, **self.d)

    def _feats(self, Xw, hh, mu, sd):
        ang = 2 * np.pi * hh / 24
        hora = np.stack([np.sin(ang), np.cos(ang), np.sin(2 * ang), np.cos(2 * ang)], 1) * self.hs
        return np.c_[((Xw - mu) / sd)[:, :, self.filas, self.cols].reshape(len(Xw), -1), hora]

    def _feats_x(self, Xw, Xic, mu, sd, mz, sz):
        """Entradas derivadas, sin pesos, en el orden de EXTRA: e, dep y vel en t-1..t+1; luego el GFS de la primera hora del día."""
        n = len(Xw); Zw = (derivadas(Xw[:, self.i3]) - mz) / sz; Xi = (Xic - mu) / sd
        return np.concatenate([Zw[:, :, self.filas, self.cols, j].reshape(n, -1) for j in range(3)] +
                              [Xi[:, self.filas, self.cols, c].reshape(n, -1) for c in range(4)], 1)

    def _wx(self, x):
        """Peso de cada columna de _feats_x para un diccionario {entrada derivada: peso}."""
        m = len(range(17)[self.filas]) * len(range(13)[self.cols])
        return np.concatenate([np.full(m * (3 if j < 3 else 1), float(x.get(k, 0.0))) for j, k in enumerate(EXTRA)])

    def _wfeat(self, p):
        """Peso de cada columna de _feats (orden: hora de la ventana, fila, columna, variable; al final las 4 de la hora del día)."""
        p = list(p) + [1.0] * (7 - len(p)); nf, nc = len(range(17)[self.filas]), len(range(13)[self.cols])
        wo = np.array([1.0 if abs(o) <= 1 else p[5] if abs(o) <= 4 else p[6] for o in self.offs])
        w = wo[:, None, None, None] * np.ones((1, nf, nc, 1)) * np.asarray(p[:4], np.float64)
        return np.r_[w.ravel(), [p[4]] * 4]

    def _ajustar(self, data_dir):
        """Mismo cálculo que ajustar() de train/e12_mezcla.py y ridges() de train/e11_ridge.py, con todo el train."""
        if not (data_dir / "train.npz").exists():
            raise SystemExit(f"No encuentro {data_dir / 'train.npz'}. Baja la data de Kaggle a la carpeta data/ (ver README).")
        tr = np.load(data_dir / "train.npz")
        Xtr, Y, t = tr["X"].astype(np.float64), tr["Y"].astype(np.float64), tr["times"].astype(str)
        N = len(t); h = E2.hour(t)
        E2.OFFS = self.offs; W = E2.windows(t)
        mu, sd = Xtr.mean((0, 1, 2)), Xtr.std((0, 1, 2))
        Ftr = self._feats(Xtr[W], h, mu, sd); mf = Ftr.mean(0); Ftr -= mf
        G = Ftr @ Ftr.T; sq = np.diag(G).copy()
        D = sq[:, None] + sq[None] - 2 * G; med = np.median(D)
        TS = pd.to_datetime(t, format="%Y%m%d%H")
        edad = (TS.max() - TS).total_seconds().values / 86400
        Gtr = None
        d = dict(Ftr=Ftr.astype(np.float32), mf=mf, mu=mu, sd=sd, sq=sq, med=np.float64(med))
        if self.hay_extra:
            Z = derivadas(Xtr); mz, sz = Z.mean((0, 1, 2)), Z.std((0, 1, 2)); del Z
            Fx = self._feats_x(Xtr[W], Xtr[primera_del_dia(t)], mu, sd, mz, sz); mfx = Fx.mean(0); Fx -= mfx
            d.update(Fx=Fx.astype(np.float32), mfx=mfx, mz=mz, sz=sz)
        eig = {}
        for n, p in self.cfg["piezas"].items():
            if p["objetivo"] == "res":
                if Gtr is None: Gtr = interp_gfs(Xtr, self.grid, torch.float64)
                c = np.stack([(Y - Gtr)[h == k].mean(0) for k in range(24)]); B = Gtr + c[h]
            else:
                c = np.stack([Y[h == k].mean(0) for k in range(24)]); B = c[h]
            A = Y - B; asd = A.std((0, 1, 2)); An = (A / asd).reshape(N, -1); del A, B
            # Peso por antigüedad exp(-edad / tau): las horas recientes pesan más. Sin tau, todas pesan igual.
            w = np.exp(-edad / p["tau"]) if p.get("tau") else np.ones(N); s = np.sqrt(w)
            ym = (w[:, None] * An).sum(0) / w.sum()
            if p.get("pesos"):   # E20: un kernel por variable objetivo
                alfa = np.empty((N, An.shape[1]), np.float32)
                for v in range(4):
                    Fw = Ftr * self._wfeat(p["pesos"][v]); x = (p.get("extra") or [{}] * 4)[v]
                    if x: Fw = np.c_[Fw, Fx * self._wx(x)]
                    Gv = Fw @ Fw.T; sqv = np.diag(Gv).copy(); medv = 1.0
                    if p["kernel"] == "rbf":
                        Dv = sqv[:, None] + sqv[None] - 2 * Gv; medv = np.median(Dv); Gv = np.exp(-Dv / (self.ancho * medv))
                    ev, U = np.linalg.eigh(s[:, None] * Gv * s[None]); cv = np.arange(v, An.shape[1], 4)
                    alfa[:, cv] = s[:, None] * (U @ ((U.T @ (s[:, None] * (An[:, cv] - ym[cv]))) / (ev + p["lambdas"][v] * ev.max())[:, None]))
                    d.update({f"{n}__sq{v}": sqv, f"{n}__med{v}": np.float64(medv)})
                d.update({f"{n}__alfa": alfa, f"{n}__ym": ym, f"{n}__asd": asd, f"{n}__c": c.astype(np.float32)}); del An
                continue
            clave = (p["kernel"], p.get("tau"))
            if clave not in eig:
                K = np.exp(-D / (self.ancho * med)) if p["kernel"] == "rbf" else G
                eig[clave] = np.linalg.eigh(s[:, None] * K * s[None])
            ev, U = eig[clave]
            UtY = U.T @ (s[:, None] * (An - ym)); del An
            alfa = np.empty((N, UtY.shape[1]), np.float32)
            for v in range(4):   # un lambda por variable; la variable es el último eje de (70, 35, 4)
                cv = np.arange(v, UtY.shape[1], 4)
                alfa[:, cv] = s[:, None] * (U @ (UtY[:, cv] / (ev + p["lambdas"][v] * ev.max())[:, None]))
            d.update({f"{n}__alfa": alfa, f"{n}__ym": ym, f"{n}__asd": asd, f"{n}__c": c.astype(np.float32)})
        return d

    def predecir(self, X, times):
        """Devuelve {pieza: (H, 70, 35, 4)} en unidades físicas, fila 0 = sur."""
        d = self.d; times = np.asarray(times).astype(str); X = np.asarray(X, np.float64)
        E2.OFFS = self.offs; W = E2.windows(times); h = E2.hour(times)
        Fq = self._feats(X[W], h, d["mu"], d["sd"]) - d["mf"]
        clasicas = [p for p in self.cfg["piezas"].values() if not p.get("pesos")]
        Gq = Fq @ d["Ftr"].astype(np.float64).T if clasicas else None
        Kq = {"lin": Gq}
        if any(p["kernel"] == "rbf" for p in clasicas):
            Dq = (Fq ** 2).sum(1)[:, None] + d["sq"][None] - 2 * Gq
            Kq["rbf"] = np.exp(-Dq / (self.ancho * float(d["med"])))
        Gx, out = None, {}; Ftr = d["Ftr"].astype(np.float64)
        if self.hay_extra:
            Fx = d["Fx"].astype(np.float64); Fxq = self._feats_x(X[W], X[primera_del_dia(times)], d["mu"], d["sd"], d["mz"], d["sz"]) - d["mfx"]
        for n, p in self.cfg["piezas"].items():
            B = d[f"{n}__c"].astype(np.float64)[h]
            if p["objetivo"] == "res":
                if Gx is None: Gx = interp_gfs(X, self.grid, torch.float64)
                B = Gx + B
            alfa = d[f"{n}__alfa"].astype(np.float64)
            if p.get("pesos"):
                R = np.empty((len(X), alfa.shape[1]))
                for v in range(4):
                    w = self._wfeat(p["pesos"][v]); Fw = Fq * w; Ft = Ftr * w; x = (p.get("extra") or [{}] * 4)[v]
                    if x: wx = self._wx(x); Fw = np.c_[Fw, Fxq * wx]; Ft = np.c_[Ft, Fx * wx]
                    Kv = Fw @ Ft.T
                    if p["kernel"] == "rbf":
                        Kv = np.exp(-((Fw ** 2).sum(1)[:, None] + d[f"{n}__sq{v}"][None] - 2 * Kv) / (self.ancho * float(d[f"{n}__med{v}"])))
                    cv = np.arange(v, alfa.shape[1], 4); R[:, cv] = Kv @ alfa[:, cv]
            else:
                R = Kq[p["kernel"]] @ alfa
            P = B + ((R + d[f"{n}__ym"]).reshape(-1, 70, 35, 4)) * d[f"{n}__asd"]
            P[..., 0] = np.clip(P[..., 0], 0, 100); out[n] = P
        return out


class Hora0:
    """Pieza de E13: ridge con kernel entrenado solo con una hora UTC (las 00, cuando el WRF arranca desde el GFS).
    Entrada: el GFS de esa hora (grilla completa). Salida: corrección sobre el GFS interpolado más su sesgo medio."""

    def __init__(self, cfg, cache, grid, data_dir=RAIZ / "data", avisar=print):
        self.cfg, self.grid = cfg, grid
        self.hora, self.ancho, self.red = int(cfg["hora_utc"]), float(cfg["ancho_rbf"]), cfg.get("red", "red_anom")
        self.w = np.asarray(cfg["peso_redes"], np.float64)
        firma = json.dumps(cfg, sort_keys=True); cache = Path(cache)
        if cache.exists():
            z = np.load(cache)
            if str(z["firma"]) == firma:
                self.d = {k: z[k] for k in z.files if k != "firma"}
                return
        avisar(f"Ajustando el modelo de las {self.hora:02d} UTC con data/train.npz (solo la primera vez, unos segundos)...")
        self.d = self._ajustar(Path(data_dir))
        np.savez(cache, firma=firma, **self.d)

    def _ajustar(self, data_dir):
        """Mismo cálculo que dedicado() de train/e13_hora0.py, con todas las horas del train a esa hora UTC."""
        if not (data_dir / "train.npz").exists():
            raise SystemExit(f"No encuentro {data_dir / 'train.npz'}. Baja la data de Kaggle a la carpeta data/ (ver README).")
        tr = np.load(data_dir / "train.npz"); i = np.where(E2.hour(tr["times"].astype(str)) == self.hora)[0]
        Xa, Ya = tr["X"][i].astype(np.float64), tr["Y"][i].astype(np.float64)
        Ga = interp_gfs(Xa, self.grid, torch.float64)
        mu, sd = Xa.mean((0, 1, 2)), Xa.std((0, 1, 2)); rc = (Ya - Ga).mean(0)
        Ftr = ((Xa - mu) / sd).reshape(len(Xa), -1); mf = Ftr.mean(0); Ftr = Ftr - mf
        Res = (Ya - Ga - rc).reshape(len(Xa), -1); G = Ftr @ Ftr.T; sq = np.diag(G).copy()
        D = sq[:, None] + sq[None] - 2 * G; med = np.median(D)
        alfa = np.empty(Res.shape, np.float64)
        for kind in sorted(set(self.cfg["kernel"])):
            ev, U = np.linalg.eigh(np.exp(-D / (self.ancho * med)) if kind == "rbf" else G); UtY = U.T @ Res
            for v in range(4):   # kernel y lambda por variable; la variable es el último eje de (70, 35, 4)
                if self.cfg["kernel"][v] != kind: continue
                cv = np.arange(v, Res.shape[1], 4)
                alfa[:, cv] = U @ (UtY[:, cv] / (ev + self.cfg["lambda_rel"][v] * ev.max())[:, None])
        return dict(Ftr=Ftr, mf=mf, mu=mu, sd=sd, sq=sq, med=np.float64(med), rc=rc, alfa=alfa)

    def predecir(self, X):
        """X: (H, 17, 13, 4) GFS físico de horas a esa hora UTC. Devuelve (H, 70, 35, 4) físico, fila 0 = sur."""
        d = self.d; X = np.asarray(X, np.float64)
        Fq = ((X - d["mu"]) / d["sd"]).reshape(len(X), -1) - d["mf"]; Gq = Fq @ d["Ftr"].T
        Kq = {"lin": Gq, "rbf": np.exp(-((Fq ** 2).sum(1)[:, None] + d["sq"][None] - 2 * Gq) / (self.ancho * float(d["med"])))}
        R = np.empty((len(X), d["alfa"].shape[1]))
        for v in range(4):
            cv = np.arange(v, R.shape[1], 4); R[:, cv] = Kq[self.cfg["kernel"][v]] @ d["alfa"][:, cv]
        P = interp_gfs(X, self.grid, torch.float64) + d["rc"] + R.reshape(-1, 70, 35, 4)
        P[..., 0] = np.clip(P[..., 0], 0, 100); return P


class ModeloFinal:
    def __init__(self, config=RAIZ / "models" / "modelo_final.json", data_dir=RAIZ / "data", static_path=None, avisar=print):
        config = Path(config); cfg = json.loads(config.read_text(encoding="utf-8"))
        self.cfg, self.nombre = cfg, cfg.get("nombre", config.stem)
        data_dir = Path(data_dir); static_path = Path(static_path or data_dir / "static.npz")
        if not static_path.exists():
            raise SystemExit(f"No encuentro {static_path}. Baja la data de Kaggle a la carpeta data/ (ver README).")
        self.static = dict(np.load(static_path))
        self.grid = canales_estaticos(self.static)[1]
        self.sub = None
        if cfg.get("promedio"):   # E32: promedio simple de varias recetas completas; las redes que comparten se cargan y corren una vez
            self.sub = [ModeloFinal(config.parent / f, data_dir, static_path, avisar) for f in cfg["promedio"]]
            self.redes, self.ridges, self.hora0 = {}, None, None
            return
        dir_pesos = (config.parent / cfg.get("dir_pesos", ".")).resolve()
        s = stats("full", data_dir=data_dir, static_path=static_path)   # las redes finales se entrenan con todo el train
        self.redes = {}
        for n, g in cfg.get("redes", {}).items():
            self.redes[n] = []
            for m in g["miembros"]:
                k = (str(dir_pesos / m["pesos"]), g["target"])
                if k not in _REDES:
                    _REDES[k] = ModeloE2(dir_pesos / m["pesos"], arch=m.get("arch", "res"), offs=m["offs"], width=m.get("width", 64),
                                         split="full", target=g["target"], static_path=static_path, stats_dict=s,
                                         hemb=m.get("hemb", False), ph=m.get("ph", 0), topo=m.get("topo", False))
                self.redes[n].append(_REDES[k])
        self.ridges = None
        if cfg.get("ridges", {}).get("piezas"):
            self.ridges = Ridges(cfg["ridges"], config.parent / f"ridges_{config.stem}.npz", data_dir, static_path, avisar)
        self.hora0 = None
        if cfg.get("hora0"):
            self.hora0 = Hora0(cfg["hora0"], config.parent / f"hora0_{config.stem}.npz", self.grid, data_dir, avisar)
            assert self.hora0.red in self.redes, f"hora0 pide la red {self.hora0.red} y no está en la configuración"
        self.pesos = {n: np.asarray(w, np.float64) for n, w in cfg["pesos"].items()}
        piezas = set(self.redes) | set(cfg.get("ridges", {}).get("piezas", {}))
        assert set(self.pesos) <= piezas, f"hay pesos para piezas que no existen: {set(self.pesos) - piezas}"
        assert np.allclose(sum(self.pesos.values()), 1, atol=1e-6), "los pesos de cada variable deben sumar 1"

    def margen(self, offs_extra=0):
        """Horas de GFS que conviene pedir antes y después del periodo, para que las ventanas queden completas."""
        if self.sub: return max(m.margen(offs_extra) for m in self.sub)
        o = [abs(v) for g in self.redes.values() for m in g for v in m.offs] + ([abs(v) for v in self.ridges.offs] if self.ridges else [])
        if self.ridges is not None and self.ridges.hay_extra: o.append(23)   # los ridges de E25 leen el GFS de las 00 UTC del mismo día
        return max(o) + offs_extra

    def gfs_a_3km(self, X):
        """El GFS solo, interpolado a la malla de 3 km (para comparar lado a lado con el modelo)."""
        return interp_gfs(np.asarray(X, np.float32), self.grid)

    def predecir(self, X, times, con_piezas=False, margen=0, _memo=None):
        """X: (H, 17, 13, 4) GFS físico, fila 0 = norte. Devuelve (H, 70, 35, 4) físico, fila 0 = sur, y las horas.
        Las horas deben ser seguidas. Para que una hora salga igual que en Kaggle hacen falta self.margen() horas de GFS antes y
        después (ventanas completas y, en los ridges de E25, el GFS de las 00 UTC de su mismo día).
        margen: si quien llama va a descartar esas horas de los bordes, se le dice cuántas son y las redes no corren en ellas
        (ahí la salida no sirve). El resultado en las horas centrales no cambia y el cálculo tarda mucho menos."""
        times = np.asarray(times).astype(str); X = np.asarray(X, np.float32)
        memo = {} if _memo is None else _memo   # predicción de cada red en esta llamada (las recetas de un promedio comparten redes)
        if self.sub:
            Y = np.mean([m.predecir(X, times, margen=margen, _memo=memo)[0].astype(np.float64) for m in self.sub], 0)
            Y[..., 0] = np.clip(Y[..., 0], 0, 100); Y = Y.astype(np.float32)
            return (Y, times, {}) if con_piezas else (Y, times)
        idx = np.arange(margen, len(times) - margen) if margen > 0 else None
        def red(m):
            if id(m) not in memo: memo[id(m)] = m.predecir(X, times, idx=idx)[0]
            return memo[id(m)]
        P = {n: np.mean([red(m) for m in ms], 0).astype(np.float64) for n, ms in self.redes.items()}
        if self.ridges is not None: P.update(self.ridges.predecir(X, times))
        Y = np.stack([sum(w[v] * P[n][..., v] for n, w in self.pesos.items()) for v in range(4)], -1)
        if self.hora0 is not None:   # E13: a las 00 UTC manda el modelo dedicado, con un poco de las redes
            i = np.where(E2.hour(times) == self.hora0.hora)[0]
            if len(i): Y[i] = self.hora0.w * P[self.hora0.red][i] + (1 - self.hora0.w) * self.hora0.predecir(X[i])
        Y[..., 0] = np.clip(Y[..., 0], 0, 100); Y = Y.astype(np.float32)
        return (Y, times, P) if con_piezas else (Y, times)
