"""
Qasa · Escudo contra Heladas · Interfaz (Streamlit).

    streamlit run app/app.py

GFS de Open-Meteo -> modelo final de Kaggle (app/modelo_final.py) -> capa de decisión (app/heladas.py) -> dos vistas:
  1. Agricultor o ganadero: ¿protejo esta noche y antes de qué hora?
  2. Municipio o Defensa Civil: ¿a qué sectores mando ayuda primero?
"""
import os
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import streamlit as st

import heladas as H
from modelo_final import ModeloFinal
from pronostico import obtener

RAIZ = Path(__file__).resolve().parent.parent
CONFIG = Path(os.environ.get("QASA_MODELO", RAIZ / "models" / "modelo_final.json"))
if not CONFIG.exists(): CONFIG = RAIZ / "models" / "modelo_E11.json"
CASO_REAL = date(2024, 7, 28)

st.set_page_config(page_title="Qasa · Escudo contra Heladas", page_icon="❄️", layout="wide")


@st.cache_resource(show_spinner="Cargando el modelo (la primera vez tarda alrededor de 1 minuto)...")
def cargar_modelo():
    return ModeloFinal(CONFIG, avisar=lambda *_: None)


@st.cache_data(ttl=3 * 3600, show_spinner="Descargando el GFS y corriendo el modelo...")
def cargar_pronostico(fecha):
    d = obtener(cargar_modelo(), fecha=fecha)
    return {k: d[k] for k in ("times", "Y", "G", "descargado")}


def ahora_lima():
    return datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(hours=5)


def nombre_noche(d):
    return f"{H.DIAS[d.weekday()]} {d.day}/{d.month}"


def tarjeta(e, texto):
    st.markdown(
        f"""<div style="background:{H.COLORES[e['color']]};color:white;padding:1.1rem 1.4rem;border-radius:14px;margin-bottom:0.6rem">
        <div style="font-size:0.95rem;letter-spacing:0.06em;opacity:0.9">{H.ETIQUETA[e['color']]}</div>
        <div style="font-size:1.45rem;font-weight:700;line-height:1.25;margin-top:0.2rem">{texto}</div></div>""",
        unsafe_allow_html=True)


def grafico_noche(e, perfil):
    fig, ax = plt.subplots(figsize=(7, 3.1), constrained_layout=True)
    x = np.arange(len(e["horas"])); serie = e["serie_st"] if perfil["variable"] == "sensacion" else e["serie_T"]
    ax.fill_between(x, serie - e["sigma"], serie + e["sigma"], color="#1f6fb2", alpha=0.15, linewidth=0)
    ax.plot(x, serie, color="#1f6fb2", lw=2.4, label="Nuestro modelo (3 km)" + (" · sensación térmica" if perfil["variable"] == "sensacion" else ""))
    if perfil["variable"] == "sensacion": ax.plot(x, e["serie_T"], color="#1f6fb2", lw=1.2, ls=":", label="Nuestro modelo · temperatura")
    ax.plot(x, e["serie_gfs"], color="#888888", lw=1.6, ls="--", label="GFS solo (27 km)")
    ax.axhline(e["umbral"], color=H.COLORES["rojo"], lw=1.4)
    ax.text(x[-1], e["umbral"], " umbral de daño", color=H.COLORES["rojo"], va="bottom", ha="right", fontsize=8)
    ax.set_xticks(x[::2]); ax.set_xticklabels([H.hora_12(h).replace(" a. m.", " am").replace(" p. m.", " pm") for h in e["horas"]][::2], fontsize=8)
    ax.set_ylabel("°C"); ax.grid(alpha=0.25); ax.legend(fontsize=8, frameon=False)
    for s in ("top", "right"): ax.spines[s].set_visible(False)
    return fig


def mapa(campo, static, rank, titulo, vmin, vmax):
    lats, lons = static["wrf_lats"], static["wrf_lons"]; ext = [lons.min(), lons.max(), lats.min(), lats.max()]
    fig, ax = plt.subplots(figsize=(4.2, 7), constrained_layout=True)
    im = ax.imshow(campo, origin="lower", extent=ext, cmap="RdYlBu_r", vmin=vmin, vmax=vmax, aspect="auto")   # fila 0 = sur
    ax.contour(np.linspace(ext[0], ext[1], campo.shape[1]), np.linspace(ext[2], ext[3], campo.shape[0]), campo, levels=[0], colors="k", linewidths=0.8)
    sect = {s["sector"]: s for s in H.cargar_sectores()}
    for e in rank:
        s = sect[e["sector"]]
        ax.plot(s["lon"], s["lat"], "o", ms=6, mfc=H.COLORES[e["color"]], mec="white", mew=0.8)
    for e in [r for r in rank if r["color"] == "rojo"][:6]:
        s = sect[e["sector"]]; ax.annotate(e["sector"], (s["lon"], s["lat"]), xytext=(4, 4), textcoords="offset points", fontsize=7, weight="bold")
    ax.set_title(titulo, fontsize=10); ax.set_xlabel("Longitud"); ax.set_ylabel("Latitud")
    fig.colorbar(im, ax=ax, shrink=0.6, label="Temperatura mínima de la noche (°C)")
    return fig


# ---------------------------------------------------------------------------
# Barra lateral: modo y vista
# ---------------------------------------------------------------------------
with st.sidebar:
    st.markdown("## ❄️ Qasa\n**Escudo contra Heladas** · ESTADIPROS")
    st.caption("“Qasa” es “helada” en quechua.")
    vista = st.radio("Vista", ["Agricultor o ganadero", "Municipio o Defensa Civil", "Cómo funciona"])
    modo = st.radio("Datos", ["En vivo (GFS de hoy)", "Caso real (julio de 2024)"])
    fecha = None
    if modo.startswith("Caso"):
        fecha = st.date_input("Noche del", CASO_REAL, min_value=date(2024, 7, 3), max_value=date(2024, 8, 2), format="DD/MM/YYYY")

modelo = cargar_modelo()
d = cargar_pronostico(str(fecha) if fecha else None)
Y, G, times = d["Y"], d["G"], d["times"]
NOCHES = H.noches(times)
SECTORES = H.cargar_sectores()
static = modelo.static

if fecha:
    noche = fecha if fecha in NOCHES else list(NOCHES)[0]
else:
    ops = list(NOCHES)[:2]
    etiquetas = {n: ("Esta noche" if k == 0 else "Mañana en la noche") + f" ({nombre_noche(n)})" for k, n in enumerate(ops)}
    with st.sidebar:
        noche = st.radio("¿Qué noche?", ops, format_func=lambda n: etiquetas[n])
idx = NOCHES[noche]

with st.sidebar:
    st.divider()
    st.caption(f"Modelo: {modelo.nombre}")
    st.caption(f"GFS de Open-Meteo, de {H.hora_lima(times[0]):%d/%m %H:%M} a {H.hora_lima(times[-1]):%d/%m %H:%M} (hora de Perú). "
               + ("Se refresca cada 3 horas." if not fecha else "Pronóstico archivado de esa fecha."))


def elegir_perfil(clave):
    c1, c2 = st.columns(2)
    pk = c1.selectbox("¿Qué proteges?", list(H.PERFILES), format_func=lambda k: H.PERFILES[k]["nombre"], key=f"perfil_{clave}")
    fases = list(H.PERFILES[pk]["fases"])
    fk = c2.selectbox("Etapa", fases, index=fases.index("floracion") if "floracion" in fases else 0,   # la flor es la etapa más sensible
                      format_func=lambda k: H.PERFILES[pk]["fases"][k]["nombre"], key=f"fase_{clave}_{pk}")
    return pk, fk


# ---------------------------------------------------------------------------
# Vista 1 · Agricultor o ganadero
# ---------------------------------------------------------------------------
if vista == "Agricultor o ganadero":
    st.title("¿Protejo mi chacra o mis animales esta noche?")
    c1, c2 = st.columns(2)
    provs = sorted({s["provincia"] for s in SECTORES})
    prov = c1.selectbox("Provincia", provs, index=provs.index("Recuay") if "Recuay" in provs else 0)
    de_prov = [s for s in SECTORES if s["provincia"] == prov]
    sector = c2.selectbox("Sector", de_prov, format_func=lambda s: f"{s['sector']} · {s['altura_celda_m']} m")
    pk, fk = elegir_perfil("agri")
    perfil = H.PERFILES[pk]
    e = H.evaluar(Y, G, times, idx, sector, pk, fk)

    cuando = "Esta noche" if not fecha and noche == list(NOCHES)[0] else f"La noche del {nombre_noche(noche)}"
    if e["color"] == "verde":
        titular = f"{cuando} no se espera {'helada' if perfil['tipo'] == 'cultivo' else 'frío peligroso'} en {sector['sector']}."
    else:
        vencida = (not fecha) and e["limite"] < ahora_lima()
        plazo = "ahora mismo" if vencida else f"antes de las {H.hora_12(e['limite'])}"
        verbo = "Protege" if e["color"] == "rojo" else "Prepárate para proteger"
        titular = f"{verbo} {'tu ' + perfil['nombre'].lower() if perfil['tipo'] == 'cultivo' else 'a tus crías'} {plazo}".rstrip(".") + "."
    tarjeta(e, titular)

    m1, m2, m3, m4 = st.columns(4)
    m1.metric("Temperatura mínima", f"{e['tmin']:.1f} °C", help="Temperatura del aire a 2 m según nuestro modelo, con el sesgo de validación corregido.")
    if perfil["variable"] == "sensacion":
        m2.metric("Sensación con viento", f"{e['st_min']:.1f} °C", f"viento de {e['viento_kmh']:.0f} km/h", delta_color="off")
    else:
        m2.metric("Hora más fría", H.hora_12(e["hora_min"]))
    m3.metric("Probabilidad de daño", f"{100 * e['prob']:.0f} %", help="Probabilidad de que la temperatura real baje del umbral, según el error del modelo en validación.")
    m4.metric("GFS solo (27 km)", f"{e['tmin_gfs']:.1f} °C", f"{e['tmin'] - e['tmin_gfs']:+.1f} °C con nuestro modelo", delta_color="off")

    izq, der = st.columns([3, 2])
    with izq:
        st.pyplot(grafico_noche(e, perfil), width="stretch")
        st.caption(f"Umbral de daño: {e['critico']:.0f} °C ({perfil['fuente']})"
                   + (f" + {e['margen']:.0f} °C de margen, porque la hoja se enfría más que el aire a 2 m." if e["margen"] else ".")
                   + " La franja azul es el error típico del modelo.")
    with der:
        st.markdown("**¿Por qué?**"); st.write(H.explicar(e, static["dem"], sector))
        if e["color"] != "verde":
            st.markdown("**Qué hacer**"); st.write(H.ACCIONES[(perfil["tipo"], e["color"])].capitalize() + ".")

    st.subheader("Mensaje para compartir")
    t_es, t_qu = st.tabs(["Español", "Quechua (ancashino)"])
    for tab, idioma in ((t_es, "es"), (t_qu, "qu")):
        with tab:
            txt = H.mensaje(e, idioma); st.code(txt, language=None, wrap_lines=True)
            st.link_button("Enviar por WhatsApp", H.enlace_whatsapp(txt), icon="💬")
            if idioma == "qu" and not H.MENSAJES.get("quechua_revisado"):
                st.caption("Borrador: esta traducción todavía no fue revisada por un hablante de quechua ancashino.")

    st.subheader("Cuéntanos qué pasó")
    st.caption("Tu reporte le llega al municipio y sirve para ajustar el margen de la alerta. No cambia el modelo.")
    with st.form("reporte", clear_on_submit=True):
        r1, r2 = st.columns(2)
        hubo = r1.radio("¿Hubo helada en tu sector esa noche?", ["sí", "no"], horizontal=True)
        dano = r2.radio("¿Hubo daño?", ["ninguno", "leve", "fuerte"], horizontal=True)
        com = st.text_input("Comentario (opcional)", max_chars=200)
        if st.form_submit_button("Enviar reporte"):
            H.guardar_reporte(e, noche, hubo, dano, com)
            st.success("Reporte guardado. Ya aparece en la vista del municipio.")

# ---------------------------------------------------------------------------
# Vista 2 · Municipio o Defensa Civil
# ---------------------------------------------------------------------------
elif vista == "Municipio o Defensa Civil":
    st.title("¿A qué sectores mando ayuda primero?")
    st.caption(f"Noche del {nombre_noche(noche)} · misma predicción y mismos umbrales que ve el agricultor.")
    c1, c2 = st.columns([1, 2])
    provs = ["Todas"] + sorted({s["provincia"] for s in SECTORES})
    prov = c1.selectbox("Provincia", provs)
    with c2: pk, fk = elegir_perfil("muni")
    sect = [s for s in SECTORES if prov == "Todas" or s["provincia"] == prov]
    rank = H.ranking(Y, G, times, idx, sect, pk, fk)
    reportes = [r for r in H.leer_reportes() if r["noche"] == str(noche)]
    n_rep = pd.Series([r["sector"] for r in reportes]).value_counts() if reportes else pd.Series(dtype=int)
    n_dano = pd.Series([r["sector"] for r in reportes if r["dano"] != "ninguno"]).value_counts() if reportes else pd.Series(dtype=int)

    col = [e["color"] for e in rank]
    k1, k2, k3, k4 = st.columns(4)
    k1.metric("🔴 En rojo", col.count("rojo")); k2.metric("🟡 En ámbar", col.count("ambar")); k3.metric("🟢 En verde", col.count("verde"))
    k4.metric("Reportes de campo", len(reportes), f"{int(n_dano.sum())} con daño" if len(reportes) else None, delta_color="off")

    izq, der = st.columns([3, 2])
    with izq:
        st.subheader("Orden de despacho")
        tabla = pd.DataFrame([{
            "Prioridad": n, "Semáforo": f"{H.EMOJI[e['color']]} {e['color'].replace('ambar', 'ámbar')}", "Sector": e["sector"], "Provincia": e["provincia"],
            "Altura (m)": e["altura"], "Mínima (°C)": round(e["tmin"], 1), "Sensación (°C)": round(e["st_min"], 1),
            "Hora más fría": H.hora_12(e["hora_min"]), "Prob. de daño (%)": round(100 * e["prob"]),
            "Reportes": int(n_rep.get(e["sector"], 0)), "Con daño": int(n_dano.get(e["sector"], 0))} for n, e in enumerate(rank, 1)])
        st.dataframe(tabla, hide_index=True, width="stretch", height=460,
                     column_config={"Prob. de daño (%)": st.column_config.ProgressColumn(format="%d %%", min_value=0, max_value=100)})
        txt = H.mensaje_municipio(rank, noche)
        st.code(txt, language=None, wrap_lines=True)
        st.link_button("Enviar a las brigadas por WhatsApp", H.enlace_whatsapp(txt), icon="💬")
    with der:
        tmin = Y[idx, ..., 1].min(0) - 273.15
        st.pyplot(mapa(tmin, static, rank, "Nuestro modelo · 3 km", -6, 14), width="stretch")
        st.caption("Cada punto es un sector, con el color de su semáforo. La línea negra marca los 0 °C.")

    st.subheader("Reportes de los agricultores")
    if reportes:
        st.dataframe(pd.DataFrame(reportes)[["registrado", "sector", "perfil", "hubo_helada", "dano", "comentario", "tmin_modelo", "color"]]
                     .rename(columns={"registrado": "Enviado", "sector": "Sector", "perfil": "Protege", "hubo_helada": "¿Hubo helada?", "dano": "Daño",
                                      "comentario": "Comentario", "tmin_modelo": "Mínima del modelo (°C)", "color": "Semáforo que vio"}),
                     hide_index=True, width="stretch")
    else:
        st.info("Todavía no hay reportes para esta noche. Aparecen aquí cuando un agricultor responde “¿Hubo helada?” en su vista.")
    sug = H.margen_sugerido(H.leer_reportes())
    if sug is not None:
        st.caption(f"Con los reportes recibidos, el margen sugerido para el umbral es de {sug:.1f} °C (hoy se usa {H.MARGEN_HOJA['cultivo']:.1f} °C). "
                   "Los reportes ajustan este margen de la alerta; el modelo no se reentrena.")

# ---------------------------------------------------------------------------
# Vista 3 · Cómo funciona
# ---------------------------------------------------------------------------
else:
    st.title("Cómo funciona Qasa")
    st.markdown("**1.** Baja el pronóstico global GFS de hoy (Open-Meteo, celdas de 27 km) → **2.** nuestro modelo de la competencia lo convierte "
                "en un mapa de 3 km de temperatura, humedad y viento → **3.** una tabla de umbrales por cultivo y por cría decide el semáforo → "
                "**4.** el agricultor recibe una acción con hora y el municipio, el orden de despacho.")
    rank = H.ranking(Y, G, times, idx, SECTORES, "papa", "floracion")
    tm, tg = Y[idx, ..., 1].min(0) - 273.15, G[idx, ..., 1].min(0) - 273.15
    c1, c2 = st.columns(2)
    c1.pyplot(mapa(tg, static, [], "GFS solo · 27 km (lo que hay hoy)", -6, 14), width="stretch")
    c2.pyplot(mapa(tm, static, rank, "Nuestro modelo · 3 km", -6, 14), width="stretch")
    st.caption(f"Temperatura mínima de la noche del {nombre_noche(noche)}. El GFS da casi la misma cifra para el valle, la puna y el nevado.")

    cal = H.CALIBRACION
    if cal.get("aciertos_modelo"):
        st.subheader("Historial de aciertos")
        st.caption(f"Medido con la data oficial en fechas que el modelo no vio ({cal['validacion']}, {cal['noches']} noches, celdas sobre {cal['altura_minima_m']:.0f} m).")
        a1, a2, a3 = st.columns(3)
        a1.metric("Error de la mínima nocturna", f"{cal['rmse_modelo']:.1f} °C", f"GFS solo: {cal['rmse_gfs']:.1f} °C", delta_color="off")
        a2.metric("Heladas que detecta", f"{cal['aciertos_modelo_sin_sesgo']['detecta']} %", f"GFS solo: {cal['aciertos_gfs']['detecta']} %", delta_color="off")
        a3.metric("Falsas alarmas", f"{cal['aciertos_modelo_sin_sesgo']['falsas_alarmas']} %", f"GFS solo: {cal['aciertos_gfs']['falsas_alarmas']} %", delta_color="off")

    st.subheader("Umbrales")
    st.dataframe(pd.DataFrame([{"Perfil": p["nombre"], "Etapa": f["nombre"], "Empieza el daño (°C)": f["critico"], "Daño fuerte (°C)": f["fuerte"],
                                "Se mide con": "sensación térmica (temperatura y viento)" if p["variable"] == "sensacion" else "temperatura del aire",
                                "Fuente": p["fuente"]} for p in H.PERFILES.values() for f in p["fases"].values()]), hide_index=True, width="stretch")
    st.caption("Cultivos: FAO, Frost protection: fundamentals, practice and economics, vol. 1, tabla 4.5. "
               f"A los cultivos se les suma un margen de {H.MARGEN_HOJA['cultivo']:.0f} °C porque la hoja se enfría más que el aire.")
    st.subheader("Límites que hay que saber")
    st.markdown("- El modelo predice la temperatura del aire a 2 m en celdas de 3 km. En una hondonada puede hacer más frío que el promedio de la celda.\n"
                "- Se entrenó con datos de febrero a junio de 2024. Otros meses quedan fuera de lo que vio.\n"
                "- Los reportes de los usuarios ajustan el margen de la alerta. El modelo no se reentrena con ellos.\n"
                "- El umbral de las crías es provisional y la traducción al quechua está pendiente de revisión.")
