"""
Qasa · Arma la DEMO ESTÁTICA (sin servidor) para publicarla en GitHub Pages.

    python app/armar_demo_web.py [--puerto 8012]

Necesita un servidor de Qasa ya abierto en ese puerto (python app/servidor.py --puerto 8012). Le pide las mismas respuestas
que pide la interfaz (la noche real del 28 de julio de 2024 y el pronóstico del día en que se corre) y las guarda como JSON en
docs/demo/api/. Copia app/web/ a docs/demo/ y agrega demo.js, que responde esas rutas desde los archivos y guarda en el propio
navegador lo que la persona hace (reportes, "ya lo hice", alertas y ayuda del municipio).

Lo que se publica son SALIDAS del modelo (temperatura, humedad y viento previstos) y el relieve de la malla de 3 km; no se
publica train.npz ni test.npz. La predicción la hace el mismo modelo de Kaggle (models/modelo_final.json); la demo solo la
muestra. Para el pronóstico de hoy en vivo, la app se corre en local (ver README).
"""
import json, shutil, sys, time, urllib.parse, urllib.request
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
WEB = RAIZ / "app" / "web"
OUT = RAIZ / "docs" / "demo"
PUERTO = int(sys.argv[sys.argv.index("--puerto") + 1]) if "--puerto" in sys.argv else 8012
BASE = f"http://127.0.0.1:{PUERTO}"


def pedir(ruta, intentos=3):
    for k in range(intentos):
        try:
            with urllib.request.urlopen(BASE + ruta, timeout=900) as r: return r.read()
        except Exception as ex:
            if k == intentos - 1: raise
            print("  reintento", ruta, ex); time.sleep(3)


def guardar(nombre, cuerpo):
    p = OUT / "api" / nombre; p.parent.mkdir(parents=True, exist_ok=True); p.write_bytes(cuerpo)


def main():
    if OUT.exists(): shutil.rmtree(OUT)
    shutil.copytree(WEB, OUT)
    malla = json.loads(pedir("/api/malla")); guardar("malla.json", json.dumps(malla, ensure_ascii=False).encode("utf-8"))
    guardar("estado.json", pedir("/api/estado"))
    modos = {}
    for modo in ("caso", "vivo"):
        t = time.time(); cuerpo = pedir(f"/api/datos?modo={modo}"); d = json.loads(cuerpo)
        guardar(f"datos_{modo}.json", cuerpo); modos[modo] = d.get("fecha") or ""
        print(f"datos {modo}: {len(cuerpo) / 1e6:.1f} MB, {len(d['noches'])} noches ({time.time() - t:.0f} s)")
        for cual, ruta in (("", f"/api/rancha?modo={modo}"),):
            try: guardar(f"rancha_{modo}.json", pedir(ruta, 1)); print(f"rancha {modo}: ok")
            except Exception as ex: print(f"rancha {modo}: sin datos ({ex})")
    # "Esta semana en tu chacra" para cada sector: las fichas solo cambian entre papa, maíz, animales y los demás cultivos.
    perfiles = {"papa": "papa", "maiz": "maiz", "crias": "crias", "otro": "habas"}
    n = 0
    for modo, fecha in modos.items():
        for s in malla["sectores"]:
            for clave, perfil in perfiles.items():
                q = f"/api/tiempo?modo={modo}" + (f"&fecha={fecha}" if fecha else "") + f"&fila={s['fila']}&columna={s['columna']}&perfil={perfil}"
                try: guardar(f"tiempo_{modo}_{s['fila']}_{s['columna']}_{clave}.json", pedir(q)); n += 1
                except Exception as ex: print("tiempo", q, ex)
    print("fichas de la semana:", n)
    # La página carga demo.js antes que todo lo demás.
    idx = OUT / "index.html"; h = idx.read_text(encoding="utf-8")
    h = h.replace("<head>", '<head>\n<script src="demo.js"></script>', 1)
    idx.write_text(h, encoding="utf-8")
    shutil.copy(RAIZ / "app" / "web_demo.js", OUT / "demo.js")
    # En la demo publicada el pronóstico "de hoy" es el guardado: la etiqueta lo dice con su fecha, no "en vivo".
    js = OUT / "qasa.js"; t = js.read_text(encoding="utf-8")
    dia = time.strftime("%d").lstrip("0") + " " + ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"][int(time.strftime("%m")) - 1]
    t = t.replace("Hoy · en vivo</span>", f"Pronóstico del {dia}</span>").replace(">Hoy</span>`", f">{dia}</span>`")
    # Sin servidor no se evalúa una celda cualquiera (serían más de 400 MB): al tocar el mapa (o con "mi ubicación"), la chacra
    # pasa al sector más cercano y la alerta responde con ese sector.
    a = "async function elegirPunto(fila, columna, vista = null) {\n"
    assert t.count(a) == 1, "no encuentro elegirPunto en qasa.js"
    t = t.replace(a, a + "  { const c = sectorCercano(fila, columna); if (c.k >= 0) { elegirSector(c.k, vista); return true; } }   // demo publicada\n")
    js.write_text(t, encoding="utf-8")
    (OUT / ".nojekyll").write_text("")
    print("Listo:", OUT)


if __name__ == "__main__":
    main()
