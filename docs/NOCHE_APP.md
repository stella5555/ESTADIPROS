# Noche del 6 al 7 de diciembre · agente de la app

Escrito el lunes 7 de diciembre de 2026, 4 a. m. Rama `producto`, **sin push**.

**En corto.** Los cuatro puntos están hechos, probados y en commits. Hay tres cosas que conviene saber antes de grabar el video:

1. **Hoy la rancha en vivo sale en ámbar, no en rojo.** Con el pronóstico de hoy, 14 de 49 sectores dicen "RANCHA: riesgo medio · Revisa tus hojas" y ninguno llega a "Fumiga antes del `<día>`". La frase del pitch "fumiga antes del jueves" hoy no aparece en pantalla.
2. **El modelo ve poco la humedad alta.** En la validación marcó solo el 36 % de las horas que de verdad tuvieron 90 % o más de humedad. Está dicho en la app; hay que decirlo también en el reporte y en el video.
3. **`app/salidas/` tiene reportes de prueba** (`reportes.csv` y `acciones.csv`: Carpa y Huántar en la noche del 28 de julio, y Carpa en la de hoy). Salen en Municipio y en la constancia. No los borré porque no me toca borrar archivos sin preguntar; git ignora esa carpeta, así que no viajan al repo.

## 1. Qué se hizo

| Punto | Qué quedó | Commits |
|---|---|---|
| 1 · Primera pantalla del agricultor | Alerta con una sola respuesta, tres botones grandes ("Ya lo hice", "Escuchar", "Avisar") y "Ver detalle" | `4db1236` |
| 2 · Caché en disco del GFS | Cada descarga se guarda en `app/cache/`. Si Open-Meteo falla se usa la última y la app dice de cuándo es | `fea7fd3` |
| 3 · Rancha de la papa | Perfil "Papa · rancha", 72 h de hora en hora, semáforo, "Fumiga antes del `<día>`", SMS de 160 caracteres y columna en Municipio | `7720ea9` `551bb72` `c8276b7` `4ffe13c` |
| 4 · Constancia de helada | PDF de una hoja; el botón "Descargar constancia" aparece en Plan cuando hay un reporte | `16dddf6` |

Archivos nuevos: `app/rancha.py`, `app/validar_rancha.py`, `app/datos/rancha_umbrales.json`, `app/datos/rancha_validacion.json`.
Archivos cambiados: `app/servidor.py`, `app/pronostico.py`, `app/pruebas_motor.py`, `app/web/qasa.js`, `app/web/qasa.css`, `app/web/arte.js`, `app/web/informe.js`.
`app/pronostico.py` no estaba en mi lista, pero la caché y la serie de la rancha viven ahí. No toqué `train/`, `app/modelo_*.py`, `app/gfs_forecast.py`, `models/`, `README.md` ni `REPORTE_PRODUCTO.md`.

## 2. Cómo verlo

Arrancar con `python app/servidor.py` y abrir `http://localhost:8000`. **Hay que reiniciar el servidor** después de bajar estos cambios: la interfaz pide la versión 5 de la API.

| Qué | Dirección |
|---|---|
| Rancha en vivo | `/?sector=Carpa&perfil=rancha` |
| Rancha con el detalle abierto | `/?sector=Carpa&perfil=rancha&abrir=detalle` |
| Otra variedad y otra fecha de fumigación | `/?sector=Carpa&perfil=rancha&variedad=MS&fumigo=3` |
| Rancha en el caso real (julio de 2024) | `/?sector=Carpa&perfil=rancha&modo=caso` |
| Municipio con la columna de rancha | `/?vista=muni&verdes` |
| Constancia | `/?sector=Carpa&perfil=papa&modo=caso&pestana=plan`, tocar un "Ya lo hice" o responder "¿heló?", y bajar hasta "Tu constancia de helada" |
| Simular que Open-Meteo no responde | arrancar con `QASA_SIN_RED=1 python app/servidor.py` |

Sin tocar la dirección: el perfil se elige en el botón de arriba a la derecha ("¿Qué quieres proteger?" → "De la rancha").

**La primera vez tarda.** La rancha pasa el modelo por 7 días hacia atrás y 3 hacia adelante, de hora en hora: cerca de 100 segundos en vivo y 140 en el caso real (que además baja 13 días de Open-Meteo). Después queda guardado y responde en menos de un segundo. En vivo se recalcula cada 6 horas. El servidor lo empieza a calcular solo al arrancar. No hizo falta bajar a pasos de 3 horas.

## 3. La rancha: fuente y cómo se usa

**Fuente de la tabla y de la regla**

> Fry, W. E., Apple, A. E., y Bruhn, J. A. (1983). Evaluation of potato late blight forecasts modified to incorporate host resistance and fungicide weathering. *Phytopathology*, 73(7), 1054-1059. doi `10.1094/Phyto-73-1054`.
> <https://www.apsnet.org/publications/phytopathology/backissues/Documents/1983Articles/Phyto73n07_1054.PDF>

Es el método de las "unidades de tizón" (blight units) de SimCast. De ahí salen la Tabla 1 (unidades) y la Tabla 3 (regla de decisión). El PDF es un escaneo: copié la tabla celda por celda y la comparé con la copia en texto de UC IPM. Coinciden las 60 celdas, y `python app/pruebas_motor.py` las vuelve a comprobar.

**Otras fuentes guardadas en `app/datos/rancha_umbrales.json`**

| Para qué | Fuente |
|---|---|
| Copia en texto de las mismas tablas y sus limitaciones | UC IPM, *Potato late blight* · <https://ipm.ucanr.edu/DISEASE/DATABASE/potatolateblight.html> |
| Uso del método en el Perú por el CIP y el SENAMHI | Giraldo et al. (2010), *Revista Peruana Geo-Atmosférica* (2), 56-67 · <https://web2.senamhi.gob.pe/rpga/pdf/2010_vol02/art5.pdf> |
| Síntomas en la hoja (el paso "revisa las hojas") | Pérez y Forbes (2010), *Potato late blight: technical manual*, CIP · <https://cipotato.org/wp-content/uploads/2014/08/005446.pdf> |

**Qué dice la fuente**

- Cada periodo de 24 horas, de mediodía a mediodía, se cuentan las horas seguidas con humedad relativa de 90 % o más y su temperatura promedio.
- Una tabla da de 0 a 7 unidades según la temperatura y la resistencia de la variedad (susceptible, moderadamente susceptible, moderadamente resistente).
- Se fumiga si pasaron 5 días o más desde la última fumigación **y** lo acumulado desde entonces pasa de 30, 35 o 40 unidades.

**Qué decidió el equipo (no la fuente)**

- El promedio de temperatura y la humedad del modelo se redondean al entero antes de entrar a la tabla.
- Rojo: la regla se cumple hoy o dentro de los tres periodos del pronóstico. Ámbar: el pronóstico suma unidades pero no se llega al límite. Verde: no suma.
- "Fumiga antes del `<día>`" es el día en que, según el pronóstico, lo acumulado pasa el límite.
- Si el agricultor no sabe su variedad se usa la susceptible, que avisa antes.
- Municipio usa el peor caso: variedad susceptible y 7 días o más sin fumigar.

**Qué no se usa y por qué**

- Las "unidades de fungicida" de la fuente dependen de la lluvia diaria, y el modelo no predice lluvia.
- El artículo del CIP y el SENAMHI cuenta las horas con más de 85 %. Aquí se usa el 90 % de la tabla original.
- Los criterios europeos de Smith y de Hutton piden mínimas de 10 °C, que casi no hay en la puna.

## 4. Cuánto acierta el modelo la humedad alta

Medido con la data oficial en la validación (16 al 30 de junio de 2024, época seca, 49 sectores, modelo E13). Sale de `python app/validar_rancha.py` y queda en `app/datos/rancha_validacion.json`.

| | Modelo de Qasa | GFS solo |
|---|---|---|
| Horas húmedas reales que marca | 36 % | 31 % |
| Avisos de hora húmeda que son falsos | 26 % | 72 % |
| Error en las horas húmedas | 9 puntos de humedad más seco | 10 puntos más seco |
| Unidades de tizón (lo real fueron 15) | 29 | 26 |
| Periodos con unidades que coinciden con los 12 reales | 4 de 20 | 2 de 16 |

Lectura honesta: el modelo es mejor que el GFS solo, sobre todo en falsos avisos, pero **se le escapan dos de cada tres horas húmedas**. La alerta de rancha sirve como aviso para ir a revisar las hojas, no como orden de fumigar.

- Probé bajar el umbral a 86 u 87 % para compensar. Iguala la frecuencia, pero infla las unidades (55 contra 15). Dejé el 90 % de la fuente, sin margen.
- **En época de lluvias no se pudo medir**: la data oficial va de febrero a junio y no quedan fechas sin ver en los meses húmedos.
- Si cambia el modelo final (hay un `models/modelo_E15.json` sin subir), hay que volver a correr `validar_rancha.py` con sus predicciones de validación.

**Resultado de hoy (7 de diciembre, 3 a. m.), variedad susceptible y 7 días sin fumigar:** 35 sectores en verde, 14 en ámbar y 0 en rojo. Carpa lleva 11 unidades de 30. Huaraz, Caraz y Chacas salen en verde: el modelo les da entre 86 y 89 % de humedad de noche, justo debajo del umbral.
**Caso real (28 de julio de 2024):** los 49 sectores en verde. Es época seca; cuadra con la idea del calendario (heladas en seca, rancha en lluvias).

## 5. Qué falta

- **Push.** Lo hace Stella: `git push origin producto` (son 8 commits con este archivo).
- **README y REPORTE_PRODUCTO** (agente de docs): sumar la rancha con su fuente y su riesgo, la constancia, y los créditos que siguen pendientes (INEI y mapa base).
- **Quechua para la rancha.** Los mensajes de rancha salen solo en español. No inventé las plantillas: necesitan un hablante.
- **Más historia hacia atrás.** Se cuentan solo 7 días. "7 días o más sin fumigar" queda corto si pasaron dos semanas, y por eso es difícil llegar a 30 unidades. Ampliar a 14 días es un cambio chico pero en varios sitios (la ventana de `obtener_rancha` en `app/pronostico.py`, `DIAS_ATRAS` y `FUMIGO` en `app/rancha.py`, y las opciones de "¿cuándo fumigaste?" en `app/web/qasa.js`), y cuesta cerca de un minuto más la primera vez. No lo probé.
- **"Ya fumigué" no llega al municipio.** Se guarda solo en el equipo del agricultor.
- **El informe PDF del municipio no lleva la rancha.** Sí está en la tabla, en la hoja de cada sector y en el CSV.
- **El mapa sigue mostrando temperatura.** Con el perfil de rancha solo cambian de color los puntos de los sectores.
- **Probar en un celular de verdad** y clonar el repo en una carpeta limpia. Todo lo probé en Chrome sin ventana, a 375 px y a 1366 px.

## 6. Qué no funciona o no se probó

- **No hay rojo de rancha en la demo de hoy** (ver arriba). El camino del rojo está cubierto por las pruebas con datos armados, no con el pronóstico real.
- **Salto de una hora a las 7 p. m.** El modelo tiene una pieza dedicada a las 00 UTC y a esa hora la humedad puede saltar (en Caraz, 68 → 96 → 71 %). En el gráfico de 72 horas se ve como una barra suelta. Una hora sola no suma unidades. No lo corregí: es del modelo.
- **La constancia muestra el pronóstico de ahora, no el de cuando se avisó.** Lleva la fecha de descarga del GFS, y cada "¿heló?" guarda la mínima que daba el modelo al responder. En el caso real mezcla una noche de julio de 2024 con reportes de diciembre de 2026; sirve para la demo, no como documento.
- **La descarga del PDF en un celular real no se probó.** Comprobé que el archivo se arma y que el botón lo entrega; lo abrí convertido a imagen.
- **"Compartir"** (informe del municipio) sigue probado solo con un menú simulado.
- **Sin internet en un clon limpio** no hay caso real ni rancha: los archivos del GFS viven en `app/salidas/` y `app/cache/`, que git ignora. La primera corrida necesita conexión.
- **El SMS en quechua de heladas** sigue siendo un borrador sin revisar.
- No existe `models/modelo_final.json`; el servidor carga `models/modelo_E13.json`.

## 7. La constancia de helada

- Una hoja A4: fecha de la noche, lugar (provincia, distrito, altura y coordenadas de la celda de 3 km), qué protege, la alerta, mínima del aire con su hora, horas bajo 0 °C, riesgo de daño, la noche hora por hora y la mínima del GFS solo.
- "Lo que reportó el agricultor": cada "Ya lo hice" y cada respuesta a "¿heló?", con fecha y hora de registro. Dice que no están verificados.
- Tres líneas para llenar a mano: nombre, DNI y firma.
- Al pie: "Documento de apoyo generado por Qasa; no es un certificado oficial".
- Reutiliza `app/web/informe.js` (mismo armado de PDF, sin librerías).
- Sobre el Seguro Agrícola Catastrófico solo dice que sirve de respaldo y que no reemplaza la evaluación de daños en campo. No revisé qué documentos acepta el seguro.

## 8. Decisiones que tomé sin preguntar

- La rancha es un riesgo aparte sobre el mismo modelo; no la mezclé con los perfiles de helada.
- El botón del perfil dice "Rancha · de la papa" porque "Papa · rancha" no entraba a 375 px. En la hoja de perfiles sí dice "Papa · rancha".
- La alerta de helada en vivo sugiere mirar la rancha solo cuando no hay riesgo de helada y el perfil no es ganado.
- El aviso flotante ya no bloquea los toques: durante unos segundos no dejaba tocar el botón que quedaba debajo.
- No construí la ventana para fumigar, la quema de rastrojo ni el chuño.
