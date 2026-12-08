"""
E2 · Modelo más fuerte para ESTADIPROS (solo data oficial de la competencia).

Cambios frente al starter:
  - Ventana del GFS centrada: horas t-2, t-1, t, t+1, t+2 (el test trae todo el GFS del periodo).
  - Encoder residual en la grilla GFS y decoder residual con dilataciones en la grilla de 3 km.
  - Canales estáticos del DEM oficial: altura, pendiente, orientación (seno, coseno), lat y lon.
  - EMA de los pesos, recorte de RH a [0, 100].

Uso:
  python train/e2_train.py --epochs 40              # entrena con validación (desde 2024061600) y reporta el score
  python train/e2_train.py --epochs 40 --full       # entrena con todo el train y genera la submission
  python train/e2_train.py --ensemble E2full_s0 E2full_s1   # promedia predicciones guardadas
"""
import argparse, glob, os, time
import numpy as np, pandas as pd
import torch, torch.nn as nn, torch.nn.functional as F

_kag = glob.glob('/kaggle/input/**/train.npz', recursive=True)
if _kag:   # corriendo en un notebook de Kaggle: data oficial en /kaggle/input, salidas en /kaggle/working
    DATA = os.path.dirname(_kag[0]); SUBS = '/kaggle/working'
else:
    ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    DATA = os.path.join(ROOT, 'data'); SUBS = os.path.join(DATA, 'subs')
SUBS = os.environ.get('ESTADIPROS_SALIDAS', SUBS)   # el notebook reproducible escribe en su propia carpeta
DEV = 'cuda' if torch.cuda.is_available() else 'cpu'
VARS = ['RH', 'T', 'U', 'V']
OFFS = [-2, -1, 0, 1, 2]


def windows(t):
    ts = pd.to_datetime(t, format='%Y%m%d%H'); pos = {k: i for i, k in enumerate(ts)}
    idx = np.empty((len(t), len(OFFS)), np.int64)
    for i, k in enumerate(ts):
        for j, o in enumerate(OFFS):
            q = None
            for oo in (range(o, 0, -1) if o > 0 else range(o, 1)):   # si falta la hora, la más cercana hacia t
                q = pos.get(k + pd.Timedelta(hours=oo))
                if q is not None: break
            idx[i, j] = i if q is None else q
    return idx


def hour(t): return np.array([int(k[-2:]) for k in t])


def write_sub(P, tte, name):
    sample = pd.read_csv(os.path.join(DATA, 'sample_submission.csv'))
    pos = {k: i for i, k in enumerate(tte)}
    parts = sample['id'].str.split('_', expand=True)
    ti = parts[0].map(pos).values; r = parts[1].astype(int).values; c = parts[2].astype(int).values
    sub = pd.DataFrame({'id': sample['id']})
    for k, v in enumerate(VARS): sub[v] = P[ti, r, c, k].round(3)
    path = os.path.join(SUBS, f'{name}.csv'); sub.to_csv(path, index=False)
    print('submission:', path, sub.shape, flush=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--epochs', type=int, default=40); ap.add_argument('--width', type=int, default=64)
    ap.add_argument('--seed', type=int, default=0); ap.add_argument('--full', action='store_true')
    ap.add_argument('--bs', type=int, default=16); ap.add_argument('--lr', type=float, default=2e-3)
    ap.add_argument('--limit', type=int, default=0); ap.add_argument('--name', default='')
    ap.add_argument('--ensemble', nargs='*')
    ap.add_argument('--arch', default='res', choices=['res', 'unet'])   # res = E2 · unet = E3 (estilo DeepRU)
    ap.add_argument('--offs', default='-2,-1,0,1,2')                    # horas del GFS alrededor de t
    ap.add_argument('--wd', type=float, default=1e-4); ap.add_argument('--drop', type=float, default=0.0)
    ap.add_argument('--stop', type=int, default=0)   # corta en esta época manteniendo el calendario de --epochs (para --full)
    ap.add_argument('--noise', type=float, default=0.0)   # ruido gaussiano en la entrada GFS normalizada (regularización)
    ap.add_argument('--target', default='anom', choices=['anom', 'res'])   # anom = anomalía de la climatología por hora · res = corrección del GFS interpolado
    ap.add_argument('--trn_end', default='')   # p. ej. 2024051600: entrena solo con horas anteriores (validación a 1 mes de distancia, como julio)
    # Variantes del plan v9 (apagadas por defecto: sin ellas el modelo es el mismo de E6-E9)
    ap.add_argument('--hemb', action='store_true')        # la hora UTC entra como un vector aprendido que modula la red (FiLM), además del seno y coseno
    ap.add_argument('--ph', type=int, default=0)          # canales de un mapa estático aprendido distinto para cada hora UTC
    ap.add_argument('--mixup', type=float, default=0.0)   # mezcla cada muestra con otra de la misma hora UTC: lambda ~ Beta(mixup, mixup)
    ap.add_argument('--pseudo', default='')               # nombres (separados por comas) de corridas cuyo promedio da etiquetas para las horas sin Y que se usan al entrenar
    ap.add_argument('--pw', type=float, default=0.5)      # peso en la pérdida de las horas con etiqueta de --pseudo
    ap.add_argument('--topo', action='store_true')        # canales viento x relieve (viento del GFS subiendo o cruzando la ladera) y posición topográfica a 3 escalas
    ap.add_argument('--rec', type=float, default=0.0)     # días: peso exp(-antigüedad / rec) a las horas del train (lo reciente se parece más a julio)
    ap.add_argument('--k3', type=float, default=1.0)      # peso extra en la pérdida de las horas que evalúa Kaggle (00, 03, ..., 21 UTC)
    ap.add_argument('--deriv', action='store_true')       # dos canales más del GFS: presión de vapor (humedad absoluta) y rapidez del viento
    ap.add_argument('--ic', action='store_true')          # suma a la ventana el GFS de la primera hora del mismo día UTC (el WRF arranca cada día a las 00 UTC desde el GFS)
    ap.add_argument('--bh', action='store_true')          # canales relieve x hora: vector de bajada (fino y suave) y orientación, por seno y coseno de la hora (pide --topo)
    ap.add_argument('--xmask', default='')                # qué variables del GFS entran, p. ej. 0,1,0,0 = solo T (red especialista; se combina con --vw)
    ap.add_argument('--xdrop', type=float, default=0.0)   # al entrenar, apaga cada variable del GFS con esta probabilidad (que la red no dependa de cruces entre variables)
    ap.add_argument('--vw', default='')                   # pesos de RH,T,U,V en la pérdida, p. ej. 0.5,0.5,1.5,1.5 (red especialista en viento)
    a = ap.parse_args()
    global OFFS
    OFFS = [int(v) for v in a.offs.split(',')]
    os.makedirs(SUBS, exist_ok=True)
    te = np.load(os.path.join(DATA, 'test.npz')); tte = te['times'].astype(str)

    if a.ensemble:
        P = np.mean([np.load(os.path.join(SUBS, f'{n}_test.npy')).astype(np.float32) for n in a.ensemble], 0)
        P[..., 0] = np.clip(P[..., 0], 0, 100)
        write_sub(P, tte, a.name or 'E2_ensemble'); return

    torch.set_num_threads(os.cpu_count()); torch.manual_seed(a.seed); np.random.seed(a.seed)
    name = a.name or f"E2{'full' if a.full else 'val'}_s{a.seed}"
    tr = np.load(os.path.join(DATA, 'train.npz')); st = np.load(os.path.join(DATA, 'static.npz'))
    Xtr, Ytr, ttr = tr['X'], tr['Y'], tr['times'].astype(str); Xte = te['X']
    if a.deriv:   # la humedad relativa mezcla agua y temperatura; la presión de vapor (Magnus) es el agua sola y cambia suave con la altura
        def deriv(X):
            es = 6.112 * np.exp(17.67 * (X[..., 1] - 273.15) / (X[..., 1] - 29.65))
            return np.concatenate([X, (np.clip(X[..., 0], 1, 100) / 100 * es)[..., None], np.hypot(X[..., 2], X[..., 3])[..., None]], -1).astype(np.float32)
        Xtr, Xte = deriv(Xtr), deriv(Xte)
    NV = Xtr.shape[-1]
    val = ttr >= '2024061600'; trn = np.ones_like(val) if a.full else ~val
    if a.trn_end: trn = trn & (ttr < a.trn_end)
    htr, hte = hour(ttr), hour(tte)
    Wtr, Wte = windows(ttr), windows(tte)
    if a.ic:
        prim = lambda tt: pd.Series(np.arange(len(tt))).groupby(pd.Series(tt).str[:8].values).transform('min').values
        Wtr, Wte = np.c_[Wtr, prim(ttr)], np.c_[Wte, prim(tte)]

    clim = np.stack([Ytr[trn][htr[trn] == k].mean(0) for k in range(24)]).astype(np.float32)
    mu = Xtr[trn].mean((0, 1, 2)); sd = Xtr[trn].std((0, 1, 2))
    Xtr_n = ((Xtr - mu) / sd).astype(np.float32); Xte_n = ((Xte - mu) / sd).astype(np.float32)
    if a.xmask:
        xm = np.array([float(q) for q in a.xmask.split(',')] + [1.0] * (NV - 4), np.float32); Xtr_n *= xm; Xte_n *= xm
    clim_val = np.stack([Ytr[~val][htr[~val] == k].mean(0) for k in range(24)])
    clim_rmse_val = np.sqrt(((clim_val[htr[val]] - Ytr[val]) ** 2).mean((0, 1, 2)))

    # Estáticos del DEM oficial (fila 0 = sur)
    dem = st['dem'].astype(np.float64); wlat, wlon = st['wrf_lats'], st['wrf_lons']
    dy = np.deg2rad(np.diff(wlat).mean()) * 6.371e6; dx = np.deg2rad(np.diff(wlon).mean()) * 6.371e6 * np.cos(np.deg2rad(wlat.mean()))
    dzn, dze = np.gradient(dem, dy, dx); g = np.hypot(dze, dzn); slope = np.arctan(g)
    LAT, LON = np.meshgrid(wlat, wlon, indexing='ij')
    stat = np.stack([(dem - dem.mean()) / dem.std(), (slope - slope.mean()) / slope.std(),
                     -dze / np.maximum(g, 1e-9), -dzn / np.maximum(g, 1e-9),
                     (LAT - LAT.mean()) / LAT.std(), (LON - LON.mean()) / LON.std()]).astype(np.float32)
    DZ = None
    if a.topo:   # ideas de MicroMet (Liston y Elder, 2006) y de Le Toumelin et al. (2024): el relieve entra ya combinado con el viento
        dt = torch.tensor(dem, dtype=torch.float32)[None, None]
        caja = lambda r: F.avg_pool2d(F.pad(dt, (r, r, r, r), mode='replicate'), 2 * r + 1, stride=1)[0, 0].numpy()
        tpi = [dem - caja(r) for r in (2, 5, 10)]                                    # posición topográfica: cumbre (+) o fondo de valle (-)
        lap = dem - caja(1)
        stat = np.concatenate([stat, np.stack([(q - q.mean()) / q.std() for q in tpi + [lap]]).astype(np.float32)])
        sn, se = np.gradient(caja(2), dy, dx)                                         # pendiente suavizada (unos 15 km)
        DZ = torch.tensor(np.stack([dze, dzn, se, sn]) * 5, dtype=torch.float32, device=DEV)[None]   # x5: quedan en el orden de 1
        MUV = torch.tensor(mu[2:4], dtype=torch.float32, device=DEV)[None, :, None, None]; SDV = torch.tensor(sd[2:4], dtype=torch.float32, device=DEV)[None, :, None, None]
        C0 = OFFS.index(0) * NV
    STAT = torch.tensor(stat, device=DEV)[None]
    glat, glon = st['gfs_lats'], st['gfs_lons']
    gy = (LAT - glat[0]) / (glat[-1] - glat[0]) * 2 - 1; gx = (LON - glon[0]) / (glon[-1] - glon[0]) * 2 - 1
    GRID = torch.tensor(np.stack([gx, gy], -1)[None], dtype=torch.float32, device=DEV)
    CIN = Wtr.shape[1] * NV + 2

    # Base que la red corrige: climatología por hora (anom) o GFS interpolado + residuo medio por hora (res).
    # 'res' sigue al GFS cuando cambia la estación (julio queda fuera del rango del train).
    def interp(Xs):
        G = GRID.cpu(); out = []
        for s in range(0, len(Xs), 256):
            x = torch.tensor(Xs[s:s + 256], dtype=torch.float32).permute(0, 3, 1, 2)
            out.append(F.grid_sample(x, G.expand(len(x), -1, -1, -1), align_corners=True).permute(0, 2, 3, 1).numpy())
        return np.concatenate(out)
    if a.target == 'res':
        Gtr, Gte = interp(Xtr[..., :4]), interp(Xte[..., :4]); Dr = Ytr[trn] - Gtr[trn]
        rc = np.stack([Dr[htr[trn] == k].mean(0) for k in range(24)]).astype(np.float32); del Dr
        Btr, Bte = (Gtr + rc[htr]).astype(np.float32), (Gte + rc[hte]).astype(np.float32)
    else:
        Btr, Bte = clim[htr], clim[hte]
    asd = (Ytr[trn] - Btr[trn]).std((0, 1, 2)).astype(np.float32)

    class RB(nn.Module):
        def __init__(s, c, d=1):
            super().__init__(); s.n = nn.GroupNorm(8, c)
            s.c1 = nn.Conv2d(c, c, 3, padding=d, dilation=d); s.c2 = nn.Conv2d(c, c, 3, padding=d, dilation=d)
        def forward(s, x): return x + s.c2(F.dropout2d(F.gelu(s.c1(F.gelu(s.n(x)))), a.drop, s.training))

    class UNet(nn.Module):
        # U-Net residual sobre la grilla de 3 km (70x35), inspirada en DeepRU (Höhlein et al., 2020)
        def __init__(s, w):
            super().__init__()
            down = lambda ci, co: nn.Sequential(nn.Conv2d(ci, co, 3, stride=2, padding=1), RB(co), RB(co))
            s.e0 = nn.Sequential(RB(w), RB(w)); s.e1 = down(w, 2 * w); s.e2 = down(2 * w, 4 * w)
            s.mid = nn.Sequential(down(4 * w, 4 * w), RB(4 * w, 2))
            s.m2 = nn.Conv2d(8 * w, 4 * w, 1); s.r2 = nn.Sequential(RB(4 * w), RB(4 * w))
            s.m1 = nn.Conv2d(6 * w, 2 * w, 1); s.r1 = nn.Sequential(RB(2 * w), RB(2 * w))
            s.m0 = nn.Conv2d(3 * w, w, 1); s.r0 = nn.Sequential(RB(w), RB(w))
        def forward(s, x):
            up = lambda a, b: F.interpolate(a, size=b.shape[-2:], mode='bilinear', align_corners=False)
            e0 = s.e0(x); e1 = s.e1(e0); e2 = s.e2(e1); m = s.mid(e2)
            d2 = s.r2(s.m2(torch.cat([up(m, e2), e2], 1)))
            d1 = s.r1(s.m1(torch.cat([up(d2, e1), e1], 1)))
            return s.r0(s.m0(torch.cat([up(d1, e0), e0], 1)))

    class Net(nn.Module):
        def __init__(s, w):
            super().__init__()
            s.inp = nn.Conv2d(CIN, 2 * w, 3, padding=1); s.enc = nn.Sequential(*[RB(2 * w) for _ in range(3)])
            s.static = nn.Parameter(torch.zeros(1, 16, 70, 35))
            s.mix = nn.Conv2d(2 * w + CIN + STAT.shape[1] + 16 + a.ph + (4 if a.topo else 0) + (12 if a.bh else 0), w, 1)
            if a.ph: s.ph = nn.Parameter(torch.zeros(24, a.ph, 70, 35))
            if a.hemb:
                s.he = nn.Embedding(24, 32); s.film = nn.Linear(32, 2 * w); nn.init.zeros_(s.film.weight); nn.init.zeros_(s.film.bias)
            s.dec = UNet(w) if a.arch == 'unet' else nn.Sequential(*[RB(w, d) for d in (1, 2, 4, 8, 1, 2, 4, 1)])
            s.out = nn.Conv2d(w, 4, 1); nn.init.zeros_(s.out.weight); nn.init.zeros_(s.out.bias)
        def forward(s, x, h):
            B = x.shape[0]; x = x.permute(0, 1, 4, 2, 3).reshape(B, -1, 17, 13)
            ang = 2 * np.pi * h / 24
            x = torch.cat([x, torch.stack([torch.sin(ang), torch.cos(ang)], 1)[..., None, None].expand(B, 2, 17, 13)], 1)
            f = s.enc(s.inp(x)); G = GRID.expand(B, -1, -1, -1)
            xi = F.grid_sample(x, G, align_corners=True); extra = [s.ph[h.long()]] if a.ph else []
            if a.topo:   # viento del GFS a la hora t (m/s) contra la pendiente: componente que sube la ladera y componente que la cruza
                uv = xi[:, C0 + 2:C0 + 4] * SDV + MUV; u, v = uv[:, :1], uv[:, 1:]
                extra.append(torch.cat([u * DZ[:, 0:1] + v * DZ[:, 1:2], u * DZ[:, 1:2] - v * DZ[:, 0:1],
                                        u * DZ[:, 2:3] + v * DZ[:, 3:4], u * DZ[:, 3:4] - v * DZ[:, 2:3]], 1))
            if a.bh:   # brisa de valle de día y de ladera abajo de noche; sol según la ladera
                D = torch.cat([DZ, STAT[:, 2:4]], 1); extra.append(torch.cat([D * torch.sin(ang)[:, None, None, None], D * torch.cos(ang)[:, None, None, None]], 1).float())
            z = torch.cat([F.grid_sample(f, G, align_corners=True), xi, STAT.expand(B, -1, -1, -1), s.static.expand(B, -1, -1, -1)] + extra, 1)
            z = s.mix(z)
            if a.hemb:
                g, b = s.film(s.he(h.long())).chunk(2, 1); z = z * (1 + g[..., None, None]) + b[..., None, None]
            return s.out(F.gelu(s.dec(z))).permute(0, 2, 3, 1)

    ASD = torch.tensor(asd, device=DEV)
    def batch(Xn, W, h, b): return torch.tensor(Xn[W[b]], device=DEV), torch.tensor(h[b], dtype=torch.long, device=DEV)

    def predict(m, Xn, W, h, B):
        m.eval(); out = []
        with torch.no_grad():
            for s in range(0, len(W), 64):
                b = np.arange(s, min(s + 64, len(W))); x, hh = batch(Xn, W, h, b)
                out.append((torch.tensor(B[b], device=DEV) + m(x, hh.float()) * ASD).cpu().numpy())
        P = np.concatenate(out); P[..., 0] = np.clip(P[..., 0], 0, 100); return P

    model = Net(a.width).to(DEV); ema = Net(a.width).to(DEV); ema.load_state_dict(model.state_dict())
    for p in ema.parameters(): p.requires_grad_(False)
    itr = np.where(trn)[0]
    if a.limit: itr = itr[:a.limit]
    # Datos de ajuste. Con --pseudo se suman horas sin Y (la validación, o el test si --full) con la predicción media de otras corridas como etiqueta.
    Xfit, Wfit, hfit, Yfit, Bfit, wfit = Xtr_n, Wtr, htr, Ytr, Btr, np.ones(len(ttr), np.float32)
    if a.pseudo:
        ps = lambda suf: np.mean([np.load(os.path.join(SUBS, f'{n}_{suf}.npy')).astype(np.float32) for n in a.pseudo.split(',')], 0)
        if a.full:
            N0 = len(ttr); extra = N0 + np.arange(len(tte))
            Xfit = np.concatenate([Xtr_n, Xte_n]); Wfit = np.concatenate([Wtr, Wte + N0]); hfit = np.concatenate([htr, hte])
            Yfit = np.concatenate([Ytr, ps('test')]); Bfit = np.concatenate([Btr, Bte]); wfit = np.concatenate([wfit, np.full(len(tte), a.pw, np.float32)])
        else:
            extra = np.where(val)[0]; Yfit = Ytr.copy(); Yfit[extra] = ps('val'); wfit[extra] = a.pw
        if a.limit: extra = extra[:a.limit]
        itr = np.concatenate([itr, extra])
    if a.rec:
        ts = pd.to_datetime(ttr, format='%Y%m%d%H'); edad = (ts[trn].max() - ts).total_seconds().values / 86400
        wr = np.exp(-np.maximum(edad, 0) / a.rec); wfit[:len(ttr)] *= (wr / wr[trn].mean()).astype(np.float32)
    if a.k3 != 1: wfit = wfit * np.where(hfit % 3 == 0, a.k3, 1.0).astype(np.float32)
    VW = torch.tensor([float(q) for q in a.vw.split(',')] if a.vw else [1.0] * 4, device=DEV)
    por_hora = {k: itr[hfit[itr] == k] for k in range(24)}
    steps = a.epochs * int(np.ceil(len(itr) / a.bs))
    opt = torch.optim.AdamW(model.parameters(), lr=a.lr, weight_decay=a.wd)
    sched = torch.optim.lr_scheduler.OneCycleLR(opt, max_lr=a.lr, total_steps=steps, pct_start=0.1)
    n_ep = a.stop or a.epochs
    print(f'{name}: target={a.target} trn_end={a.trn_end or "-"} arch={a.arch} offs={OFFS} epochs={a.epochs} stop={n_ep} width={a.width} wd={a.wd} drop={a.drop} '
          f'full={a.full} muestras={len(itr)} dev={DEV} params={sum(p.numel() for p in model.parameters())/1e6:.2f}M', flush=True)
    best, best_ep, best_state, step = -9e9, 0, None, 0
    vi = np.where(val)[0]
    for ep in range(n_ep):
        model.train(); np.random.shuffle(itr); t0 = time.time()
        for s in range(0, len(itr), a.bs):
            b = itr[s:s + a.bs]; x, hh = batch(Xfit, Wfit, hfit, b)
            y = torch.tensor(Yfit[b] - Bfit[b], device=DEV) / ASD; wb = torch.tensor(wfit[b], device=DEV)
            if a.mixup:   # compañera de la misma hora UTC: la corrección es casi lineal en el GFS, así que la mezcla es una muestra creíble
                b2 = np.array([np.random.choice(por_hora[k]) for k in hfit[b]]); x2, _ = batch(Xfit, Wfit, hfit, b2)
                y2 = torch.tensor(Yfit[b2] - Bfit[b2], device=DEV) / ASD
                lam = torch.tensor(np.random.beta(a.mixup, a.mixup, len(b)).astype(np.float32), device=DEV); lam = torch.maximum(lam, 1 - lam)
                x = lam[:, None, None, None, None] * x + (1 - lam)[:, None, None, None, None] * x2
                y = lam[:, None, None, None] * y + (1 - lam)[:, None, None, None] * y2
                wb = lam * wb + (1 - lam) * torch.tensor(wfit[b2], device=DEV)
            if a.noise: x = x + a.noise * torch.randn_like(x)
            if a.xdrop: x = x * (torch.rand(x.shape[0], 1, 1, 1, x.shape[-1], device=DEV) > a.xdrop).float()
            loss = (wb[:, None, None, None] * VW * (model(x, hh.float()) - y) ** 2).mean() / wb.mean()
            opt.zero_grad(); loss.backward(); opt.step(); sched.step(); step += 1
            d = min(0.998, (1 + step) / (10 + step))
            with torch.no_grad():
                for pe, pm in zip(ema.parameters(), model.parameters()): pe.mul_(d).add_(pm, alpha=1 - d)
        msg = f'época {ep + 1:02d}/{n_ep} · loss {loss.item():.3f} · {time.time() - t0:.0f}s'
        if not a.full:   # early stopping: se guarda el mejor estado del EMA en validación
            Pv = predict(ema, Xtr_n, Wtr[vi], htr[vi], Btr[vi])
            rm = np.sqrt(((Pv - Ytr[vi]) ** 2).mean((0, 1, 2))); sc = 1 - (rm / clim_rmse_val).mean()
            if sc > best:
                best, best_ep, best_state = sc, ep + 1, {k: v.clone() for k, v in ema.state_dict().items()}
                np.save(os.path.join(SUBS, f'{name}_val.npy'), Pv.astype(np.float32))   # para elegir el ensamble en validación
            msg += f' · score val {sc:.4f} · RMSE {dict(zip(VARS, rm.round(3)))}'
        print(msg, flush=True)
    if not a.full:
        ema.load_state_dict(best_state)
        print(f'{name} MEJOR score val (EMA): {best:.4f} en la época {best_ep}', flush=True)
        import json
        json.dump({'score': float(best), 'epoch': best_ep}, open(os.path.join(SUBS, f'{name}_best.json'), 'w'))
    P = predict(ema, Xte_n, Wte, hte, Bte)
    np.save(os.path.join(SUBS, f'{name}_test.npy'), P.astype(np.float32))
    torch.save({k: v.cpu() for k, v in ema.state_dict().items()}, os.path.join(SUBS, f'{name}.pt'))
    write_sub(P, tte, name)


def kaggle_plan():
    """Plan v7 en Kaggle (sin argumentos). Pregunta: ¿corregir el GFS (res) generaliza mejor a julio que la anomalía (anom)?
    1) validación a 1 mes de distancia (train hasta el 15 de mayo, val del 16 al 30 de junio) para anom y res;
    2) validación normal para res (la de anom ya está en v6), que da la mejor época;
    3) res con todo el train, 3 semillas, cortado en su mejor época.
    La mezcla final con el ridge se elige en local con las dos validaciones (train/e11_ridge.py)."""
    import subprocess, sys, json
    run = lambda *args: subprocess.run([sys.executable, __file__, *args], check=False)
    E = '30'; REG = ('--wd', '0.05', '--drop', '0.1')
    LONG = '--offs=-12,-9,-6,-4,-3,-2,-1,0,1,2,3,4,6,9,12'
    cfg = {'E7': ('--arch', 'res', '--offs=-3,-2,-1,0,1,2,3'),
           'E8': ('--arch', 'res', '--offs=-6,-5,-4,-3,-2,-1,0,1,2,3,4,5,6'),
           'E9': ('--arch', 'res', LONG),
           'E6': ('--arch', 'unet', '--lr', '4e-4')}
    for k, c in cfg.items():
        for tg in ('anom', 'res'):
            run('--epochs', E, *c, *REG, '--target', tg, '--trn_end', '2024051600', '--name', f'{k}{tg}gap_s0')
        run('--epochs', E, *c, *REG, '--target', 'res', '--name', f'{k}resval_s0')
    res = {os.path.basename(f)[:-10]: json.load(open(f)) for f in sorted(glob.glob(os.path.join(SUBS, '*_best.json')))}
    print('RESUMEN v7:', {k: (round(v['score'], 4), v['epoch']) for k, v in res.items()}, flush=True)
    json.dump(res, open(os.path.join(SUBS, 'resumen_v7.json'), 'w'), indent=1)
    for k, c in cfg.items():
        ep = res.get(f'{k}resval_s0', {}).get('epoch', 16)
        for s in range(3):
            run('--epochs', E, '--stop', str(ep), *c, *REG, '--target', 'res', '--full', '--seed', str(s), '--name', f'{k}resfull_s{s}')
    print('LISTO', flush=True)


def kaggle_plan_v9():
    """Plan v9 en Kaggle: variantes de la red E7 (GFS de t-3 a t+3), 2 semillas cada una, en la validación normal.
    Cada corrida tarda unos 7 minutos. Al final imprime y guarda el score de cada variante (una semilla y el promedio de las dos)."""
    import subprocess, sys, json
    run = lambda *args: subprocess.run([sys.executable, __file__, *args], check=False)
    base = ('--epochs', '30', '--arch', 'res', '--offs=-3,-2,-1,0,1,2,3', '--wd', '0.05', '--drop', '0.1')
    var = {'base': (), 'hora': ('--hemb', '--ph', '4'), 'mixup': ('--mixup', '0.4'), 'topo': ('--topo',), 'rec': ('--rec', '60'),
           'k3': ('--k3', '2'), 'viento': ('--vw', '0.5,0.5,1.5,1.5'), 'pseudo': ('--pseudo', 'v9base_s0,v9base_s1', '--pw', '0.5'),
           'todo': ('--hemb', '--ph', '4', '--topo', '--mixup', '0.4')}
    for k, c in var.items():
        for sd in (0, 1): run(*base, *c, '--seed', str(sd), '--name', f'v9{k}_s{sd}')
    tr = np.load(os.path.join(DATA, 'train.npz')); Y, t = tr['Y'], tr['times'].astype(str); h = hour(t); val = t >= '2024061600'
    clim = np.stack([Y[~val][h[~val] == k].mean(0) for k in range(24)]); Yv, hv = Y[val], h[val]
    def sc(P, m): r = np.sqrt(((P[m] - Yv[m]) ** 2).mean((0, 1, 2))) / np.sqrt(((clim[hv][m] - Yv[m]) ** 2).mean((0, 1, 2))); return [round(float(1 - r.mean()), 4)] + [round(float(q), 4) for q in r]
    k3 = (hv % 3 == 0) & (hv != 0); res = {}
    for k in var:
        try:
            P = [np.load(os.path.join(SUBS, f'v9{k}_s{sd}_val.npy')) for sd in (0, 1)]
            res[k] = {'s0': sc(P[0], k3), 's1': sc(P[1], k3), 'media_2': sc((P[0] + P[1]) / 2, k3), 'media_2_todas_las_horas': sc((P[0] + P[1]) / 2, hv != 0),
                      'epocas': [json.load(open(os.path.join(SUBS, f'v9{k}_s{sd}_best.json')))['epoch'] for sd in (0, 1)]}
            print('RESUMEN v9', k, res[k], flush=True)
        except Exception as e: print('RESUMEN v9', k, 'falló:', e, flush=True)
    json.dump(res, open(os.path.join(SUBS, 'resumen_v9.json'), 'w'), indent=1)
    for f in glob.glob(os.path.join(SUBS, 'v9*.csv')) + glob.glob(os.path.join(SUBS, 'v9*_test.npy')): os.remove(f)   # no hacen falta: solo se comparan las validaciones
    print('LISTO', flush=True)


def kaggle_variantes(tag, var):
    """Compara variantes de la red E7 (GFS de t-3 a t+3) sobre el objetivo 'res' (corregir el GFS interpolado), que en v7 ganó
    con claridad (validación normal 0.373 contra 0.354 y a 1 mes 0.286 contra 0.193). Cada variante se mide dos veces:
    validación normal con 2 semillas (s0, s1) y validación a 1 mes de distancia con 1 semilla (g0), que simula julio.
    Las corridas se cortan en la época 22 de 30 (normal) y 16 de 30 (a 1 mes): en v7 el mejor punto fue 15 y 8 a 10.
    La variante 'pseudo' usa como etiquetas las predicciones de la variante 'base' del mismo plan."""
    import subprocess, sys, json
    run = lambda *args: subprocess.run([sys.executable, __file__, *args], check=False)
    base = ('--epochs', '30', '--arch', 'res', '--offs=-3,-2,-1,0,1,2,3', '--wd', '0.05', '--drop', '0.1', '--target', 'res')
    for k, c in var.items():
        for sd in (0, 1):
            run(*base, *c, *(() if '--epochs' in c else ('--stop', '22')), *(('--pseudo', f'{tag}base_s0,{tag}base_s1') if k == 'pseudo' else ()),
                '--seed', str(sd), '--name', f'{tag}{k}_s{sd}')
        run(*base, *c, *(() if '--epochs' in c else ('--stop', '16')), *(('--pseudo', f'{tag}base_g0') if k == 'pseudo' else ()),
            '--trn_end', '2024051600', '--name', f'{tag}{k}_g0')
    tr = np.load(os.path.join(DATA, 'train.npz')); Y, t = tr['Y'], tr['times'].astype(str); h = hour(t); val = t >= '2024061600'
    clim = np.stack([Y[~val][h[~val] == k].mean(0) for k in range(24)]); Yv, hv = Y[val], h[val]
    def sc(P, m): r = np.sqrt(((P[m] - Yv[m]) ** 2).mean((0, 1, 2))) / np.sqrt(((clim[hv][m] - Yv[m]) ** 2).mean((0, 1, 2))); return [round(float(1 - r.mean()), 4)] + [round(float(q), 4) for q in r]
    k3 = (hv % 3 == 0) & (hv != 0); res = {}
    for k in var:
        try:
            P = [np.load(os.path.join(SUBS, f'{tag}{k}_{n}_val.npy')) for n in ('s0', 's1', 'g0')]
            res[k] = {'s0': sc(P[0], k3), 's1': sc(P[1], k3), 'media_2': sc((P[0] + P[1]) / 2, k3), 'a_1_mes': sc(P[2], k3),
                      'media_2_todas_las_horas': sc((P[0] + P[1]) / 2, hv != 0), 'a_1_mes_todas_las_horas': sc(P[2], hv != 0),
                      'epocas': [json.load(open(os.path.join(SUBS, f'{tag}{k}_{n}_best.json')))['epoch'] for n in ('s0', 's1', 'g0')]}
            print(f'RESUMEN {tag}', k, res[k], flush=True)
        except Exception as e: print(f'RESUMEN {tag}', k, 'falló:', e, flush=True)
    json.dump(res, open(os.path.join(SUBS, f'resumen_{tag}.json'), 'w'), indent=1)
    for f in glob.glob(os.path.join(SUBS, f'{tag}*.csv')) + glob.glob(os.path.join(SUBS, f'{tag}*_test.npy')) + glob.glob(os.path.join(SUBS, f'{tag}*.pt')): os.remove(f)   # solo se comparan las validaciones
    print('LISTO', flush=True)



def kaggle_plan_v10():
    """Plan v10: las variantes de v9 (entradas, pesos de la pérdida, pseudo-etiquetas) sobre el objetivo 'res'."""
    kaggle_variantes('v10', {'base': (), 'hora': ('--hemb', '--ph', '4'), 'mixup': ('--mixup', '0.4'), 'topo': ('--topo',), 'rec': ('--rec', '60'),
                             'k3': ('--k3', '2'), 'pseudo': ('--pw', '0.5'), 'todo': ('--hemb', '--ph', '4', '--topo', '--mixup', '0.4'),
                             'corto': ('--epochs', '16')})


def kaggle_plan_v11():
    """Plan v11: regularización y tamaño. Las redes se sobreajustan pronto (mejor época 15 de 30 con 2 400 horas de train) y
    promediar 4 redes sube 0.018, así que hay varianza que bajar. Se compara contra la 'base' de v10 (misma receta)."""
    kaggle_variantes('v11', {'drop25': ('--drop', '0.25'), 'wd2': ('--wd', '0.2'), 'ruido': ('--noise', '0.1'), 'w32': ('--width', '32'),
                             'lr1': ('--lr', '1e-3'), 'bs32': ('--bs', '32'), 'mixup1': ('--mixup', '1.0'),
                             'regmix': ('--drop', '0.25', '--mixup', '0.4', '--noise', '0.05')})


FINAL = {'extra': ('--hemb', '--ph', '4', '--topo', '--mixup', '0.4'), 'cfgs': 'E7,E8,E9,E6', 'semillas': (3, 2), 'humo': False, 'maestra': ('E23_hora0', 'E22_mezclagap')}   # receta del plan 'final'


def kaggle_plan_final():
    """Entrenamiento final (v12), dos etapas con objetivo 'res' y las variantes que ganaron en v10 (FINAL['extra'] = 'todo':
    hora aprendida, viento x relieve y mixup; +0.010 en validación con 2 semillas).
    Etapa A (maestras): por configuración, validación normal con 2 semillas, validación a 1 mes con 1 y redes con todo el train.
    Etapa P (alumnas, pseudo-etiquetas; en v10 +0.004 con 2 semillas y la mejor a 1 mes): la misma receta, sumando al ajuste las
    horas sin Y (la validación, o el test en las redes finales) con el promedio de las maestras como etiqueta. La entrada del test
    es data oficial; sus etiquetas no existen y no se usan.
    Guarda pesos y predicción del test de las redes finales, y las predicciones de validación para elegir la mezcla en local."""
    import subprocess, sys, json
    run = lambda *args: subprocess.run([sys.executable, __file__, *args], check=False)
    humo = FINAL.get('humo'); extra = tuple(FINAL['extra']) + (('--limit', '48', '--width', '16') if humo else ())
    ks = FINAL['cfgs'].split(','); nA, nP = FINAL['semillas']
    cfg = {'E7': ('--arch', 'res', '--offs=-3,-2,-1,0,1,2,3'),
           'E8': ('--arch', 'res', '--offs=-6,-5,-4,-3,-2,-1,0,1,2,3,4,5,6'),
           'E9': ('--arch', 'res', '--offs=-12,-9,-6,-4,-3,-2,-1,0,1,2,3,4,6,9,12'),
           'E6': ('--arch', 'unet', '--lr', '4e-4')}
    base = ('--epochs', '30', '--wd', '0.05', '--drop', '0.1', '--target', 'res')
    stop = lambda n: ('--stop', '1' if humo else str(n))
    res = {}
    def mejor(n):
        try: return json.load(open(os.path.join(SUBS, f'{n}_best.json')))
        except Exception as e: return {'error': str(e)}
    def guardar(): json.dump(res, open(os.path.join(SUBS, 'resumen_final.json'), 'w'), indent=1)
    for k in ks:   # etapa A
        c = (*base, *cfg[k], *extra)
        for sd in (0, 1): run(*c, *stop(24), '--seed', str(sd), '--name', f'{k}Aval_s{sd}')
        run(*c, *stop(18), '--trn_end', '2024051600', '--name', f'{k}Agap_s0')
        b = [mejor(f'{k}Aval_s{sd}') for sd in (0, 1)]; ep = int(round(np.mean([x.get('epoch', 16) for x in b])))
        res[f'{k}A'] = {'val_s0': b[0], 'val_s1': b[1], 'gap_s0': mejor(f'{k}Agap_s0'), 'epoca_final': ep}
        print('RESUMEN final', f'{k}A', res[f'{k}A'], flush=True); guardar()
        for s in range(nA): run(*c, *stop(ep), '--full', '--seed', str(s), '--name', f'{k}Afull_s{s}')
    hay = lambda n, suf: os.path.exists(os.path.join(SUBS, f'{n}_{suf}.npy'))
    mv = ','.join(n for k in ks for sd in (0, 1) if hay(n := f'{k}Aval_s{sd}', 'val'))
    mg = ','.join(n for k in ks if hay(n := f'{k}Agap_s0', 'val'))
    mt = ','.join(n for k in ks for s in range(nA) if hay(n := f'{k}Afull_s{s}', 'test'))
    print('maestras:', mv, '|', mg, '|', mt, flush=True)
    for k in ks:   # etapa P
        c = (*base, *cfg[k], *extra, '--pw', '0.5')
        run(*c, *stop(30), '--pseudo', mv, '--name', f'{k}Pval_s0')
        run(*c, *stop(22), '--pseudo', mg, '--trn_end', '2024051600', '--name', f'{k}Pgap_s0')
        b = mejor(f'{k}Pval_s0'); ep = int(b.get('epoch', 22))
        res[f'{k}P'] = {'val_s0': b, 'gap_s0': mejor(f'{k}Pgap_s0'), 'epoca_final': ep}
        print('RESUMEN final', f'{k}P', res[f'{k}P'], flush=True); guardar()
        for s in range(nP): run(*c, *stop(ep), '--pseudo', mt, '--full', '--seed', str(s), '--name', f'{k}Pfull_s{s}')
    borrar = glob.glob(os.path.join(SUBS, '*.csv'))   # la mezcla y la submission se arman en local
    for pat in ('*val_s*_test.npy', '*gap_s*_test.npy', '*val_s*.pt', '*gap_s*.pt'): borrar += glob.glob(os.path.join(SUBS, pat))
    for f in borrar: os.remove(f)
    print('LISTO', flush=True)


def kaggle_plan_v12():
    """Plan v12: variantes sobre la receta del entrenamiento final ('todo' de v10: 0.3887 con 2 semillas · 0.2814 a 1 mes).
    Regularización, calendario más largo, entradas que ayudaron al ridge en E24 (deriv: presión de vapor y rapidez del viento;
    ic: el GFS de la primera hora del día), relieve x hora explícito (bh) y, por lo que mostró el ridge (E21),
    redes que no cruzan variables: apagar variables al azar (xdrop) y especialistas que solo ven lo suyo (xT, xUV, xRH; en esas
    solo vale el RMSE relativo de su variable, no el score)."""
    T = tuple(FINAL['extra'])
    kaggle_variantes('v12', {k: T + v for k, v in {
        'deriv': ('--deriv',), 'ic': ('--ic',), 'derivic': ('--deriv', '--ic'), 'bh': ('--bh',), 'drop25': ('--drop', '0.25'), 'wd2': ('--wd', '0.2'), 'xdrop': ('--xdrop', '0.2'), 'xT': ('--xmask', '0,1,0,0', '--vw', '0,1,0,0'),
        'xUV': ('--xmask', '0,0,1,1', '--vw', '0,0,1,1'), 'xRH': ('--xmask', '1,0,1,1', '--vw', '1,0,0,0'), 'o1': ('--offs=-1,0,1',), 'largo': ('--epochs', '40')}.items()})


def kaggle_plan_r2(letra='Q', mas=(), resumen='resumen_r2.json', limpiar=True):
    """Segunda ronda de alumnas (Q). Misma receta que las alumnas P del plan 'final', pero la maestra ya no es el promedio de las
    redes maestras sino la mezcla completa (ridges + maestras + alumnas + modelo de las 00 UTC), que es mejor: 0.4116 contra 0.3992
    en validación. Las predicciones de la maestra se leen de una carpeta (E23_hora0_val.npy y _test.npy; E22_mezclagap_val.npy
    para la validación a 1 mes): en Kaggle, un dataset privado adjunto; en el notebook reproducible, la carpeta de salidas."""
    import subprocess, sys, json
    run = lambda *args: subprocess.run([sys.executable, __file__, *args], check=False)
    mn, mg = FINAL['maestra']; m = glob.glob(f'/kaggle/input/**/{mn}_test.npy', recursive=True); D = os.path.dirname(m[0]) if m else SUBS
    if not m and letra != 'Q': raise SystemExit(f'ABORTA: no encuentro la maestra {mn}_test.npy en /kaggle/input')
    humo = FINAL.get('humo'); extra = tuple(FINAL['extra']) + tuple(mas) + (('--limit', '48', '--width', '16') if humo else ())
    ks = FINAL['cfgs'].split(','); nQ = FINAL['semillas'][1]
    cfg = {'E7': ('--arch', 'res', '--offs=-3,-2,-1,0,1,2,3'),
           'E8': ('--arch', 'res', '--offs=-6,-5,-4,-3,-2,-1,0,1,2,3,4,5,6'),
           'E9': ('--arch', 'res', '--offs=-12,-9,-6,-4,-3,-2,-1,0,1,2,3,4,6,9,12'),
           'E6': ('--arch', 'unet', '--lr', '4e-4')}
    base = ('--epochs', '30', '--wd', '0.05', '--drop', '0.1', '--target', 'res', '--pw', '0.5')
    stop = lambda n: ('--stop', '1' if humo else str(n))
    maestra, maestra_gap = os.path.join(D, mn), os.path.join(D, mg)
    print('maestra:', maestra, flush=True); res = {}
    def mejor(n):
        try: return json.load(open(os.path.join(SUBS, f'{n}_best.json')))
        except Exception as e: return {'error': str(e)}
    for k in ks:
        c = (*base, *cfg[k], *extra)
        run(*c, *stop(30), '--pseudo', maestra, '--name', f'{k}{letra}val_s0')
        run(*c, *stop(22), '--pseudo', maestra_gap, '--trn_end', '2024051600', '--name', f'{k}{letra}gap_s0')
        b = mejor(f'{k}{letra}val_s0'); ep = int(b.get('epoch', 28))
        res[f'{k}{letra}'] = {'val_s0': b, 'gap_s0': mejor(f'{k}{letra}gap_s0'), 'epoca_final': ep}
        print('RESUMEN', resumen, f'{k}{letra}', res[f'{k}{letra}'], flush=True); json.dump(res, open(os.path.join(SUBS, resumen), 'w'), indent=1)
        for s in range(nQ): run(*c, *stop(ep), '--pseudo', maestra, '--full', '--seed', str(s), '--name', f'{k}{letra}full_s{s}')
    if not limpiar: return
    borrar = glob.glob(os.path.join(SUBS, '*.csv'))
    for pat in ('*val_s*_test.npy', '*gap_s*_test.npy', '*val_s*.pt', '*gap_s*.pt'): borrar += glob.glob(os.path.join(SUBS, pat))
    for f in borrar: os.remove(f)
    print('LISTO', flush=True)



def kaggle_plan_r3():
    """Tercera corrida (7 dic, noche): más redes de la misma receta para promediar, con una sola diferencia, weight decay 0.2
    (en v12 fue la única variante que no perdió en ninguna validación: 0.3896 · 0.2855 contra 0.3887 · 0.2814).
    Etapa R: alumnas de la mezcla E23 como las Q de 'r2' (validación normal, a 1 mes y 3 semillas con todo el train por configuración).
    Etapa W: maestras como las A de 'final' (2 semillas en validación normal, 1 a 1 mes y 3 con todo el train).
    La maestra E23 se lee de las salidas de la corrida 'r2', adjuntas al notebook. Solo se adoptan si mejoran la mezcla en validación."""
    import subprocess, sys, json
    WD = ('--wd', '0.2')
    kaggle_plan_r2(letra='R', mas=WD, resumen='resumen_r3_R.json', limpiar=False)
    run = lambda *args: subprocess.run([sys.executable, __file__, *args], check=False)
    humo = FINAL.get('humo'); extra = tuple(FINAL['extra']) + WD + (('--limit', '48', '--width', '16') if humo else ())
    cfg = {'E7': ('--arch', 'res', '--offs=-3,-2,-1,0,1,2,3'),
           'E8': ('--arch', 'res', '--offs=-6,-5,-4,-3,-2,-1,0,1,2,3,4,5,6'),
           'E9': ('--arch', 'res', '--offs=-12,-9,-6,-4,-3,-2,-1,0,1,2,3,4,6,9,12'),
           'E6': ('--arch', 'unet', '--lr', '4e-4')}
    base = ('--epochs', '30', '--wd', '0.05', '--drop', '0.1', '--target', 'res')
    stop = lambda n: ('--stop', '1' if humo else str(n)); res = {}
    def mejor(n):
        try: return json.load(open(os.path.join(SUBS, f'{n}_best.json')))
        except Exception as e: return {'error': str(e)}
    for k in FINAL['cfgs'].split(','):
        c = (*base, *cfg[k], *extra)
        for sd in (0, 1): run(*c, *stop(24), '--seed', str(sd), '--name', f'{k}Wval_s{sd}')
        run(*c, *stop(18), '--trn_end', '2024051600', '--name', f'{k}Wgap_s0')
        b = [mejor(f'{k}Wval_s{sd}') for sd in (0, 1)]; ep = int(round(np.mean([x.get('epoch', 16) for x in b])))
        res[f'{k}W'] = {'val_s0': b[0], 'val_s1': b[1], 'gap_s0': mejor(f'{k}Wgap_s0'), 'epoca_final': ep}
        print('RESUMEN r3', f'{k}W', res[f'{k}W'], flush=True); json.dump(res, open(os.path.join(SUBS, 'resumen_r3_W.json'), 'w'), indent=1)
        for s in range(FINAL['semillas'][0]): run(*c, *stop(ep), '--full', '--seed', str(s), '--name', f'{k}Wfull_s{s}')
    borrar = glob.glob(os.path.join(SUBS, '*.csv'))
    for pat in ('*val_s*_test.npy', '*gap_s*_test.npy', '*val_s*.pt', '*gap_s*.pt'): borrar += glob.glob(os.path.join(SUBS, pat))
    for f in borrar: os.remove(f)
    print('LISTO', flush=True)


def kaggle_plan_r4(horas=7.0):
    """Cuarta corrida (8 dic, madrugada): solo más semillas, con todo el train, de las recetas que ya están en la mezcla E34
    (W: maestras con weight decay 0.2 · R: alumnas de E23 con weight decay 0.2 · Q: alumnas de E23), cada una cortada en la época
    que eligió su validación en 'r2' y 'r3'. No cambia los pesos de la mezcla ni su validación: solo promedia más redes en el test.
    Va por rondas (W, R, Q con la semilla 3, luego la 4, ...) y deja de lanzar redes al pasar el límite de horas."""
    import subprocess, sys, time
    t0 = time.time(); run = lambda *args: subprocess.run([sys.executable, __file__, *args], check=False)
    mn, _ = FINAL['maestra']; m = glob.glob(f'/kaggle/input/**/{mn}_test.npy', recursive=True)
    if not m: raise SystemExit(f'ABORTA: no encuentro la maestra {mn}_test.npy en /kaggle/input')
    maestra = os.path.join(os.path.dirname(m[0]), mn); print('maestra:', maestra, flush=True)
    humo = FINAL.get('humo'); extra = tuple(FINAL['extra']) + (('--limit', '48', '--width', '16') if humo else ())
    cfg = {'E7': ('--arch', 'res', '--offs=-3,-2,-1,0,1,2,3'),
           'E8': ('--arch', 'res', '--offs=-6,-5,-4,-3,-2,-1,0,1,2,3,4,5,6'),
           'E9': ('--arch', 'res', '--offs=-12,-9,-6,-4,-3,-2,-1,0,1,2,3,4,6,9,12'),
           'E6': ('--arch', 'unet', '--lr', '4e-4')}
    base = ('--epochs', '30', '--wd', '0.05', '--drop', '0.1', '--target', 'res')
    receta = {'W': (('--wd', '0.2'), {'E7': 19, 'E8': 20, 'E9': 22, 'E6': 20}),
              'R': (('--wd', '0.2', '--pw', '0.5', '--pseudo', maestra), {'E7': 29, 'E8': 30, 'E9': 30, 'E6': 30}),
              'Q': (('--pw', '0.5', '--pseudo', maestra), {'E7': 28, 'E8': 30, 'E9': 28, 'E6': 30})}
    rondas = [('W', 3), ('R', 3), ('Q', 3), ('W', 4), ('R', 4), ('Q', 4), ('W', 5), ('W', 6), ('R', 5), ('Q', 5), ('W', 7)]
    hechas = 0
    for letra, sd in rondas:
        mas, ep = receta[letra]
        for k in FINAL['cfgs'].split(','):
            if time.time() - t0 > horas * 3600: break
            run(*base, *cfg[k], *extra, *mas, '--stop', '1' if humo else str(ep[k]), '--full', '--seed', str(sd), '--name', f'{k}{letra}full_s{sd}')
            hechas += 1; print('r4', f'{k}{letra}full_s{sd}', 'lista ·', hechas, 'redes ·', round((time.time() - t0) / 60), 'min', flush=True)
    for f in glob.glob(os.path.join(SUBS, '*.csv')): os.remove(f)
    print('LISTO', hechas, 'redes', flush=True)


PLAN = 'v7'   # plan que corre en Kaggle cuando el script se lanza sin argumentos

if __name__ == '__main__':
    import sys
    if _kag and len(sys.argv) == 1: {'v9': kaggle_plan_v9, 'v10': kaggle_plan_v10, 'v11': kaggle_plan_v11, 'v12': kaggle_plan_v12, 'final': kaggle_plan_final, 'r2': kaggle_plan_r2, 'r3': kaggle_plan_r3, 'r4': kaggle_plan_r4}.get(PLAN, kaggle_plan)()
    else: main()
