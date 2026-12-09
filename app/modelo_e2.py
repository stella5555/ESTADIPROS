"""
ESTADIPROS · Carga el modelo de train/e2_train.py para usarlo en el producto.

    from modelo_e2 import ModeloE2
    m = ModeloE2("data/subs/E2val_s0.pt", arch="res", offs="-2,-1,0,1,2", split="val")
    Y, t = m.predecir(X, times)     # X: (H, 17, 13, 4) GFS en unidades físicas · Y: (H, 70, 35, 4), fila 0 = sur

- La ventana del GFS se arma con `windows()` de train/e2_train.py (mismas horas y mismo relleno que en el
  entrenamiento: si falta t+1 o t+2, por ejemplo al final del pronóstico, se usa la hora más cercana hacia t).
- La arquitectura se replica aquí porque en e2_train.py está definida dentro de main(). La carga usa
  strict=True: si e2_train.py cambia la red, la carga falla en vez de dar predicciones silenciosamente malas.
- La normalización (mu, sd, climatología por hora, anom_sd) no viene en el .pt. Se calcula con las mismas
  fórmulas del entrenamiento y se guarda en models/e2_stats_<split>.npz, para no recalcularla en cada arranque.
  split="val" para pesos entrenados sin las 2 últimas semanas de junio; split="full" para pesos con --full.
- target="anom": la red corrige la climatología por hora. target="res" (e2_train.py --target res): la red
  corrige el GFS interpolado a 3 km más el residuo medio por hora (`rc`), que también va en el archivo de stats.
"""
import importlib.util
from pathlib import Path

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F

RAIZ = Path(__file__).resolve().parent.parent
VARS = ["RH", "T", "U", "V"]


def _cargar_e2_train():
    spec = importlib.util.spec_from_file_location("e2_train", RAIZ / "train" / "e2_train.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


E2 = _cargar_e2_train()


# ---------------------------------------------------------------------------
# Normalización: mismas fórmulas que main() de e2_train.py
# ---------------------------------------------------------------------------
def interp_gfs(X, grid, dtype=torch.float32):
    """GFS (H, 17, 13, 4), fila 0 = norte -> bilineal a la malla de 3 km (H, 70, 35, 4), fila 0 = sur."""
    G = torch.tensor(grid, dtype=dtype); out = []
    for s in range(0, len(X), 256):
        x = torch.tensor(np.asarray(X[s:s + 256]), dtype=dtype).permute(0, 3, 1, 2)
        out.append(F.grid_sample(x, G.expand(len(x), -1, -1, -1), align_corners=True).permute(0, 2, 3, 1).numpy())
    return np.concatenate(out)


def calcular_stats(split, data_dir=RAIZ / "data", static_path=None):
    data_dir = Path(data_dir)
    if not (data_dir / "train.npz").exists():
        raise SystemExit(f"No encuentro {data_dir / 'train.npz'}. Baja la data de Kaggle a la carpeta data/ (ver README).")
    tr = np.load(data_dir / "train.npz")
    Xtr, Ytr, ttr = tr["X"], tr["Y"], tr["times"].astype(str)
    val = ttr >= "2024061600"
    trn = np.ones_like(val) if split == "full" else ~val
    htr = E2.hour(ttr)
    clim = np.stack([Ytr[trn][htr[trn] == k].mean(0) for k in range(24)]).astype(np.float32)
    asd = (Ytr[trn] - clim[htr[trn]]).std((0, 1, 2)).astype(np.float32)
    mu = Xtr[trn].mean((0, 1, 2)).astype(np.float32)
    sd = Xtr[trn].std((0, 1, 2)).astype(np.float32)
    # Objetivo 'res': residuo medio por hora respecto del GFS interpolado, y la escala de lo que corrige la red
    _, grid = canales_estaticos(np.load(static_path or data_dir / "static.npz"))
    Gtr = interp_gfs(Xtr, grid); Dr = Ytr[trn] - Gtr[trn]
    rc = np.stack([Dr[htr[trn] == k].mean(0) for k in range(24)]).astype(np.float32); del Dr
    Btr = (Gtr + rc[htr]).astype(np.float32)
    asd_res = (Ytr[trn] - Btr[trn]).std((0, 1, 2)).astype(np.float32)
    return dict(mu=mu, sd=sd, clim=clim, asd=asd, rc=rc, asd_res=asd_res)


def stats(split, ruta=None, data_dir=RAIZ / "data", static_path=None):
    ruta = Path(ruta or RAIZ / "models" / f"e2_stats_{split}.npz")
    if ruta.exists():
        s = dict(np.load(ruta))
        if "rc" in s: return s          # los archivos viejos no traen el residuo medio: se recalculan
    s = calcular_stats(split, data_dir, static_path)
    np.savez_compressed(ruta, **s)
    return s


def canales_estaticos(st):
    """DEM, pendiente, orientación (seno, coseno), lat y lon normalizados, como en e2_train.py."""
    dem = st["dem"].astype(np.float64); wlat, wlon = st["wrf_lats"], st["wrf_lons"]
    dy = np.deg2rad(np.diff(wlat).mean()) * 6.371e6
    dx = np.deg2rad(np.diff(wlon).mean()) * 6.371e6 * np.cos(np.deg2rad(wlat.mean()))
    dzn, dze = np.gradient(dem, dy, dx); g = np.hypot(dze, dzn); slope = np.arctan(g)
    LAT, LON = np.meshgrid(wlat, wlon, indexing="ij")
    stat = np.stack([(dem - dem.mean()) / dem.std(), (slope - slope.mean()) / slope.std(),
                     -dze / np.maximum(g, 1e-9), -dzn / np.maximum(g, 1e-9),
                     (LAT - LAT.mean()) / LAT.std(), (LON - LON.mean()) / LON.std()]).astype(np.float32)
    glat, glon = st["gfs_lats"], st["gfs_lons"]
    gy = (LAT - glat[0]) / (glat[-1] - glat[0]) * 2 - 1
    gx = (LON - glon[0]) / (glon[-1] - glon[0]) * 2 - 1
    return stat, np.stack([gx, gy], -1)[None].astype(np.float32)


def canales_topo(st):
    """Canales de e2_train.py --topo: posición topográfica a 3 escalas y laplaciano (estáticos), y las pendientes
    (cruda y suavizada, hacia el este y hacia el norte) que se multiplican por el viento del GFS dentro de la red."""
    dem = st["dem"].astype(np.float64); wlat, wlon = st["wrf_lats"], st["wrf_lons"]
    dy = np.deg2rad(np.diff(wlat).mean()) * 6.371e6
    dx = np.deg2rad(np.diff(wlon).mean()) * 6.371e6 * np.cos(np.deg2rad(wlat.mean()))
    dzn, dze = np.gradient(dem, dy, dx)
    dt = torch.tensor(dem, dtype=torch.float32)[None, None]
    caja = lambda r: F.avg_pool2d(F.pad(dt, (r, r, r, r), mode="replicate"), 2 * r + 1, stride=1)[0, 0].numpy()
    extra = [dem - caja(r) for r in (2, 5, 10)] + [dem - caja(1)]
    extra = np.stack([(q - q.mean()) / q.std() for q in extra]).astype(np.float32)
    sn, se = np.gradient(caja(2), dy, dx)
    return extra, (np.stack([dze, dzn, se, sn]) * 5).astype(np.float32)


# ---------------------------------------------------------------------------
# Red: copia de RB, UNet y Net de e2_train.py (en modo inferencia el dropout no actúa)
# ---------------------------------------------------------------------------
class RB(nn.Module):
    def __init__(s, c, d=1):
        super().__init__(); s.n = nn.GroupNorm(8, c)
        s.c1 = nn.Conv2d(c, c, 3, padding=d, dilation=d); s.c2 = nn.Conv2d(c, c, 3, padding=d, dilation=d)
    def forward(s, x): return x + s.c2(F.gelu(s.c1(F.gelu(s.n(x)))))


class UNet(nn.Module):
    def __init__(s, w):
        super().__init__()
        down = lambda ci, co: nn.Sequential(nn.Conv2d(ci, co, 3, stride=2, padding=1), RB(co), RB(co))
        s.e0 = nn.Sequential(RB(w), RB(w)); s.e1 = down(w, 2 * w); s.e2 = down(2 * w, 4 * w)
        s.mid = nn.Sequential(down(4 * w, 4 * w), RB(4 * w, 2))
        s.m2 = nn.Conv2d(8 * w, 4 * w, 1); s.r2 = nn.Sequential(RB(4 * w), RB(4 * w))
        s.m1 = nn.Conv2d(6 * w, 2 * w, 1); s.r1 = nn.Sequential(RB(2 * w), RB(2 * w))
        s.m0 = nn.Conv2d(3 * w, w, 1); s.r0 = nn.Sequential(RB(w), RB(w))
    def forward(s, x):
        up = lambda a, b: F.interpolate(a, size=b.shape[-2:], mode="bilinear", align_corners=False)
        e0 = s.e0(x); e1 = s.e1(e0); e2 = s.e2(e1); m = s.mid(e2)
        d2 = s.r2(s.m2(torch.cat([up(m, e2), e2], 1)))
        d1 = s.r1(s.m1(torch.cat([up(d2, e1), e1], 1)))
        return s.r0(s.m0(torch.cat([up(d1, e0), e0], 1)))


class Net(nn.Module):
    def __init__(s, w, arch, n_offs, stat, grid, hemb=False, ph=0, topo=None):
        """hemb, ph y topo son las variantes de e2_train.py (--hemb, --ph, --topo). topo = dict(dz, mu_uv, sd_uv, c0)."""
        super().__init__()
        cin = n_offs * 4 + 2; s.con_hemb, s.con_ph, s.con_topo = hemb, ph, topo is not None
        s.register_buffer("STAT", torch.tensor(stat)[None], persistent=False)
        s.register_buffer("GRID", torch.tensor(grid), persistent=False)
        s.inp = nn.Conv2d(cin, 2 * w, 3, padding=1); s.enc = nn.Sequential(*[RB(2 * w) for _ in range(3)])
        s.static = nn.Parameter(torch.zeros(1, 16, 70, 35))
        s.mix = nn.Conv2d(2 * w + cin + stat.shape[0] + 16 + ph + (4 if s.con_topo else 0), w, 1)
        if ph: s.ph = nn.Parameter(torch.zeros(24, ph, 70, 35))
        if hemb: s.he = nn.Embedding(24, 32); s.film = nn.Linear(32, 2 * w)
        if s.con_topo:
            s.register_buffer("DZ", torch.tensor(topo["dz"])[None], persistent=False); s.c0 = int(topo["c0"])
            s.register_buffer("MUV", torch.tensor(topo["mu_uv"], dtype=torch.float32)[None, :, None, None], persistent=False)
            s.register_buffer("SDV", torch.tensor(topo["sd_uv"], dtype=torch.float32)[None, :, None, None], persistent=False)
        s.dec = UNet(w) if arch == "unet" else nn.Sequential(*[RB(w, d) for d in (1, 2, 4, 8, 1, 2, 4, 1)])
        s.out = nn.Conv2d(w, 4, 1)
    def forward(s, x, h):
        B = x.shape[0]; x = x.permute(0, 1, 4, 2, 3).reshape(B, -1, 17, 13)
        ang = 2 * np.pi * h / 24
        x = torch.cat([x, torch.stack([torch.sin(ang), torch.cos(ang)], 1)[..., None, None].expand(B, 2, 17, 13)], 1)
        f = s.enc(s.inp(x)); G = s.GRID.expand(B, -1, -1, -1)
        xi = F.grid_sample(x, G, align_corners=True); extra = [s.ph[h.long()]] if s.con_ph else []
        if s.con_topo:   # viento del GFS a la hora t contra la pendiente: lo que sube la ladera y lo que la cruza
            uv = xi[:, s.c0 + 2:s.c0 + 4] * s.SDV + s.MUV; u, v = uv[:, :1], uv[:, 1:]; D = s.DZ
            extra.append(torch.cat([u * D[:, 0:1] + v * D[:, 1:2], u * D[:, 1:2] - v * D[:, 0:1],
                                    u * D[:, 2:3] + v * D[:, 3:4], u * D[:, 3:4] - v * D[:, 2:3]], 1))
        z = s.mix(torch.cat([F.grid_sample(f, G, align_corners=True), xi, s.STAT.expand(B, -1, -1, -1), s.static.expand(B, -1, -1, -1)] + extra, 1))
        if s.con_hemb:
            g, b = s.film(s.he(h.long())).chunk(2, 1); z = z * (1 + g[..., None, None]) + b[..., None, None]
        return s.out(F.gelu(s.dec(z))).permute(0, 2, 3, 1)


# ---------------------------------------------------------------------------
# Interfaz para el producto
# ---------------------------------------------------------------------------
class ModeloE2:
    def __init__(self, pesos, arch="res", offs="-2,-1,0,1,2", width=64, split="full", target="anom",
                 static_path=RAIZ / "data" / "static.npz", stats_path=None, stats_dict=None, hemb=False, ph=0, topo=False):
        self.offs = [int(v) for v in offs.split(",")] if isinstance(offs, str) else list(offs)
        self.target = target
        st = np.load(static_path)
        stat, grid = canales_estaticos(st)
        self.grid = grid
        self.s = stats_dict or stats(split, stats_path, static_path=static_path)
        tp = None
        if topo:
            extra, dz = canales_topo(st); stat = np.concatenate([stat, extra])
            tp = dict(dz=dz, mu_uv=self.s["mu"][2:4], sd_uv=self.s["sd"][2:4], c0=self.offs.index(0) * 4)
        self.net = Net(width, arch, len(self.offs), stat, grid, hemb=hemb, ph=ph, topo=tp)
        self.net.load_state_dict(torch.load(pesos, map_location="cpu", weights_only=True), strict=True)
        self.net.eval()

    def predecir(self, X, times, bs=32, idx=None):
        """X: (H, 17, 13, 4) GFS físico, fila 0 = norte. Devuelve (H, 70, 35, 4) físico, fila 0 = sur.
        idx: si se da, la red solo corre en esas horas (las demás quedan con la base, sin corregir). Sirve para no gastar
        tiempo en las horas de margen que el producto pide solo para completar las ventanas y luego descarta."""
        times = np.asarray(times).astype(str)
        E2.OFFS = self.offs                     # windows() lee la variable global OFFS del script
        W = E2.windows(times)                   # (H, n_offs) índices, mismo relleno que en el entrenamiento
        h = E2.hour(times)
        Xn = ((X - self.s["mu"]) / self.s["sd"]).astype(np.float32)
        if self.target == "res":                # base = GFS interpolado + residuo medio por hora
            base = (interp_gfs(X, self.grid) + self.s["rc"][h]).astype(np.float32)
            asd = torch.tensor(self.s["asd_res"])
        else:                                   # base = climatología por hora
            base = self.s["clim"][h]; asd = torch.tensor(self.s["asd"])
        base = torch.tensor(base)
        out = []
        ii = np.arange(len(W)) if idx is None else np.asarray(idx)
        with torch.no_grad():
            for i in range(0, len(ii), bs):
                j = ii[i:i + bs]; x = torch.tensor(Xn[W[j]]); hh = torch.tensor(h[j], dtype=torch.long)
                out.append((base[j] + self.net(x, hh.float()) * asd).numpy())
        Y = base.numpy().copy(); Y[ii] = np.concatenate(out)
        Y[..., 0] = np.clip(Y[..., 0], 0, 100)
        return Y, times
