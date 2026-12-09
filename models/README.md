# models/

Aquí van las recetas y los pesos del modelo que carga la app: **E32** (score público 0.51058), una de nuestras dos submissions finales de Kaggle.

## Recetas (vienen en el repositorio)

| Archivo | Qué es |
|---|---|
| `modelo_final.json` | El modelo de la app (E32): el promedio de `modelo_E19.json` y `modelo_E31.json` |
| `modelo_E19.json` | Mezcla de 3 ridges de kernel común + 12 redes A + 8 redes P + modelo de las 00 UTC |
| `modelo_E31.json` | Mezcla de 3 ridges con un kernel por variable + redes A, P y Q (32) + modelo de las 00 UTC |
| `modelo_E11.json`, `modelo_E13.json`, `modelo_E25.json`, `modelo_E32.json` | Versiones anteriores, para el historial |

Cada receta dice qué redes y qué ridges se usan, la regularización y el kernel de cada ridge, el peso de cada pieza por variable (RH, T, U, V) y el modelo dedicado a las 00 UTC (`hora0`).

## Pesos de las redes (se bajan de Drive)

Son 32 archivos, 563 MB en total. El link está en el [README principal](../README.md#pesos-del-modelo). Van sueltos en esta carpeta, sin subcarpetas.

| Archivos | Cuántos | Qué son |
|---|---|---|
| `E6Afull_s{0,1,2}.pt`, `E7Afull_…`, `E8Afull_…`, `E9Afull_…` | 12 | Redes maestras (A): aprenden solo del train |
| `E6Pfull_s{0,1}.pt`, `E7Pfull_…`, `E8Pfull_…`, `E9Pfull_…` | 8 | Alumnas (P): su maestra es el promedio de las redes A |
| `E6Qfull_s{0,1,2}.pt`, `E7Qfull_…`, `E8Qfull_…`, `E9Qfull_…` | 12 | Alumnas (Q): su maestra es la mezcla completa E23 |

Las cuatro configuraciones: E7 (ventana del GFS de t−3 a t+3), E8 (t−6 a t+6) y E9 (t−12 a t+12) usan un decodificador residual; E6 (t−2 a t+2) usa una U-Net.

- Cada `.pt` guarda solo los pesos (el promedio móvil, EMA), sin el estado del optimizador. El más grande pesa 48 MB.
- Se entrenaron en la GPU de Kaggle solo con la data oficial. `train/submission_notebook.ipynb` repite ese entrenamiento de principio a fin.
- Los ridges no tienen archivo: la app los ajusta con `data/train.npz` la primera vez (`app/modelo_final.py`) y los guarda en `models/ridges_<receta>.npz` y `models/hora0_<receta>.npz`, que git ignora. Lo mismo pasa con las constantes de normalización (`models/e2_stats_full.npz`).
- Los archivos `E{6,7,8,9}full_s{0..4}.pt` que vienen en el repositorio son de una versión anterior (E13). La app ya no los usa.
