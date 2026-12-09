"""
Qasa · Escudo contra Heladas · Servidor local de la app.

    python app/servidor.py                  # abre http://localhost:8000
    python app/servidor.py --host 0.0.0.0   # para abrirla también desde un celular en la misma red wifi

Solo usa la biblioteca estándar de Python. Sirve la interfaz (app/web/) y tres rutas de datos:
  /api/malla     relieve de 3 km, sectores y perfiles (inmediato, para dibujar el valle mientras carga el modelo)
  /api/datos     GFS de Open-Meteo -> modelo final de Kaggle -> capa de decisión (app/heladas.py), por noche.
                 Si Open-Meteo falla se usa la última descarga guardada en app/cache/ y la respuesta lo dice.
                 Lo calculado también se guarda en disco: al abrir se muestra el último pronóstico al instante y, si
                 ya tiene más de 3 horas, el nuevo se calcula en segundo plano (la interfaz lo cambia sola al llegar).
  /api/estado    qué está haciendo el servidor (cargar el modelo, bajar el GFS, calcular): lo usa la pantalla de espera
  /api/punto     la misma evaluación para cualquier celda de 3 km (cuando el usuario toca su chacra en el relieve)
  /api/reporte   guarda el reporte "¿heló?" del agricultor (anexo, familias, qué se perdió) · /api/reportes los lista
  /api/accion    guarda un "Ya lo hice" del plan de acción · /api/campo junta reportes, acciones y ayuda enviada
  /api/clave     comprueba el código de acceso del municipio · /api/ayuda marca "ayuda enviada" a un anexo (solo municipio)
  /api/tiempo    el día y la noche de una chacra (calor, frío, viento y aire seco o húmedo) con las 4 variables del modelo

La vista Municipio no es para cualquiera: pide un código (variable QASA_CLAVE_MUNI; si no se define, el de demostración).
Sin el código nadie puede marcar ayuda como enviada ni ver los teléfonos que dejaron los agricultores.
  /api/rancha    rancha de la papa: el mismo modelo, 7 días atrás y 3 adelante, con las unidades de tizón de SimCast
                 (app/rancha.py). Va aparte de /api/datos porque tarda más; se calcula en segundo plano y se guarda.
"""
import argparse
import csv
import gzip
import hashlib
import json
import os
import sys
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
import usos as US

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
API = 9          # sube cuando la interfaz necesita campos nuevos: así avisa si el servidor abierto es de una versión anterior
HORAS_VIVO = 108  # horas de GFS hacia adelante: alcanzan para esta noche y las tres que siguen
REFRESCO_H = float(os.environ.get("QASA_REFRESCO_H", 3))   # en vivo, el GFS se vuelve a bajar cuando la descarga tiene más de 3 horas
RANCHA_REFRESCO_H = 6  # la rancha mira días enteros: su GFS (más largo) se vuelve a bajar cada 6 horas
REINTENTO_S = 600  # con la red caída se sirve la copia guardada del GFS y la descarga se vuelve a intentar cada 10 minutos
CUANDO = {-1: "Anoche", 0: "Esta noche", 1: "Mañana en la noche", 2: "Pasado mañana en la noche"}
NOCHES_SIGUIENTES = 3   # las fichas "Próximas noches": las tres que siguen a la que se mira
# Código de acceso de la vista Municipio. En un municipio real se define con QASA_CLAVE_MUNI; sin ella queda el de demostración.
CLAVE_DEMO = "qasa2026"
CLAVE_MUNI = (os.environ.get("QASA_CLAVE_MUNI") or CLAVE_DEMO).strip()
# Ayuda estimada a partir de los reportes: es una regla PROVISIONAL del equipo (no es una norma del INDECI). Se ve en pantalla
# y el municipio la cambia ahí mismo.
REGLA_AYUDA = dict(frazadas_por_familia=2, crias_por_kit=10)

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
# La alerta completa (series, mensajes, plan) se calcula para papa, maíz y crías. Los demás cultivos y animales de
# app/datos/umbrales_chacra.json se evalúan en la interfaz con la misma serie del modelo y su propio umbral: así la respuesta
# no crece de 4.7 a más de 15 MB.
COMBOS = [(p, f) for p in H.BASES for f in H.PERFILES[p]["fases"]]

def _huella_modelo():
    """Nombre del modelo final y una huella de su receta, sin cargarlo. Con la huella se reconoce en disco un pronóstico
    que ya calculó este mismo modelo: si cambia la receta (o una de las que promedia), ese pronóstico deja de valer."""
    try:
        txt = CONFIG.read_text(encoding="utf-8"); cfg = json.loads(txt)
        for f in cfg.get("promedio", []): txt += (CONFIG.parent / f).read_text(encoding="utf-8")
        return str(cfg.get("nombre", CONFIG.stem)), hashlib.sha1(txt.encode("utf-8")).hexdigest()[:12]
    except (OSError, ValueError):
        return CONFIG.stem, ""


MODELO_NOMBRE, _huella = _huella_modelo()
HUELLA = f"{MODELO_NOMBRE} #{_huella}"

_candado = threading.Lock()       # el modelo: una sola predicción a la vez
_candado_rep = threading.Lock()
_candado_mem = threading.Lock()   # lo que hay en memoria (armar otra vez, leer del disco, anotar qué se está actualizando)
_modelo = None
_cache = {}      # (modo, fecha) -> (momento, respuesta en JSON, datos crudos, día de Lima en que se armó, sello)
_mirado = set()  # claves para las que ya se buscó en disco un pronóstico calculado antes
_refrescando = set()   # claves que se están calculando en segundo plano
_fallo = {}      # clave -> momento del último intento fallido en segundo plano (para no insistir a cada consulta)
_estado = dict(etapa="listo", modo=None, desde=time.time(), rancha="")
_candado_rancha = threading.Lock()
_rancha = {}     # (modo, fecha) -> (momento, humedad y temperatura del modelo para la rancha)
_rancha_json = {}  # (modo, fecha) -> (momento, respuesta en JSON de los 49 sectores)


def ahora_lima():
    return datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(hours=5)


def cuando_lima(utc):
    """Un momento en UTC, dicho en hora de Perú: '7 de diciembre a las 2:40 a. m.'"""
    d = utc - timedelta(hours=5)
    return f"{d.day} de {MESES[d.month - 1]} a las {d.hour % 12 or 12}:{d.minute:02d} {'a. m.' if d.hour < 12 else 'p. m.'}"


def _utc():
    return datetime.now(timezone.utc).replace(tzinfo=None)


def _etapa(etapa, modo=None):
    """Lo que está haciendo el servidor: "modelo" (cargarlo), "gfs" (bajarlo), "calculo" (pasar el modelo), "alerta" (armar) o "listo"."""
    _estado.update(etapa=etapa, modo=modo, desde=time.time())


def modelo():
    global _modelo
    if _modelo is None:
        from modelo_final import ModeloFinal
        print(f"Cargando el modelo de Kaggle: {MODELO_NOMBRE} (la primera vez tarda cerca de un minuto)...", flush=True)
        _modelo = ModeloFinal(CONFIG, avisar=lambda *a: print(*a, flush=True))
    return _modelo


def _desnivel():
    """Cuánto cambia la altura alrededor de cada celda (desviación del relieve en su entorno de 3 × 3 celdas, en metros)."""
    f, c = DEM.shape; b = np.pad(DEM, 1, mode="edge")
    v = np.stack([b[i:i + f, j:j + c] for i in range(3) for j in range(3)])
    return v.std(axis=0)


DESNIVEL = _desnivel()
DESNIVEL_ALTO = float(np.quantile(DESNIVEL, 2 / 3))     # el tercio de celdas con el relieve más quebrado de la zona


def quebrado(fila, columna):
    """¿La celda está en el tercio de relieve más quebrado? Ahí una celda de 3 km mezcla más alturas y el pronóstico falla más."""
    return bool(DESNIVEL[fila, columna] >= DESNIVEL_ALTO)


def malla():
    return dict(filas=DEM.shape[0], columnas=DEM.shape[1], dem=[int(v) for v in DEM.ravel()],
                lats=[round(float(v), 5) for v in STATIC["wrf_lats"]], lons=[round(float(v), 5) for v in STATIC["wrf_lons"]],
                sectores=[dict(nombre=s["sector"], provincia=s["provincia"], fila=s["fila"], columna=s["columna"], altura=s["altura_celda_m"],
                               quebrado=quebrado(s["fila"], s["columna"]), **EXPOSICION.get(s["sector"], {})) for s in SECTORES],
                clave_demo=CLAVE_DEMO if CLAVE_MUNI == CLAVE_DEMO else None, regla_ayuda=REGLA_AYUDA,
                perfiles={p: dict(nombre=d["nombre"], emoji=EMOJIS.get(p, ""), tipo=d["tipo"], fuente=d["fuente"],
                                  fases=[dict(clave=f, nombre=v["nombre"], emoji=EMOJIS.get(f, ""), critico=v["critico"], fuerte=v["fuerte"]) for f, v in d["fases"].items()])
                          for p, d in H.PERFILES.items()},
                items=H.ITEMS, estados_aviso=H.ESTADOS_AVISO, mensajes_qu={k: v for k, v in H.MENSAJES.get("qu", {}).items() if k.startswith("accion_")},
                calibracion=H.CALIBRACION, quechua_revisado=bool(H.MENSAJES.get("quechua_revisado")),
                margen_hoja=H.MARGEN_HOJA["cultivo"], caso_real=CASO_REAL, modelo=MODELO_NOMBRE, modelo_archivo=CONFIG.name, api=API, sms_max=H.SMS_MAX,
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


def _otras_noches(todas, n):
    """Las noches de las fichas "Próximas noches" cuando se mira la noche n: esa y las tres que siguen (nunca la anterior)."""
    return [m for m in todas if 0 <= (m - n).days <= NOCHES_SIGUIENTES]


def _etiqueta(n):
    """El día de una ficha: 'mié 9'."""
    return f"{H.DIAS[n.weekday()][:3]} {n.day}"


def _nombre_noche(n, hoy):
    return CUANDO.get((n - hoy).days) or f"Noche del {H.DIAS[n.weekday()]} {n.day}"


def _compacto(e, s, cuando, tend=None):
    p = H.PERFILES[e["perfil"]]; serie = e["serie_st"] if p["variable"] == "sensacion" else e["serie_T"]
    t, o = H.titular(e); r1 = lambda v: round(float(v), 1)
    return dict(c=e["color"], p=min(99, round(100 * e["prob"])), pf=min(99, round(100 * e["prob_fuerte"])), nivel=H.nivel_riesgo(e["prob"]), v=round(e["valor_min"], 2), tmin=r1(e["tmin"]), st=r1(e["st_min"]), viento=round(e["viento_kmh"]), rh=round(e["rh"]),
                hmin=H.hora_12(e["hora_min"]), kmin=int(np.argmin(serie)), lim=H.hora_12(e["limite"]), lim_iso=e["limite"].isoformat(),
                gfs=r1(e["tmin_gfs"]), umbral=e["umbral"], critico=e["critico"], margen=e["margen"], sigma=r1(e["sigma"]), sg=round(float(e["sigma"]), 3),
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
        claves = [n for n in N if -1 <= (n - hoy).days <= NOCHES_SIGUIENTES]
        nombre = lambda n: _nombre_noche(n, hoy)
    # "Próximas noches": cada sector se evalúa también en las noches que siguen a la que se mira.
    todas = sorted(N); ventana = {n: _otras_noches(todas, n) for n in claves}
    vecinas = sorted({m for v in ventana.values() for m in v} | set(claves))
    E = {n: {(p, f): [H.evaluar(Y, G, times, N[n], s, p, f) for s in SECTORES] for p, f in COMBOS} for n in vecinas}
    etiqueta = _etiqueta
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


def _respuesta(clave, d):
    """La respuesta de /api/datos con lo calculado: (dict, bytes JSON, día de Lima en que se armó, sello).
    El sello cambia cuando cambia lo que se muestra: otra descarga del GFS, otro día, o se cae o vuelve la red."""
    modo, fecha = clave; dia = ahora_lima().date()
    r = _armar(modo, fecha, d)
    r["sello"] = f"{d['descargado'].isoformat(timespec='seconds') if d.get('descargado') else ''}|{dia}|{'copia' if d.get('sin_red') else ''}"
    return r, json.dumps(r, ensure_ascii=False, separators=(",", ":")).encode("utf-8"), dia, r["sello"]


_caso_pedido = set()   # fechas del caso real para las que ya se intentó traer las noches siguientes (no se insiste)


def _vigente(modo, c, fecha=None):
    """¿Lo que hay en memoria sigue siendo lo más nuevo? El caso real no cambia, salvo que venga de una versión que no traía
    las noches siguientes: entonces se pide una vez. En vivo vale mientras la descarga del GFS tenga menos de 3 horas y alcance
    para las próximas noches; si la red está caída se sirve la copia y la descarga se vuelve a intentar cada 10 minutos."""
    d = c[2]; fin = datetime.strptime(str(d["times"][-1]), "%Y%m%d%H")
    if modo == "caso":
        if not fecha or fecha in _caso_pedido: return True
        return fin >= datetime.strptime(fecha, "%Y-%m-%d") + timedelta(days=NOCHES_SIGUIENTES + 1, hours=12)
    if d.get("sin_red"): return time.time() - c[0] < REINTENTO_S
    return (d.get("descargado") is not None and _utc() - d["descargado"] < timedelta(hours=REFRESCO_H)
            and fin >= _utc() + timedelta(hours=HORAS_VIVO - REFRESCO_H - 6))


def _esta_noche(modo, r):
    return modo == "caso" or any(n["relativa"] == 0 for n in r["noches"])


def _del_disco(clave):
    """Al arrancar: el último pronóstico que quedó calculado en disco. Se muestra de inmediato, sin cargar el modelo;
    si ya es viejo, datos() pide el nuevo en segundo plano. Solo se usa si todavía cubre la noche de hoy."""
    from pronostico import leer_hecho
    modo, fecha = clave
    with _candado_mem:
        if clave in _mirado: return
        _mirado.add(clave)
        d = leer_hecho(fecha, HUELLA)
        if d is None: return
        try:
            r, cuerpo, dia, sello = _respuesta(clave, d)
            if _esta_noche(modo, r) and r["noches"]:
                _cache.setdefault(clave, (0.0, cuerpo, d, dia, sello))
                print(f"Se muestra el pronóstico guardado ({modo}), descargado el {r['gfs_descargado']}", flush=True)
        except Exception as ex:
            print("No se pudo usar el pronóstico guardado:", repr(ex), flush=True)


def _rearmar(clave):
    """Cambió el día: "esta noche" y "mañana" ya son otras. Se arma otra vez con lo mismo que ya está calculado."""
    with _candado_mem:
        c = _cache.get(clave)
        if c is None or c[3] == ahora_lima().date(): return c
        try:
            r, cuerpo, dia, sello = _respuesta(clave, c[2])
            if _esta_noche(clave[0], r):
                _cache[clave] = (c[0], cuerpo, c[2], dia, sello); return _cache[clave]
        except Exception as ex:
            print("Error al armar otra vez el pronóstico:", repr(ex), flush=True)
        _cache.pop(clave, None)           # lo guardado ya no cubre esta noche: hay que calcular
        return None


def _calcular(clave):
    """Baja el GFS si hace falta, lo pasa por el modelo y arma la respuesta. Una sola predicción a la vez."""
    from pronostico import obtener
    modo, fecha = clave
    with _candado:
        c = _cache.get(clave)
        if c and _vigente(modo, c, fecha) and (modo == "caso" or c[3] == ahora_lima().date()): return c[1]   # otro pedido lo dejó listo mientras este esperaba
        t0 = time.time(); avisar = lambda e: _etapa(e, modo)
        try:
            if _modelo is None: _etapa("modelo", modo)
            mo = modelo()
            # Si la descarga guardada del GFS quedó corta (otro modelo, otro largo), pronostico.gfs_vivo la vuelve a pedir antes de calcular.
            d = obtener(mo, fecha=fecha, horas=HORAS_VIVO, refresco_h=REFRESCO_H, anterior=c[2] if c else None, huella=HUELLA, avisar=avisar)
            _etapa("alerta", modo)
            r, cuerpo, dia, sello = _respuesta(clave, d)
        finally:
            _etapa("listo")
            if fecha: _caso_pedido.add(fecha)
        if d.get("sin_red"):
            print(f"Sin conexión con Open-Meteo ({d['sin_red']}): se usa la copia guardada del {r['gfs_descargado']}", flush=True)
            if not r["noches"]:
                raise RuntimeError(f"no hay conexión con Open-Meteo y la copia guardada, del {r['gfs_descargado']}, ya no cubre esta noche")
        _cache[clave] = (time.time(), cuerpo, d, dia, sello)
        print(f"Pronóstico listo ({modo}{' ' + fecha if fecha else ''}) en {time.time() - t0:.0f} s", flush=True)
        return cuerpo


def _refrescar(clave):
    """Calcula el pronóstico nuevo en un hilo aparte; mientras tanto se sigue sirviendo el que hay."""
    with _candado_mem:
        if clave in _refrescando or time.time() - _fallo.get(clave, 0) < 60: return
        _refrescando.add(clave)

    def tarea():
        try: _calcular(clave)
        except Exception as ex:
            _fallo[clave] = time.time(); print("Error al actualizar el pronóstico:", repr(ex), flush=True)
        finally: _refrescando.discard(clave)

    threading.Thread(target=tarea, daemon=True).start()


def datos(modo, fecha):
    """
    Respuesta de /api/datos (bytes JSON). El caso real no cambia; en vivo el GFS se vuelve a bajar cada 3 horas.
    Nunca hace esperar si hay algo que mostrar: sirve el último pronóstico (el de memoria o, al arrancar, el que quedó
    guardado en disco) y, si ya no es el más nuevo, calcula el siguiente en segundo plano. La interfaz pregunta a
    /api/estado y lo cambia sola cuando llega. Solo se espera cuando todavía no hay ninguno (la primera vez).
    Si Open-Meteo falla, pronostico.py entrega la última descarga guardada: se sirve esa, la interfaz muestra
    "Pronóstico descargado el <fecha y hora>" y la descarga se vuelve a intentar cada 10 minutos.
    """
    modo = "caso" if modo == "caso" else "vivo"; fecha = (fecha or CASO_REAL) if modo == "caso" else None; clave = (modo, fecha)
    if clave not in _cache: _del_disco(clave)     # si otro pedido ya lo está leyendo del disco, este espera a que termine (1 o 2 s)
    c = _cache.get(clave)
    if c is not None and modo == "vivo" and c[3] != ahora_lima().date(): c = _rearmar(clave)
    if c is not None:
        if not _vigente(modo, c, fecha): _refrescar(clave)
        return c[1]
    return _calcular(clave)


def estado():
    """Respuesta de /api/estado: en qué va el servidor (para la pantalla de espera) y el sello de lo que tiene listo
    (para que la interfaz sepa si hay un pronóstico más nuevo que el que muestra). De paso revisa si toca actualizar."""
    c = _cache.get(("vivo", None))
    if c is not None and c[3] == ahora_lima().date() and not _vigente("vivo", c): _refrescar(("vivo", None))
    return dict(etapa=_estado["etapa"], modo=_estado["modo"], seg=round(time.time() - _estado["desde"]), rancha=_estado["rancha"],
                actualizando=sorted({k[0] for k in list(_refrescando) if len(k) == 2}),     # las claves de 3 son de la rancha
                sellos={m: c[4] for (m, _), c in list(_cache.items())},
                modelo=MODELO_NOMBRE, api=API)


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
    etiqueta = _etiqueta; todas = sorted(dia(c) for c in N)
    E = {clave: {(p, f): H.evaluar(d["Y"], d["G"], d["times"], idx, s, p, f) for p, f in COMBOS} for clave, idx in N.items()}
    for clave in N:
        n = dia(clave); cerca = _otras_noches(todas, n)
        cuando = CUANDO.get((n - hoy).days, "Esa noche")
        ev[clave] = {f"{p}|{f}": _compacto(E[clave][(p, f)], s, cuando, _tendencia({m: E[str(m)][(p, f)] for m in cerca}, etiqueta))
                     for p, f in COMBOS}
    return dict(nombre=s["sector"], provincia=s["provincia"], fila=s["fila"], columna=s["columna"], altura=s["altura_celda_m"],
                quebrado=quebrado(s["fila"], s["columna"]), lat=round(s["lat"], 3), lon=round(s["lon"], 3), ev=ev)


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
        H.guardar_reporte(e, noche, hubo, dano, str(r.get("comentario", ""))[:200], **_detalle_reporte(r, s))
        return _sin_telefono([x for x in H.leer_reportes() if x["noche"] == noche])


def _entero(v, maximo):
    try: return str(min(max(int(v), 0), maximo))
    except (TypeError, ValueError): return ""


def _detalle_reporte(r, s):
    """Lo que acompaña al "sí heló": anexo (de la lista de sectores), familias, qué se perdió y, si la persona acepta, un teléfono.
    No se pide ni se guarda DNI. Lo que no viene o no es válido queda vacío: no se completa con nada."""
    nombres = {x["sector"] for x in SECTORES}
    anexo = r.get("anexo") if r.get("anexo") in nombres else s["sector"]
    tel = "".join(c for c in str(r.get("telefono") or "") if c.isdigit())
    acepta = r.get("acepta") is True and 6 <= len(tel) <= 12
    danos, perdida, crias = _danos(r)
    return dict(anexo=anexo, familias=_entero(r.get("familias"), 500), perdida=perdida if danos else str(r.get("perdida") or ""),
                crias_perdidas=crias if danos else _entero(r.get("crias"), 5000), telefono=tel if acepta else "", acepta_contacto=acepta,
                danos=danos)


ORDEN_PERDIDA = ["poco", "mitad", "casi_todo"]


def _danos(r):
    """Qué se dañó (puede ser más de uno): cultivos con poco / mitad / casi todo, animales con cuántos se perdieron.
    Se guarda como 'papa:mitad;alpaca:3'. De paso da la peor pérdida de cultivo y el total de animales, para las columnas de antes."""
    out, peor, animales = [], "", 0
    for x in r.get("danos") or []:
        k = str((x or {}).get("id", ""))
        if k not in H.ITEMS: continue
        if H.ITEMS[k]["tipo"] == "cultivo":
            c = str(x.get("cuanto", ""))
            if c not in ORDEN_PERDIDA: continue
            out.append(f"{k}:{c}"); peor = max(peor, c, key=lambda v: ORDEN_PERDIDA.index(v) if v else -1)
        else:
            n = _entero(x.get("cuanto"), 5000)
            if n == "": continue
            out.append(f"{k}:{n}"); animales += int(n)
    return ";".join(out), peor, (str(animales) if any(H.ITEMS[s.split(":")[0]]["tipo"] == "ganado" for s in out) else "")


def guardar_estado(r):
    """El municipio cambia el estado de un aviso del campo: nuevo, verificado, ayuda en camino o entregado."""
    with _candado_rep:
        H.guardar_estado(r["noche"], r["aviso"], r.get("estado"))
    return campo(str(r["noche"]), muni=True)


def guardar_alerta(r):
    """El municipio 'envía' la alerta a los agricultores de unos sectores. Demostración: queda el registro, no sale ningún SMS."""
    nombres = {x["sector"] for x in SECTORES}
    sectores = [s for s in (r.get("sectores") or []) if s in nombres]
    if not sectores: raise ValueError("no hay sectores para avisar")
    with _candado_rep:
        H.guardar_alerta(r["noche"], sectores)
    return campo(str(r["noche"]), muni=True)


def es_muni(clave):
    return bool(clave) and str(clave).strip().lower() == CLAVE_MUNI.lower()


def _sin_telefono(reportes):
    """Para quien no es del municipio: los reportes sin el teléfono (queda solo si dejó uno o no)."""
    return [dict(r, telefono="") for r in reportes]


def leer_reportes(noche=None, muni=False):
    with _candado_rep:
        l = [r for r in H.leer_reportes() if not noche or r["noche"] == noche]
    return l if muni else _sin_telefono(l)


def campo(noche=None, muni=False):
    """Lo que llega del campo para una noche: reportes "¿heló?", prácticas marcadas como hechas y la ayuda que el municipio
    ya envió, con la hora del servidor. Los teléfonos solo se entregan con el código del municipio."""
    with _candado_rep:
        rep = [r for r in H.leer_reportes() if not noche or r["noche"] == noche]
        return dict(reportes=rep if muni else _sin_telefono(rep),
                    acciones=[a for a in H.leer_acciones() if not noche or a["noche"] == noche],
                    ayudas=[a for a in H.leer_ayudas() if not noche or a["noche"] == noche],
                    estados=H.leer_estados(noche), alertas=H.leer_alertas(noche),
                    ahora=datetime.now().strftime("%Y-%m-%d %H:%M:%S"))


def guardar_ayuda(r):
    """El municipio marca (o desmarca) "ayuda enviada" a un anexo en una noche."""
    sector = str(r.get("anexo") or "")
    if sector not in {x["sector"] for x in SECTORES}: raise ValueError("ese anexo no está en la lista")
    noche = str(r["noche"])
    with _candado_rep:
        H.guardar_ayuda(noche, sector, r.get("ayuda", ""), enviada=r.get("enviada", True) is not False)
    return campo(noche, muni=True)


ROSA = ["norte", "noreste", "este", "sureste", "sur", "suroeste", "oeste", "noroeste"]


def tiempo(q):
    """
    El tiempo de una chacra, día por día, con las 4 variables del modelo: lo más caliente del día, lo más frío de la noche,
    el viento (cuándo sopla más, cuándo menos y de dónde viene) y la humedad del aire. Sirve para lo que no es helada:
    fumigar, secar, esquilar, salir con los animales. Día = de 6 a. m. a 6 p. m.; noche = de 6 p. m. a 7 a. m. (hora de Perú).
    """
    caso = q.get("modo") == "caso"; d, _ = _crudo(q.get("modo"), q.get("fecha"))
    s = lugar(q["fila"], q["columna"]) if q.get("fila") is not None and q.get("columna") is not None else SECTORES[int(q.get("sector", 0))]
    i, j = s["fila"], s["columna"]; Y = d["Y"][:, i, j, :]; lima = [H.hora_lima(x) for x in d["times"]]
    T = Y[:, 1] - 273.15; RH = np.clip(Y[:, 0], 0, 100); V = np.hypot(Y[:, 2], Y[:, 3]) * 3.6
    sesgo = H.error_modelo(s["altura_celda_m"])[0]
    hoy = datetime.strptime(q.get("fecha") or CASO_REAL, "%Y-%m-%d").date() if caso else ahora_lima().date()
    perfil = q.get("perfil") if q.get("perfil") in H.PERFILES else "papa"
    if H.PERFILES[perfil]["tipo"] == "ganado": perfil = "crias"      # las fichas de la semana pesan igual para todo animal
    de = lambda k: ROSA[int(round(float(np.degrees(np.arctan2(-Y[k, 2], -Y[k, 3]))) / 45)) % 8]      # de dónde viene el viento
    dias = []
    for n in range(0, 4):
        f = hoy + timedelta(days=n)
        dia = [k for k, x in enumerate(lima) if x.date() == f and 6 <= x.hour <= 18]
        noche = [k for k, x in enumerate(lima) if (x - timedelta(hours=12)).date() == f and (x.hour >= 18 or x.hour <= 7)]
        if len(dia) < 10: continue
        kc = max(dia, key=lambda k: T[k]); kv = max(dia, key=lambda k: V[k]); kq = min(dia, key=lambda k: V[k]); ks = min(dia, key=lambda k: RH[k])
        x = dict(k=str(f), n={0: "Hoy", 1: "Mañana"}.get(n, _etiqueta(f)) if not caso else _etiqueta(f),
                 tmax=round(float(T[kc]), 1), hmax=H.hora_12(lima[kc]),
                 viento=round(float(V[kv])), hviento=H.hora_12(lima[kv]), de=de(kv), calma=round(float(V[kq])), hcalma=H.hora_12(lima[kq]),
                 rhmin=round(float(RH[ks])), hseco=H.hora_12(lima[ks]), rhmax=round(float(max(RH[k] for k in dia))))
        if len(noche) >= 10:
            kf = min(noche, key=lambda k: T[k]); x.update(tmin=round(float(T[kf] - sesgo), 1), hmin=H.hora_12(lima[kf]))
        # "Esta semana en tu chacra": las cinco fichas de ese día, con la tabla de app/datos/usos_umbrales.json
        x["fichas"] = US.fichas(lima, T, RH, V, sesgo, f, ahora=None if caso else ahora_lima(), perfil=perfil)
        dias.append(x)
    return dict(nombre=s["sector"], altura=s["altura_celda_m"], dias=dias)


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
    clave = (modo, fecha); vigente = lambda c: modo == "caso" or time.time() - c[0] < (REINTENTO_S if c[1].get("sin_red") else RANCHA_REFRESCO_H * 3600)
    c = _rancha.get(clave)
    if c and vigente(c): return c[1]
    if c:                                   # ya hay una, pero toca actualizarla: se sirve esa y la nueva se calcula aparte
        k = ("rancha",) + clave
        with _candado_mem:
            lanzar = k not in _refrescando and time.time() - _fallo.get(k, 0) > 60
            if lanzar: _refrescando.add(k)
        if lanzar:
            def tarea():
                try: _rancha_calcular(modo, fecha, vigente)
                except Exception as ex:
                    _fallo[k] = time.time(); print("Error al actualizar la rancha:", repr(ex), flush=True)
                finally: _refrescando.discard(k)
            threading.Thread(target=tarea, daemon=True).start()
        return c[1]
    return _rancha_calcular(modo, fecha, vigente)


def _rancha_calcular(modo, fecha, vigente):
    from pronostico import obtener_rancha

    def avisar(*a):
        print(*a, flush=True); _estado["rancha"] = " ".join(str(x) for x in a).strip().replace("rancha: ", "")

    with _candado_rancha:
        c = _rancha.get((modo, fecha))
        if c and vigente(c): return c[1]
        t0 = time.time()
        with _candado: mo = modelo()
        # El candado del modelo se toma por trozos: una consulta de heladas espera como mucho a que termine un trozo.
        try: d = obtener_rancha(mo, fecha=fecha, refresco_h=RANCHA_REFRESCO_H, candado=_candado, avisar=avisar)
        finally: _estado["rancha"] = ""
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
            if u.path == "/api/estado": return self._json(estado())
            if u.path == "/api/punto": return self._json(punto(q))
            if u.path == "/api/rancha": return self._enviar(rancha(q))
            muni = es_muni(self.headers.get("X-Qasa-Clave"))
            if u.path == "/api/reportes":
                return self._json(leer_reportes(q.get("noche"), muni))
            if u.path == "/api/campo": return self._json(campo(q.get("noche"), muni))
            if u.path == "/api/tiempo": return self._json(tiempo(q))
            ruta = (WEB / ("index.html" if u.path in ("/", "") else u.path.lstrip("/"))).resolve()
            if WEB.resolve() not in ruta.parents or not ruta.is_file(): return self._json(dict(error="no existe"), 404)
            return self._enviar(ruta.read_bytes(), TIPOS.get(ruta.suffix, "application/octet-stream"))
        except ConnectionError:   # el navegador cerró la pestaña antes de recibir la respuesta: no hay a quién contestar
            return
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
            if urlparse(self.path).path == "/api/clave":
                return self._json(dict(ok=es_muni(cuerpo.get("clave"))))
            if urlparse(self.path).path in ("/api/estado_aviso", "/api/alerta"):
                if not es_muni(self.headers.get("X-Qasa-Clave")): return self._json(dict(error="hace falta el código del municipio"), 403)
                f = guardar_estado if urlparse(self.path).path == "/api/estado_aviso" else guardar_alerta
                return self._json(dict(ok=True, **f(cuerpo)))
            if urlparse(self.path).path == "/api/ayuda":
                if not es_muni(self.headers.get("X-Qasa-Clave")): return self._json(dict(error="hace falta el código del municipio"), 403)
                return self._json(dict(ok=True, **guardar_ayuda(cuerpo)))
            return self._json(dict(error="no existe"), 404)
        except Exception as ex:
            print("Error:", repr(ex), flush=True)
            return self._json(dict(error=str(ex)), 500)


class Servidor(ThreadingHTTPServer):
    # En Windows, "reusar la dirección" deja que un segundo Qasa abra el mismo puerto sin error y que siga contestando
    # el primero, con su código viejo. Aquí el segundo falla y avisa.
    allow_reuse_address = sys.platform != "win32"

    def handle_error(self, request, client_address):
        """Una pestaña que se cierra a medias no es un error de Qasa: no se llena la consola con su traza."""
        if isinstance(sys.exc_info()[1], (ConnectionError, TimeoutError)): return
        super().handle_error(request, client_address)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--host", default="127.0.0.1"); ap.add_argument("--puerto", type=int, default=8000)
    ap.add_argument("--sin-navegador", action="store_true")
    a = ap.parse_args()
    try:
        srv = Servidor((a.host, a.puerto), Manejador)
    except OSError:
        sys.exit(f"El puerto {a.puerto} ya está ocupado: probablemente Qasa ya está abierto en otra terminal.\n"
                 f"Ciérralo ahí con Ctrl+C y vuelve a correr esto, o usa otro puerto: python app/servidor.py --puerto {a.puerto + 1}")
    url = f"http://localhost:{a.puerto}"
    print(f"Qasa está en {url}  (Ctrl+C para cerrar)", flush=True)
    print(f"Modelo: {MODELO_NOMBRE}  ({CONFIG.name})", flush=True)
    print("Vista Municipio: " + (f"código de demostración '{CLAVE_DEMO}' (para cambiarlo, define QASA_CLAVE_MUNI)" if CLAVE_MUNI == CLAVE_DEMO else "con el código definido en QASA_CLAVE_MUNI"), flush=True)

    def calentar():                         # deja listo el pronóstico de hoy, la noche real de la demo y, al final, la rancha (que tarda más)
        for nombre, tarea in (("Pronóstico de hoy", lambda: datos("vivo", None)), ("Noche real", lambda: datos("caso", CASO_REAL)),
                              ("Rancha", lambda: _rancha_crudo("vivo", None))):
            try: tarea()
            except Exception as ex: print(f"{nombre}:", repr(ex), flush=True)

    threading.Thread(target=calentar, daemon=True).start()
    if not a.sin_navegador: threading.Timer(1.0, lambda: webbrowser.open(url)).start()
    try: srv.serve_forever()
    except KeyboardInterrupt: print("\nCerrado.")


if __name__ == "__main__":
    main()
