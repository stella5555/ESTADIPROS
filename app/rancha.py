"""
Qasa · Rancha de la papa (tizón tardío, Phytophthora infestans) · capa de decisión.

El modelo de Kaggle entrega humedad relativa y temperatura por hora en celdas de 3 km. Con eso se calculan las
"unidades de tizón" de SimCast (Fry, Apple y Bruhn, 1983), el método que el CIP y el SENAMHI usan en el Perú:
en cada periodo de 24 horas, de 12:00 a 12:00, se cuentan las horas seguidas con humedad >= 90 % y la temperatura
promedio de esas horas; la tabla da de 0 a 7 unidades según la resistencia de la variedad. La regla dice fumigar
cuando las unidades acumuladas desde la última fumigación pasan de 30, 35 o 40 y hace 5 días o más que no se fumiga.

La tabla, la regla y las citas están en app/datos/rancha_umbrales.json, copiadas de la fuente. Lo que decide el
equipo (redondeos, semáforo, "fumiga antes del <día>") está en la lista "lectura_de_qasa" de ese archivo.

El modelo no se toca: esto es solo otra tabla de umbrales sobre las mismas 4 variables.

    import rancha as R
    dias = R.periodos(times_utc, rh, t_c)                 # una celda: humedad (%) y temperatura (°C) por hora
    e = R.decidir(dias, ahora_lima, "S", 7)               # variedad susceptible, última fumigación hace 7 días o más
    e["color"], e["orden"], R.sms(e, "Carpa")
"""
import json
from datetime import datetime, time, timedelta

import numpy as np

from heladas import DATOS, DIAS, GSM7, SMS_MAX, a_gsm, hora_lima

UMBRALES = json.loads((DATOS / "rancha_umbrales.json").read_text(encoding="utf-8"))
HR_ALTA = UMBRALES["humedad_alta_pct"]
RESISTENCIAS = list(UMBRALES["resistencias"])                                   # S, MS, MR
ACUMULADO = UMBRALES["regla_de_decision"]["unidades_de_tizon_acumuladas"]       # 30, 35, 40
DIAS_MIN = UMBRALES["regla_de_decision"]["dias_minimos_entre_fumigaciones"]     # 5
FUMIGO = list(range(8))          # días desde la última fumigación: de 0 (hoy) a 7 (7 = "7 o más")
DIAS_ATRAS = max(FUMIGO)         # hasta dónde se calcula hacia atrás
PERIODOS_PRONOSTICO = 3          # los próximos tres periodos de 12:00 a 12:00 (las próximas 72 horas)
MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"]
try:
    VALIDACION = json.loads((DATOS / "rancha_validacion.json").read_text(encoding="utf-8"))
except (OSError, ValueError):
    VALIDACION = {}

# Cómo se le pregunta al agricultor. "No sé" usa la susceptible, que es la que avisa antes.
NOMBRE_RESISTENCIA = {"S": "Se enferma fácil (susceptible)", "MS": "Intermedia (moderadamente susceptible)",
                      "MR": "Aguanta más (moderadamente resistente)"}
NOMBRE_FUMIGO = {0: "Hoy", 1: "Ayer", 3: "Hace 3 días", 5: "Hace 5 días", 7: "Hace 7 días o más"}       # las opciones que se ofrecen


def _rango(celda):
    """'7-9' -> (7, 9) · '7' -> (7, 7), como están impresas las celdas de la tabla."""
    a, _, b = celda.partition("-")
    return int(a), int(b or a)


def _clase(txt):
    """'>27' -> (28, 99) · '23-27' -> (23, 27) · '<3' -> (-99, 2): grados enteros, como en la fuente."""
    if txt.startswith(">"): return int(txt[1:]) + 1, 99
    if txt.startswith("<"): return -99, int(txt[1:]) - 1
    return _rango(txt)


def _leer_tabla():
    """La tabla 1 de la fuente como [(t_min, t_max, {resistencia: [unidades para 0, 1, ..., 24 horas]})]."""
    out = []
    for fila in UMBRALES["tabla"]:
        lo, hi = _clase(fila["temperatura"]); por = {}
        for r in RESISTENCIAS:
            horas = [None] * 25
            for u, celda in fila[r].items():
                a, b = _rango(celda)
                if u == "0": a = 0            # la columna de 0 unidades trae solo el máximo de horas
                for h in range(a, b + 1):
                    assert horas[h] is None, f"la tabla repite {h} h en {fila['temperatura']} {r}"
                    horas[h] = int(u)
            assert None not in horas, f"la tabla no cubre todas las horas en {fila['temperatura']} {r}"
            por[r] = horas
        out.append((lo, hi, por))
    return out


TABLA = _leer_tabla()


def unidades(horas, temp, resistencia="S"):
    """Unidades de tizón de un periodo: horas seguidas con humedad >= 90 % y temperatura promedio (°C) en esas horas."""
    t = int(np.floor(float(temp) + 0.5)); h = max(0, min(24, int(horas)))
    for lo, hi, por in TABLA:
        if lo <= t <= hi: return por[resistencia][h]
    raise ValueError(f"temperatura fuera de la tabla: {temp}")


def dia_periodo(t_utc):
    """El periodo de 12:00 a 12:00 (hora de Perú) al que pertenece una hora: se nombra por el día en que termina."""
    d = hora_lima(t_utc)
    return d.date() if d.hour < 12 else d.date() + timedelta(days=1)


def periodos(times, rh, t_c):
    """
    times: horas 'YYYYMMDDHH' en UTC · rh: humedad relativa (%) · t_c: temperatura (°C), de una celda.
    Devuelve una lista ordenada, un dict por periodo de 12:00 a 12:00:
      dia        fecha en que termina el periodo (a las 12:00)
      completo   True si están sus 24 horas
      humedas    horas seguidas con humedad >= 90 % de la racha que más unidades da (0 si no hay)
      temp       temperatura promedio de esa racha (None si no hay)
      total      horas con humedad >= 90 % en todo el periodo, seguidas o no
      u          unidades de tizón por resistencia: {"S": .., "MS": .., "MR": ..}
    """
    times = [str(x) for x in times]; rh = np.round(np.asarray(rh, float)); t_c = np.asarray(t_c, float)   # la humedad, en enteros
    momento = [datetime.strptime(x, "%Y%m%d%H") for x in times]
    grupos = {}
    for k, x in enumerate(times):
        grupos.setdefault(dia_periodo(x), []).append(k)
    out = []
    for dia in sorted(grupos):
        ix = grupos[dia]; rachas = []; actual = []
        for k in ix:                                    # rachas de horas seguidas (sin huecos) con humedad alta
            if rh[k] >= HR_ALTA and (not actual or momento[k] - momento[actual[-1]] == timedelta(hours=1)): actual.append(k)
            else:
                if actual: rachas.append(actual)
                actual = [k] if rh[k] >= HR_ALTA else []
        if actual: rachas.append(actual)
        u = {r: 0 for r in RESISTENCIAS}; mejor = None
        for racha in rachas:
            tm = float(t_c[racha].mean()); ur = {r: unidades(len(racha), tm, r) for r in RESISTENCIAS}
            for r in RESISTENCIAS: u[r] = max(u[r], ur[r])
            clave = (ur["S"], len(racha))
            if mejor is None or clave > mejor[0]: mejor = (clave, len(racha), tm)
        out.append(dict(dia=dia, completo=len(ix) == 24, humedas=mejor[1] if mejor else 0, temp=round(mejor[2], 1) if mejor else None,
                        total=int((rh[ix] >= HR_ALTA).sum()), u=u))
    return out


def dia_txt(d, hoy=None):
    """'jueves 10', o 'hoy' y 'mañana' si se da la fecha de hoy."""
    if hoy is not None:
        if d == hoy: return "hoy"
        if d == hoy + timedelta(days=1): return "mañana"
    return f"{DIAS[d.weekday()]} {d.day}"


def decidir(dias, ahora, resistencia="S", fumigo=7, relativo=True):
    """
    dias: lo que devuelve periodos() · ahora: fecha y hora de Perú · fumigo: días desde la última fumigación.
    relativo: decir "hoy" y "mañana" (pronóstico en vivo) o siempre el día (caso de una fecha pasada).

    Regla de la fuente (tabla 3): fumigar si no se ha fumigado en 5 días Y las unidades de tizón acumuladas desde la
    última fumigación pasan de 30, 35 o 40. Qasa la revisa con lo ya ocurrido y con el pronóstico (lectura del equipo):
      rojo    la regla se cumple hoy o en alguno de los próximos tres periodos
      ámbar   el pronóstico suma unidades, pero la regla todavía no se cumple
      verde   el pronóstico no suma unidades
    """
    r = resistencia if resistencia in RESISTENCIAS else "S"; fumigo = fumigo if fumigo in FUMIGO else DIAS_ATRAS
    hoy = ahora.date(); ultima = hoy - timedelta(days=fumigo); libre = ultima + timedelta(days=DIAS_MIN); umbral = ACUMULADO[r]
    fin = lambda d: datetime.combine(d["dia"], time(12))
    completos = [d for d in dias if d["completo"]]
    pasados = [d for d in completos if fin(d) <= ahora and d["dia"] > ultima]
    pron = [d for d in completos if fin(d) > ahora][:PERIODOS_PRONOSTICO]
    acum = sum(d["u"][r] for d in pasados)                      # lo acumulado hasta ahora desde la última fumigación
    nombre = lambda d: dia_txt(d, hoy if relativo else None)
    el = lambda d: nombre(d) if nombre(d) in ("hoy", "mañana") else "el " + nombre(d)
    cuenta = lambda d: d["u"][r] if d["dia"] > ultima else 0    # el periodo que termina el día de la fumigación no cuenta
    cruce, corre = None, acum
    if acum > umbral and hoy >= libre: cruce = hoy
    else:
        for d in pron:
            corre += cuenta(d)
            if corre > umbral and d["dia"] >= libre: cruce = d["dia"]; break
    suma = sum(cuenta(d) for d in pron); final = acum + suma
    humedos = sum(1 for d in pron if d["u"][r] > 0); hasta = pron[-1]["dia"] if pron else hoy
    e = dict(resistencia=r, fumigo=fumigo, umbral=umbral, acum=acum, suma=suma, final=final, humedos=humedos, n_pron=len(pron),
             hasta=hasta, hasta_txt=nombre(hasta), hasta_el=el(hasta), cruce=cruce, fumigar=None, ultima=ultima, libre=libre,
             max_humedas=max([d["humedas"] for d in pron], default=0))
    plural = lambda n, uno, varios: f"{n} {uno if n == 1 else varios}"
    if cruce is not None:
        f = max(hoy, libre)                                       # primer día en que la regla deja fumigar
        if cruce <= hoy + timedelta(days=1) and f == hoy:
            orden = "Fumiga hoy" if relativo else f"Fumiga {el(hoy)}"; limite = "hoy" if relativo else el(hoy)
        elif f == hoy:
            orden = f"Fumiga antes del {nombre(cruce)}"; limite = f"antes del {nombre(cruce)}"
        else:
            orden = f"Fumiga {el(f)}"; limite = el(f)
        ya = acum > umbral
        e.update(color="rojo", titulo="RANCHA: riesgo alto", orden=orden, fumigar=f, limite=limite,
                 dato=(f"Ya pasaste el límite: riesgo acumulado {acum} (límite {umbral})." if ya
                       else f"Humedad alta en {plural(humedos, 'día', 'días')} de los próximos {len(pron)}. Riesgo acumulado: {acum}; pasa de {umbral} {el(cruce)}."))
    elif suma > 0 or final > umbral:
        espera = final > umbral                                   # pasó el límite, pero la última fumigación es de hace menos de 5 días
        e.update(color="ambar", titulo="RANCHA: riesgo medio", orden="Revisa tus hojas", limite="hoy" if relativo else el(hoy),
                 dato=(f"Tu última fumigación todavía cuenta. Vuelve a mirar {el(libre)}." if espera
                       else f"Humedad alta en {plural(humedos, 'día', 'días')} de los próximos {len(pron)}. Riesgo acumulado: {final} de {umbral}."))
    else:
        e.update(color="verde", titulo="Sin riesgo de rancha", orden="No hace falta fumigar", limite="",
                 dato=f"Sin horas seguidas de humedad alta hasta {el(hasta)}." if pron else "No hay pronóstico completo para estos días.")
    return e


SINTOMA = "manchas pardas en los bordes y pelusa blanca por debajo"       # CIP, manual técnico del tizón tardío (2010)


def plan(e):
    """Los pasos del plan, con su plazo. Los síntomas son los del manual del CIP (Pérez y Forbes, 2010)."""
    if e["color"] == "verde": return []
    mirar = dict(clave="hojas", icono="ojo", texto=f"Revisa las hojas de abajo: {SINTOMA}", hora="Hoy")
    if e["color"] == "rojo":
        return [mirar, dict(clave="fumigar", icono="gota", texto="Fumiga tu papa con el fungicida que te indique tu técnico o tu agencia agraria", hora=e["limite"].capitalize()),
                dict(clave="volver", icono="reloj", texto="Vuelve a mirar Qasa: la lluvia fuerte lava el fungicida", hora="En 3 días")]
    return [mirar, dict(clave="alistar", icono="plan", texto="Ten a la mano el fungicida y la mochila", hora="Hoy"),
            dict(clave="volver", icono="reloj", texto="Vuelve a mirar Qasa", hora="Mañana")]


def mensaje(e, sector):
    """El aviso completo, para WhatsApp."""
    cab = f"QASA · {sector} · Rancha de la papa"
    if e["color"] == "rojo":
        return f"{cab}\n{e['titulo']}. {e['orden']}.\n{e['dato']}\nRevisa las hojas de abajo: {SINTOMA}."
    if e["color"] == "ambar":
        return f"{cab}\n{e['titulo']}. {e['orden']}: {SINTOMA}.\n{e['dato']}"
    return f"{cab}\n{e['titulo']} hasta {e['hasta_el']}. {e['orden']}."


def voz(e, sector):
    """El mismo aviso para leerlo en voz alta."""
    if e["color"] == "rojo":
        return f"{sector}. Riesgo alto de rancha en tu papa. {e['orden']}. {e['dato']} Revisa las hojas de abajo: busca {SINTOMA}."
    if e["color"] == "ambar":
        return f"{sector}. Riesgo medio de rancha en tu papa. Revisa las hojas de abajo: busca {SINTOMA}. {e['dato']}"
    return f"{sector}. Sin riesgo de rancha en tu papa por ahora. No hace falta fumigar. Vuelve a mirar en tres días."


def sms(e, sector):
    """El aviso en un solo SMS: como mucho SMS_MAX caracteres del alfabeto GSM (sin tildes). Si no cabe, pierde la última frase."""
    if e["color"] == "rojo":
        frases = ["RANCHA en papa, riesgo alto.", e["orden"] + ".", f"Humedad alta en {e['humedos']} de los proximos {e['n_pron']} dias." if e["humedos"] else "",
                  "Revisa las hojas: manchas pardas con pelusa blanca."]
    elif e["color"] == "ambar":
        frases = ["RANCHA en papa, riesgo medio.", "Revisa las hojas: manchas pardas con pelusa blanca.",
                  f"Humedad alta en {e['humedos']} de los proximos {e['n_pron']} dias." if e["humedos"] else "", "Vuelve a mirar manana."]
    else:
        frases = ["Sin riesgo de rancha en papa por ahora.", "No hace falta fumigar.", "Vuelve a mirar en 3 dias."]
    frases = [a_gsm(f) for f in frases if f]; nombre = a_gsm(sector)
    arma = lambda: f"QASA {nombre}: " + " ".join(frases)
    while len(arma()) > SMS_MAX and len(frases) > 2: frases.pop()
    while len(arma()) > SMS_MAX and len(nombre) > 8: nombre = nombre[:-1].rstrip()
    txt = arma()
    assert len(txt) <= SMS_MAX and not set(txt) - GSM7, txt
    return txt


def compacto(e, sector):
    """Lo que la interfaz necesita de una decisión."""
    return dict(c=e["color"], titulo=e["titulo"], orden=e["orden"], dato=e["dato"], limite=e["limite"], umbral=e["umbral"], acum=e["acum"],
                suma=e["suma"], final=e["final"], humedos=e["humedos"], n=e["n_pron"], maxh=e["max_humedas"], hasta=e["hasta_txt"],
                fumigar=str(e["fumigar"]) if e["fumigar"] else None, cruce=str(e["cruce"]) if e["cruce"] else None,
                plan=plan(e), sms=sms(e, sector), msg=mensaje(e, sector), voz=voz(e, sector))


def evaluar_celda(times, rh, t_c, ahora, sector, relativo=True):
    """Todo lo de una celda: sus periodos y la decisión para cada resistencia y cada respuesta de "¿cuándo fumigaste?"."""
    dias = periodos(times, rh, t_c)
    ev = {f"{r}|{f}": compacto(decidir(dias, ahora, r, f, relativo), sector) for r in RESISTENCIAS for f in FUMIGO}
    return dias, ev
