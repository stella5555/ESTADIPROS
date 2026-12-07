"""
Qasa · Escudo contra Heladas · Capa de decisión (sin interfaz).

Recibe los mapas de 3 km del modelo (RH, T, U, V por hora) y devuelve, para un sector y un perfil:
semáforo, probabilidad, hora límite para actuar, mensaje en español y quechua, y el ranking para el municipio.

La misma tabla de umbrales (PERFILES) alimenta la vista del agricultor y la del municipio.
El modelo está congelado: los reportes de los usuarios solo ajustan el margen de esta capa, nunca reentrenan el modelo.
"""
import csv
import json
import math
from datetime import datetime, timedelta
from pathlib import Path
from urllib.parse import quote

import numpy as np

APP = Path(__file__).resolve().parent
DATOS = APP / "datos"
REPORTES = APP / "salidas" / "reportes.csv"

# ---------------------------------------------------------------------------
# Umbrales. Cultivos: FAO, "Frost protection: fundamentals, practice and economics", vol. 1, cap. 4, tabla 4.5
# (según Ventskevich, 1958): rango de temperatura crítica de daño por fase (°C). https://www.fao.org/4/y7223e/y7223e0a.htm
# "critico" = donde empieza el daño · "fuerte" = extremo frío del rango.
# Crías: umbral PROVISIONAL sobre la sensación térmica (temperatura + viento). Falta una fuente citable o un veterinario.
# ---------------------------------------------------------------------------
PERFILES = {
    "papa": {"nombre": "Papa", "tipo": "cultivo", "variable": "temperatura", "fuente": "FAO, tabla 4.5",
             "fases": {"germinacion": {"nombre": "Brotando (germinación)", "critico": -2.0, "fuerte": -3.0},
                       "floracion": {"nombre": "En flor", "critico": -1.0, "fuerte": -2.0},
                       "fructificacion": {"nombre": "Tuberizando (fructificación)", "critico": -1.0, "fuerte": -2.0}}},
    "maiz": {"nombre": "Maíz", "tipo": "cultivo", "variable": "temperatura", "fuente": "FAO, tabla 4.5",
             "fases": {"germinacion": {"nombre": "Brotando (germinación)", "critico": -2.0, "fuerte": -3.0},
                       "floracion": {"nombre": "En flor", "critico": -1.0, "fuerte": -2.0},
                       "fructificacion": {"nombre": "Con choclo (fructificación)", "critico": -2.0, "fuerte": -3.0}}},
    "crias": {"nombre": "Crías de alpaca u ovino", "tipo": "ganado", "variable": "sensacion", "fuente": "umbral provisional del equipo",
              "fases": {"recien_nacidas": {"nombre": "Recién nacidas (menos de 1 mes)", "critico": 0.0, "fuerte": -5.0},
                        "destetadas": {"nombre": "De 1 a 6 meses", "critico": -3.0, "fuerte": -8.0}}},
}
# La helada sobre la hoja suele ser más fría que el aire a 2 m, que es lo que predice el modelo.
# Este margen (°C) se suma al umbral del cultivo. Es un supuesto del equipo y es lo que se calibra con los reportes.
MARGEN_HOJA = {"cultivo": 2.0, "ganado": 0.0}
P_ROJO, P_ALTO, P_AMBAR = 0.75, 0.50, 0.15


def color_riesgo(prob):
    """El color del semáforo para una probabilidad de bajar del umbral. Lo usan la noche entera y cada hora de la tira."""
    return "rojo" if prob >= P_ROJO else "ambar" if prob >= P_AMBAR else "verde"


def nivel_riesgo(prob):
    if prob >= P_ROJO: return "Muy alto"
    if prob >= P_ALTO: return "Alto"
    if prob >= P_AMBAR: return "Medio"
    return "Bajo"
ACCIONES = {
    ("cultivo", "rojo"): "riega la chacra por la tarde y cubre los surcos con paja o manta",
    ("cultivo", "ambar"): "ten lista la paja o la manta y vuelve a revisar la alerta a las 6 p. m.",
    ("ganado", "rojo"): "guarda las crías en el cobertizo, con cama seca y sin corrientes de aire",
    ("ganado", "ambar"): "acerca las crías al cobertizo y ten lista la cama seca",
}
COLORES = {"rojo": "#d64541", "ambar": "#e6a100", "verde": "#2e9e5b"}
ETIQUETA = {"rojo": "ROJO · protege hoy", "ambar": "ÁMBAR · prepárate", "verde": "VERDE · sin helada"}
EMOJI = {"rojo": "🔴", "ambar": "🟡", "verde": "🟢"}


def cargar_json(nombre, defecto):
    ruta = DATOS / nombre
    return json.loads(ruta.read_text(encoding="utf-8")) if ruta.exists() else defecto


# Error de la mínima nocturna en validación (app/calibrar.py lo calcula con la data oficial).
CALIBRACION = cargar_json("calibracion.json", {"sesgo": 0.3, "sigma": 0.9, "bandas": []})
MENSAJES = cargar_json("mensajes.json", {})


def cargar_sectores():
    with open(DATOS / "sectores.csv", encoding="utf-8") as f:
        filas = list(csv.DictReader(f))
    for r in filas:
        r["lat"], r["lon"] = float(r["lat"]), float(r["lon"])
        r["fila"], r["columna"], r["altura_celda_m"] = int(r["fila"]), int(r["columna"]), int(r["altura_celda_m"])
    return filas


# ---------------------------------------------------------------------------
# Tiempo: el modelo trabaja en UTC y el usuario en hora de Perú (UTC - 5)
# ---------------------------------------------------------------------------
def hora_lima(t_utc):
    return datetime.strptime(str(t_utc), "%Y%m%d%H") - timedelta(hours=5)


def hora_12(dt):
    h = dt.hour % 12 or 12
    return f"{h} {'a. m.' if dt.hour < 12 else 'p. m.'}"


DIAS = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"]


def noches(times, minimo_horas=10):
    """Noches completas del periodo: {fecha de la tarde: índices de las horas entre 6 p. m. y 7 a. m. (hora de Perú)}."""
    out = {}
    for i, t in enumerate(times):
        loc = hora_lima(t)
        if loc.hour >= 18 or loc.hour <= 7:
            out.setdefault((loc - timedelta(hours=12)).date(), []).append(i)
    return {d: np.array(ix) for d, ix in out.items() if len(ix) >= minimo_horas}


# ---------------------------------------------------------------------------
# Física simple alrededor del modelo
# ---------------------------------------------------------------------------
def sensacion_termica(T_c, v_ms):
    """Sensación térmica por viento (fórmula de Canadá y EE. UU., 2001). Fuera de su rango (T > 10 °C o viento < 4.8 km/h) devuelve T."""
    T_c, v = np.asarray(T_c, float), np.asarray(v_ms, float) * 3.6
    wc = 13.12 + 0.6215 * T_c - 11.37 * np.maximum(v, 1e-6) ** 0.16 + 0.3965 * T_c * np.maximum(v, 1e-6) ** 0.16
    return np.where((T_c <= 10) & (v >= 4.8), np.minimum(wc, T_c), T_c)


def relieve(dem, i, j, radio=2):
    """¿La celda está más baja o más alta que su entorno de unos 6 km? Sirve para explicar el porqué."""
    v = dem[max(i - radio, 0):i + radio + 1, max(j - radio, 0):j + radio + 1]
    d = float(dem[i, j] - v.mean())
    return "zona baja (fondo de valle o quebrada)" if d < -150 else "zona alta (loma o cumbre)" if d > 150 else "ladera o pampa"


def _phi(x):
    return 0.5 * (1 + math.erf(x / math.sqrt(2)))


def error_modelo(altura):
    """Sesgo y desviación del error de la mínima nocturna del modelo, según la altura de la celda."""
    for b in CALIBRACION.get("bandas", []):
        if b["desde"] <= altura < b["hasta"]:
            return b["sesgo"], b["sigma"]
    return CALIBRACION["sesgo"], CALIBRACION["sigma"]


# ---------------------------------------------------------------------------
# Evaluación de un sector
# ---------------------------------------------------------------------------
def evaluar(Y, G, times, idx, sector, perfil, fase, margen=None):
    """
    Y: (H, 70, 35, 4) salida del modelo · G: igual, pero el GFS solo interpolado · idx: horas de la noche.
    Devuelve un dict con el semáforo y todo lo que necesitan las dos vistas.
    """
    p = PERFILES[perfil]; f = p["fases"][fase]; i, j = sector["fila"], sector["columna"]
    margen = MARGEN_HOJA[p["tipo"]] if margen is None else margen
    T = Y[idx, i, j, 1] - 273.15; v = np.hypot(Y[idx, i, j, 2], Y[idx, i, j, 3]); st = sensacion_termica(T, v)
    Tg = G[idx, i, j, 1] - 273.15
    serie = st if p["variable"] == "sensacion" else T
    sesgo, sigma = error_modelo(sector["altura_celda_m"])
    serie_c = serie - sesgo                                   # se corrige el sesgo medido en validación
    k = int(serie_c.argmin()); vmin = float(serie_c[k])
    umbral = f["critico"] + margen
    prob = _phi((umbral - vmin) / sigma); prob_fuerte = _phi((f["fuerte"] + margen - vmin) / sigma)
    color = color_riesgo(prob)
    por_hora = lambda s: [color_riesgo(_phi((umbral - float(x)) / sigma)) for x in s]   # misma regla, hora por hora
    horas = [hora_lima(times[q]) for q in idx]
    bajo = np.nonzero(serie_c <= umbral + (sigma if color == "ambar" else 0))[0]
    inicio = horas[int(bajo[0])] if len(bajo) else horas[k]
    # Hora límite para actuar: 2 horas antes de que empiece el frío, pero siempre entre las 5 p. m. y las 9 p. m.
    # (nadie riega ni mueve animales de madrugada).
    tarde = (horas[0] - timedelta(hours=12)).replace(hour=0)
    limite = min(max(inicio - timedelta(hours=2), tarde + timedelta(hours=17)), tarde + timedelta(hours=21))
    return dict(sector=sector["sector"], provincia=sector["provincia"], altura=sector["altura_celda_m"], perfil=perfil, fase=fase,
                color=color, prob=prob, prob_fuerte=prob_fuerte, umbral=umbral, critico=f["critico"], margen=margen,
                valor_min=vmin, tmin=float((T - sesgo).min()), st_min=float((st - sesgo).min()), viento_kmh=float(v[k] * 3.6), rh=float(Y[idx[k], i, j, 0]),
                hora_min=horas[k], inicio=inicio, limite=limite, tmin_gfs=float(Tg.min()),
                horas=horas, serie_T=T - sesgo, serie_st=st - sesgo, serie_viento=v * 3.6, serie_rh=np.clip(Y[idx, i, j, 0], 0, 100), serie_gfs=Tg, sigma=sigma,
                color_hora=por_hora(serie_c), color_hora_gfs=por_hora(Tg))


def ranking(Y, G, times, idx, sectores, perfil, fase, margen=None):
    """Todos los sectores ordenados por riesgo (probabilidad de daño y luego el valor mínimo)."""
    r = [evaluar(Y, G, times, idx, s, perfil, fase, margen) for s in sectores]
    return sorted(r, key=lambda e: (-round(e["prob"], 3), e["valor_min"]))


# ---------------------------------------------------------------------------
# Mensajes (plantillas fijas en app/datos/mensajes.json) y WhatsApp
# ---------------------------------------------------------------------------
def _num(x):
    t = f"{x:.1f}"
    return "0.0" if t == "-0.0" else t.replace("-", "−")      # nunca "−0.0 °C": la ficha de la app muestra 0.0


def _sobre_cero(tmin):
    """¿La mínima del aire queda sobre 0 °C tal como se muestra (un decimal)? Decide entre "HELADA" y "helada en la hoja"."""
    return round(tmin, 1) > 0


def mensaje(e, idioma="es"):
    p = PERFILES[e["perfil"]]; tipo = p["tipo"]
    clave = f"{tipo}_{e['color']}"
    if tipo == "cultivo" and e["color"] in ("rojo", "ambar") and _sobre_cero(e["tmin"]):
        clave_hoja = f"{clave}_hoja"
        if clave_hoja in MENSAJES[idioma]:
            clave = clave_hoja
    plantilla = MENSAJES[idioma][clave]
    accion = MENSAJES[idioma].get(f"accion_{tipo}_{e['color']}", ACCIONES.get((tipo, e["color"]), ""))
    return plantilla.format(emoji=EMOJI[e["color"]], sector=e["sector"], tmin=_num(e["tmin"]), st=_num(e["st_min"]),
                            hora_min=hora_12(e["hora_min"]), hora_limite=hora_12(e["limite"]), prob=min(99, round(100 * e["prob"])),
                            nivel=nivel_riesgo(e["prob"]).lower(),
                            cultivo=p["nombre"].lower(), fase=p["fases"][e["fase"]]["nombre"].lower(), critico=_num(e["critico"]),
                            viento=round(e["viento_kmh"]), accion=accion).replace("m..", "m.")


# Titular corto, pasos y texto para leer en voz alta: lo que ve y escucha el agricultor en la pantalla principal.
TITULARES = {
    ("cultivo", "rojo"): ("Helada en tu chacra", "Protege tu {cultivo} antes de las {hora_limite}"),
    ("cultivo", "rojo_hoja"): ("Riesgo de helada en la hoja", "Protege tu {cultivo} antes de las {hora_limite}"),
    ("cultivo", "ambar"): ("Puede haber helada en tu chacra", "Ten lista la paja o la manta antes de las {hora_limite}"),
    ("cultivo", "ambar_hoja"): ("Riesgo de helada en la hoja", "Ten lista la paja o la manta antes de las {hora_limite}"),
    ("cultivo", "verde"): ("Sin helada en tu chacra", "Tu {cultivo} no necesita protección"),
    ("ganado", "rojo"): ("Frío peligroso para tus crías", "Guárdalas en el cobertizo antes de las {hora_limite}"),
    ("ganado", "ambar"): ("El frío puede afectar a tus crías", "Acércalas al cobertizo antes de las {hora_limite}"),
    ("ganado", "verde"): ("Sin frío peligroso para tus crías", "Pueden pasar la noche donde están"),
}
PASOS = {
    ("cultivo", "rojo"): [("💧", "Riega la chacra por la tarde"), ("🌾", "Cubre los surcos con paja o manta")],
    ("cultivo", "ambar"): [("🌾", "Ten lista la paja o la manta"), ("🕕", "Vuelve a mirar la alerta a las 6 p. m.")],
    ("ganado", "rojo"): [("🏠", "Guarda las crías en el cobertizo"), ("🌾", "Ponles cama seca"), ("💨", "Tapa las corrientes de aire")],
    ("ganado", "ambar"): [("🏠", "Acerca las crías al cobertizo"), ("🌾", "Ten lista la cama seca")],
}


def titular(e):
    """(título, orden) en pocas palabras, para la tarjeta principal."""
    p = PERFILES[e["perfil"]]; clave = e["color"]
    if p["tipo"] == "cultivo" and clave in ("rojo", "ambar") and _sobre_cero(e["tmin"]):
        clave = f"{clave}_hoja"
    t, o = TITULARES[(p["tipo"], clave)]
    return t, o.format(cultivo=p["nombre"].lower(), hora_limite=hora_12(e["limite"]))


def _hora_voz(dt):
    h = dt.hour % 12 or 12
    return f"{h} de la {'mañana' if dt.hour < 12 else 'tarde' if dt.hour < 19 else 'noche'}"


def _num_voz(x):
    return ("menos " if x < -0.05 else "") + f"{abs(x):.1f}".replace(".", " coma ").replace(" coma 0", "")


def texto_voz(e, cuando="Esta noche"):
    """El aviso completo en frases cortas, sin símbolos, para que el navegador lo lea en voz alta."""
    p = PERFILES[e["perfil"]]; t, o = titular(e)
    o = o.replace(hora_12(e["limite"]), _hora_voz(e["limite"]))
    dato = (f"La sensación de frío llegará a {_num_voz(e['st_min'])} grados" if p["variable"] == "sensacion"
            else f"La temperatura bajará hasta {_num_voz(e['tmin'])} grados")
    pasos = " ".join(txt.replace("6 p. m.", "6 de la tarde") + "." for _, txt in PASOS.get((p["tipo"], e["color"]), []))
    return f"{e['sector']}. {cuando}: {t.lower()}. {o}. {dato}, cerca de las {_hora_voz(e['hora_min'])}. {pasos}".strip()


def mensaje_municipio(rank, fecha):
    rojos = [e for e in rank if e["color"] == "rojo"]; ambar = [e for e in rank if e["color"] == "ambar"]
    txt = f"QASA · Defensa Civil · noche del {DIAS[fecha.weekday()]} {fecha.day}/{fecha.month}\n"
    txt += f"🔴 {len(rojos)} sectores en rojo · 🟡 {len(ambar)} en ámbar · 🟢 {len(rank) - len(rojos) - len(ambar)} en verde\n"
    for n, e in enumerate(rojos[:5], 1):
        txt += f"{n}. {e['sector']} ({e['provincia']}, {e['altura']} m): mínima {_num(e['tmin'])} °C a las {hora_12(e['hora_min'])}\n"
    return txt + ("Prioridad de despacho: " + ", ".join(e["sector"] for e in rojos[:3]) + "." if rojos else "Sin sectores en rojo esta noche.")


def enlace_whatsapp(texto):
    return "https://wa.me/?text=" + quote(texto)


def explicar(e, dem, sector):
    """El porqué en lenguaje simple: altura, relieve y diferencia con el GFS solo."""
    dif = e["tmin"] - e["tmin_gfs"]
    cmp_ = ("más frío" if dif < 0 else "más cálido")
    return (f"Tu sector está en una celda de 3 km a {e['altura']} m de altura, en {relieve(dem, sector['fila'], sector['columna'])}. "
            f"El pronóstico global (GFS, celdas de 27 km) mezcla valle, puna y nevado y da {_num(e['tmin_gfs'])} °C de mínima. "
            f"Nuestro modelo, que conoce el relieve, da {_num(e['tmin'])} °C: {abs(dif):.1f} °C {cmp_}. "
            f"En las pruebas, la mínima del modelo falla en promedio ±{e['sigma']:.1f} °C.")


# ---------------------------------------------------------------------------
# Reportes de los usuarios: arman el mapa de daños del municipio y calibran el margen (no el modelo)
# ---------------------------------------------------------------------------
CAMPOS = ["registrado", "noche", "sector", "provincia", "perfil", "fase", "hubo_helada", "dano", "comentario", "tmin_modelo", "color", "origen"]


def guardar_reporte(e, noche, hubo_helada, dano, comentario="", origen="usuario", ruta=REPORTES):
    ruta = Path(ruta); ruta.parent.mkdir(parents=True, exist_ok=True); nuevo = not ruta.exists()
    with open(ruta, "a", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=CAMPOS)
        if nuevo: w.writeheader()
        w.writerow(dict(registrado=datetime.now().strftime("%Y-%m-%d %H:%M"), noche=str(noche), sector=e["sector"], provincia=e["provincia"],
                        perfil=e["perfil"], fase=e["fase"], hubo_helada=hubo_helada, dano=dano, comentario=comentario.replace("\n", " "),
                        tmin_modelo=round(e["tmin"], 1), color=e["color"], origen=origen))


def leer_reportes(ruta=REPORTES):
    ruta = Path(ruta)
    if not ruta.exists(): return []
    with open(ruta, encoding="utf-8") as f:
        return list(csv.DictReader(f))


def margen_sugerido(reportes, critico=-1.0, minimo=5):
    """
    Con los reportes de "sí hubo helada": ¿hasta qué temperatura del modelo se observó helada en el campo?
    El margen sugerido lleva el umbral hasta cubrir 3 de cada 4 heladas reportadas. Devuelve None si hay pocos reportes.
    """
    t = [float(r["tmin_modelo"]) for r in reportes if r["hubo_helada"] == "sí" and r.get("origen") != "demostración"]
    if len(t) < minimo: return None
    return round(max(float(np.percentile(t, 75)) - critico, 0.0), 1)
