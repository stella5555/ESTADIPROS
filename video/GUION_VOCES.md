# Guion de voces · Qasa

> **Obsoleto (versión de 4:30).** El video final es el de 5:00 sin voz, y la voz se graba encima en CapCut. Las frases del narrador están en la última columna de [docs/GUION_VIDEO.md](../docs/GUION_VIDEO.md).


Todo lo que hay que grabar para el video, con el nombre de cada archivo. Cuando un archivo se pone en `video/public/audio/` con su nombre, **entra solo en su lugar** y la música baja mientras suena. No hace falta tocar código.

## Cómo grabar (sirve el celular)

- Un archivo por línea, con el nombre exacto de la tabla. Sirve `.m4a` (la nota de voz del celular), `.mp3` o `.wav`.
- Cuarto silencioso y sin eco (ropa o cortinas alrededor ayudan), el celular a un palmo de la boca y sin tocarlo.
- Medio segundo de silencio antes y después de cada línea. Lo que sobre se recorta.
- La columna **Dura** es el tiempo que tiene en el video. Si una línea sale más larga, dila un poco más rápido; si igual no entra, avisa y se mueve.
- Si una toma sale mal, se repite y se guarda solo la buena, con el nombre correcto.

## (a) Voz en off en español

Voz del narrador: tranquila y cercana, como quien cuenta una historia. Los números se leen tal como están escritos.

| Archivo | Entra en | Dura | Texto |
|---|---|---|---|
| `vo_01.m4a` | 0:19.3 | 4.0 s | En los Andes, la helada llega de noche y sin aviso. |
| `vo_02.m4a` | 0:23.6 | 6.4 s | El pronóstico global da una cifra cada 27 kilómetros, igual para el valle, la puna y el nevado. |
| `vo_03.m4a` | 0:46.5 | 7.0 s | Seis de la tarde. Qasa le pregunta dónde está su chacra y qué protege: papa, maíz y crías de alpaca. |
| `vo_04.m4a` | 0:56.0 | 8.5 s | Y responde en una pantalla: protege tu papa, tu maíz y tus crías antes de las nueve. Para cada una, una acción y una hora. |
| `vo_05.m4a` | 1:06.5 | 7.0 s | Lo puede escuchar en quechua: paja para la papa, riego para el maíz y cobertizo para las crías. |
| `vo_06.m4a` | 1:18.0 | 6.5 s | Y con un toque avisa a sus vecinos por WhatsApp o SMS, aunque no tengan la app. |
| `vo_07.m4a` | 1:31.0 | 12.0 s | Y no es solo la helada. Con la misma predicción, Qasa le dice cuándo hacer chuño, cuándo fumigar sin viento, cuándo no quemar, cuándo hay hielo en la carretera y cuándo sacar a pastear. |
| `vo_08.m4a` | 1:48.8 | 8.5 s | ¿Por qué creerle? Qasa no inventa el pronóstico: toma el mismo pronóstico global y, con nuestro modelo de la competencia, lo afina a 3 kilómetros. |
| `vo_09.m4a` | 1:57.6 | 3.5 s | El global ve todo igual; Qasa separa valle y puna. |
| `vo_10.m4a` | 2:01.4 | 10.0 s | Con el pronóstico global, de cada 100 avisos de helada, 70 son falsos. Con Qasa, 19. El error en la mínima de la noche baja de 3.2 a 0.8 grados. |
| `vo_11.m4a` | 2:23.4 | 8.0 s | A la mañana siguiente responde: ¿hubo helada? Marca la papa y las alpacas, y el reporte va directo al municipio. |
| `vo_12.m4a` | 2:36.0 | 4.5 s | Siete de la mañana. En el municipio abren la misma predicción. |
| `vo_13.m4a` | 2:41.0 | 7.5 s | Qasa le dice qué hacer ahora: cuatro sectores en prioridad uno, y qué mandar antes de las seis de la tarde. |
| `vo_14.m4a` | 2:49.0 | 6.5 s | Con un botón avisa a los agricultores de prioridad uno y dos. Es una demostración: no sale ningún SMS. |
| `vo_15.m4a` | 2:56.3 | 5.0 s | Las prioridades se ordenan por distrito, con su población y sus alpacas. |
| `vo_15b.m4a` | 3:02.4 | 7.5 s | Los avisos del campo llegan clasificados por daño, como el de Chavín de Huántar. Los que dicen «ejemplo» son de demostración. |
| `vo_15c.m4a` | 3:11.0 | 6.5 s | Y Qasa estima la ayuda por anexo: frazadas, heno, kits veterinarios y plástico. |
| `vo_16.m4a` | 3:19.5 | 8.5 s | Y hoy, en vivo: Qasa baja el pronóstico global de Open-Meteo y lo pasa por el mismo modelo de Kaggle, con los mismos pesos. |
| `vo_17.m4a` | 3:28.2 | 3.5 s | Su puntaje público en Kaggle: cero coma cincuenta y uno. |
| `vo_18.m4a` | 3:31.9 | 4.2 s | Mostramos una noche de julio porque en diciembre casi no hiela aquí. |
| `vo_19.m4a` | 4:00.5 | 10.0 s | Así funciona: el pronóstico global entra a nuestro modelo, el modelo da temperatura, humedad y viento cada 3 kilómetros, y una tabla de umbrales lo vuelve una orden con hora. |
| `vo_20.m4a` | 4:11.0 | 7.0 s | El modelo queda congelado; los reportes no lo reentrenan, van al municipio. Para el agricultor es gratis; lo paga el municipio. |
| `vo_21.m4a` | 4:19.0 | 6.5 s | Un mismo modelo, cinco decisiones del agricultor. Otra región u otro cultivo: solo una nueva tabla de umbrales. |
| `vo_22.m4a` | 4:26.5 | 3.0 s | Somos ESTADIPROS, y esto es Qasa. |

**Cambiaron el 8 dic (app congelada):** `vo_03` a `vo_18`, con `vo_15b` y `vo_15c` nuevas. Si ya grabaste alguna de esas, vuelve a grabarla con el texto de esta tabla. `vo_10` usa las cifras de `docs/TABLA_HELADAS.md`.

`vo_17` lleva el score de Kaggle, que se confirma a las 12:00. Si cambia, se graba con la cifra nueva.

## (b) Líneas en quechua (mamá y niña)

**POR REVISAR.** El quechua de abajo es un borrador nuestro, no quechua ancashino revisado. Abuelitos: lean primero lo que se quiere decir (columna en español) y díganlo **como lo dirían ustedes**, con sus palabras de Áncash. Si cambian algo, anótenlo en la última columna (o díctenlo), para que el subtítulo diga exactamente lo que se escucha.

| Archivo | Quién | Entra en | Dura | Lo que se quiere decir | Borrador en quechua (por revisar) | Cómo lo dicen ustedes |
|---|---|---|---|---|---|---|
| `quechua_01.m4a` | Mamá | 0:12.2 | 3.5 s | ¡Ay! Otra vez la helada… se malogra todo. | *¡Ananaw! Yapay qasa chayamun… llapanmi ismunqa.* | |
| `quechua_02.m4a` | Mamá | 0:16.0 | 3.0 s | No hay nada que hacer. | *Manam imatapis rurayta atipaatsu.* | |
| `quechua_03.m4a` | Niña | 0:37.2 | 3.0 s | Mamá, mira este aplicativo. | *Mamá, kay aplicativuta rikay.* | |
| `quechua_04.m4a` | Niña | 2:18.6 | 3.0 s | ¡Nuestra papa está bien! | *¡Papanchik allillam kaykan!* | |

Tono: la mamá (quechua_01 y 02) está cansada y triste; la niña (quechua_03) habla con ganas y esperanza, y en quechua_04 está feliz, al amanecer.

## (c) Otras voces

| Archivo | Entra en | Dura | Qué es |
|---|---|---|---|
| `radio_01.m4a` | 0:31.0 | 5.0 s | Locutor de radio en español, voz de noticiero: «…se esperan heladas fuertes esta noche en las partes altas de Áncash…». Sin nombre de emisora ni de institución. El filtro de radio vieja se pone después. |
| `opinion_1.m4a` | 3:36.5 | hasta 5.5 s | Opinión real (abuelitos o agricultoras) después de ver la app: lo que digan de verdad, sin guion. Mandar también quién es o de dónde (como prefieran) y si acepta salir con foto (`personajes/opinion_1.jpg`). |
| `opinion_2.m4a` | 3:42.5 | hasta 5.5 s | Opinión real (abuelitos o agricultoras) después de ver la app: lo que digan de verdad, sin guion. Mandar también quién es o de dónde (como prefieran) y si acepta salir con foto (`personajes/opinion_2.jpg`). |
| `opinion_3.m4a` | 3:48.5 | hasta 5.5 s | Opinión real (abuelitos o agricultoras) después de ver la app: lo que digan de verdad, sin guion. Mandar también quién es o de dónde (como prefieran) y si acepta salir con foto (`personajes/opinion_3.jpg`). |
| `opinion_4.m4a` | 3:54.5 | hasta 5.5 s | Opinión real (abuelitos o agricultoras) después de ver la app: lo que digan de verdad, sin guion. Mandar también quién es o de dónde (como prefieran) y si acepta salir con foto (`personajes/opinion_4.jpg`). |

En la escena 8 solo van audios reales: nada actuado, sin estrellas ni calificaciones.

## Si algo cambia

Los tiempos y los subtítulos viven en `video/src/datos.ts` (lista `VOCES`). Para mover una voz se cambia su `en`; para corregir el subtítulo en quechua, su `qu`. Después: `python video/scripts/guion_voces.py` vuelve a generar este archivo.
