# Registro de experimentos · ESTADIPROS

Validación local: corte temporal desde `2024061600` (últimas 2 semanas de junio). La métrica es `1 − mean(RMSE_v / RMSE_clim_v)` y mayor es mejor.
Solo se adopta lo que mejora en la validación local. No se decide mirando el leaderboard público.

| # | Fecha y hora | Quién | Cambio | Score val | RMSE RH / T / U / V | Score público | ¿Se adopta? | Notas |
|---|---|---|---|---|---|---|---|---|
| E0 | 06 dic 01:32 | Claude (local, CPU) | Starter sin cambios (CNN chica, 25 épocas, semilla 0) | 0.3377 | 9.921 / 0.973 / 1.719 / 1.609 | | Base | Mejor época: 21 de 25 (la última da 0.3368). 6 min en CPU, unos 14 s por época. Climatología en val: RMSE 17.177 / 2.010 / 2.261 / 1.946. Mejora relativa a la climatología por variable: RH 0.42 · T 0.52 · U 0.24 · V 0.17, así que el margen está en el viento. La predicción de RH sale fuera de [0, 100] (−22 a 111): recortarla es una mejora gratis. Submission: `data/subs/E0_starter.csv`. |
