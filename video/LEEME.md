# Video pitch de Qasa (Remotion)

1920×1080, 30 fps, **5:00 exactos, sin voz** (la voz se graba encima en CapCut). Guion: `docs/GUION_VIDEO.md`.

## Comandos (desde `video/`)

```bash
npm install
npm run studio             # vista previa en el navegador
npm run render             # → out/qasa_final_sin_voz.mp4 (música baja + efectos, H.264 + AAC), unos 20 min
npm run render:sin-musica  # → out/qasa_final_sin_musica.mp4 (misma imagen, solo efectos; tarda segundos)
npm run render:todo        # los dos
```

`render:sin-musica` no vuelve a dibujar el video: renderiza solo el audio de la composición `QasaSinMusica` y lo une a la imagen de `qasa_final_sin_voz.mp4`, así que hay que correr `render` antes.

`npm run studio` y `npm run render` primero listan lo que hay en `public/` (`scripts/assets.mjs`) y copian el logo de la app. **Todo asset que falte sale como placeholder**: el video se puede renderizar en cualquier momento.

## Cómo está armado

| Archivo | Qué tiene |
|---|---|
| `src/datos.ts` | Línea de tiempo (`ESCENAS`, con la transición de cada una), subtítulos en quechua, música y efectos (`PISTAS`), score, integrantes y repo |
| `src/Pitch.tsx` | Monta las 18 escenas, cada una con su transición (barrido, zoom de golpe, ráfaga de nieve o match cut) |
| `src/escenas/historia.tsx` | La historia (Dramatización): gancho, llega a la familia, la vida cambia, al municipio, la ayuda llega |
| `src/escenas/demos.tsx` | La app real: los dos bloques "app adelante, vida atrás" (agricultor en celular, municipio en laptop), el reporte, cualquier dispositivo y en vivo. Aquí están los zooms (`Z_CHACRA`, `Z_MUNI`) y qué plano de la historia va detrás de cada toque (`M_CHACRA`, `M_MUNI`) |
| `src/escenas/graficos.tsx` | Problema, costo, solución (27 km → 3 km), la prueba (barras), fases, quién paga, lo que sabemos y cierre |
| `src/comp/trans.tsx` | Transiciones, plano de historia (`Toma`: clip o imagen con parallax), títulos, tarjetas, cuadrícula, fondo desenfocado |
| `src/comp/dispositivos.tsx` | Marcos de celular, tablet y laptop con sombra, reflejo, círculo en cada toque y zoom |
| `src/comp/banda.tsx` | Música, efectos, un clic en cada toque y un barrido en cada transición |

`src/escenas/animadas.tsx`, `demo.tsx`, `cierre.tsx` y `personaje.tsx` son del montaje anterior (4:30 con voz) y ya no se usan.

## De dónde salen los assets (no están en git)

- **Imágenes y clips:** proyecto **"Qasa" de Higgsfield**. Las imágenes van en `public/personajes/` y los clips de Seedance 2.0 en `public/clips_ia/escena_X.mp4`.
- **`public/fondos/X.jpg`**: las mismas imágenes en JPG de 2400 px (así el render va más rápido). Se rehacen con:
  `npx remotion ffmpeg -y -i public/personajes/escena_X_completa.png -vf scale=2400:-2 -q:v 3 public/fondos/X.jpg` (para `a` y `h` se usa `escena_X_fondo.png`).
- **Clips que pueden llegar después** (`escena_f`, `i`, `j`, `k`, `l`): se copian a `public/clips_ia/` y se vuelve a correr `npm run render`. Mientras falten, cada plano usa la imagen más parecida con parallax:

  | Clip | Qué es | Mientras falte |
  |---|---|---|
  | `escena_f.mp4` | Tapan la papa con paja | `fondos/f.jpg` con parallax y paja que vuela |
  | `escena_i.mp4` | Los vecinos también tapan sus chacras | `fondos/f.jpg` y `fondos/h.jpg` |
  | `escena_j.mp4` | Funcionarios reunidos en la oficina | `fondos/h.jpg` (la municipalidad) |
  | `escena_k.mp4` | Cargan el camión | `fondos/h.jpg` (recorte al camión) |
  | `escena_l.mp4` | El camión llega a la puna, las familias reciben la ayuda | `fondos/h.jpg` y `fondos/g.jpg` |

- **Demo de la app:** `public/demo/`, grabada con Playwright sobre la app congelada, con el **Python del sistema** (el del `.venv` no tiene Playwright): `python video/grabar_demo.py` desde la raíz (o tomas sueltas: `chacra`, `reporte`, `municipio`, `tablet_chacra`, `laptop_chacra`, `tablet_muni`, `mapas`, `vivo`, `semana`). Usa su propio servidor en el puerto 8010 y devuelve los CSV de `app/salidas` como estaban. Graba `reporte` antes que `municipio`: el aviso "Nuevo" de Chavín sale de ese reporte.
  - Los segundos de cada toma son los del video: si cambian, hay que ajustar `M_CHACRA`, `M_MUNI`, `Z_CHACRA` y `Z_MUNI` en `src/escenas/demos.tsx` y los toques importantes en `src/comp/banda.tsx`.
  - La grabación escribe `src/toques.json` (círculo y clic de cada toque).
- **Efectos generados en código:** `python video/scripts/sfx.py` crea `sfx_clic.wav`, `sfx_golpe.wav` y `sfx_camion.wav` en `public/audio/`.
- **Qué se sube a git:** `src/`, `scripts/`, `grabar_demo.py`, `CREDITOS.md`, `LEEME.md`, `GUION_VOCES.md`, `package.json`, `package-lock.json` y `remotion.config.ts`.

## Qué cambiar a último momento

- `src/datos.ts`: `SCORE_PUBLICO`, integrantes, link del repo, tiempos de cada escena, subtítulos en quechua (por revisar) y volumen de la música (`M`).
- `src/escenas/demos.tsx`: textos de las tarjetas de cada toque y zooms.
- No hay voces en el montaje: `GUION_VOCES.md` es del montaje anterior. Las frases del narrador para CapCut están en `docs/GUION_VIDEO.md`.

## Lo que no entró

- **Rancha:** no se grabó (el servidor puede tardar o no tener torch).
- **Informe PDF:** la app lo abre en otra pestaña, que la grabación no ve. Se muestra el toque en el botón y el marco legal (Ley 29664) que sí está en pantalla.
- **"Próximas noches":** en el caso del 28 de julio no hay botón para pasar a otra noche; se muestra la fila con las tres noches siguientes.
