"""
Qasa · Escudo contra Heladas · Servidor local de la app.

    python app/servidor.py                  # abre http://localhost:8000
    python app/servidor.py --host 0.0.0.0   # para abrirla también desde un celular en la misma red wifi

Solo usa la biblioteca estándar de Python. Sirve la interfaz (app/web/) y tres rutas de datos:
  /api/malla     relieve de 3 km, sectores y perfiles (inmediato, para dibujar el valle mientras carga el modelo)
  /api/datos     GFS de Open-Meteo -> modelo final de Kaggle -> capa de decisión (app/heladas.py), por noche.
                 Si Open-Meteo falla se usa la última descarga guardada en app/cache/ y la respuesta lo dice.
  /api/punto     la misma evaluación para cualquier celda de 3 km (cuando el usuario toca su chacra en el relieve)
  /api/reporte   guarda el reporte "¿heló?" del agricultor · /api/reportes los lista para el municipio
  /api/accion    guarda un "Ya lo hice" del plan de acción · /api/campo junta reportes y acciones para el municipio
  /api/rancha    rancha de la papa: el mismo modelo, 7 días atrás y 3 adelante, con las unidades de tizón de SimCast
                 (app/rancha.py). Va aparte de /api/datos porque tarda más; se calcula en segundo plano y se guarda.
"""
import argparse
import csv
import gzip
import json
import os
import threading
import time
import webbrowser
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

import numpy as np

import heladas as H
import rancha as R

APP = Path(__file__).resolve().parent
WEB = APP / "web"
RAIZ = APP.parent
CONFIG = Path(os.environ.get("QASA_MODELO", RAIZ / "models" / "modelo_final.json"))
if not CONFIG.exists(): CONFIG = RAIZ / "models" / "modelo_E13.json"
CASO_REAL = "2024-07-28"
MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"]
EMOJIS = {"papa": "🥔", "maiz": "🌽", "crias": "🦙", "germinacion": "🌱", "floracion": "🌸", "fructificacion": "🧺",
          "recien_nacidas": "🍼", "destetadas": "🐑"}
TIPOS = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
         ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".mp3": "audio/mpeg",
         ".json": "application/json; charset=utf-8", ".ico": "image/x-icon", ".woff2": "font/woff2"}
API = 5          # sube cuando la interfaz necesita campos nuevos: así avisa si el servidor abierto es de una versión anterior
HORAS_VIVO = 84  # horas de GFS hacia adelante: alcanzan para tres noches completas (hoy, mañana y pasado mañana)
RANCHA_REFRESCO_H = 6  # la rancha mira días enteros: su GFS (más largo) se vuelve a bajar cada 6 horas
REINTENTO_S = 600  # con la red caída se sirve la copia guardada del GFS y la descarga se vuelve a intentar cada 10 minutos
CUANDO = {-1: "Anoche", 0: "Esta noche", 1: "Mañana en la noche", 2: "Pasado mañana en la noche"}
CORTO = {-1: "Anoche", 0: "Hoy", 1: "Mañana", 2: "Pasado"}

SECTORES = H.cargar_sectores()


def _exposicion():
    """Habitantes (Censo 2017) y alpacas (CENAGRO 2012) del distrito de cada sector. Fuente: INEI; el detalle está en
    app/datos/exposicion_inei_LEEME.txt. No entra al modelo: solo ordena la ayuda en la vista Municipio.
    Si falta algún archivo o algún sector, no se entrega nada y la interfaz omite la columna (no se inventan cifras)."""
    try:
        with open(H.DATOS / "exposicion_inei.csv", encoding="utf-8") as f:
            distritos = {d["ubigeo"]: d for d in csv.DictReader(f)}
        with open(H.DATOS / "sector_distrito.csv", encoding="utf-8") as f:
            de = {x["sector"]: distritos[x["ubigeo"]] for x in csv.DictReader(f)}
        return {s["sector"]: dict(distrito=de[s["sector"]]["distrito"], ubigeo=de[s["sector"]]["ubigeo"],
                                  pob=int(de[s["sector"]]["poblacion_2017"]), alp=int(de[s["sector"]]["alpacas_2012"])) for s in SECTORES}
    except (OSError, KeyError, ValueError):
        return {}


EXPOSICION = _exposicion()
STATIC = dict(np.load(RAIZ / "data" / "static.npz"))
DEM = STATIC["dem"].astype(float)
SESGO = np.vectorize(lambda a: H.error_modelo(a)[0])(DEM)      # sesgo de la mínima por altura, medido en validación
COMBOS = [(p, f) for p, d in H.PERFILES.items() for f in d["fases"]]

_candado = threading.Lock()
_candado_rep = threading.Lock()
_modelo = None
_cache = {}      # (modo, fecha) -> (momento, respuesta en JSON, datos crudos)
_candado_rancha = threading.Lock()
_rancha = {}     # (modo, fecha) -> (momento, humedad y temperatura del modelo para la rancha)
_rancha_json = {}  # (modo, fecha) -> (momento, respuesta en JSON de los 49 sectores)


def ahora_lima():
    return datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(hours=5)


def cuando_lima(utc):
    """Un momento en UTC, dicho en hora de Perú: '7 de diciembre a las 2:40 a. m.'"""
    d = utc - timedelta(hours=5)
    return f"{d.day} de {MESES[d.month - 1]} a las {d.hour % 12 or 12}:{d.minute:02d} {'a. m.' if d.hour < 12 else 'p. m.'}"


def modelo():
    global _modelo
    if _modelo is None:
        from modelo_final import ModeloFinal
        print("Cargando el modelo de Kaggle (la primera vez tarda cerca de un minuto)...", flush=True)
        _modelo = ModeloFinal(CONFIG, avisar=lambda *a: print(*a, flush=True))
    return _modelo


def malla():
    return dict(filas=DEM.shape[0], columnas=DEM.shape[1], dem=[int(v) for v in DEM.ravel()],
                lats=[round(float(v), 5) for v in STATIC["wrf_lats"]], lons=[round(float(v), 5) for v in STATIC["wrf_lons"]],
                sectores=[dict(nombre=s["sector"], provincia=s["provincia"], fila=s["fila"], columna=s["columna"], altura=s["altura_celda_m"], **EXPOSICION.get(s["sector"], {})) for s in SECTORES],
                perfiles={p: dict(nombre=d["nombre"], emoji=EMOJIS[p], tipo=d["tipo"], fuente=d["fuente"],
                                  fases=[dict(clave=f, nombre=v["nombre"], emoji=EMOJIS[f], critico=v["critico"], fuerte=v["fuerte"]) for f, v in d["fases"].items()])
                          for p, d in H.PERFILES.items()},
                calibracion=H.CALIBRACION, quechua_revisado=bool(H.MENSAJES.get("quechua_revisado")),
                margen_hoja=H.MARGEN_HOJA["cultivo"], caso_real=CASO_REAL, modelo=CONFIG.stem, api=API, sms_max=H.SMS_MAX,
                # Celdas del GFS (27 km) para dibujarlas sobre el mapa, y los dibujos que hay en app/web/assets/
                gfs_lats=[round(float(v), 4) for v in STATIC["gfs_lats"]], gfs_lons=[round(float(v), 4) for v in STATIC["gfs_lons"]],
                # Rancha de la papa: lo que se le pregunta al agricultor, la regla y de dónde sale (app/datos/rancha_umbrales.json)
                rancha=dict(resistencias=[dict(clave=k, nombre=R.NOMBRE_RESISTENCIA[k], tecnico=v, umbral=R.ACUMULADO[k]) for k, v in R.UMBRALES["resistencias"].items()],
                            fumigo=[dict(dias=k, nombre=v) for k, v in R.NOMBRE_FUMIGO.items()], hr=R.HR_ALTA, dias_min=R.DIAS_MIN,
                            fuente=R.UMBRALES["fuente"]["cita"], enlace=R.UMBRALES["fuente"]["enlace"], peru=R.UMBRALES["otras_fuentes"][1]["cita"],
                            validacion=R.VALIDACION),
                assets=sorted(p.name for p in (WEB / "assets").glob("*") if p.is_file()) if (WEB / "assets").is_dir() else [])


def _tendencia(por_noche, etiqueta):
    """La misma evaluación en las noches vecinas, en corto: [{k: fecha, n: etiqueta, c: color, v: mínima, p: riesgo %}]."""
    return [dict(k=str(n), n=etiqueta(n), c=e["color"], v=round(e["valor_min"], 1), p=min(99, round(100 * e["prob"])))
            for n, e in sorted(por_noche.items())]


def _otras_noches(todas, n, hoy, caso):
    """
    Las noches de las tarjetas "Otras noches" cuando se mira la noche n.
    En vivo: hoy, mañana y pasado (o desde anoche, si se mira anoche). En el caso real: la anterior, esa y la siguiente.
    """
    if caso: return [m for m in todas if abs((m - n).days) <= 1]
    desde = min(n, hoy)
    return [m for m in todas if 0 <= (m - desde).days <= 2]


def _etiqueta(hoy, caso):
    if caso: return lambda n: f"{n.day} {MESES[n.month - 1][:3]}"
    return lambda n: CORTO.get((n - hoy).days, f"{n.day}/{n.month}")


def _compacto(e, s, cuando, tend=None):
    p = H.PERFILES[e["perfil"]]; serie = e["serie_st"] if p["variable"] == "sensacion" else e["serie_T"]
    t, o = H.titular(e); r1 = lambda v: round(float(v), 1)
    return dict(c=e["color"], p=min(99, round(100 * e["prob"])), pf=min(99, round(100 * e["prob_fuerte"])), nivel=H.nivel_riesgo(e["prob"]), v=round(e["valor_min"], 2), tmin=r1(e["tmin"]), st=r1(e["st_min"]), viento=round(e["viento_kmh"]), rh=round(e["rh"]),
                hmin=H.hora_12(e["hora_min"]), kmin=int(np.argmin(serie)), lim=H.hora_12(e["limite"]), lim_iso=e["limite"].isoformat(),
                gfs=r1(e["tmin_gfs"]), umbral=e["umbral"], critico=e["critico"], margen=e["margen"], sigma=r1(e["sigma"]),
                serie=[r1(x) for x in serie], serie_gfs=[r1(x) for x in e["serie_gfs"]], vientos=[round(float(x)) for x in e["serie_viento"]],
                rhs=[round(float(x)) for x in e["serie_rh"]], titulo=t, orden=o,
                cs="".join(c[0] for c in e["color_hora"]), cg="".join(c[0] for c in e["color_hora_gfs"]),   # color de cada hora: r, a o v
                pasos=[list(x) for x in H.PASOS.get((p["tipo"], e["color"]), [])],
                # Rediseño v2: duración del riesgo, horas bajo 0 °C, tipo de helada, plan con hora, SMS y noches vecinas
                ini=H.hora_12(e["inicio"]), fin=H.hora_12(e["fin"]), hr=e["horas_riesgo"], h0=e["horas_bajo_0"],
                tipo=e["tipo_helada"], pe=r1(e["punto_escarcha"]), rhf=round(e["rh_fria"]),
                plan=H.plan(e), sms=dict(es=H.sms(e, "es"), qu=H.sms(e, "qu")), tend=tend or [],
                msg=dict(es=H.mensaje(e, "es"), qu=H.mensaje(e, "qu")), voz=H.texto_voz(e, cuando), porque=H.explicar(e, DEM, s))


def _armar(modo, fecha, d):
    Y, G, times = d["Y"], d["G"], d["times"]; N = H.noches(times); hoy = ahora_lima().date(); caso = modo == "caso"
    if caso:
        claves = [n for n in N if str(n) == fecha] or list(N)[:1]
        nombre = lambda n: f"Noche del {H.DIAS[n.weekday()]} {n.day} de {MESES[n.month - 1]} de {n.year}"
    else:
        claves = [n for n in N if -1 <= (n - hoy).days <= 2]
        nombre = lambda n: CUANDO[(n - hoy).days]
    # "Otras noches": cada sector se evalúa también en las noches que acompañan a la que se mira.
    todas = sorted(N); ventana = {n: _otras_noches(todas, n, hoy, caso) for n in claves}
    vecinas = sorted({m for v in ventana.values() for m in v} | set(claves))
    E = {n: {(p, f): [H.evaluar(Y, G, times, N[n], s, p, f) for s in SECTORES] for p, f in COMBOS} for n in vecinas}
    etiqueta = _etiqueta(hoy, caso)
    out = []
    for n in claves:
        idx = N[n]; cuando = nombre(n); cerca = ventana[n]
        T = Y[idx, ..., 1] - 273.15 - SESGO[None]; Tg = G[idx, ..., 1] - 273.15
        ev, muni = {}, {}
        for p, f in COMBOS:
            es = E[n][(p, f)]
            ev[f"{p}|{f}"] = [_compacto(e, s, cuando, _tendencia({m: E[m][(p, f)][k] for m in cerca}, etiqueta))
                              for k, (e, s) in enumerate(zip(es, SECTORES))]
            muni[f"{p}|{f}"] = H.mensaje_municipio(sorted(es, key=lambda e: (-round(e["prob"], 3), e["valor_min"])), n)
        out.append(dict(clave=str(n), nombre=cuando, corta=f"{H.DIAS[n.weekday()]} {n.day}/{n.month}", relativa=(n - hoy).days if modo == "vivo" else None,
                        horas=[H.hora_12(H.hora_lima(times[q])) for q in idx],
                        T=[np.round(T[k] * 10).astype(int).ravel().tolist() for k in range(len(idx))],
                        G=[np.round(Tg[k] * 10).astype(int).ravel().tolist() for k in range(len(idx))],
                        ev=ev, muni=muni))
    return dict(modo=modo, fecha=fecha if modo == "caso" else None, noches=out, ahora=ahora_lima().isoformat(timespec="minutes"),
                gfs_desde=f"{H.hora_lima(times[0]):%d/%m %H:%M}", gfs_hasta=f"{H.hora_lima(times[-1]):%d/%m %H:%M}",
                # Caché en disco: cuándo se bajó de Open-Meteo este GFS y si es la copia guardada porque ahora falló la red
                gfs_descargado=cuando_lima(d["descargado"]) if d.get("descargado") else None, gfs_copia=bool(d.get("sin_red")))


def datos(modo, fecha):
    """
    Respuesta de /api/datos (bytes JSON). En vivo se refresca cada 3 horas; el caso real no cambia.
    Si Open-Meteo falla, pronostico.py entrega la última descarga guardada en disco: se sirve esa, la interfaz muestra
    "Pronóstico descargado el <fecha y hora>" y la descarga se vuelve a intentar cada 10 minutos.
    """
    from pronostico import obtener
    modo = "caso" if modo == "caso" else "vivo"; fecha = (fecha or CASO_REAL) if modo == "caso" else None
    with _candado:
        c = _cache.get((modo, fecha))
        if c and (modo == "caso" or time.time() - c[0] < (REINTENTO_S if c[2].get("sin_red") else 3 * 3600)): return c[1]
        t0 = time.time(); d = obtener(modelo(), fecha=fecha, horas=HORAS_VIVO, anterior=c[2] if c else None)
        if not fecha and not d.get("sin_red") and H.hora_lima(d["times"][-1]) < ahora_lima() + timedelta(hours=HORAS_VIVO - 8):
            d = obtener(modelo(), horas=HORAS_VIVO, refresco_h=0)     # la descarga guardada era más corta: se pide otra vez
        r = _armar(modo, fecha, d)
        if d.get("sin_red"):
            print(f"Sin conexión con Open-Meteo ({d['sin_red']}): se usa la copia guardada del {r['gfs_descargado']}", flush=True)
            if not r["noches"]:
                raise RuntimeError(f"no hay conexión con Open-Meteo y la copia guardada, del {r['gfs_descargado']}, ya no cubre esta noche")
        cuerpo = json.dumps(r, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        _cache[(modo, fecha)] = (time.time(), cuerpo, d)
        print(f"Pronóstico listo ({modo}{' ' + fecha if fecha else ''}) en {time.time() - t0:.0f} s", flush=True)
        return cuerpo


def _crudo(modo, fecha):
    modo = "caso" if modo == "caso" else "vivo"; fecha = (fecha or CASO_REAL) if modo == "caso" else None
    datos(modo, fecha); d = _cache[(modo, fecha)][2]
    return d, {str(n): ix for n, ix in H.noches(d["times"]).items()}


def lugar(fila, columna):
    """Una celda cualquiera de la malla de 3 km, descrita como un sector: 'cerca de <el sector más próximo>'."""
    fila = min(max(int(fila), 0), DEM.shape[0] - 1); columna = min(max(int(columna), 0), DEM.shape[1] - 1)
    c = min(SECTORES, key=lambda s: (s["fila"] - fila) ** 2 + (s["columna"] - columna) ** 2)
    km = 3 * ((c["fila"] - fila) ** 2 + (c["columna"] - columna) ** 2) ** 0.5
    nombre = c["sector"] if km < 1.5 else f"A {km:.0f} km de {c['sector']}"
    return dict(sector=nombre, provincia=c["provincia"], fila=fila, columna=columna, altura_celda_m=int(DEM[fila, columna]),
                lat=float(STATIC["wrf_lats"][fila]), lon=float(STATIC["wrf_lons"][columna]))


def punto(q):
    """Evaluación de una celda elegida en el relieve, para todos los perfiles y todas las noches del modo."""
    d, N = _crudo(q.get("modo"), q.get("fecha")); s = lugar(q["fila"], q["columna"]); hoy = ahora_lima().date(); ev = {}
    caso = q.get("modo") == "caso"; dia = lambda clave: datetime.strptime(clave, "%Y-%m-%d").date()
    etiqueta = _etiqueta(hoy, caso); todas = sorted(dia(c) for c in N)
    E = {clave: {(p, f): H.evaluar(d["Y"], d["G"], d["times"], idx, s, p, f) for p, f in COMBOS} for clave, idx in N.items()}
    for clave in N:
        n = dia(clave); cerca = _otras_noches(todas, n, hoy, caso)
        cuando = CUANDO.get((n - hoy).days, "Esa noche")
        ev[clave] = {f"{p}|{f}": _compacto(E[clave][(p, f)], s, cuando, _tendencia({m: E[str(m)][(p, f)] for m in cerca}, etiqueta))
                     for p, f in COMBOS}
    return dict(nombre=s["sector"], provincia=s["provincia"], fila=s["fila"], columna=s["columna"], altura=s["altura_celda_m"],
                lat=round(s["lat"], 3), lon=round(s["lon"], 3), ev=ev)


def guardar_reporte(r):
    d, N = _crudo(r.get("modo"), r.get("fecha"))
    s = lugar(r["fila"], r["columna"]) if r.get("fila") is not None and r.get("columna") is not None else SECTORES[int(r["sector"])]
    noche = str(r["noche"])
    idx = N.get(noche)
    if idx is None:
        idx = next(iter(N.values()))
    e = H.evaluar(d["Y"], d["G"], d["times"], idx, s, r["perfil"], r["fase"])
    hubo = "sí" if r.get("hubo") == "sí" else "no"; dano = r.get("dano") if r.get("dano") in ("ninguno", "leve", "fuerte") else "ninguno"
    with _candado_rep:
        H.guardar_reporte(e, noche, hubo, dano, str(r.get("comentario", ""))[:200])
        return [x for x in H.leer_reportes() if x["noche"] == noche]


def leer_reportes(noche=None):
    with _candado_rep:
        return [r for r in H.leer_reportes() if not noche or r["noche"] == noche]


def campo(noche=None):
    """Lo que llega del campo para una noche: reportes "¿heló?" y prácticas marcadas como hechas, con la hora del servidor."""
    with _candado_rep:
        return dict(reportes=[r for r in H.leer_reportes() if not noche or r["noche"] == noche],
                    acciones=[a for a in H.leer_acciones() if not noche or a["noche"] == noche],
                    ahora=datetime.now().strftime("%Y-%m-%d %H:%M:%S"))


def guardar_accion(r):
    """Un "Ya lo hice" del plan: se evalúa otra vez el lugar para guardar la práctica con el color de esa noche."""
    d, N = _crudo(r.get("modo"), r.get("fecha"))
    s = lugar(r["fila"], r["columna"]) if r.get("fila") is not None and r.get("columna") is not None else SECTORES[int(r["sector"])]
    noche = str(r["noche"]); idx = N.get(noche)
    if idx is None: raise ValueError("esa noche no está en el pronóstico")
    e = H.evaluar(d["Y"], d["G"], d["times"], idx, s, r["perfil"], r["fase"])
    with _candado_rep:
        H.guardar_accion(e, noche, str(r["accion"]), hecho=r.get("hecho", True) is not False)
    return campo(noche)


def _rancha_crudo(modo, fecha):
    """Humedad y temperatura del modelo de 7 días atrás a 3 adelante. En vivo se refresca cada 6 horas; el caso real no cambia."""
    from pronostico import obtener_rancha
    with _candado_rancha:
        c = _rancha.get((modo, fecha))
        if c and (modo == "caso" or time.time() - c[0] < (REINTENTO_S if c[1].get("sin_red") else RANCHA_REFRESCO_H * 3600)): return c[1]
        t0 = time.time()
        with _candado: mo = modelo()
        # El candado del modelo se toma por trozos: una consulta de heladas espera como mucho a que termine un trozo.
        d = obtener_rancha(mo, fecha=fecha, refresco_h=RANCHA_REFRESCO_H, candado=_candado, avisar=lambda *a: print(*a, flush=True))
        _rancha[(modo, fecha)] = (time.time(), d); _rancha_json.pop((modo, fecha), None)
        if d.get("sin_red"): print(f"Rancha sin conexión con Open-Meteo ({d['sin_red']}): se usa la copia guardada del {cuando_lima(d['descargado'])}", flush=True)
        print(f"Rancha lista ({modo}{' ' + fecha if fecha else ''}) en {time.time() - t0:.0f} s", flush=True)
        return d


def _armar_rancha(modo, fecha, d, celdas):
    """La rancha de unas celdas (sectores o un punto): 72 horas de humedad y temperatura, los periodos de 12:00 a 12:00
    con sus unidades de tizón y la decisión para cada resistencia y cada respuesta de "¿cuándo fumigaste?"."""
    times = d["times"]; caso = modo == "caso"
    ahora = datetime.strptime(fecha, "%Y-%m-%d").replace(hour=18) if caso else ahora_lima()      # caso real: las 6 p. m. de esa fecha
    lima = [H.hora_lima(x) for x in times]; en_punto = ahora.replace(minute=0, second=0, microsecond=0)
    k0 = next((k for k, x in enumerate(lima) if x >= en_punto), len(lima)); idx = slice(k0, k0 + 72)
    out, dias = [], []
    for s in celdas:
        rh, tc = d["RH"][:, s["fila"], s["columna"]], d["T"][:, s["fila"], s["columna"]]
        dias, ev = R.evaluar_celda(times, rh, tc, ahora, s["sector"], relativo=not caso)
        out.append(dict(rh=[int(round(float(x))) for x in rh[idx]], t=[round(float(x), 1) for x in tc[idx]],
                        dias=[[x["humedas"], x["temp"], x["u"]["S"], x["u"]["MS"], x["u"]["MR"], x["total"]] for x in dias], ev=ev))
    fin = lambda x: datetime.combine(x["dia"], datetime.min.time()).replace(hour=12)
    pron = [x["dia"] for x in dias if x["completo"] and fin(x) > ahora][:R.PERIODOS_PRONOSTICO]
    corto = lambda f: f"{H.DIAS[f.weekday()][:3]} {f.day}"
    return dict(modo=modo, fecha=fecha, ahora=ahora.isoformat(timespec="minutes"), hoy=str(ahora.date()),
                h0=lima[k0].isoformat(timespec="minutes") if k0 < len(lima) else None,
                dias=[dict(k=str(x["dia"]), n=corto(x["dia"]), completo=x["completo"], pasado=fin(x) <= ahora, pron=x["dia"] in pron,
                           atras=(ahora.date() - x["dia"]).days) for x in dias],
                hasta=f"{H.DIAS[pron[-1].weekday()]} {pron[-1].day}" if pron else "",
                gfs_descargado=cuando_lima(d["descargado"]) if d.get("descargado") else None, gfs_copia=bool(d.get("sin_red"))), out


def rancha(q):
    """Respuesta de /api/rancha (bytes JSON): los 49 sectores o, con fila y columna, la celda que eligió el agricultor."""
    modo = "caso" if q.get("modo") == "caso" else "vivo"; fecha = (q.get("fecha") or CASO_REAL) if modo == "caso" else None
    d = _rancha_crudo(modo, fecha)
    if q.get("fila") is not None and q.get("columna") is not None:
        s = lugar(q["fila"], q["columna"]); r, out = _armar_rancha(modo, fecha, d, [s])
        r["punto"] = dict(nombre=s["sector"], fila=s["fila"], columna=s["columna"], **out[0])
        return json.dumps(r, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    c = _rancha_json.get((modo, fecha))
    if c and time.time() - c[0] < 300: return c[1]          # "hoy" y "mañana" cambian con la hora: se rearma cada 5 minutos
    r, out = _armar_rancha(modo, fecha, d, SECTORES); r["sectores"] = out
    cuerpo = json.dumps(r, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    _rancha_json[(modo, fecha)] = (time.time(), cuerpo)
    return cuerpo


class Manejador(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *a): pass

    def _enviar(self, cuerpo, tipo="application/json; charset=utf-8", codigo=200):
        if len(cuerpo) > 2000 and "gzip" in self.headers.get("Accept-Encoding", ""):
            cuerpo = gzip.compress(cuerpo, 5); comprimido = True
        else:
            comprimido = False
        self.send_response(codigo); self.send_header("Content-Type", tipo); self.send_header("Content-Length", str(len(cuerpo)))
        self.send_header("Cache-Control", "no-store")
        if comprimido: self.send_header("Content-Encoding", "gzip")
        self.end_headers(); self.wfile.write(cuerpo)

    def _json(self, obj, codigo=200):
        self._enviar(json.dumps(obj, ensure_ascii=False, separators=(",", ":")).encode("utf-8"), codigo=codigo)

    def do_GET(self):
        u = urlparse(self.path); q = {k: v[0] for k, v in parse_qs(u.query).items()}
        try:
            if u.path == "/api/malla": return self._json(malla())
            if u.path == "/api/datos": return self._enviar(datos(q.get("modo"), q.get("fecha")))
            if u.path == "/api/punto": return self._json(punto(q))
            if u.path == "/api/rancha": return self._enviar(rancha(q))
            if u.path == "/api/reportes":
                return self._json(leer_reportes(q.get("noche")))
            if u.path == "/api/campo": return self._json(campo(q.get("noche")))
            ruta = (WEB / ("index.html" if u.path in ("/", "") else u.path.lstrip("/"))).resolve()
            if WEB.resolve() not in ruta.parents or not ruta.is_file(): return self._json(dict(error="no existe"), 404)
            return self._enviar(ruta.read_bytes(), TIPOS.get(ruta.suffix, "application/octet-stream"))
        except Exception as ex:   # la interfaz muestra el mensaje en vez de quedarse cargando
            print("Error:", repr(ex), flush=True)
            return self._json(dict(error=str(ex)), 500)

    def do_POST(self):
        try:
            cuerpo = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0)) or 0) or b"{}")
            if urlparse(self.path).path == "/api/reporte":
                return self._json(dict(ok=True, reportes=guardar_reporte(cuerpo)))
            if urlparse(self.path).path == "/api/accion":
                return self._json(dict(ok=True, **guardar_accion(cuerpo)))
            return self._json(dict(error="no existe"), 404)
        except Exception as ex:
            print("Error:", repr(ex), flush=True)
            return self._json(dict(error=str(ex)), 500)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--host", default="127.0.0.1"); ap.add_argument("--puerto", type=int, default=8000)
    ap.add_argument("--sin-navegador", action="store_true")
    a = ap.parse_args()
    srv = ThreadingHTTPServer((a.host, a.puerto), Manejador)
    url = f"http://localhost:{a.puerto}"
    print(f"Qasa está en {url}  (Ctrl+C para cerrar)", flush=True)
    def calentar():                         # deja listo el pronóstico de hoy y, después, la rancha (que tarda más)
        datos("vivo", None)
        try: _rancha_crudo("vivo", None)
        except Exception as ex: print("Rancha:", repr(ex), flush=True)

    threading.Thread(target=calentar, daemon=True).start()
    if not a.sin_navegador: threading.Timer(1.0, lambda: webbrowser.open(url)).start()
    try: srv.serve_forever()
    except KeyboardInterrupt: print("\nCerrado.")


if __name__ == "__main__":
    main()
