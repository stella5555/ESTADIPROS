# models/

Pesos del modelo de la submission E13 (score público 0.49826). Son los mismos que carga la app.

| Archivo | Qué es |
|---|---|
| `modelo_E13.json` | Receta del modelo final: qué redes y qué ridges se usan, la regularización de cada ridge, el peso de cada pieza por variable (RH, T, U, V) y el modelo dedicado a las 00 UTC (`hora0`) |
| `modelo_E11.json` | La versión anterior (score público 0.48975): igual que E13, sin el modelo de las 00 UTC |
| `E7full_s0.pt` … `E7full_s4.pt` | Red residual con ventana del GFS de t−3 a t+3, 5 semillas |
| `E8full_s0.pt` … `E8full_s4.pt` | Red residual con ventana de t−6 a t+6, 5 semillas |
| `E9full_s0.pt` … `E9full_s4.pt` | Red residual con ventana de t−12 a t+12, 5 semillas |
| `E6full_s0.pt` … `E6full_s4.pt` | Red con decodificador U-Net y ventana de t−2 a t+2, 5 semillas |

- Cada `.pt` guarda solo los pesos (el promedio móvil, EMA), sin el estado del optimizador. El más grande pesa 47 MB.
- Se entrenaron en la GPU de Kaggle solo con la data oficial. `train/submission_notebook.ipynb` repite ese entrenamiento de principio a fin.
- Los ridges no tienen archivo: la app los ajusta con `data/train.npz` la primera vez (`app/modelo_final.py`) y los guarda en `models/ridges_modelo_E13.npz` y `models/hora0_modelo_E13.npz`, que git ignora. Lo mismo pasa con las constantes de normalización (`models/e2_stats_full.npz`).
