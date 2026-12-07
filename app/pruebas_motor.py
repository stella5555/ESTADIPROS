"""
Qasa · Pruebas de la capa de decisión (sin modelo, sin internet y sin la data de Kaggle).

    python app/pruebas_motor.py

Arma noches sintéticas, de templadas a muy frías y de secas a húmedas, y revisa lo que la interfaz da por hecho:
  1. el SMS cabe en un solo mensaje (160 caracteres del alfabeto GSM) en los 49 sectores, todos los perfiles y los 3 colores;
  2. el plan de acción sale solo con ámbar o rojo, y un "Ya lo hice" se guarda, se lee y se puede desmarcar;
  3. las horas de riesgo, las horas bajo 0 °C y el tipo de helada son coherentes con el semáforo;
  4. la caché en disco del GFS: se guarda cada descarga y, si Open-Meteo falla, se usa la última con su fecha.
"""
import sys
import tempfile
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
    print("Todo en orden.")


def revisar_cache():
    """Caché en disco del GFS (app/pronostico.py), con Open-Meteo simulado: descarga, red caída y copia guardada."""
    import pronostico as P

    class ModeloFalso:                                          # lo mínimo que obtener() le pide al modelo
        veces = 0
        def margen(self): return 0
        def predecir(self, X, t): ModeloFalso.veces += 1; return np.zeros((len(t), 70, 35, 4), np.float32), t
        def gfs_a_3km(self, X): return np.zeros((len(X), 70, 35, 4), np.float32)

    X = np.ones((6, 17, 13, 4), np.float32); t = np.array([f"20261207{h:02d}" for h in range(6)]); red = {"ok": True, "pedidos": 0}

    def open_meteo(**_):
        red["pedidos"] += 1
        if not red["ok"]: raise ConnectionError("sin internet")
        return X, t

    original = (P.get_gfs_forecast, P.CACHE)
    try:
        with tempfile.TemporaryDirectory() as carpeta:
            P.get_gfs_forecast, P.CACHE = open_meteo, Path(carpeta) / "cache"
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
            red["ok"] = False
            b = P.obtener(ModeloFalso(), horas=48, refresco_h=0, anterior=a)   # red caída: la copia, con su fecha
            assert b["sin_red"] and "sin internet" in b["sin_red"] and b["descargado"] == a["descargado"]
            assert np.array_equal(b["X"], X) and ModeloFalso.veces == 1        # misma copia: el modelo no se pasa otra vez
            c = P.obtener(ModeloFalso(), horas=48, refresco_h=0)               # sin "anterior" se calcula con la copia
            assert c["sin_red"] and ModeloFalso.veces == 2 and np.array_equal(c["times"], t)
            red["ok"] = True
            d = P.obtener(ModeloFalso(), horas=48, refresco_h=0, anterior=b)   # vuelve la red: descarga nueva
            assert d["sin_red"] is None and d["descargado"] >= a["descargado"] and ModeloFalso.veces == 3
    finally:
        P.get_gfs_forecast, P.CACHE = original
    print("Caché del GFS: se guarda cada descarga; con la red caída se usa la última copia y se dice de cuándo es")


if __name__ == "__main__":
    revisar()
