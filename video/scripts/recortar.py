"""Quita el fondo gris plano (#8C8C8C) a los personajes de Higgsfield y los guarda como PNG transparente.

Uso: python video/scripts/recortar.py CARPETA_ENTRADA CARPETA_SALIDA

El fondo se estima con los bordes de la imagen. Solo se borra el gris conectado al borde
(o manchas grises grandes, como el hueco entre un brazo y el cuerpo), así la ropa gris
dentro del personaje no se agujerea. El borde se suaviza y se le quita el tinte gris.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage


def recortar(ruta_in: Path, ruta_out: Path, panel_celeste: bool = False) -> None:
    im = np.asarray(Image.open(ruta_in).convert('RGB')).astype(np.float32)
    h, w, _ = im.shape
    borde = np.concatenate([im[:8].reshape(-1, 3), im[-8:].reshape(-1, 3), im[:, :8].reshape(-1, 3), im[:, -8:].reshape(-1, 3)])
    fondo = np.median(borde, axis=0)

    dist = np.linalg.norm(im - fondo, axis=2)
    sat = im.max(axis=2) - im.min(axis=2)
    # Gris parecido al fondo: cerca en color y poco saturado
    parecido = (dist < 38) & (sat < 22)
    if panel_celeste:
        # b_mama: el contraluz vino dibujado como un panel celeste claro detrás de ella
        r, g, b = im[..., 0], im[..., 1], im[..., 2]
        parecido |= (b - r > 35) & (im.mean(axis=2) > 120) & (b > 150)

    etiquetas, n = ndimage.label(parecido)
    tocan = set(np.unique(np.concatenate([etiquetas[0], etiquetas[-1], etiquetas[:, 0], etiquetas[:, -1]]))) - {0}
    tam = ndimage.sum(parecido, etiquetas, index=np.arange(1, n + 1))
    grandes = {i + 1 for i, t in enumerate(tam) if t > 0.004 * h * w}
    es_fondo = np.isin(etiquetas, list(tocan | grandes))
    es_fondo = ndimage.binary_opening(es_fondo, iterations=1)
    # La apertura erosiona el marco de la imagen: el marco siempre es fondo
    es_fondo[:3], es_fondo[-3:], es_fondo[:, :3], es_fondo[:, -3:] = True, True, True, True

    # Alfa suave: 0 en el fondo, rampa de ~2 px hacia el personaje según la distancia de color
    alfa = np.where(es_fondo, 0.0, 1.0)
    cerca = ndimage.binary_dilation(es_fondo, iterations=2) & ~es_fondo
    alfa[cerca] = np.clip((dist[cerca] - 12) / 40, 0.25, 1.0)
    alfa = ndimage.gaussian_filter(alfa, 0.7)
    alfa[es_fondo & (ndimage.distance_transform_edt(es_fondo) > 2)] = 0

    # Borrar restos sueltos (líneas o manchas que no tocan a ningún personaje grande)
    lab, k = ndimage.label(alfa > 0.1)
    if k > 1:
        tams = ndimage.sum(np.ones_like(alfa), lab, index=np.arange(1, k + 1))
        quedan = [i + 1 for i, t in enumerate(tams) if t > 0.03 * tams.max()]
        alfa[~np.isin(lab, quedan)] = 0

    # Quitar el tinte gris del borde (des-mezclar con el color de fondo)
    a = np.clip(alfa, 0.05, 1)[..., None]
    limpio = np.clip((im - fondo * (1 - a)) / a, 0, 255)
    rgb = np.where(alfa[..., None] < 0.999, limpio, im)

    out = np.dstack([rgb, alfa * 255]).astype(np.uint8)
    # Recortar al personaje con un margen
    ys, xs = np.where(alfa > 0.05)
    m = 24
    out = out[max(0, ys.min() - m):ys.max() + m, max(0, xs.min() - m):xs.max() + m]
    Image.fromarray(out, 'RGBA').save(ruta_out, optimize=True)
    print(f'{ruta_out.name}: fondo {fondo.round()}, {out.shape[1]}x{out.shape[0]}')


if __name__ == '__main__':
    ent, sal = Path(sys.argv[1]), Path(sys.argv[2])
    sal.mkdir(parents=True, exist_ok=True)
    for p in sorted(ent.glob('*.png')):
        recortar(p, sal / p.name, panel_celeste=p.name.startswith('b_'))
