"""Graba la demo REAL de Qasa con Playwright para el video.

Uso (desde la raíz del repo):  python video/grabar_demo.py          (todas las tomas)
                               python video/grabar_demo.py chacra   (solo una: chacra, semana, reporte, municipio, mapas, vivo)

Qué hace:
- Levanta su propio servidor de Qasa en el puerto 8010 (no toca el que esté abierto en 8000) y lo cierra al final.
- Antes de grabar guarda una copia de los CSV de app/salidas (reportes, acciones, alertas…) y los deja vacíos, para que
  el municipio solo vea el reporte que se hace en la toma y los "ejemplo" de la app. Al final los devuelve tal cual estaban.
- Cada toma sigue una línea de tiempo fija (segundos), pensada para las voces de src/datos.ts.
- Escribe public/demo/*.mp4 y *.png, src/toques.json (círculo de cada toque) y src/zooms.json.
Requiere: pip install playwright && python -m playwright install chromium. Usa el ffmpeg que trae Remotion (npx remotion ffmpeg).
"""
import asyncio, json, os, shutil, subprocess, sys, time, urllib.request
from pathlib import Path
from playwright.async_api import async_playwright

VIDEO = Path(__file__).resolve().parent
RAIZ = VIDEO.parent
DEMO = VIDEO / 'public' / 'demo'
CRUDO = VIDEO / 'out' / 'demo_crudo'
SALIDAS = RAIZ / 'app' / 'salidas'
CSV_DATOS = ['reportes.csv', 'acciones.csv', 'alertas_enviadas.csv', 'estados_avisos.csv', 'ayudas.csv']
PUERTO = 8010
BASE = f'http://localhost:{PUERTO}'
CHAVIN = 'sector=Chav%C3%ADn%20de%20Hu%C3%A1ntar'
TEL = dict(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
PC = dict(viewport={'width': 1440, 'height': 900}, device_scale_factor=4 / 3)            # laptop → 1920x1200
TABLET = dict(viewport={'width': 820, 'height': 1180}, device_scale_factor=1.5, is_mobile=True, has_touch=True)   # → 1230x1770

# Desliza el contenedor que hace scroll hasta que `el` quede a `off` px de arriba, en `ms` milisegundos.
DESLIZA = """(el, [off, ms]) => new Promise(ok => {
  let p = el.parentElement;
  while (p && !(p.scrollHeight > p.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(p).overflowY))) p = p.parentElement;
  const doc = !p; p = p || document.scrollingElement;
  const y0 = p.scrollTop, top = doc ? 0 : p.getBoundingClientRect().top;
  const y1 = Math.max(0, Math.min(p.scrollHeight - p.clientHeight, y0 + el.getBoundingClientRect().top - top - off));
  const t0 = performance.now();
  const paso = now => { const x = Math.min(1, (now - t0) / ms), e = x < .5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
    p.scrollTop = y0 + (y1 - y0) * e; x < 1 ? requestAnimationFrame(paso) : ok(); };
  requestAnimationFrame(paso);
})"""


class Toma:
    """Una grabación: contexto con video, reloj propio (t = 0 cuando la app ya cargó) y registro de toques."""
    def __init__(self, nombre, ctx, page):
        self.nombre, self.ctx, self.page = nombre, ctx, page
        self.inicio = time.monotonic(); self.t0 = None; self.toques = []

    @classmethod
    async def abrir(cls, br, nombre, url, opciones):
        # Playwright graba en px CSS (con DPR 2 el contenido solo llenaría un cuarto del cuadro): se graba al tamaño
        # del viewport y luego ffmpeg lo escala (lanczos) al tamaño del DPR.
        ctx = await br.new_context(**opciones, record_video_dir=str(CRUDO / nombre), record_video_size=opciones['viewport'])
        await ctx.route('https://wa.me/**', lambda r: r.abort())   # "Enviar por WhatsApp" no sale de la máquina
        page = await ctx.new_page()
        ctx.on('page', lambda p: asyncio.ensure_future(p.close()))   # y su pestaña nueva se cierra sola
        tm = cls(nombre, ctx, page)
        tm.dpr = opciones['device_scale_factor']
        await page.goto(BASE + url)
        await page.wait_for_selector('#cargando', state='hidden', timeout=180_000)
        await page.wait_for_timeout(1500)   # que terminen las animaciones de entrada
        tm.t0 = time.monotonic()
        return tm

    def t(self):
        return time.monotonic() - self.t0

    async def en(self, seg):
        """Espera hasta el segundo `seg` de la toma."""
        falta = seg - self.t()
        if falta > 0: await asyncio.sleep(falta)
        else: print(f'   [{self.nombre}] voy {-falta:.1f} s tarde en el segundo {seg}')

    def loc(self, sel, texto=None):
        l = self.page.locator(sel, has_text=texto) if texto else self.page.locator(sel)
        return l.locator('visible=true').first

    async def toca(self, sel, texto=None, seg=None):
        el = self.loc(sel, texto)
        await el.scroll_into_view_if_needed()
        if seg is not None: await self.en(seg)
        b = await el.bounding_box()
        self.toques.append({'t': round(self.t(), 2), 'x': round(b['x'] + b['width'] / 2), 'y': round(b['y'] + b['height'] / 2)})
        await el.click()

    async def toca_si(self, sel, texto=None, seg=None, espera=1.2):
        """Como toca(), pero si el botón no aparece en `espera` segundos sigue de largo (pasos que dependen del diseño o de los datos)."""
        if seg is not None: await self.en(seg)
        l = self.page.locator(sel, has_text=texto) if texto else self.page.locator(sel)
        try:
            await l.locator('visible=true').first.wait_for(state='visible', timeout=int(espera * 1000))
            await self.toca(sel, texto)
        except Exception as e:
            print(f'   [{self.nombre}] no está {sel} {texto or ""}; sigo ({type(e).__name__})')

    async def desliza_si(self, sel, texto=None, off=90, ms=1400, seg=None):
        if seg is not None: await self.en(seg)
        try:
            l = self.page.locator(sel, has_text=texto) if texto else self.page.locator(sel)
            await l.locator('visible=true').first.wait_for(state='visible', timeout=1000)
            await self.loc(sel, texto).evaluate(DESLIZA, [off, ms])
        except Exception as e:
            print(f'   [{self.nombre}] no pude deslizar a {sel} {texto or ""}; sigo ({type(e).__name__})')

    async def desliza(self, sel, texto=None, off=90, ms=1400, seg=None):
        if seg is not None: await self.en(seg)
        await self.loc(sel, texto).evaluate(DESLIZA, [off, ms])

    async def cerrar(self, hasta):
        await self.en(hasta)
        recorte = self.t0 - self.inicio
        crudo = Path(await self.page.video.path())   # solo la página principal (no la pestaña de WhatsApp)
        await self.ctx.close()
        out = DEMO / f'{self.nombre}.mp4'
        vp, k = self.page.viewport_size, self.dpr
        subprocess.run(f'npx remotion ffmpeg -y -loglevel error -ss {recorte:.2f} -i "{crudo}" -t {hasta + 0.5:.2f} '
                       f'-vf "scale={2 * round(vp["width"] * k / 2)}:{2 * round(vp["height"] * k / 2)}:flags=lanczos" -r 30 -c:v libx264 -pix_fmt yuv420p -crf 18 -an "{out}"', shell=True, cwd=VIDEO, check=True)
        print(f'   {out.name}: {hasta:.1f} s, {len(self.toques)} toques')
        return self.toques


# ----------------------------------------------------------------- tomas
# Los segundos de cada toma van con las voces de src/datos.ts (t = 0 es el primer cuadro del celular en la escena).

async def chacra(br):
    """Bloque del agricultor (1:30 a 2:15), una sola toma: chacra y qué protege → alerta → quechua → Escuchar → WhatsApp →
    Próximas noches → Semana (chuño, fumigar, quemar, carretera, pastear)."""
    tm = await Toma.abrir(br, 'caso_chacra', f'/?modo=caso&quieto=1&{CHAVIN}', TEL)
    await tm.toca('[data-a=cambiar-chacra]', seg=1.0)                 # ¿dónde está tu chacra?
    await tm.toca_si('[data-bsector][aria-current=true]', seg=2.3)    # Chavín de Huántar
    await tm.toca_si('[data-a=b-sig]', seg=3.6, espera=0.8)           # papa, maíz y alpacas (si elegir el sector ya avanzó, sigue)
    await tm.desliza_si('[data-cosa=alpaca]', off=200, ms=800, seg=4.8)
    await tm.toca('[data-a=b-listo]', seg=6.3)                        # la alerta "antes de las 9 p. m."
    await tm.desliza_si('[data-idioma=qu]', off=520, ms=1100, seg=10.6)   # la lista, cada cosa con su hora
    await tm.toca('[data-idioma=qu]', seg=13.0)                       # en quechua
    await tm.desliza_si('[data-a=voz]', off=300, ms=700, seg=14.6)
    await tm.toca('[data-a=voz]', seg=16.0)                           # Escuchar
    await tm.toca('[data-p=avisar]', seg=19.5)                        # avisar a los vecinos
    await tm.toca_si('[data-canal=whatsapp]', seg=21.0)
    await tm.toca_si('a.boton.primario', texto='WhatsApp', seg=23.0)
    await tm.toca('[data-p=alerta]', seg=25.2)
    await tm.toca_si('[data-idioma=es]', seg=26.2)
    await tm.desliza_si('.proximas', off=320, ms=700, seg=27.0)
    await tm.toca_si('.proximas button[data-noche]:not(.volver)', seg=28.2)   # próximas noches
    await tm.toca('[data-p=clima]', seg=30.5)                         # la semana
    await tm.toca_si('[data-ficha]', texto='chuño', seg=32.5, espera=2.5)
    await tm.toca_si('[data-ficha]', texto='fumigar', seg=34.5)
    await tm.toca_si('[data-ficha]', texto='quemar', seg=36.5)
    await tm.toca_si('[data-ficha]', texto='carretera', seg=38.5)
    await tm.toca_si('[data-ficha]', texto='pastear', seg=40.5)
    await tm.desliza_si('.clima-fichas', off=260, ms=1500, seg=42.3)
    return {'caso_chacra': await tm.cerrar(45.5)}, {}


async def semana(br):
    """Escena 3b (desde 1:29.4): Esta semana en tu chacra (chuño, fumigar, quemar, hielo en la carretera, pastear)."""
    tm = await Toma.abrir(br, 'semana', f'/?modo=caso&quieto=1&{CHAVIN}', TEL)
    await tm.toca('[data-p=clima]', seg=0.8)
    await tm.toca('[data-ficha]', texto='chuño', seg=3.5)             # vo_07: "cuándo hacer chuño…"
    await tm.toca('[data-ficha]', texto='fumigar', seg=6.5)           # "…cuándo fumigar sin viento…"
    await tm.toca('[data-ficha]', texto='quemar', seg=9.0)            # "…cuándo no quemar…"
    await tm.toca('[data-ficha]', texto='carretera', seg=11.3)        # "…hielo en la carretera…"
    await tm.toca('[data-ficha]', texto='pastear', seg=13.6)          # "…y cuándo sacar a pastear"
    await tm.desliza('.clima-fichas', off=260, ms=1500, seg=15.5)
    return {'semana': await tm.cerrar(19.0)}, {}


async def reporte(br):
    """El reporte (2:40 a 2:50): "¿hubo helada?" con daño en papa (la mitad) y 3 crías."""
    tm = await Toma.abrir(br, 'caso_reporte', f'/?modo=caso&quieto=1&pestana=plan&{CHAVIN}', TEL)
    await tm.desliza('[data-a=rep-dano]', off=330, ms=600, seg=0.1)
    await tm.toca('[data-a=rep-dano]', seg=1.0)
    await tm.toca('[data-rdano=papa]', seg=2.2)
    await tm.toca('[data-rcuanto]', texto='mitad', seg=3.2)
    await tm.toca('[data-rdano=alpaca]', seg=4.2)
    await tm.toca('[data-rmas="d:alpaca|1"]', seg=5.1)
    await tm.toca('[data-rmas="d:alpaca|1"]', seg=5.7)
    await tm.toca('[data-a=rep-enviar]', seg=7.0)                     # llega al municipio
    return {'caso_reporte': await tm.cerrar(11.0)}, {}


async def municipio(br):
    """Bloque del municipio (3:00 a 3:45), en laptop: plan de esta noche → COE → alerta (demostración) → marco legal →
    despachar a puna y valle → seguimiento (aviso nuevo de Chavín) → distritos (INEI) → informe."""
    tm = await Toma.abrir(br, 'caso_municipio', '/?modo=caso&vista=muni&clave=qasa2026&quieto=1', PC)
    await tm.toca_si('[data-a=coe]', seg=2.6)                         # convocar al COE
    await tm.toca('[data-a=alerta-muni]', seg=4.6)                    # enviar alerta a los agricultores
    await tm.toca_si('[data-a=alerta-confirmar]', seg=6.6)            # "Demostración: no se envían SMS reales"
    await tm.toca_si('#hoja button.primario', seg=8.0, espera=0.6)
    await tm.toca_si('details.ley summary', seg=9.6)                  # marco legal: Ley 29664
    await tm.desliza_si('h3', texto='Puna', off=20, ms=1200, seg=12.0)   # zonas en peligro
    await tm.toca_si('[data-zdespachar=puna]', seg=14.5)              # despachar heno y kit veterinario a la puna
    await tm.toca_si('#hoja button', texto='Sí, despachar', seg=16.0)
    await tm.toca_si('[data-zdespachar=valle]', seg=19.0)
    await tm.toca_si('#hoja button', texto='Sí, despachar', seg=20.5)
    await tm.toca('[data-munitab=seguimiento]', seg=24.0)             # seguimiento: el aviso nuevo de Chavín
    await tm.toca_si('[data-a=ejemplos]', seg=27.0)
    await tm.toca('[data-munitab=tabla]', seg=32.0)                   # distritos con población del INEI
    await tm.desliza_si('[data-a=pdf]', off=300, ms=900, seg=36.0)
    await tm.toca_si('[data-a=pdf]', seg=38.0)                        # informe PDF (se abre en otra pestaña, que no se graba)
    return {'caso_municipio': await tm.cerrar(45.5)}, {}


async def _quieta(br, nombre, url, opciones, sel, texto=None, dur=9.0):
    """Toma corta en otro dispositivo: la misma pantalla, con un deslizamiento lento."""
    tm = await Toma.abrir(br, nombre, url, opciones)
    await tm.desliza_si(sel, texto, off=420, ms=3500, seg=2.5)
    return {nombre: await tm.cerrar(dur)}, {}

async def tablet_chacra(br): return await _quieta(br, 'tablet_chacra', f'/?modo=caso&quieto=1&{CHAVIN}', TABLET, '[data-idioma=qu]')
async def laptop_chacra(br): return await _quieta(br, 'laptop_chacra', f'/?modo=caso&quieto=1&{CHAVIN}', PC, '[data-idioma=qu]')
async def tablet_muni(br): return await _quieta(br, 'tablet_muni', '/?modo=caso&vista=muni&clave=qasa2026&quieto=1', TABLET, 'h3', 'Puna')


async def mapas(br):
    """Escena 4: el mismo mapa, pronóstico global (27 km) y Qasa (3 km), la noche del 28 de julio a las 6 a. m."""
    ctx = await br.new_context(viewport={'width': 1500, 'height': 1000}, device_scale_factor=2)
    pg = await ctx.new_page()
    await pg.goto(BASE + '/?modo=caso&vista=muni&clave=qasa2026&quieto=1')
    await pg.wait_for_selector('#cargando', state='hidden', timeout=180_000); await pg.wait_for_timeout(2500)
    for f, nombre in [('qasa', 'mapa_qasa3.png'), ('gfs', 'mapa_gfs27.png')]:
        await pg.locator(f'[data-f={f}]').first.click(); await pg.wait_for_timeout(2000)
        await pg.locator('#mapa').screenshot(path=str(DEMO / nombre))
        print(f'   {nombre}')
    await ctx.close()
    return {}, {}


async def vivo(br):
    """Escena 7 (desde 3:18.2): hoy, en vivo, con el GFS de hoy de Open-Meteo."""
    tm = await Toma.abrir(br, 'vivo', f'/?quieto=1&{CHAVIN}&items=papa:floracion,maiz:floracion,alpaca:recien_nacidas', TEL)
    await tm.toca('[data-p=clima]', seg=8.0)
    await tm.desliza('.clima-fichas', off=260, ms=1500, seg=12.0)
    return {'vivo': await tm.cerrar(18.0)}, {}


TOMAS = {'chacra': chacra, 'semana': semana, 'reporte': reporte, 'municipio': municipio, 'mapas': mapas, 'vivo': vivo,
         'tablet_chacra': tablet_chacra, 'laptop_chacra': laptop_chacra, 'tablet_muni': tablet_muni}


def servidor():
    try:
        urllib.request.urlopen(BASE + '/', timeout=2); return None   # ya hay uno en 8010
    except Exception:
        pass
    p = subprocess.Popen([sys.executable, str(RAIZ / 'app' / 'servidor.py'), '--puerto', str(PUERTO)], cwd=RAIZ,
                         stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(120):
        try: urllib.request.urlopen(BASE + '/', timeout=2); return p
        except Exception: time.sleep(1)
    p.kill(); sys.exit('No arrancó el servidor de Qasa en el puerto 8010.')


async def main(nombres):
    DEMO.mkdir(parents=True, exist_ok=True); shutil.rmtree(CRUDO, ignore_errors=True); CRUDO.mkdir(parents=True)
    copia = VIDEO / 'out' / 'salidas_copia'; shutil.rmtree(copia, ignore_errors=True); copia.mkdir(parents=True)
    for n in CSV_DATOS:   # los datos del equipo se guardan aparte y vuelven al final
        if (SALIDAS / n).exists(): shutil.move(str(SALIDAS / n), str(copia / n))
    srv = servidor()
    toques_p, zooms_p = VIDEO / 'src' / 'toques.json', VIDEO / 'src' / 'zooms.json'
    toques, zooms = json.loads(toques_p.read_text() or '{}'), json.loads(zooms_p.read_text() or '{}')
    try:
        async with async_playwright() as p:
            br = await p.chromium.launch()
            for n in nombres:
                print(f'Grabando {n}…')
                tq, zm = await TOMAS[n](br)
                toques.update(tq); zooms.update(zm)
            await br.close()
    finally:
        if srv: srv.terminate()
        for n in CSV_DATOS:
            (SALIDAS / n).unlink(missing_ok=True)
            if (copia / n).exists(): shutil.move(str(copia / n), str(SALIDAS / n))
        shutil.rmtree(copia, ignore_errors=True)
    toques_p.write_text(json.dumps(toques, indent=1), encoding='utf-8')
    zooms_p.write_text(json.dumps(zooms, indent=1), encoding='utf-8')
    print('Listo: public/demo/, src/toques.json y src/zooms.json')


if __name__ == '__main__':
    pedidas = sys.argv[1:] or list(TOMAS)
    malas = [n for n in pedidas if n not in TOMAS]
    if malas: sys.exit(f'No conozco: {malas}. Tomas: {list(TOMAS)}')
    asyncio.run(main(pedidas))
