"""
Qasa · Pruebas de la capa de decisión (sin modelo, sin internet y sin la data de Kaggle).

    python app/pruebas_motor.py

Arma noches sintéticas, de templadas a muy frías y de secas a húmedas, y revisa lo que la interfaz da por hecho:
  1. el SMS cabe en un solo mensaje (160 caracteres del alfabeto GSM) en los 49 sectores, todos los perfiles y los 3 colores;
  2. el plan de acción sale solo con ámbar o rojo, y un "Ya lo hice" se guarda, se lee y se puede desmarcar;
  3. las horas de riesgo, las horas bajo 0 °C y el tipo de helada son coherentes con el semáforo;
  4. la caché en disco del GFS: se guarda cada descarga y, si Open-Meteo falla, se usa la última con su fecha; y el
     pronóstico ya calculado también queda en disco, para abrir al instante sin pasar el modelo otra vez;
  5. la rancha de la papa: la tabla de unidades de tizón se lee como está en la fuente, la regla de fumigar se cumple
     cuando toca y el SMS cabe en un solo mensaje.
"""
import sys
import tempfile
from datetime import datetime, timedelta
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import heladas as H

SECTORES = H.cargar_sectores()
COMBOS = [(p, f) for p, d in H.PERFILES.items() for f in d["fases"]]
# 2024-07-28 23 UTC = 6 p. m. en Perú. 14 horas: de las 6 p. m. a las 7 a. m.
TIMES = np.array([2024072823] + [2024072900 + h for h in range(13)])
IDX = np.arange(len(TIMES))


def noche(tmin, rh, viento):
    """Mapas (14, 70, 35, 4) con la misma noche en todas las celdas: baja hasta tmin a las 5 a. m. y sube al amanecer."""
    curva = np.array([8, 7, 6, 5, 4, 3, 2.2, 1.5, 1, 0.5, 0.2, 0, 0.1, 2.5]) + tmin
    Y = np.zeros((len(TIMES), 70, 35, 4), dtype=np.float32)
    Y[..., 0] = rh; Y[..., 1] = curva[:, None, None] + 273.15; Y[..., 2] = viento; Y[..., 3] = 0.0
    return Y, Y + np.array([0, 2.0, 0, 0], dtype=np.float32)      # el "GFS" de mentira, 2 °C más cálido


def revisar():
    vistos, abreviados, largo_max, peor = set(), set(), 0, ""
    for tmin in (-9, -4, -2, -1, 0, 0.6, 1.2, 1.8, 2.5, 4, 8):
        for rh, viento in ((25, 1.0), (60, 4.0), (97, 8.0)):
            Y, G = noche(tmin, rh, viento)
            for s in SECTORES:
                for p, f in COMBOS:
                    e = H.evaluar(Y, G, TIMES, IDX, s, p, f); tipo = H.PERFILES[p]["tipo"]
                    vistos.add((tipo, e["color"]))
                    for idioma in ("es", "qu"):
                        t = H.sms(e, idioma)
                        assert len(t) <= H.SMS_MAX, (len(t), t)
                        assert not set(t) - H.GSM7, (sorted(set(t) - H.GSM7), t)
                        entero = t.startswith(f"QASA {H.a_gsm(s['sector'])}: ")
                        assert t.endswith(".") and t.startswith(f"QASA {H.a_gsm(s['sector'])[:8]}"), t      # sin cortes a media frase
                        assert entero or idioma == "qu", t          # en español el nombre del sector siempre va completo
                        if not entero: abreviados.add(s["sector"])
                        if len(t) > largo_max: largo_max, peor = len(t), t
                    pasos = H.plan(e)
                    assert bool(pasos) == (e["color"] != "verde"), (e["color"], pasos)
                    assert all(x["hora"] for x in pasos)
                    if e["color"] == "verde":
                        assert e["horas_riesgo"] == 0
                    else:
                        assert e["inicio"] <= e["fin"]
                    if e["color"] != "verde":                   # una alerta nunca muestra "0 horas de riesgo"
                        assert e["horas_riesgo"] >= 1
                    assert 0 <= e["horas_bajo_0"] <= len(IDX)
                    assert (e["horas_bajo_0"] > 0) == (round(e["tmin"], 1) <= 0)
                    if tipo == "cultivo" and e["color"] != "verde":
                        assert e["tipo_helada"] in ("blanca", "negra"), e["tipo_helada"]
    print("SMS en quechua que abrevian el nombre del sector para caber:", ", ".join(sorted(abreviados)) or "ninguno")
    assert vistos == {(t, c) for t in ("cultivo", "ganado") for c in ("rojo", "ambar", "verde")}, vistos
    print(f"SMS: ningún mensaje pasa de {H.SMS_MAX} caracteres. El más largo tiene {largo_max}:\n  {peor}")

    # Tipo de helada: la misma noche fría, con aire seco o con aire húmedo.
    seca = H.tipo_helada(-1.0, 40)[0]; humeda = H.tipo_helada(-1.0, 97)[0]; tibia = H.tipo_helada(6.0, 97)[0]
    assert (seca, humeda, tibia) == ("negra", "blanca", ""), (seca, humeda, tibia)
    assert abs(H.punto_escarcha(0.0, 100)) < 0.05               # aire saturado a 0 °C: la escarcha aparece a 0 °C
    print(f"Tipo de helada: aire seco -> {seca} · aire húmedo -> {humeda} · noche templada -> sin helada")

    # "Ya lo hice": se guarda, se lee, se desmarca y no acepta prácticas que no son del plan.
    Y, G = noche(-4, 40, 3.0); s = SECTORES[0]; e = H.evaluar(Y, G, TIMES, IDX, s, "papa", "floracion")
    with tempfile.TemporaryDirectory() as carpeta:
        ruta = Path(carpeta) / "acciones.csv"
        H.guardar_accion(e, "2024-07-28", "riego", ruta=ruta); H.guardar_accion(e, "2024-07-28", "cobertura", ruta=ruta)
        assert [a["accion"] for a in H.leer_acciones(ruta)] == ["riego", "cobertura"]
        H.guardar_accion(e, "2024-07-28", "riego", hecho=False, ruta=ruta)
        assert [a["accion"] for a in H.leer_acciones(ruta)] == ["cobertura"]
        try:
            H.guardar_accion(e, "2024-07-28", "cobertizo", ruta=ruta)
            raise AssertionError("aceptó una práctica que no es del plan de papa")
        except ValueError:
            pass
    print('"Ya lo hice": se guarda, se desmarca y rechaza prácticas de otro plan')
    revisar_cache()
    revisar_rancha()
    revisar_usos()
    revisar_cosas()
    print("Todo en orden.")


def revisar_cache():
    """Caché en disco del GFS (app/pronostico.py), con Open-Meteo simulado: descarga, red caída y copia guardada."""
    import pronostico as P

    class ModeloFalso:                                          # lo mínimo que obtener() le pide al modelo
        veces = 0; nombre = "modelo falso"
        def margen(self): return 0
        def predecir(self, X, t, margen=0): ModeloFalso.veces += 1; return np.zeros((len(t), 70, 35, 4), np.float32), t
        def gfs_a_3km(self, X): return np.zeros((len(X), 70, 35, 4), np.float32)

    reloj = {"t": datetime(2026, 12, 7, 18, 0, 0)}              # la hora la pone la prueba: dos descargas nunca caen en el mismo segundo
    # Open-Meteo simulado: de 14 horas atrás a 48 adelante, como se le pide.
    t = np.array([f"{reloj['t'] + timedelta(hours=h):%Y%m%d%H}" for h in range(-14, 48)]); X = np.ones((len(t), 17, 13, 4), np.float32)
    red = {"ok": True, "pedidos": 0}

    def open_meteo(**_):
        red["pedidos"] += 1
        if not red["ok"]: raise ConnectionError("sin internet")
        return X, t

    original = (P.get_gfs_forecast, P.CACHE, P._ahora)
    try:
        with tempfile.TemporaryDirectory() as carpeta:
            P.get_gfs_forecast, P.CACHE, P._ahora = open_meteo, Path(carpeta) / "cache", lambda: reloj["t"]
            red["ok"] = False
            try:
                P.gfs_vivo(48, 14); raise AssertionError("sin red y sin copia guardada debe avisar, no inventar un pronóstico")
            except RuntimeError as ex:
                assert "descarga guardada" in str(ex), ex
            red["ok"] = True
            a = P.obtener(ModeloFalso(), horas=48)              # primera descarga: se guarda con su fecha y hora
            assert a["sin_red"] is None and (P.CACHE / "gfs_vivo.npz").exists()
            assert P.leer_copia()[2] == a["descargado"]
            pedidos = red["pedidos"]; P.gfs_vivo(48, 14)        # copia reciente: no se vuelve a pedir a la API
            assert red["pedidos"] == pedidos
            P.gfs_vivo(96, 14)                                  # pero si se piden más horas de las que trae, sí se pide otra vez
            assert red["pedidos"] == pedidos + 1
            # Lo calculado también queda en disco con la huella del modelo: con eso la app abre al instante la próxima vez.
            g = P.leer_hecho(None, "modelo falso")
            assert g is not None and g["descargado"] == a["descargado"] and g["Y"].shape == a["Y"].shape and np.array_equal(g["times"], t)
            assert P.leer_hecho(None, "otro modelo") is None                   # lo calculó otro modelo: no vale
            a2 = P.obtener(ModeloFalso(), horas=48)                            # misma descarga y mismo modelo: no se calcula otra vez
            assert ModeloFalso.veces == 1 and a2["descargado"] == a["descargado"] and a2["sin_red"] is None
            red["ok"] = False
            b = P.obtener(ModeloFalso(), horas=48, refresco_h=0, anterior=a)   # red caída: la copia, con su fecha
            assert b["sin_red"] and "sin internet" in b["sin_red"] and b["descargado"] == a["descargado"]
            assert np.array_equal(b["X"], X) and ModeloFalso.veces == 1        # misma copia: el modelo no se pasa otra vez
            c = P.obtener(ModeloFalso(), horas=48, refresco_h=0)               # sin "anterior" sale de lo guardado, con el aviso de la red
            assert c["sin_red"] and ModeloFalso.veces == 1 and np.array_equal(c["times"], t)
            (P.CACHE / "pronostico_vivo.npz").unlink()
            c2 = P.obtener(ModeloFalso(), horas=48, refresco_h=0)              # y sin nada calculado, se calcula con la copia del GFS
            assert c2["sin_red"] and ModeloFalso.veces == 2 and np.array_equal(c2["times"], t)
            red["ok"] = True; reloj["t"] += timedelta(hours=1)
            d = P.obtener(ModeloFalso(), horas=48, refresco_h=0, anterior=b)   # vuelve la red: descarga nueva y se calcula con ella
            assert d["sin_red"] is None and d["descargado"] > a["descargado"] and ModeloFalso.veces == 3
            assert P.leer_hecho(None, "modelo falso")["descargado"] == d["descargado"]
    finally:
        P.get_gfs_forecast, P.CACHE, P._ahora = original
    print("Caché del GFS: se guarda cada descarga; con la red caída se usa la última copia y se dice de cuándo es")
    print("Pronóstico calculado: queda en disco con la huella del modelo y no se calcula otra vez con la misma descarga")


def revisar_rancha():
    """Rancha de la papa (app/rancha.py): tabla de Fry et al. (1983), periodos de 12:00 a 12:00, regla de decisión y SMS."""
    from datetime import datetime, timedelta
    import rancha as R

    # 1. La tabla, celda por celda, como está impresa en la fuente (se escribe aquí otra vez, aparte del JSON).
    fuente = {
        ">27":   {"S": "24", "MS": "24", "MR": "24"},
        "23-27": {"S": "6 7-9 10-12 13-15 16-18 19-24", "MS": "9 10-18 19-24", "MR": "15 16-24"},
        "13-22": {"S": "6 - - - - 7-9 10-12 13-24", "MS": "6 7 8 9 10 11-12 13-24", "MR": "6 7 8 9 10-12 13-24"},
        "8-12":  {"S": "6 7 8-9 10 11-12 13-15 16-24", "MS": "6 7-9 10-12 13-15 16-18 19-24", "MR": "9 10-12 13-15 16-24"},
        "3-7":   {"S": "9 10-12 13-15 16-18 19-24", "MS": "12 13-24", "MR": "18 19-24"},
        "<3":    {"S": "24", "MS": "24", "MR": "24"},
    }
    grados = {">27": [28, 30, 35], "23-27": [23, 25, 27], "13-22": [13, 18, 22], "8-12": [8, 10, 12], "3-7": [3, 5, 7], "<3": [2, 0, -5]}
    celdas = 0
    for clase, por in fuente.items():
        for r, texto in por.items():
            espera = {}
            for u, celda in enumerate(texto.split()):
                if celda == "-": continue
                a, _, b = celda.partition("-"); a, b = int(a), int(b or a)
                for h in range(0 if u == 0 else a, b + 1): espera[h] = u
                celdas += 1
            assert sorted(espera) == list(range(25)), (clase, r)
            for g in grados[clase]:
                for h in range(25):
                    assert R.unidades(h, g, r) == espera[h], (clase, r, g, h, R.unidades(h, g, r), espera[h])
    assert R.unidades(12, 22.4, "S") == 6 and R.unidades(12, 22.6, "S") == 2      # el promedio se redondea al grado entero
    assert R.unidades(24, 2.4, "S") == 0 and R.unidades(24, 2.6, "S") == 4
    assert max(R.unidades(h, g, r) for h in range(25) for g in range(-5, 36) for r in R.RESISTENCIAS) == 7
    assert R.ACUMULADO == {"S": 30, "MS": 35, "MR": 40} and R.DIAS_MIN == 5 and R.HR_ALTA == 90

    # 2. Periodos de 12:00 a 12:00 (hora de Perú). 10 días de horas, del 1 al 10 de diciembre de 2026.
    ini = datetime(2026, 12, 1, 17)                                  # 17 UTC = 12:00 en Perú
    times = [f"{ini + timedelta(hours=h):%Y%m%d%H}" for h in range(240)]

    def serie(humedas_por_dia, temp=10.0):
        """Cada día: tantas horas seguidas de humedad 95 % desde las 6 p. m.; el resto, 60 %."""
        rh = np.full(240, 60.0)
        for d, n in enumerate(humedas_por_dia): rh[d * 24 + 6: d * 24 + 6 + n] = 95.0
        return rh, np.full(240, temp)

    rh, tc = serie([16] * 10)                                        # 16 h a 10 °C: 6 unidades (S), 4 (MS), 3 (MR) cada día
    dias = R.periodos(times, rh, tc)
    assert len(dias) == 10 and all(d["completo"] and d["humedas"] == 16 and d["u"] == {"S": 6, "MS": 4, "MR": 3} for d in dias), dias[0]
    assert str(dias[0]["dia"]) == "2026-12-02" and dias[0]["temp"] == 10.0
    rh2 = rh.copy(); rh2[8] = 89.4; rh2[30 + 5] = 89.6                # 89,4 % corta la racha; 89,6 % se redondea a 90 y cuenta
    d2 = R.periodos(times, rh2, tc)
    assert d2[0]["humedas"] == 13 and d2[0]["total"] == 15 and d2[1]["humedas"] == 16, (d2[0], d2[1])
    assert not R.periodos(times[:30], rh[:30], tc[:30])[1]["completo"]      # un periodo sin sus 24 horas no decide nada

    # 3. La regla: más de 30 unidades acumuladas desde la última fumigación Y 5 días o más sin fumigar.
    ahora = datetime(2026, 12, 8, 6)                                 # martes 8, 6 a. m.: pasados, los periodos del 2 al 7
    e = R.decidir(dias, ahora, "S", 7)                               # cuentan del 2 al 7: 36 unidades, ya pasó de 30
    assert e["color"] == "rojo" and e["orden"] == "Fumiga hoy" and e["acum"] == 36 and e["umbral"] == 30, e
    e = R.decidir(dias, ahora, "S", 5)                               # cuentan del 4 al 7: 24; el 8 llega a 30 (no pasa); el 9, a 36
    assert e["color"] == "rojo" and e["acum"] == 24 and str(e["cruce"]) == "2026-12-09" and e["orden"] == "Fumiga hoy", e
    e = R.decidir(dias, ahora, "S", 3)                               # del 6 al 10 suman 30: no pasa de 30 en el pronóstico
    assert e["color"] == "ambar" and e["acum"] == 12 and e["final"] == 30, e
    e = R.decidir(dias, ahora, "S", 1)                               # fumigó ayer: aunque sume, no toca antes de 5 días
    assert e["color"] == "ambar" and e["fumigar"] is None, e
    e = R.decidir(dias, ahora, "MR", 7)                              # resistente: 18 + 9 = 27 de 40
    assert e["color"] == "ambar" and e["final"] == 27 and e["umbral"] == 40, e
    rh3, _ = serie([16] * 4 + [0, 0, 16, 16, 16, 16])                # 4 días húmedos, dos secos y otra vez húmedos
    e = R.decidir(R.periodos(times, rh3, tc), datetime(2026, 12, 7, 13), "S", 7)   # lunes 7, 1 p. m.: lleva 24; el 8 llega a 30 y el 9 pasa
    assert e["color"] == "rojo" and e["acum"] == 24 and str(e["cruce"]) == "2026-12-09" and e["orden"] == "Fumiga antes del miércoles 9", e
    e = R.decidir(R.periodos(times, rh3, tc), datetime(2026, 12, 8, 13), "S", 7)   # un día después: mañana pasa el límite
    assert e["color"] == "rojo" and e["acum"] == 30 and e["orden"] == "Fumiga hoy" and "mañana" in e["dato"], e
    seco = R.decidir(R.periodos(times, *serie([0] * 10)), ahora, "S", 7)
    assert seco["color"] == "verde" and seco["acum"] == 0 and not R.plan(seco), seco
    frio = R.decidir(R.periodos(times, *serie([24] * 10, temp=1.0)), ahora, "S", 7)     # muy húmedo pero bajo 3 °C: 0 unidades
    assert frio["color"] == "verde", frio
    caso = R.decidir(dias, ahora, "S", 7, relativo=False)            # en una fecha pasada no se dice "hoy"
    assert caso["orden"] == "Fumiga el martes 8", caso

    # 4. SMS, plan y textos en todos los sectores y todas las combinaciones.
    vistos, largo, peor = set(), 0, ""
    for horas in ([0] * 10, [8] * 10, [16] * 10, [16] * 5 + [0] * 5, [0] * 6 + [12] * 4):
        dd = R.periodos(times, *serie(horas))
        for r in R.RESISTENCIAS:
            for f in R.FUMIGO:
                e = R.decidir(dd, ahora, r, f); vistos.add(e["color"])
                assert bool(R.plan(e)) == (e["color"] != "verde")
                assert (e["fumigar"] is not None) == (e["color"] == "rojo")
                for s in SECTORES + [dict(sector="A 12 km de Chavín de Huántar")]:
                    t = R.sms(e, s["sector"])
                    assert len(t) <= H.SMS_MAX and not set(t) - H.GSM7 and t.endswith("."), t
                    if len(t) > largo: largo, peor = len(t), t
                    c = R.compacto(e, s["sector"]); assert c["voz"] and c["msg"] and c["orden"]
    assert vistos == {"rojo", "ambar", "verde"}, vistos
    print(f"Rancha: {celdas} celdas de la tabla de Fry et al. (1983) leídas como en la fuente; la regla de fumigar y el semáforo, coherentes.")
    print(f"Rancha: ningún SMS pasa de {H.SMS_MAX} caracteres. El más largo tiene {largo}:\n  {peor}")


def revisar_usos():
    """Esta semana en tu chacra: las cinco fichas salen completas, en palabras simples y con la tabla de usos_umbrales.json."""
    import usos as US
    lima = [datetime(2024, 7, 28) + timedelta(hours=h) for h in range(72)]
    dia = lima[0].date(); hora = np.array([x.hour for x in lima])
    def caso(tmin, viento, rh, perfil="papa", ahora=None):
        T = tmin + 9 + 9 * np.cos((hora - 15) / 24 * 2 * np.pi)          # mínima hacia las 3 a. m., máxima a las 3 p. m.
        fs = US.fichas(lima, T, np.full(72, float(rh)), np.full(72, float(viento)), 0.0, dia, ahora=ahora, perfil=perfil)
        assert [f["id"] for f in sorted(fs, key=lambda f: US.ORDEN.index(f["id"]))] == US.ORDEN, [f["id"] for f in fs]
        assert [f["peso"] for f in fs] == sorted((f["peso"] for f in fs), reverse=True), "la más relevante va primero"
        for f in fs:
            texto = " ".join((f["pregunta"], f["respuesta"], f["hora"], f["detalle"]))
            assert f["respuesta"] and f["detalle"] and ("a. m." in f["hora"] or "p. m." in f["hora"]), f
            assert "%" not in texto and "celda" not in texto.lower() and "helada negra" not in texto.lower(), texto
            assert f["guia"] == US.FICHAS[f["id"]]["guia_orientativa"] and (f["guia"] or f["fuente"]), f
            assert len(f["respuesta"]) <= 24, f["respuesta"]
            assert ".." not in texto, texto
        return {f["id"]: f for f in fs}
    n = 0
    for tmin in (-9, -5.5, -3, -0.4, 0.6, 1.5, 4, 9):
        for viento in (0, 3, 9, 14, 18, 30):
            for rh in (20, 55, 90):
                for perfil in ("papa", "maiz", "crias"):
                    f = caso(tmin, viento, rh, perfil); n += 1
                    assert not f["quemar"]["respuesta"].lower().startswith("sí"), "quemar rastrojo nunca dice Sí"
                    assert (f["quemar"]["c"] == "rojo") == (viento >= US.u("quemar", "viento_fuerte_kmh") and rh <= US.u("quemar", "aire_seco_pct"))
                    assert (f["fumigar"]["c"] == "verde") == (US.u("fumigar", "viento_min_kmh") <= viento <= US.u("fumigar", "viento_max_kmh"))
                    assert (f["hielo"]["c"] == "rojo") == (tmin <= 0) and (f["hielo"]["c"] == "verde") == (tmin > US.u("hielo", "casi_c"))
                    assert (f["chuno"]["respuesta"] == "Sí") == (tmin <= US.u("chuno", "helada_fuerte_c") and rh < US.u("chuno", "aire_humedo_pct"))
                    assert (f["chuno"]["respuesta"] == "No") == (tmin > 0)
    f = caso(-3, 6, 30, ahora=datetime(2024, 7, 28, 17, 30))               # en vivo y ya casi de noche: las fichas de día miran mañana
    assert f["fumigar"]["hora"].startswith("Mañana: ") and f["quemar"]["hora"].startswith("Mañana: "), (f["fumigar"]["hora"], f["quemar"]["hora"])
    assert f["pastear"]["hora"].startswith("Mañana a las "), f["pastear"]["hora"]
    sin_fuente = [k for k, v in US.FICHAS.items() if v["guia_orientativa"]]
    print(f"Esta semana en tu chacra: {n} combinaciones, 5 fichas cada una, sin porcentajes; guía orientativa en: {', '.join(sin_fuente)}.")


def _derivar_como_la_interfaz(b, item, fase):
    """La misma cuenta que derivar() de app/web/qasa.js, con las cifras redondeadas como llegan a la interfaz."""
    from math import erf, sqrt
    it = H.ITEMS[item]; f = it["fases"][fase]; margen = H.MARGEN_HOJA[it["tipo"]]
    sg = round(float(b["sigma"]), 3); v = round(b["valor_min"], 2); umbral = f["critico"] + margen
    serie = [round(float(x), 1) for x in (b["serie_st"] if it["tipo"] == "ganado" else b["serie_T"])]
    pr = lambda x: 0.5 * (1 + erf((umbral - x) / sg / sqrt(2)))
    p = pr(v); c = "rojo" if p >= H.P_ROJO else "ambar" if p >= H.P_AMBAR else "verde"
    corte = umbral + (sg if c == "ambar" else 0); bajo = [k for k, x in enumerate(serie) if x <= corte]
    k = bajo[0] if bajo else int(np.argmin(serie)); h = b["horas"][k].hour; h = h + 24 if h < 12 else h
    return c, p, min(max(h - 2, 17), 21), any(abs(x - corte) <= 0.051 for x in serie)   # último: una hora justo en el corte


def revisar_cosas():
    """La tabla de cultivos y animales (app/datos/umbrales_chacra.json) y la cuenta que hace la interfaz con ella."""
    svg = (Path(__file__).resolve().parent / "web" / "iconos.svg").read_text(encoding="utf-8")
    assert set(H.ITEMS) == {"papa", "maiz", "habas", "cebada", "quinua", "oca", "alpaca", "oveja", "vaca", "cuy"}, sorted(H.ITEMS)
    for k, it in H.ITEMS.items():
        assert it["tipo"] in ("cultivo", "ganado") and f'id="i-{it["icono"]}"' in svg, (k, it["icono"])
        assert it["guia_orientativa"] or it["fuente"], f"{k}: sin fuente y sin la marca de guía orientativa"
        assert it["fuente"] or it["guia_orientativa"], k
        assert it["accion_rojo"] and it["accion_ambar"] and it["tu"], k
        fases = {"germinacion", "floracion", "fructificacion"} if it["tipo"] == "cultivo" else {"recien_nacidas", "destetadas"}
        assert set(it["fases"]) == fases, (k, sorted(it["fases"]))
        assert all(f["fuerte"] < f["critico"] for f in it["fases"].values()), k
        if it["base"]:      # papa, maíz, alpacas y ovejas usan la alerta del servidor: los números deben ser los mismos
            b = H.PERFILES[it["base"]]["fases"]
            assert all((b[f]["critico"], b[f]["fuerte"]) == (x["critico"], x["fuerte"]) for f, x in it["fases"].items()), k
    sin_fuente = sorted(k for k, it in H.ITEMS.items() if it["guia_orientativa"])
    # La interfaz evalúa habas, cebada, quinua, oca, vacas y cuyes con la serie de la alerta base y su propio umbral: debe dar
    # el mismo color y la misma hora límite que el servidor (H.evaluar), salvo en el borde exacto de un color (redondeo).
    n = dist = borde = 0
    for tmin in (-9, -6, -4, -3, -2, -1, 0, 0.6, 1.2, 2.5, 4, 8):
        for rh, viento in ((25, 1.0), (97, 8.0)):
            Y, G = noche(tmin, rh, viento)
            for s in SECTORES[::7]:
                bases = {t: H.evaluar(Y, G, TIMES, IDX, s, *H.BASES and ({"cultivo": ("papa", "floracion"), "ganado": ("crias", "recien_nacidas")}[t])) for t in ("cultivo", "ganado")}
                for k, it in H.ITEMS.items():
                    if it["base"]: continue
                    for fase in it["fases"]:
                        e = H.evaluar(Y, G, TIMES, IDX, s, k, fase); c, p, hl, justo = _derivar_como_la_interfaz(bases[it["tipo"]], k, fase); n += 1
                        if c != e["color"] or hl != e["limite"].hour:
                            cerca = min(abs(p - H.P_ROJO), abs(p - H.P_AMBAR)) < 0.02 or (c == e["color"] and justo)
                            assert cerca, (k, fase, tmin, rh, c, e["color"], hl, e["limite"].hour, p)
                            borde += 1
                        dist += 1
    # Bitácoras del municipio: estado de los avisos y alertas enviadas (la última fila manda).
    with tempfile.TemporaryDirectory() as tmp:
        r1, r2 = Path(tmp) / "estados.csv", Path(tmp) / "alertas.csv"
        H.guardar_estado("2024-07-28", "a|Chacas", "verificado", ruta=r1); H.guardar_estado("2024-07-28", "a|Chacas", "en_camino", ruta=r1)
        assert H.leer_estados("2024-07-28", ruta=r1) == {"a|Chacas": "en_camino"}
        try: H.guardar_estado("2024-07-28", "a|Chacas", "inventado", ruta=r1); raise AssertionError("aceptó un estado inventado")
        except ValueError: pass
        H.guardar_alerta("2024-07-28", ["Chacas", "Carpa"], ruta=r2)
        assert H.leer_alertas("2024-07-28", ruta=r2)[0]["sectores"] == ["Chacas", "Carpa"]
    print(f"Qué siembras o crías: {len(H.ITEMS)} cultivos y animales con su fuente o la marca 'guía orientativa' ({', '.join(sin_fuente)});"
          f" la cuenta de la interfaz coincide con el servidor en {dist - borde} de {dist} casos ({borde} en el borde de un color o de una hora, por el redondeo a 0.1 °C).")


if __name__ == "__main__":
    revisar()
