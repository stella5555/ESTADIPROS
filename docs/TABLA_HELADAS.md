# Heladas detectadas: Qasa frente al GFS

Para el video y el reporte. Se reproduce con `python train/e40_heladas.py`.

**Qué se midió.** Las 14 noches completas de la validación (del 15 al 29 de junio de 2024), que el modelo no vio al entrenar. Una helada es un píxel de 3 km cuya temperatura mínima de la noche (de 6 p. m. a 7 a. m., hora de Lima) llega a 0 °C o menos. La referencia es el mapa de 3 km del modelo regional WRF (la data oficial), no una estación en el campo. Se comparan el GFS interpolado a 3 km y Qasa (E32, el modelo que carga la app).

## Zona agrícola y ganadera (2 500 a 4 800 m, 1 903 píxeles)

| | GFS solo | Qasa |
|---|---|---|
| Heladas reales (píxel-noche) | 3 435 | 3 435 |
| Detectadas | 1 241 (36 %) | **2 218 (65 %)** |
| Se le escapan | 2 194 | **1 217** |
| Falsas alarmas (de cada 100 avisos) | 70 | **19** |
| Error de la mínima de la noche | 3.2 °C | **0.8 °C** |

Con el margen de seguridad de 1 °C (avisar cuando la mínima prevista es 1 °C o menos), Qasa detecta el **93 %** de las heladas, con 44 falsas alarmas de cada 100 avisos.

## Por franja de altura

| Franja | Heladas reales | GFS detecta | Qasa detecta | Falsas alarmas GFS | Falsas alarmas Qasa |
|---|---|---|---|---|---|
| 3 500 a 4 200 m (papa, valles altos) | 224 | 33 % | 42 % | 95 de cada 100 | 53 de cada 100 |
| 4 200 a 4 800 m (puna, alpacas y ovinos) | 3 210 | 36 % | 66 % | 52 de cada 100 | 16 de cada 100 |

Entre 2 500 y 3 500 m hubo una sola helada en esas noches. El GFS dio 313 avisos ahí, todos falsos; Qasa, ninguno.

## Frases para el video

- "Con el pronóstico global, de cada 100 avisos de helada, 70 son falsos. Con Qasa, 19."
- "El GFS ve 1 de cada 3 heladas. Qasa ve 2 de cada 3, y 9 de cada 10 con el margen de seguridad."
- "El error en la temperatura mínima de la noche baja de 3.2 °C a 0.8 °C."

## Lo que hay que decir con cuidado

- La referencia es una simulación de 3 km, no mediciones en la chacra. El modelo predice la temperatura del aire a 2 m; sobre la hoja puede hacer más frío, y por eso los umbrales llevan margen.
- Son 14 noches de junio. En la franja de 3 500 a 4 200 m hay pocas heladas (224), así que esos porcentajes son menos firmes.
- Las redes de esta medición son las versiones entrenadas hasta el 15 de junio (las de validación), no las finales, que usan todo el train.
