"""
Qasa · Del GFS de Open-Meteo a los mapas de 3 km del modelo final.

    from pronostico import obtener
    d = obtener(modelo)                       # en vivo: GFS de hoy, próximas 48 horas
    d = obtener(modelo, fecha="2024-07-28")   # caso real: una noche pasada, con el GFS archivado en Open-Meteo

Devuelve un dict con `times` (UTC), `Y` (modelo, (H, 70, 35, 4)), `G` (GFS solo interpolado) y `X` (GFS original).
La descarga se guarda en app/salidas/ para no gastar el límite de la API: en vivo se refresca cada 3 horas.
"""
from datetime import datetime, timedelta
from pathlib import Path

import numpy as np

from gfs_forecast import get_gfs_forecast

SALIDAS = Path(__file__).resolve().parent / "salidas"


def obtener(modelo, fecha=None, horas=48, refresco_h=3.0):
    SALIDAS.mkdir(exist_ok=True)
    m = modelo.margen()                       # horas extra para que las ventanas del modelo queden completas
    if fecha:                                 # noche pasada: del día anterior a dos días después
        f = datetime.strptime(str(fecha), "%Y-%m-%d"); ruta = SALIDAS / f"gfs_{f:%Y%m%d}.npz"
        if ruta.exists():
            z = np.load(ruta); X, t = z["X"], z["times"]
        else:
            X, t = get_gfs_forecast(start_date=f"{f - timedelta(days=1):%Y-%m-%d}", end_date=f"{f + timedelta(days=2):%Y-%m-%d}")
            np.savez_compressed(ruta, X=X, times=t)
    else:                                     # en vivo: 14 horas hacia atrás para ver completa la noche en curso
        X, t = get_gfs_forecast(forecast_hours=horas + m, past_hours=14 + m, cache_path=str(SALIDAS / "gfs_vivo.npz"), cache_max_age_h=refresco_h)
    Y, t = modelo.predecir(X, t); G = modelo.gfs_a_3km(X)
    s = slice(m, len(t) - m)                  # se descartan los bordes, donde la ventana no está completa
    return dict(times=np.asarray(t)[s], Y=Y[s], G=G[s], X=np.asarray(X)[s], descargado=datetime.now())
