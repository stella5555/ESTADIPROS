"""Genera video/GUION_VOCES.md desde la lista VOCES de video/src/datos.ts.

Uso (desde la raíz del repo): python video/scripts/guion_voces.py
"""
import re
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
t = (RAIZ / 'src' / 'datos.ts').read_text(encoding='utf-8')
V = [dict(id=m[1], en=float(m[2]), dur=float(m[3]), quien=m[4], qu=m[5], es=m[6])
     for m in re.finditer(r"\{ id: '(\w+)', en: ([\d.]+), dur: ([\d.]+), quien: '([^']+)'(?:, qu: '([^']*)')?, es: '([^']*)'", t)]


def mmss(x):
    return f"{int(x // 60)}:{x % 60:04.1f}"


L = [
    "# Guion de voces · Qasa\n",
    "Todo lo que hay que grabar para el video, con el nombre de cada archivo. Cuando un archivo se pone en `video/public/audio/` con su nombre, **entra solo en su lugar** y la música baja mientras suena. No hace falta tocar código.\n",
    "## Cómo grabar (sirve el celular)\n",
    "- Un archivo por línea, con el nombre exacto de la tabla. Sirve `.m4a` (la nota de voz del celular), `.mp3` o `.wav`.",
    "- Cuarto silencioso y sin eco (ropa o cortinas alrededor ayudan), el celular a un palmo de la boca y sin tocarlo.",
    "- Medio segundo de silencio antes y después de cada línea. Lo que sobre se recorta.",
    "- La columna **Dura** es el tiempo que tiene en el video. Si una línea sale más larga, dila un poco más rápido; si igual no entra, avisa y se mueve.",
    "- Si una toma sale mal, se repite y se guarda solo la buena, con el nombre correcto.\n",
    "## (a) Voz en off en español\n",
    "Voz del narrador: tranquila y cercana, como quien cuenta una historia. Los números se leen tal como están escritos.\n",
    "| Archivo | Entra en | Dura | Texto |",
    "|---|---|---|---|",
]
L += [f"| `{v['id']}.m4a` | {mmss(v['en'])} | {v['dur']:.1f} s | {v['es']} |" for v in V if v['quien'] == 'Narrador']
L += [
    "\n**Cambiaron el 8 dic (app congelada):** `vo_03` a `vo_18`, con `vo_15b` y `vo_15c` nuevas. Si ya grabaste alguna de esas, vuelve a grabarla con el texto de esta tabla. `vo_10` usa las cifras de `docs/TABLA_HELADAS.md`.",
    "\n`vo_17` lleva el score de Kaggle, que se confirma a las 12:00. Si cambia, se graba con la cifra nueva.\n",
    "## (b) Líneas en quechua (mamá y niña)\n",
    "**POR REVISAR.** El quechua de abajo es un borrador nuestro, no quechua ancashino revisado. Abuelitos: lean primero lo que se quiere decir (columna en español) y díganlo **como lo dirían ustedes**, con sus palabras de Áncash. Si cambian algo, anótenlo en la última columna (o díctenlo), para que el subtítulo diga exactamente lo que se escucha.\n",
    "| Archivo | Quién | Entra en | Dura | Lo que se quiere decir | Borrador en quechua (por revisar) | Cómo lo dicen ustedes |",
    "|---|---|---|---|---|---|---|",
]
L += [f"| `{v['id']}.m4a` | {v['quien']} | {mmss(v['en'])} | {v['dur']:.1f} s | {v['es']} | *{v['qu']}* | |" for v in V if v['id'].startswith('quechua')]
L += [
    "\nTono: la mamá (quechua_01 y 02) está cansada y triste; la niña (quechua_03) habla con ganas y esperanza, y en quechua_04 está feliz, al amanecer.\n",
    "## (c) Otras voces\n",
    "| Archivo | Entra en | Dura | Qué es |",
    "|---|---|---|---|",
]
for v in V:
    if v['id'] == 'radio_01':
        L.append(f"| `radio_01.m4a` | {mmss(v['en'])} | {v['dur']:.1f} s | Locutor de radio en español, voz de noticiero: «{v['es']}». Sin nombre de emisora ni de institución. El filtro de radio vieja se pone después. |")
for v in V:
    if v['id'].startswith('opinion'):
        L.append(f"| `{v['id']}.m4a` | {mmss(v['en'])} | hasta {v['dur']:.1f} s | Opinión real (abuelitos o agricultoras) después de ver la app: lo que digan de verdad, sin guion. Mandar también quién es o de dónde (como prefieran) y si acepta salir con foto (`personajes/{v['id']}.jpg`). |")
L += [
    "\nEn la escena 8 solo van audios reales: nada actuado, sin estrellas ni calificaciones.\n",
    "## Si algo cambia\n",
    "Los tiempos y los subtítulos viven en `video/src/datos.ts` (lista `VOCES`). Para mover una voz se cambia su `en`; para corregir el subtítulo en quechua, su `qu`. Después: `python video/scripts/guion_voces.py` vuelve a generar este archivo.",
]
(RAIZ / 'GUION_VOCES.md').write_text("\n".join(L) + "\n", encoding='utf-8')
print(f"GUION_VOCES.md: {len(V)} líneas")
