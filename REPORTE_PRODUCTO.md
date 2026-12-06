# Reporte del producto · ESTADIPROS

**Integrantes:** [PENDIENTE: nombres de los integrantes]
**Producto:** Qasa · Escudo contra Heladas. Se ejecuta en local, ver el `README.md`.
**Video pitch:** [PENDIENTE: link]

> Borrador del 6 de diciembre. Los números del modelo corresponden al envío E13. Si el modelo final cambia, hay que actualizar la sección 1 y volver a correr `app/calibrar.py`.

---

## 1. ¿Qué modelo o arquitectura usaron?

Usamos una mezcla de dos familias de modelos, entrenadas solo con la data oficial:

- **Redes convolucionales (20 en total).** Cada red lee el GFS de varias horas alrededor de la hora que predice (desde ±3 h hasta ±12 h, según la variante), lo procesa en su grilla de 27 km con bloques residuales, lo lleva a la malla de 3 km y lo refina ahí junto con el relieve: altura, pendiente y orientación calculadas del DEM oficial, más latitud, longitud y hora del día. Tres variantes usan un decodificador residual con dilataciones y una usa una U-Net. Cada variante se entrenó con 5 semillas. La red no predice la variable completa: predice la corrección sobre la climatología de cada hora.
- **Regresión ridge con kernel (2 modelos).** Es el downscaling estadístico clásico: toma el GFS de ±6 h recortado al entorno del valle y predice el mapa de 3 km. Se equivoca en cosas distintas que la red, y por eso la mezcla mejora las cuatro variables.
- **Un modelo aparte para las 00 UTC.** Al revisar la data vimos que el modelo regional de 3 km arranca cada día a las 00 UTC desde el GFS: a esa hora su mapa es casi una función directa del GFS de la misma hora. Para esa hora entrenamos un ridge solo con las 00 UTC del train, y su error ahí es menos de la mitad que el de la mezcla general.

La mezcla final promedia las redes y los ridges con un peso distinto para cada variable (RH, T, U, V). La pérdida de las redes es el error cuadrático sobre la corrección normalizada, en la misma escala que usa la métrica de la competencia. Validamos con un corte temporal: entrenamos hasta el 15 de junio de 2024 y medimos del 16 al 30 de junio. La época de corte de cada red y los pesos de la mezcla se eligieron ahí, nunca con el leaderboard.

| | |
|---|---|
| Arquitectura | Ensamble de 20 CNN (3 variantes residuales y 1 U-Net, 5 semillas cada una) + 2 ridges con kernel (RBF y lineal), mezclados por variable, + 1 ridge dedicado a las 00 UTC |
| Parámetros / tamaño de los pesos | 83 millones de parámetros en total · 332 MB (cada archivo pesa menos de 50 MB) |
| Score en el leaderboard público | [PENDIENTE: score de E13] (la versión anterior, E11, sacó 0.48975) |
| Score en tu validación local | 0.3954 (E13). La validación local es más exigente que el leaderboard: el starter saca 0.338 en local y 0.428 en público |
| Tiempo de inferencia (24 horas de pronóstico) y hardware | 7.4 segundos en la CPU de una laptop (8 hilos, sin GPU) |

## 2. ¿Para quién es y qué problema le resuelve?

Qasa tiene dos usuarios que se conectan:

- **El agricultor o ganadero de altura de Áncash** (papa, maíz, crías de alpaca u ovino). Cada tarde decide si protege su chacra o sus animales esa noche. Hoy decide mirando el cielo o con un pronóstico que da una sola cifra para el valle, la puna y el nevado. Si protege sin necesidad, pierde agua, paja y jornales; si no protege y hiela, pierde la campaña o las crías. Con Qasa elige su sector y qué protege, y recibe un semáforo con una acción y una hora: "Protege tu papa antes de las 9 p. m.".
- **El municipio o la oficina de Defensa Civil.** Cada mañana decide a qué anexos manda primero frazadas, kits veterinarios y heno, con un presupuesto que no alcanza para todos. Con Qasa ve los sectores ordenados por riesgo para la noche y los reportes de daño que enviaron los propios agricultores.

## 3. ¿Cuál es la propuesta de valor del producto?

El agricultor sabe, sector por sector, si esta noche hiela en su chacra y hasta qué hora puede actuar, y el municipio sabe a dónde mandar ayuda primero, todo con la misma predicción.

En fechas que el modelo no vio (16 al 30 de junio de 2024, celdas sobre 3,000 m), la temperatura mínima de la noche de nuestro modelo se equivoca en promedio 0.9 °C; la del GFS solo, 3.3 °C. Con la corrección que aplica la app, el modelo detecta el 82 % de las heladas con 16 % de falsas alarmas. El GFS solo detecta el 38 % y 6 de cada 10 de sus alertas son falsas.

## 4. ¿Por qué tu producto es diferente a algo usual?

- **Entrega una decisión, no un mapa.** Cada aviso termina en una acción y una hora, se puede escuchar en voz alta y sale listo para WhatsApp, en español y en quechua ancashino.
- **El relieve es el modelo.** La pantalla muestra en 3D las celdas de 3 km del modelo y cómo avanza el frío durante la noche. Un botón cambia al pronóstico global solo, para ver la diferencia en el mismo lugar.
- **Habla del sector del usuario, no de la región.** La noche del 28 de julio de 2024 el GFS solo daba helada en 19 de 32 pueblos de la zona. Nuestro modelo separó la puna (Carpa, a 4,550 m: −1.7 °C) del fondo del valle (Caraz: 9.9 °C).
- **Hace la cuenta del agricultor.** Proteger cuesta agua, paja y jornales. El agricultor pone cuánto le cuesta proteger y cuánto perdería, y Qasa le dice si esta noche le conviene, según la probabilidad de daño en su chacra.
- **Cualquier chacra, no solo los pueblos.** Al tocar un punto del relieve, la app responde para esa celda de 3 km del modelo.
- **Conecta a dos usuarios.** Los reportes "¿hubo helada?" del agricultor le llegan al municipio y sirven para ajustar el margen de la alerta.
- **Dice cuánto se equivoca.** Muestra la probabilidad de daño, la comparación con el GFS solo y su historial de aciertos.
- **Usa las cuatro variables del modelo.** Para las crías, el umbral es la sensación térmica, que combina la temperatura con el viento (U y V).

## 5. ¿Cómo usa el producto la salida de tu modelo?

1. `app/gfs_forecast.py` baja el GFS actual de Open-Meteo (grilla de 17×13, las próximas 48 horas). Se guarda en caché y se refresca cada 3 horas.
2. `app/modelo_final.py` carga **el mismo modelo de la submission de Kaggle** (las mismas redes, los mismos ridges y los mismos pesos de mezcla) y produce mapas de 3 km de RH, T, U y V para cada hora. Lo comprobamos: con el GFS archivado de julio de 2024, la app devuelve la misma predicción que nuestra submission (diferencia máxima de 0.0001).
3. `app/heladas.py` toma la celda de 3 km de cada sector, calcula la mínima de la noche y la compara con el umbral del cultivo y su etapa (FAO, tabla 4.5) o de las crías (sensación térmica). Con el error del modelo medido en validación calcula la probabilidad de daño y el semáforo.
4. `app/servidor.py` y `app/web/` muestran el relieve de 3 km en 3D con la helada de la noche encima. La vista del agricultor da la orden con hora, los pasos, el aviso en voz alta, el mensaje para WhatsApp y el reporte. La vista del municipio da el orden de despacho y los reportes del campo.

Hay dos modos: **en vivo**, con el GFS de hoy, y **caso real**, con una noche fría de julio de 2024. Alrededor del modelo solo agregamos reglas simples y plantillas fijas de mensajes; no usamos otros modelos ni otras fuentes de datos.

## 6. Limitaciones y próximos pasos

- **Aire, no hoja.** El modelo predice la temperatura del aire a 2 m en celdas de 3 km. La helada sobre la hoja puede ser más fría, y una hondonada puede ser más fría que el promedio de su celda. Por eso el umbral lleva un margen de 2 °C, que es un supuesto nuestro y que los reportes de campo permitirán ajustar.
- **Época del año.** El modelo se entrenó con datos de febrero a junio de 2024. Julio y diciembre quedan fuera de ese rango, y ahí esperamos más error.
- **Umbrales.** Los de papa y maíz vienen de la FAO. El de las crías es provisional: falta validarlo con un veterinario o con una fuente oficial.
- **Quechua.** Las plantillas están en borrador y falta la revisión de un hablante de quechua ancashino. [PENDIENTE: quitar esta línea cuando se revise]
- **Sectores.** La lista tiene 49 centros poblados con coordenadas de GeoNames. Falta cargar los anexos reales de cada distrito con el municipio.

Próximos pasos: probar el piloto con un municipio en la campaña de heladas (mayo a agosto), enviar las alertas por WhatsApp o SMS de forma automática a las 6 p. m. y, después de la competencia, usar los reportes y las estaciones del SENAMHI para reentrenar el modelo. El mismo motor sirve para otros perfiles con solo cambiar la tabla de umbrales: rutas de montaña para guías y hielo en carreteras de altura.
