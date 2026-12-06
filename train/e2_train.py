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
    val = ttr >= '2024061600'; trn = np.ones_like(val) if a.full else ~val
    if a.trn_end: trn = trn & (ttr < a.trn_end)
    htr, hte = hour(ttr), hour(tte)
    Wtr, Wte = windows(ttr), windows(tte)

    clim = np.stack([Ytr[trn][htr[trn] == k].mean(0) for k in range(24)]).astype(np.float32)
    mu = Xtr[trn].mean((0, 1, 2)); sd = Xtr[trn].std((0, 1, 2))
    Xtr_n = ((Xtr - mu) / sd).astype(np.float32); Xte_n = ((Xte - mu) / sd).astype(np.float32)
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
    STAT = torch.tensor(stat, device=DEV)[None]
    glat, glon = st['gfs_lats'], st['gfs_lons']
    gy = (LAT - glat[0]) / (glat[-1] - glat[0]) * 2 - 1; gx = (LON - glon[0]) / (glon[-1] - glon[0]) * 2 - 1
    GRID = torch.tensor(np.stack([gx, gy], -1)[None], dtype=torch.float32, device=DEV)
    CIN = len(OFFS) * 4 + 2

    # Base que la red corrige: climatología por hora (anom) o GFS interpolado + residuo medio por hora (res).
    # 'res' sigue al GFS cuando cambia la estación (julio queda fuera del rango del train).
    def interp(Xs):
        G = GRID.cpu(); out = []
        for s in range(0, len(Xs), 256):
            x = torch.tensor(Xs[s:s + 256], dtype=torch.float32).permute(0, 3, 1, 2)
            out.append(F.grid_sample(x, G.expand(len(x), -1, -1, -1), align_corners=True).permute(0, 2, 3, 1).numpy())
        return np.concatenate(out)
    if a.target == 'res':
        Gtr, Gte = interp(Xtr), interp(Xte); Dr = Ytr[trn] - Gtr[trn]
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
            s.mix = nn.Conv2d(2 * w + CIN + STAT.shape[1] + 16, w, 1)
            s.dec = UNet(w) if a.arch == 'unet' else nn.Sequential(*[RB(w, d) for d in (1, 2, 4, 8, 1, 2, 4, 1)])
            s.out = nn.Conv2d(w, 4, 1); nn.init.zeros_(s.out.weight); nn.init.zeros_(s.out.bias)
        def forward(s, x, h):
            B = x.shape[0]; x = x.permute(0, 1, 4, 2, 3).reshape(B, -1, 17, 13)
            ang = 2 * np.pi * h / 24
            x = torch.cat([x, torch.stack([torch.sin(ang), torch.cos(ang)], 1)[..., None, None].expand(B, 2, 17, 13)], 1)
            f = s.enc(s.inp(x)); G = GRID.expand(B, -1, -1, -1)
            z = torch.cat([F.grid_sample(f, G, align_corners=True), F.grid_sample(x, G, align_corners=True),
                           STAT.expand(B, -1, -1, -1), s.static.expand(B, -1, -1, -1)], 1)
            return s.out(F.gelu(s.dec(s.mix(z)))).permute(0, 2, 3, 1)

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
            b = itr[s:s + a.bs]; x, hh = batch(Xtr_n, Wtr, htr, b)
            y = torch.tensor(Ytr[b] - Btr[b], device=DEV) / ASD
            if a.noise: x = x + a.noise * torch.randn_like(x)
            loss = F.mse_loss(model(x, hh.float()), y)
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


if __name__ == '__main__':
    import sys
    if _kag and len(sys.argv) == 1: kaggle_plan()
    else: main()
