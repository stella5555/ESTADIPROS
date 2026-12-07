"""
Qasa · Pruebas de la capa de decisión (sin modelo, sin internet y sin la data de Kaggle).

    python app/pruebas_motor.py

Arma noches sintéticas, de templadas a muy frías y de secas a húmedas, y revisa lo que la interfaz da por hecho:
  1. el SMS cabe en un solo mensaje (160 caracteres del alfabeto GSM) en los 49 sectores, todos los perfiles y los 3 colores;
  2. el plan de acción sale solo con ámbar o rojo, y un "Ya lo hice" se guarda, se lee y se puede desmarcar;
  3. las horas de riesgo, las horas bajo 0 °C y el tipo de helada son coherentes con el semáforo.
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
    print("Todo en orden.")


if __name__ == "__main__":
    revisar()
