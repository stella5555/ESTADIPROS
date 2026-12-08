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
import os
import unicodedata
from datetime import datetime, timedelta
from pathlib import Path
from urllib.parse import quote

import numpy as np

APP = Path(__file__).resolve().parent
DATOS = APP / "datos"
SALIDAS = Path(os.environ.get("QASA_SALIDAS", APP / "salidas"))    # QASA_SALIDAS: otra carpeta para las pruebas
REPORTES = SALIDAS / "reportes.csv"
ACCIONES_HECHAS = SALIDAS / "acciones.csv"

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
# Lo que el agricultor marca en "¿Qué siembras o crías?" (selección múltiple): un cultivo o animal por entrada, con sus umbrales
# y su fuente en app/datos/umbrales_chacra.json. Papa, maíz y crías siguen arriba (la alerta completa del servidor se calcula para
# ellos, BASES); los demás se agregan a PERFILES para que el servidor también los evalúe (reportes, "Ya lo hice", pruebas).
UMBRALES_CHACRA = json.loads((DATOS / "umbrales_chacra.json").read_text(encoding="utf-8"))
ITEMS = UMBRALES_CHACRA["items"]
BASES = ("papa", "maiz", "crias")
for _k, _v in ITEMS.items():
    if _k in PERFILES: continue
    PERFILES[_k] = {"nombre": _v["nombre"], "tipo": _v["tipo"], "variable": "sensacion" if _v["tipo"] == "ganado" else "temperatura",
                    "fuente": "guía orientativa" if _v["guia_orientativa"] else _v["fuente"],
                    "fases": {f: dict(x) for f, x in _v["fases"].items()}}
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


def punto_escarcha(T_c, rh):
    """
    Punto de escarcha (°C): hasta dónde debe enfriarse una superficie para que el vapor del aire se deposite como hielo.
    Fórmulas de Magnus con los coeficientes de la OMM (Guía n.º 8): sobre agua para la presión de vapor del aire
    y sobre hielo para invertirla.
    """
    x = math.log(max(float(rh), 1.0) / 100) + 17.62 * T_c / (243.12 + T_c)
    return 272.62 * x / (22.46 - x)


def tipo_helada(tmin_aire, rh, margen=None):
    """
    ("blanca" | "negra" | "", punto de escarcha). Vacío si la superficie no llega a 0 °C.

    FAO, Frost Protection, vol. 1, cap. 1, "Radiation frost" (https://www.fao.org/4/y7223e/y7223e07.htm): hay helada
    negra cuando la temperatura baja de 0 °C y no se forma hielo en la superficie, porque el aire está seco; con humedad
    alta el vapor se deposita como hielo (helada blanca o escarcha), que suele dañar menos por el calor que libera.

    Regla: la superficie (la hoja) se estima con el mismo margen de la alerta (aire a 2 m menos MARGEN_HOJA). Si llega al
    punto de escarcha, se forma hielo: blanca. Si queda por encima, no: negra. Usa la humedad del modelo a la hora más fría.
    """
    margen = MARGEN_HOJA["cultivo"] if margen is None else margen
    superficie = tmin_aire - margen; pe = punto_escarcha(tmin_aire, rh)
    if round(superficie, 1) > 0: return "", pe
    return ("blanca" if pe >= superficie else "negra"), pe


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
    # Para el plan y el municipio: cuánto dura el riesgo, cuántas horas pasa el aire bajo 0 °C y si la helada trae escarcha.
    fin = horas[int(bajo[-1])] if len(bajo) else horas[k]
    Tc = T - sesgo; kT = int(Tc.argmin()); rh_fria = float(np.clip(Y[idx[kT], i, j, 0], 0, 100))
    tipo, escarcha = tipo_helada(float(Tc[kT]), rh_fria)
    # Con ámbar justo en el borde (riesgo de 15 %) ninguna hora entra en "bajo": cuenta al menos la más fría, que es donde "empieza".
    extra = dict(fin=fin, horas_riesgo=max(int(len(bajo)), 0 if color == "verde" else 1), horas_bajo_0=int((np.round(Tc, 1) <= 0).sum()),
                 tipo_helada=tipo, punto_escarcha=escarcha, rh_fria=rh_fria)
    return dict(**extra, sector=sector["sector"], provincia=sector["provincia"], altura=sector["altura_celda_m"], perfil=perfil, fase=fase,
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


# ---------------------------------------------------------------------------
# SMS para celulares básicos: un solo mensaje de 160 caracteres
# ---------------------------------------------------------------------------
SMS_MAX = 160
# Alfabeto básico de los SMS (GSM 03.38). No trae á, í, ó, ú, "°" ni emojis: con uno solo de esos caracteres el mensaje
# pasa a otra codificación y el límite baja de 160 a 70. Por eso el SMS se escribe sin tildes ni símbolos.
GSM7 = set("@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡"
           "ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà")
_A_GSM = str.maketrans({"−": "-", "–": "-", "—": "-", "·": "-", "°": "", "→": ">", "…": ".", "“": '"', "”": '"', "’": "'"})
# Plantillas en español. En quechua se arman con las mismas frases del borrador de mensajes.json (pendiente de revisión).
SMS = {
    "es": {
        "cultivo_rojo": "QASA {sector}: HELADA esta noche. Minima {tmin} C a las {hora_min}. Riega por la tarde y cubre tu {cultivo} con paja o manta antes de las {hora_limite}.",
        "cultivo_rojo_hoja": "QASA {sector}: riesgo de HELADA esta noche. Minima {tmin} C a las {hora_min}. Riega por la tarde y cubre tu {cultivo} con paja o manta antes de las {hora_limite}.",
        "cultivo_ambar": "QASA {sector}: PUEDE HELAR esta noche. Minima {tmin} C a las {hora_min}. Ten lista la paja o la manta para tu {cultivo} y revisa el aviso a las 6 pm.",
        "cultivo_verde": "QASA {sector}: SIN HELADA esta noche. Minima {tmin} C a las {hora_min}. Hoy tu {cultivo} no necesita proteccion.",
        "ganado_rojo": "QASA {sector}: FRIO FUERTE para las crias. Viento {viento} km/h, se siente {st} C a las {hora_min}. Guardalas en el cobertizo con cama seca antes de las {hora_limite}.",
        "ganado_ambar": "QASA {sector}: el frio PUEDE AFECTAR a las crias. Viento {viento} km/h, se siente {st} C a las {hora_min}. Acercalas al cobertizo antes de las {hora_limite}.",
        "ganado_verde": "QASA {sector}: sin frio peligroso para las crias esta noche. Se siente {st} C a las {hora_min}.",
    },
    "qu": {
        "cultivo_rojo": "QASA {sector}: kanan paqas QASAMUNQAM. Alalaq {tmin} C, {hora_min}. {hora_limite}-kama: {accion}.",
        "cultivo_rojo_hoja": "QASA {sector}: kanan paqas raphipi qasamunmanmi. Alalaq {tmin} C, {hora_min}. {hora_limite}-kama: {accion}.",
        "cultivo_ambar": "QASA {sector}: kanan paqas QASAMUNMANMI. Alalaq {tmin} C, {hora_min}. {cultivo}nikipaq: {accion}.",
        "cultivo_verde": "QASA {sector}: kanan paqas manam qasamunqatsu. Alalaq {tmin} C, {hora_min}.",
        "ganado_rojo": "QASA {sector}: kanan paqas mallwa uywakunapaq ALLÄPA ALALAQMI kanqa. Wayrawan {st} C, {hora_min}. {hora_limite}-kama: {accion}.",
        "ganado_ambar": "QASA {sector}: kanan paqas alalaq mallwa uywakunata QISHYATSINMANMI. Wayrawan {st} C, {hora_min}. {hora_limite}-kama: {accion}.",
        "ganado_verde": "QASA {sector}: kanan paqas alalaq mallwa uywakunapaq manam mantsakuypaqtsu. Wayrawan {st} C, {hora_min}.",
    },
}


def a_gsm(texto):
    """El texto en el alfabeto básico de los SMS: sin tildes y sin símbolos que no existen en GSM 03.38."""
    out = []
    for c in str(texto).translate(_A_GSM):
        if c in GSM7: out.append(c); continue
        base = unicodedata.normalize("NFD", c)[0]          # á -> a, Á -> A
        if base in GSM7: out.append(base)
    return " ".join("".join(out).split())


def _hora_sms(dt):
    return f"{dt.hour % 12 or 12} {'am' if dt.hour < 12 else 'pm'}"


def sms(e, idioma="es"):
    """El aviso en un solo SMS: como mucho SMS_MAX caracteres del alfabeto GSM. Si no cabe, se acorta el nombre del sector."""
    p = PERFILES[e["perfil"]]; tipo = p["tipo"]; clave = f"{tipo}_{e['color']}"
    if tipo == "cultivo" and e["color"] == "rojo" and _sobre_cero(e["tmin"]): clave += "_hoja"
    plantillas = SMS.get(idioma, SMS["es"]); mensajes = MENSAJES.get(idioma, {})
    accion = mensajes.get(f"accion_{tipo}_{e['color']}", ACCIONES.get((tipo, e["color"]), ""))

    def armar(sector, accion):
        return a_gsm(plantillas[clave].format(
            sector=sector, tmin=_num(e["tmin"]), st=_num(e["st_min"]), viento=round(e["viento_kmh"]), cultivo=p["nombre"].lower(),
            hora_min=_hora_sms(e["hora_min"]), hora_limite=_hora_sms(e["limite"]), accion=accion.replace("6 p. m.", "6 pm")))

    sector = a_gsm(e["sector"]); txt = armar(sector, accion)
    if len(txt) > SMS_MAX:                                  # no cabe: la acción se queda con su primera frase
        accion = accion.split(",")[0]; txt = armar(sector, accion)
    while len(txt) > SMS_MAX and len(sector) > 8:           # todavía no cabe: se abrevia el nombre del sector
        sector = sector[:-2].rstrip(); txt = armar(sector + ".", accion)
    return txt if len(txt) <= SMS_MAX else txt[:SMS_MAX].rsplit(" ", 1)[0]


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


# Plan de acción: las mismas prácticas de PASOS, separadas en qué hacer y cuándo. "clave" identifica la práctica en los
# reportes "Ya lo hice" que le llegan al municipio; "icono" es el nombre del dibujo en app/web/iconos.svg.
# cuando: "limite" = antes de la hora límite de la alerta · cualquier otro texto se muestra tal cual.
PLAN = {
    ("cultivo", "rojo"): [("riego", "gota", "Riega la chacra", "por la tarde"),
                          ("cobertura", "manta", "Cubre los surcos con paja o manta", "limite")],
    ("cultivo", "ambar"): [("alistar", "manta", "Ten lista la paja o la manta", "limite"),
                           ("revisar", "reloj", "Vuelve a mirar la alerta", "a las 6 p. m.")],
    ("ganado", "rojo"): [("cobertizo", "cobertizo", "Guarda las crías en el cobertizo", "limite"),
                         ("cama", "paja", "Ponles cama seca", "limite"),
                         ("corrientes", "viento", "Tapa las corrientes de aire", "limite")],
    ("ganado", "ambar"): [("acercar", "cobertizo", "Acerca las crías al cobertizo", "limite"),
                          ("alistar_cama", "paja", "Ten lista la cama seca", "limite")],
}


def plan(e):
    """Las prácticas de esta noche con su hora: [{clave, icono, texto, hora}]. Vacío si el semáforo está en verde."""
    tipo = PERFILES[e["perfil"]]["tipo"]
    return [dict(clave=c, icono=i, texto=t, hora=f"antes de las {hora_12(e['limite'])}" if h == "limite" else h)
            for c, i, t, h in PLAN.get((tipo, e["color"]), [])]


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
# Reporte ampliado (sin cuentas y sin DNI): a qué anexo o caserío corresponde, cuántas familias, qué se perdió y, solo si la
# persona acepta que el municipio la contacte, un teléfono. El teléfono nunca se entrega a la vista del agricultor.
CAMPOS = ["registrado", "noche", "sector", "provincia", "perfil", "fase", "hubo_helada", "dano", "comentario", "tmin_modelo", "color", "origen",
          "anexo", "familias", "perdida", "crias_perdidas", "telefono", "acepta_contacto", "danos"]
PERDIDAS = {"poco": "poco", "mitad": "la mitad", "casi_todo": "casi todo"}


def _al_dia(ruta, campos):
    """Si el archivo se creó con una versión anterior (menos columnas), se vuelve a escribir con las de ahora, sin perder filas."""
    with open(ruta, encoding="utf-8", newline="") as f:
        lector = csv.DictReader(f); filas = list(lector)
        if lector.fieldnames == campos: return
    tmp = ruta.with_name(ruta.name + ".tmp")
    with open(tmp, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=campos, extrasaction="ignore"); w.writeheader()
        for r in filas: w.writerow({c: r.get(c, "") or "" for c in campos})
    os.replace(tmp, ruta)


def guardar_reporte(e, noche, hubo_helada, dano, comentario="", origen="usuario", ruta=REPORTES,
                    anexo="", familias="", perdida="", crias_perdidas="", telefono="", acepta_contacto=False, danos=""):
    ruta = Path(ruta); ruta.parent.mkdir(parents=True, exist_ok=True); nuevo = not ruta.exists()
    if not nuevo: _al_dia(ruta, CAMPOS)
    extra = dict(anexo=anexo or e["sector"], familias=familias, perdida=perdida if perdida in PERDIDAS else "", crias_perdidas=crias_perdidas,
                 telefono=telefono if acepta_contacto else "", acepta_contacto="sí" if acepta_contacto and telefono else "", danos=danos)
    with open(ruta, "a", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=CAMPOS)
        if nuevo: w.writeheader()
        w.writerow(dict(registrado=datetime.now().strftime("%Y-%m-%d %H:%M"), noche=str(noche), sector=e["sector"], provincia=e["provincia"],
                        perfil=e["perfil"], fase=e["fase"], hubo_helada=hubo_helada, dano=dano, comentario=comentario.replace("\n", " "),
                        tmin_modelo=round(e["tmin"], 1), color=e["color"], origen=origen, **extra))


def leer_reportes(ruta=REPORTES):
    ruta = Path(ruta)
    if not ruta.exists(): return []
    with open(ruta, encoding="utf-8") as f:
        return list(csv.DictReader(f))


# "Ya lo hice": cada práctica del plan que el agricultor marca. Es una bitácora: la última fila de cada práctica manda,
# así que desmarcar agrega una fila con hecho = "no". Se guarda aparte de los reportes "¿heló?" para no tocar ese archivo.
CAMPOS_ACCION = ["registrado", "noche", "sector", "provincia", "perfil", "fase", "accion", "texto", "hecho", "color", "origen"]


def guardar_accion(e, noche, accion, hecho=True, origen="usuario", ruta=None):
    """Registra una práctica del plan de esta evaluación. Falla si esa práctica no está en el plan de esta noche."""
    paso = next((x for x in plan(e) if x["clave"] == accion), None)
    if paso is None: raise ValueError(f"'{accion}' no está en el plan de esta noche")
    ruta = Path(ruta or ACCIONES_HECHAS); ruta.parent.mkdir(parents=True, exist_ok=True); nuevo = not ruta.exists()
    with open(ruta, "a", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=CAMPOS_ACCION)
        if nuevo: w.writeheader()
        w.writerow(dict(registrado=datetime.now().strftime("%Y-%m-%d %H:%M:%S"), noche=str(noche), sector=e["sector"], provincia=e["provincia"],
                        perfil=e["perfil"], fase=e["fase"], accion=accion, texto=paso["texto"], hecho="sí" if hecho else "no",
                        color=e["color"], origen=origen))


def leer_acciones(ruta=None):
    """Las prácticas que siguen marcadas como hechas, de la más antigua a la más reciente."""
    ruta = Path(ruta or ACCIONES_HECHAS)
    if not ruta.exists(): return []
    with open(ruta, encoding="utf-8") as f:
        ultimo = {(r["noche"], r["sector"], r["perfil"], r["accion"]): r for r in csv.DictReader(f)}
    return sorted((r for r in ultimo.values() if r["hecho"] == "sí"), key=lambda r: r["registrado"])


# "Ayuda enviada": lo marca el municipio (con su código de acceso) para un anexo y una noche. El agricultor de ese anexo lo ve
# en su pantalla. Es una bitácora como la de las prácticas: la última fila de cada anexo manda.
AYUDAS = SALIDAS / "ayudas.csv"
CAMPOS_AYUDA = ["registrado", "noche", "sector", "ayuda", "enviada", "origen"]


def guardar_ayuda(noche, sector, ayuda, enviada=True, origen="municipio", ruta=None):
    ruta = Path(ruta or AYUDAS); ruta.parent.mkdir(parents=True, exist_ok=True); nuevo = not ruta.exists()
    with open(ruta, "a", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=CAMPOS_AYUDA)
        if nuevo: w.writeheader()
        w.writerow(dict(registrado=datetime.now().strftime("%Y-%m-%d %H:%M:%S"), noche=str(noche), sector=sector,
                        ayuda=" ".join(str(ayuda).split())[:160], enviada="sí" if enviada else "no", origen=origen))


def leer_ayudas(ruta=None):
    """Los anexos a los que el municipio ya envió ayuda, del más antiguo al más reciente."""
    ruta = Path(ruta or AYUDAS)
    if not ruta.exists(): return []
    with open(ruta, encoding="utf-8") as f:
        ultimo = {(r["noche"], r["sector"]): r for r in csv.DictReader(f)}
    return sorted((r for r in ultimo.values() if r["enviada"] == "sí"), key=lambda r: r["registrado"])


def margen_sugerido(reportes, critico=-1.0, minimo=5):
    """
    Con los reportes de "sí hubo helada": ¿hasta qué temperatura del modelo se observó helada en el campo?
    El margen sugerido lleva el umbral hasta cubrir 3 de cada 4 heladas reportadas. Devuelve None si hay pocos reportes.
    """
    t = [float(r["tmin_modelo"]) for r in reportes if r["hubo_helada"] == "sí" and r.get("origen") != "demostración"]
    if len(t) < minimo: return None
    return round(max(float(np.percentile(t, 75)) - critico, 0.0), 1)


# Municipio: estado de cada aviso del campo (Nuevo -> Verificado -> Ayuda en camino -> Entregado) y registro de las alertas
# que el municipio manda a los agricultores (en la demostración no sale ningún SMS real). Bitácoras: la última fila manda.
ESTADOS_AVISO = ["nuevo", "verificado", "en_camino", "entregado"]
ESTADOS = SALIDAS / "estados_avisos.csv"
ALERTAS = SALIDAS / "alertas_enviadas.csv"


def _anotar(ruta, campos, fila):
    ruta = Path(ruta); ruta.parent.mkdir(parents=True, exist_ok=True); nuevo = not ruta.exists()
    with open(ruta, "a", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=campos)
        if nuevo: w.writeheader()
        w.writerow(dict(registrado=datetime.now().strftime("%Y-%m-%d %H:%M:%S"), **fila))


def _leer(ruta):
    ruta = Path(ruta)
    if not ruta.exists(): return []
    with open(ruta, encoding="utf-8") as f:
        return list(csv.DictReader(f))


def guardar_estado(noche, aviso, estado, ruta=None):
    if estado not in ESTADOS_AVISO: raise ValueError(f"estado desconocido: {estado}")
    _anotar(ruta or ESTADOS, ["registrado", "noche", "aviso", "estado"], dict(noche=str(noche), aviso=str(aviso)[:200], estado=estado))


def leer_estados(noche=None, ruta=None):
    """{id del aviso: estado} de una noche (o de todas)."""
    return {r["aviso"]: r["estado"] for r in _leer(ruta or ESTADOS) if not noche or r["noche"] == noche}


def guardar_alerta(noche, sectores, ruta=None):
    _anotar(ruta or ALERTAS, ["registrado", "noche", "sectores", "origen"], dict(noche=str(noche), sectores=";".join(sectores), origen="demostración"))


def leer_alertas(noche=None, ruta=None):
    return [dict(r, sectores=[s for s in r["sectores"].split(";") if s]) for r in _leer(ruta or ALERTAS) if not noche or r["noche"] == noche]
