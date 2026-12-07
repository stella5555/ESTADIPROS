# Reporte del producto · ESTADIPROS

**Integrantes:**

- Hilary Penelope Cruz
- Yuriko Paucar Diaz
- [PENDIENTE: confirmar los nombres completos y agregar a quien falte]

**Producto:** Qasa · Escudo contra Heladas. Se ejecuta en local en 4 pasos, ver el [README](README.md).

**Video pitch:** [PENDIENTE: link]

> [PENDIENTE: borrar esta nota al entregar] Borrador del 6 de diciembre. El modelo final todavía no está congelado. Todo lo que depende de él está marcado con [PENDIENTE] y lleva al lado el valor más reciente como referencia. Los números del producto (secciones 3 y 4) se midieron con E13, el modelo que la app carga hoy.

![Qasa: la chacra dibujada, la alpaca guía con la orden para el agricultor y el relieve de 3 km en 3D](docs/qasa_chacra.png)

---

## 1. ¿Qué modelo o arquitectura usaron?

Usamos una mezcla de dos familias de modelos, entrenadas solo con la data oficial:

- **Redes convolucionales.** Cada red lee el GFS de varias horas alrededor de la hora que predice (desde ±2 h hasta ±12 h, según la variante), lo procesa en su grilla de 27 km con bloques residuales, lo lleva a la malla de 3 km y lo refina ahí junto con el relieve: altura, pendiente y orientación calculadas del DEM oficial, más latitud, longitud y hora del día. Tres variantes usan un decodificador residual con dilataciones y una usa una U-Net, cada una con varias semillas. La red no predice la variable completa, sino una corrección: unas redes corrigen la climatología de cada hora y otras corrigen el GFS interpolado, que aguanta mejor el paso de junio a julio.
- **Regresión ridge con kernel.** Es el downscaling estadístico clásico: toma el GFS de ±6 h recortado al entorno del valle y predice el mapa de 3 km. Se equivoca en cosas distintas que la red, y por eso la mezcla mejora las cuatro variables.
- **Un modelo aparte para las 00 UTC.** Al revisar la data vimos que el modelo regional de 3 km arranca cada día a las 00 UTC desde el GFS: a esa hora su mapa es casi una función directa del GFS de la misma hora. Para esa hora entrenamos un ridge solo con las 00 UTC del train, y su error ahí es menos de la mitad que el de la mezcla general.

La mezcla final promedia las redes y los ridges con un peso distinto para cada variable (RH, T, U, V). La pérdida de las redes es el error cuadrático sobre la corrección normalizada, en la misma escala que usa la métrica de la competencia.

Validamos con cortes temporales, nunca al azar: entrenamos hasta el 15 de junio de 2024 y medimos del 16 al 30 de junio. Como el test es julio, también medimos a un mes de distancia (entrenar hasta el 15 de mayo y medir en esa misma quincena) para ver qué piezas aguantan el cambio de estación. La época de corte de cada red y los pesos de la mezcla se eligieron ahí, nunca con el leaderboard.

[PENDIENTE: revisar esta descripción y llenar la tabla cuando se congele el modelo. Hoy describe E15, el último envío.]

| | |
|---|---|
| Arquitectura | [PENDIENTE] Referencia, E15: 32 CNN (20 que corrigen la climatología y 12 que corrigen el GFS interpolado) + 3 ridges con kernel, mezclados por variable, + 1 ridge dedicado a las 00 UTC |
| Parámetros / tamaño de los pesos | [PENDIENTE] Referencia, E13 (el que carga la app hoy): 83 millones de parámetros · 332 MB en 20 archivos de menos de 50 MB |
| Score en el leaderboard público | [PENDIENTE] Referencia: 0.50810 (E15) · 0.49826 (E13) |
| Score en tu validación local | [PENDIENTE] Referencia: 0.4059 (E15) · 0.3954 (E13). La validación local es más exigente que el leaderboard: el starter saca 0.338 en local y 0.428 en público |
| Tiempo de inferencia (24 horas de pronóstico) y hardware | [PENDIENTE] Referencia, E13: 7.4 segundos en la CPU de una laptop (8 hilos, sin GPU) |

## 2. ¿Para quién es y qué problema le resuelve?

Qasa ("helada" en quechua) tiene dos usuarios que se conectan:

- **El agricultor o ganadero de altura de Áncash** (papa, maíz, crías de alpaca u ovino). Cada tarde decide si protege su chacra o sus animales esa noche. Hoy no tiene un pronóstico para su chacra: el que existe da una sola cifra para el valle, la puna y el nevado. Si protege sin necesidad, gasta agua, paja y jornales; si no protege y hiela, puede perder la campaña o las crías. Con Qasa dice dónde está su chacra y qué protege, y recibe un semáforo con una acción y una hora: "Protege tu papa antes de las 9 p. m.".
- **El municipio o la oficina de Defensa Civil.** Cada mañana decide a qué sectores manda primero frazadas, kits veterinarios y heno, con un presupuesto que no alcanza para todos. Con Qasa filtra su provincia y ve sus sectores ordenados por riesgo, qué enviar a los tres primeros y los reportes "¿Heló?" que mandaron los propios agricultores.

![Vista Municipio: los 13 sectores de la provincia de Recuay ordenados por riesgo, con qué enviar a los tres primeros](docs/qasa_municipio.png)

## 3. ¿Cuál es la propuesta de valor del producto?

El agricultor sabe, para su propia chacra, si esta noche hiela y hasta qué hora puede actuar. El municipio sabe a qué sectores mandar ayuda primero y qué mandar. Las dos respuestas salen de la misma predicción. Para el agricultor sería gratis: lo pagaría el municipio o el gobierno regional, con su presupuesto de gestión de riesgos.

En 12 noches que el modelo no vio (16 al 30 de junio de 2024, celdas sobre 3,000 m), la temperatura mínima de la noche de nuestro modelo tiene un error de 0.9 °C; la del GFS solo, 3.3 °C. Con la corrección que aplica la app, detecta el 82 % de las heladas con 16 % de falsas alarmas. El GFS solo detecta el 38 %, y 6 de cada 10 de sus alertas son falsas. Cada falsa alarma que se evita es agua, paja y jornales que el agricultor no gasta. [PENDIENTE: recalcular con el modelo final usando `app/calibrar.py`; estos números son de E13]

## 4. ¿Por qué tu producto es diferente a algo usual?

Una app de clima muestra un mapa o una cifra para toda la zona. Qasa:

- **Entrega una decisión con hora, no un mapa.** El aviso es un semáforo con una orden ("Protege tu papa antes de las 9 p. m."). Se puede escuchar y sale listo para WhatsApp, en español y en quechua ancashino.
- **Se entiende sin leer: la chacra viva.** La pantalla principal es un dibujo de la parcela. La papa se escarcha a la hora en que la temperatura cruza su umbral, la cría entra al cobertizo cuando hay riesgo y una alpaca guía se pone chullo (ámbar) y poncho (rojo). El usuario arrastra la luna para recorrer la noche hora por hora, y arrastra la manta sobre la chacra para marcar "protegí mi chacra". La primera vez, una manito le enseña los dos gestos en 10 segundos.
- **Habla de su chacra, no de la región.** Con "Usar mi ubicación", o tocando el relieve 3D, Qasa responde para esa celda de 3 km aunque no sea un pueblo de la lista. El botón "¿Por qué en mi chacra?" lo explica con su altura frente a Huaraz y con las dos cifras lado a lado: la del pronóstico global de 27 km y la de Qasa a 3 km.
- **Separa el valle de la puna.** En la noche del 28 de julio de 2024, el pronóstico global solo daba 0 °C o menos en 30 de los 49 sectores; Qasa, en 4. En Recuay (3,533 m, fondo de valle) el global marcaba −1.4 °C y Qasa 4.3 °C. En Carpa (4,554 m, puna), Qasa marcó −1.7 °C. Esa noche es del periodo de test y no tiene dato observado: el respaldo es la validación de la sección 3. [PENDIENTE: actualizar con el modelo final; cifras de E13]
- **Usa las cuatro variables del modelo.** La alerta de cultivos usa la temperatura. La de las crías usa la sensación térmica, que combina la temperatura con el viento (U y V). La humedad (RH) y el viento entran en la vista "Más usos", que muestra la misma celda con otros cinco perfiles (chuño, guías de montaña, transporte en abras, quemas y fumigación) cambiando solo la tabla de umbrales.
- **Conecta a dos usuarios.** A la mañana siguiente, el agricultor responde "¿Heló?" con un toque. Su reporte aparece en la vista del municipio, al lado de lo que predijo el modelo.
- **Hace la cuenta y dice sus límites.** El agricultor pone cuánto le cuesta proteger y cuánto perdería, y Qasa le dice si esta noche le conviene. En modo en vivo, la app avisa que el modelo se entrenó con datos de febrero a junio. Si la ubicación cae fuera de la Cordillera Blanca, dice que todavía no cubre esa zona.

## 5. ¿Cómo usa el producto la salida de tu modelo?

1. `app/gfs_forecast.py`, el script de la plantilla, baja el GFS actual de Open-Meteo (grilla de 17×13, las próximas 48 horas). `app/pronostico.py` lo guarda en caché y lo refresca cada 3 horas.
2. `app/modelo_final.py` carga **el mismo modelo de la submission de Kaggle** (las mismas redes, los mismos ridges y los mismos pesos de mezcla, leídos de `models/`) y produce mapas de 3 km de RH, T, U y V para cada hora. Lo comprobamos con E13: con el GFS archivado de julio de 2024, la app devuelve la misma predicción que la submission (diferencia máxima de 0.0001). [PENDIENTE: repetir la comprobación con el modelo final y nombrar aquí su receta en `models/`]
3. `app/heladas.py` toma la celda de 3 km del usuario, calcula la mínima de la noche y la compara con el umbral del cultivo y su etapa (FAO, *Frost Protection*, tabla 4.5), más 2 °C de margen porque la hoja se enfría más que el aire. Para las crías usa la sensación térmica. Con el error del modelo medido en validación calcula el riesgo de daño: rojo desde 75 %, ámbar desde 15 % y verde por debajo. La hora límite para actuar es 2 horas antes de que empiece el frío, siempre entre las 5 p. m. y las 9 p. m.
4. `app/servidor.py` y `app/web/` (HTML y JavaScript, sin librerías) muestran el relieve de 3 km en 3D, con la helada encima, y las dos vistas:
   - **Mi chacra:** chacra viva, orden con hora, voz, WhatsApp, "¿Por qué en mi chacra?", "¿Me conviene proteger?" y el reporte "¿Heló?".
   - **Municipio:** filtro por provincia, sectores ordenados por el peor caso entre papa en flor y crías recién nacidas, qué enviar a los tres primeros, reportes del campo y el orden de despacho listo para WhatsApp.

Hay dos modos: **en vivo**, con el GFS de hoy, y **noche real**, con el GFS archivado del 28 de julio de 2024, porque en diciembre casi no hiela en la zona.

Alrededor del modelo solo hay reglas simples y plantillas fijas: los umbrales de la FAO, las coordenadas de 49 centros poblados (GeoNames), la voz del navegador y un enlace de WhatsApp. No usamos LLM. Nada de eso entra al modelo, que está congelado: los reportes de los usuarios no lo reentrenan.

## 6. Limitaciones y próximos pasos

- **Aire, no hoja.** El modelo predice la temperatura del aire a 2 m en celdas de 3 km. La hoja puede estar más fría, y una hondonada puede ser más fría que el promedio de su celda. Por eso el umbral lleva un margen de 2 °C, que es un supuesto nuestro.
- **Época y zona.** El modelo se entrenó con datos de febrero a junio de 2024 y solo cubre la Cordillera Blanca. Fuera de esos meses esperamos más error, y la app lo avisa en modo en vivo.
- **Viento.** U y V son las variables que el modelo predice con más error (ver `EXPERIMENTOS.md`), así que la sensación térmica de las crías es menos confiable que la temperatura.
- **Sin pruebas con usuarios.** Todavía no lo probamos con agricultores ni con un municipio. La noche de julio que usa la demo no tiene dato observado.
- **Umbrales.** Los de papa y maíz vienen de la FAO. El de las crías es provisional: falta validarlo con un veterinario o con una fuente oficial. Los de "Más usos" son ilustrativos.
- **Quechua y voz.** Las plantillas en quechua ancashino están en borrador, a la espera de la revisión de un hablante, y la app lo dice en pantalla. La voz es la del navegador, en español. [PENDIENTE: actualizar esta línea si un hablante las revisa antes de la entrega]
- **Reportes.** Se guardan en un archivo del servidor, sin cuentas ni verificación. "Protegí mi chacra" queda solo en el teléfono. El cálculo que ajusta el margen de la alerta con los reportes ya existe (`margen_sugerido` en `app/heladas.py`), pero todavía no se aplica solo.
- **Sectores.** La lista tiene 49 centros poblados con coordenadas de GeoNames. Falta cargar los anexos reales de cada distrito con el municipio.

Próximos pasos: un piloto con un municipio en la campaña de heladas (mayo a agosto), alertas automáticas por WhatsApp o SMS a las 6 p. m., audio grabado por un hablante de quechua y, después de la competencia, usar los reportes y las estaciones del SENAMHI para reentrenar el modelo. El mismo motor sirve para otros perfiles cambiando solo la tabla de umbrales: chuño, quemas, fumigación, guías de montaña y transporte en abras.
