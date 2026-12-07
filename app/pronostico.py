"""
Qasa · Del GFS de Open-Meteo a los mapas de 3 km del modelo final.

    from pronostico import obtener
    d = obtener(modelo)                       # en vivo: GFS de hoy, próximas 48 horas
    d = obtener(modelo, fecha="2024-07-28")   # caso real: una noche pasada, con el GFS archivado en Open-Meteo

Devuelve un dict con `times` (UTC), `Y` (modelo, (H, 70, 35, 4)), `G` (GFS solo interpolado) y `X` (GFS original).

Caché en disco (la pide la Guía del participante): cada descarga del GFS de hoy se guarda en app/cache/gfs_vivo.npz
con su fecha y hora. Si Open-Meteo falla o no hay internet, se usa esa copia y el dict lo dice:
  `descargado`  cuándo se bajó de Open-Meteo el GFS que se está usando (datetime en UTC)
  `sin_red`     None si la descarga es de ahora o reciente; si se usó la copia porque falló la red, el motivo
El GFS es solo la ENTRADA del modelo: nada de esto reentrena nada.

Para probar la caché sin desconectar el equipo:  QASA_SIN_RED=1 python app/servidor.py
"""
import os
import threading
from datetime import datetime, timedelta, timezone
from pathlib import Path

import numpy as np

from gfs_forecast import get_gfs_forecast

APP = Path(__file__).resolve().parent
SALIDAS = APP / "salidas"
CACHE = Path(os.environ.get("QASA_CACHE", APP / "cache"))     # git la ignora (*.npz) · QASA_CACHE: otra carpeta para las pruebas
ESPERA_S = 90     # habiendo una copia guardada, no se espera más que esto a Open-Meteo (el script oficial reintenta varios minutos)


def _ahora():
    return datetime.now(timezone.utc).replace(tzinfo=None)


def leer_copia(ruta=None):
    """La última descarga guardada del GFS de hoy: (X, times, descargado en UTC), o None si no hay o no se puede leer."""
    ruta = Path(ruta or CACHE / "gfs_vivo.npz")
    try:
        with np.load(ruta) as z:
            X, t = z["X"], z["times"]
            cuando = datetime.fromisoformat(str(z["descargado"])) if "descargado" in z.files \
                else datetime.fromtimestamp(ruta.stat().st_mtime, timezone.utc).replace(tzinfo=None)
        return X, t, cuando
    except (OSError, ValueError, KeyError, EOFError):
        return None


def _pedir(horas, pasadas, espera_s=None):
    """Pide el GFS de hoy a Open-Meteo. Con espera_s, deja de esperar pasado ese tiempo."""
    if os.environ.get("QASA_SIN_RED"):
        raise ConnectionError("QASA_SIN_RED: se simula que Open-Meteo no responde")
    if not espera_s:
        return get_gfs_forecast(forecast_hours=horas, past_hours=pasadas)
    caja = {}

    def tarea():
        try: caja["ok"] = get_gfs_forecast(forecast_hours=horas, past_hours=pasadas)
        except Exception as ex: caja["error"] = ex      # sin internet, error de la API, respuesta incompleta...

    hilo = threading.Thread(target=tarea, daemon=True); hilo.start(); hilo.join(espera_s)
    if "ok" in caja: return caja["ok"]
    raise caja.get("error") or TimeoutError(f"Open-Meteo no respondió en {espera_s} segundos")


def gfs_vivo(horas, pasadas, refresco_h=3.0):
    """
    El GFS de hoy: (X, times, descargado, sin_red).
    Usa la copia guardada si tiene menos de refresco_h horas (para no gastar el límite de la API); si no, descarga y
    guarda. Si la descarga falla y hay una copia, devuelve la copia, por vieja que sea, con el motivo en `sin_red`.
    """
    ruta = CACHE / "gfs_vivo.npz"; copia = leer_copia(ruta)
    if copia and _ahora() - copia[2] < timedelta(hours=refresco_h):
        return (*copia, None)
    try:
        X, t = _pedir(horas, pasadas, ESPERA_S if copia else None)
    except Exception as ex:
        if not copia:
            raise RuntimeError("No hay conexión con Open-Meteo y todavía no hay una descarga guardada del pronóstico. "
                               f"Conéctate a internet una vez para bajarla. Detalle: {type(ex).__name__}") from ex
        return (*copia, f"{type(ex).__name__}: {ex}"[:200])
    cuando = _ahora().replace(microsecond=0)             # al segundo, igual que queda escrito en la copia
    CACHE.mkdir(parents=True, exist_ok=True)
    tmp = ruta.with_name("gfs_vivo.tmp.npz")             # se escribe aparte y se renombra: nunca queda una copia a medias
    np.savez_compressed(tmp, X=X, times=t, descargado=np.array(cuando.isoformat(timespec="seconds")))
    os.replace(tmp, ruta)
    return X, t, cuando, None


def obtener(modelo, fecha=None, horas=48, refresco_h=3.0, anterior=None):
    """
    anterior: el dict que devolvió la llamada previa. Si la red sigue caída y la copia es la misma, se devuelve tal
    cual (con el motivo al día) en vez de pasar otra vez el modelo.
    """
    SALIDAS.mkdir(exist_ok=True)
    m = modelo.margen()                       # horas extra para que las ventanas del modelo queden completas
    descargado, sin_red = None, None
    if fecha:                                 # noche pasada: del día anterior a dos días después
        f = datetime.strptime(str(fecha), "%Y-%m-%d"); ruta = SALIDAS / f"gfs_{f:%Y%m%d}.npz"
        if ruta.exists():
            z = np.load(ruta); X, t = z["X"], z["times"]
        else:
            X, t = get_gfs_forecast(start_date=f"{f - timedelta(days=1):%Y-%m-%d}", end_date=f"{f + timedelta(days=2):%Y-%m-%d}")
            np.savez_compressed(ruta, X=X, times=t)
        descargado = datetime.fromtimestamp(ruta.stat().st_mtime, timezone.utc).replace(tzinfo=None)
    else:                                     # en vivo: 14 horas hacia atrás para ver completa la noche en curso
        X, t, descargado, sin_red = gfs_vivo(horas + m, 14 + m, refresco_h)
        if sin_red and anterior and anterior.get("descargado") == descargado:
            return dict(anterior, sin_red=sin_red)
    Y, t = modelo.predecir(X, t); G = modelo.gfs_a_3km(X)
    s = slice(m, len(t) - m)                  # se descartan los bordes, donde la ventana no está completa
    return dict(times=np.asarray(t)[s], Y=Y[s], G=G[s], X=np.asarray(X)[s], descargado=descargado, sin_red=sin_red)
