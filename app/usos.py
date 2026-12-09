"""
Esta semana en tu chacra: cinco preguntas del agricultor contestadas con la misma predicción del modelo de Kaggle
(T, RH, U, V por hora en su zona de 3 km) y otra tabla de umbrales. El modelo no se toca.

  ¿Buena noche para chuño?              mínima de la noche y humedad
  ¿Cuándo fumigar?                      horas del día con viento suave; muestra la mejor ventana
  ¿Puedo quemar rastrojo?               viento y humedad; nunca dice "Sí" (ver respuesta_fija en la tabla)
  ¿Hielo en la carretera a la feria?    temperatura por hora
  Salir temprano a pastear              sensación térmica con el viento: qué abrigo llevar

Los umbrales, sus comentarios y sus fuentes están en app/datos/usos_umbrales.json. Donde no hay una fuente citable
verificada, la ficha lleva guia=True y la pantalla dice "Guía orientativa". Los textos no usan porcentajes ni "celda".

    import usos
    fichas = usos.fichas(lima, T, RH, V, sesgo, dia, ahora=None, perfil="papa")
"""
import json
from datetime import timedelta
from pathlib import Path

import numpy as np

import heladas as H

DATOS = Path(__file__).resolve().parent / "datos"
TABLA = json.loads((DATOS / "usos_umbrales.json").read_text(encoding="utf-8"))
FICHAS = TABLA["fichas"]
ORDEN = ["chuno", "fumigar", "quemar", "hielo", "pastear"]
ICONOS = dict(chuno="copo", fumigar="gota", quemar="fuego", hielo="camino", pastear="cria")
# Qué tanto importa cada ficha según lo que protege la chacra (se suma a la urgencia de ese día).
PESO_PERFIL = {"papa": dict(chuno=0.3), "maiz": dict(chuno=-0.3), "crias": dict(pastear=1.0, chuno=-0.5, fumigar=-0.5)}


def u(ficha, clave):
    return FICHAS[ficha]["umbrales"][clave]["valor"]


def grados(x):
    """-1.24 -> '−1.2' (con el signo menos tipográfico, como el resto de la app)."""
    t = f"{round(float(x), 1):.1f}"
    return "0.0" if t == "-0.0" else t.replace("-", "−")


def tramo(a, b):
    """Dos horas como '7 a 10 a. m.' o '11 a. m. a 2 p. m.'."""
    ta, tb = H.hora_12(a), H.hora_12(b)
    return f"{ta.split(' ')[0]} a {tb}" if (a.hour < 12) == (b.hour < 12) else f"{ta} a {tb}"


def _ficha(clave, respuesta, color, hora, detalle, peso):
    f = FICHAS[clave]
    return dict(id=clave, icono=ICONOS[clave], pregunta=f["pregunta"], respuesta=respuesta, c=color, hora=hora, detalle=detalle,
                guia=bool(f["guia_orientativa"]), fuente=f.get("fuente_pantalla", ""), peso=peso)


def _con(otro, txt):
    """'Mañana: menos viento…' cuando las fichas de día miran mañana; si no, la frase con mayúscula inicial."""
    return f"{otro}: {txt}" if otro else txt[0].upper() + txt[1:]


def _aire(rh):
    seco = u("quemar", "aire_seco_pct"); humedo = u("chuno", "aire_humedo_pct")
    return "Aire seco." if rh < seco else "Aire húmedo." if rh >= humedo else ""


def chuno(lima, Tn, RH, noche):
    if len(noche) < 10: return None
    k = min(noche, key=lambda i: Tn[i]); tmin = round(float(Tn[k]), 1)
    hiela = [i for i in noche if round(float(Tn[i]), 1) <= u("chuno", "helada_c")]
    rh = float(np.mean([RH[i] for i in (hiela or noche)])); humedo = rh >= u("chuno", "aire_humedo_pct")
    hora = f"Hiela desde las {H.hora_12(lima[hiela[0]])}" if hiela else f"Lo más frío, a las {H.hora_12(lima[k])}"
    dato = f"Mínima {grados(tmin)} °C a las {H.hora_12(lima[k])} {_aire(rh)}".strip()      # la hora ya termina en punto
    if tmin <= u("chuno", "helada_fuerte_c") and not humedo:
        return _ficha("chuno", "Sí", "verde", hora, f"{dato} Tiende la papa al caer la tarde.", 3.0)
    if hiela:
        porque = "Hiela fuerte, pero el aire está húmedo." if tmin <= u("chuno", "helada_fuerte_c") else "Helada suave: la papa congela poco."
        return _ficha("chuno", "A medias", "ambar", hora, f"{porque} {dato}", 1.5)
    return _ficha("chuno", "No", "", hora, f"Esta noche no hiela. {dato}", 0.3)


def _ventanas(lima, horas, sirve):
    """Tramos de horas seguidas que cumplen la condición."""
    out, actual = [], []
    for i in horas:
        if sirve(i) and (not actual or lima[i] - lima[actual[-1]] == timedelta(hours=1)): actual.append(i)
        else:
            if actual: out.append(actual)
            actual = [i] if sirve(i) else []
    if actual: out.append(actual)
    return out


def fumigar(lima, V, dia, otro):
    if len(dia) < 3: return None
    lo, hi = u("fumigar", "viento_min_kmh"), u("fumigar", "viento_max_kmh")
    vs = [v for v in _ventanas(lima, dia, lambda i: lo <= V[i] <= hi) if len(v) >= u("fumigar", "horas_minimas")]
    if vs:
        v = max(vs, key=lambda x: (len(x), -float(np.mean([V[i] for i in x])))); k = min(v, key=lambda i: V[i])
        vv = sorted(round(float(V[i])) for i in v)
        return _ficha("fumigar", f"De {tramo(lima[v[0]], lima[v[-1]])}", "verde",      # de la primera a la última hora buena
                      _con(otro, f"mejor hora, las {H.hora_12(lima[k])}"),
                      f"Viento suave, de {vv[0]} a {vv[-1]} km/h: no se lleva el producto. Mira también la etiqueta.", 1.0)
    k = min(dia, key=lambda i: V[i]); mucho = V[k] > hi
    return _ficha("fumigar", "Mejor no", "ambar", _con(otro, f"menos viento a las {H.hora_12(lima[k])} ({round(float(V[k]))} km/h)"),
                  "Mucho viento todo el día: se lleva el producto." if mucho else "No hay dos horas seguidas con viento suave.", 1.6)


def quemar(lima, V, RH, dia, otro):
    if len(dia) < 3: return None
    fuerte, seco = u("quemar", "viento_fuerte_kmh"), u("quemar", "aire_seco_pct")
    malas = [i for i in dia if V[i] >= fuerte and RH[i] <= seco]
    k = max(malas or dia, key=lambda i: V[i]); v = round(float(V[k]))
    consejo = "Mejor haz compost con el rastrojo."
    if malas:
        return _ficha("quemar", "No quemes hoy", "rojo", _con(otro, f"más peligro a las {H.hora_12(lima[k])}"),
                      f"Viento de {v} km/h y aire seco: el fuego corre. {consejo}", 2.2)
    return _ficha("quemar", "Mejor no", "ambar", _con(otro, f"más viento a las {H.hora_12(lima[k])} ({v} km/h)"),
                  f"El fuego se puede salir de control aunque haya poco viento. {consejo}", 0.8)


def hielo(lima, Tn, horas):
    if len(horas) < 10: return None
    k = min(horas, key=lambda i: Tn[i]); tmin = round(float(Tn[k]), 1)
    bajo = [i for i in horas if round(float(Tn[i]), 1) <= u("hielo", "helada_c")]
    sube = "Si la carretera sube, allá hace más frío."
    if bajo:
        fin = lima[bajo[-1]]; ultimo = bajo[-1] == horas[-1]
        hora = f"Hielo hasta pasadas las {H.hora_12(fin)}" if ultimo else f"Sal después de las {H.hora_12(fin + timedelta(hours=1))}"
        rato = f"a las {H.hora_12(lima[bajo[0]])}" if len(bajo) == 1 else f"de {H.hora_12(lima[bajo[0]])} a {H.hora_12(fin)}"
        return _ficha("hielo", "Sí, puede haber", "rojo", hora, f"Bajo cero {rato} (mínima {grados(tmin)} °C). Cuidado en puentes y curvas con sombra. {sube}", 2.5)
    if tmin <= u("hielo", "casi_c"):
        return _ficha("hielo", "Cuidado", "ambar", f"Lo más frío, a las {H.hora_12(lima[k])}",
                      f"Baja a {grados(tmin)} °C: en puentes y sombras la pista se enfría más que el aire. {sube}", 1.4)
    return _ficha("hielo", "No", "verde", f"Lo más frío, a las {H.hora_12(lima[k])}", f"En tu zona no baja de {grados(tmin)} °C. {sube}", 0.2)


def pastear(lima, Tn, V, temprano, manana, cuando):
    if len(temprano) < 2: return None
    st = {i: float(H.sensacion_termica(Tn[i], V[i] / 3.6)) for i in manana}
    k = min(temprano, key=lambda i: st[i]); s = round(st[k], 1); v = round(float(V[k]))
    hora = f"{cuando} a las {H.hora_12(lima[k])} se siente {grados(s)} °C"
    viento = f" Viento de {v} km/h." if v >= 5 else ""
    despues = next((i for i in manana if i > k and round(st[i], 1) > u("pastear", "riesgo_bajo_c")), None)
    menos = f" Menos frío desde las {H.hora_12(lima[despues])}" if despues is not None else ""
    if s <= u("pastear", "riesgo_moderado_c"):
        return _ficha("pastear", "Abrigo grueso", "rojo", hora, f"Varias capas, casaca que corte el viento, chullo y guantes.{viento}{menos}", 2.6)
    if s <= u("pastear", "riesgo_bajo_c"):
        return _ficha("pastear", "Abrígate bien", "ambar", hora, f"Chompa, casaca y chullo.{viento}{menos}", 1.8)
    return _ficha("pastear", "Abrigo ligero", "verde", hora, f"No se siente bajo cero.{viento}", 0.5)


def fichas(lima, T, RH, V, sesgo, dia, ahora=None, perfil="papa"):
    """
    Las cinco fichas de un día, la más relevante primero.

    lima: las horas del pronóstico en hora de Perú · T (°C), RH (%) y V (km/h): la serie de la zona de 3 km ·
    sesgo: el de la mínima nocturna medido en validación (se resta a la temperatura, como en la alerta) ·
    dia: la fecha (date) · ahora: en vivo, la hora de Perú, para no proponer horas que ya pasaron.

    Las fichas de noche (chuño, hielo) miran la noche de ese día; la de pastear, la madrugada siguiente; las de día
    (fumigar, quemar), de 6 a. m. a 6 p. m. Si hoy ya casi no queda día, las de día miran mañana y lo dicen.
    """
    Tn = np.asarray(T, float) - sesgo; sig = dia + timedelta(days=1)
    de_dia = lambda f: [i for i, x in enumerate(lima) if x.date() == f and 6 <= x.hour <= 18 and (ahora is None or x > ahora)]
    luz, otro = de_dia(dia), ""
    if len(luz) < 3 and ahora is not None and dia == ahora.date(): luz, otro = de_dia(sig), "Mañana"
    noche = [i for i, x in enumerate(lima) if (x - timedelta(hours=12)).date() == dia and (x.hour >= 18 or x.hour <= 7)]
    hasta9 = noche + [i for i, x in enumerate(lima) if x.date() == sig and 8 <= x.hour <= 9]
    manana = [i for i, x in enumerate(lima) if x.date() == sig and u("pastear", "desde_h") <= x.hour <= 10]
    temprano = [i for i in manana if lima[i].hour <= u("pastear", "hasta_h")]
    cuando = "Mañana" if ahora is not None and dia == ahora.date() else "El " + H.DIAS[sig.weekday()]
    out = [chuno(lima, Tn, RH, noche), fumigar(lima, V, luz, otro), quemar(lima, V, RH, luz, otro),
           hielo(lima, Tn, hasta9), pastear(lima, Tn, V, temprano, manana, cuando)]
    extra = PESO_PERFIL.get(perfil, {})
    out = [dict(f, peso=round(f["peso"] + extra.get(f["id"], 0), 2)) for f in out if f]
    return sorted(out, key=lambda f: (-f["peso"], ORDEN.index(f["id"])))
