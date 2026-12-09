# Guion del video pitch · Qasa · ESTADIPROS

**Versión 3 (8 dic, noche): montaje final de 5:00 exactos, SIN voz.** El render sale con música baja, efectos, títulos cortos y los subtítulos en quechua de los personajes; la voz del narrador se graba encima en CapCut con las frases de la última columna.

- Archivos: `video/out/qasa_final_sin_voz.mp4` (música + efectos) y `video/out/qasa_final_sin_musica.mp4` (solo efectos).
- Se arma en Remotion (`video/`, ver `video/LEEME.md`), 1920×1080 a 30 fps.
- Todo lo actuado lleva en pantalla **"Dramatización"**. La demo es la app real grabada con Playwright (noche real del 28 jul 2024, `?modo=caso`) y lleva el sello "App real". Las etiquetas "Demostración" y "ejemplo" de la app se ven en pantalla.
- **El quechua es un borrador [POR REVISAR]** por un hablante de quechua ancashino. Si el audio grabado dice otra cosa, se cambia el subtítulo en `video/src/datos.ts`.
- Cifras: solo las de `docs/TABLA_HELADAS.md`, las que muestra la app y E32 (`SCORE_PUBLICO` = 0.51058). Sin testimonios ni estrellas.

## Guion (5:00)

| Tiempo | Escena | Qué se ve | Título en pantalla | Narrador (se graba en CapCut) |
|---|---|---|---|---|
| 0:00–0:10 | Gancho | Nevada → la puerta se abre de golpe (sacudida) → chacra helada → la mamá | "Otra vez, la helada" | Subtítulo en quechua: *¡Ananaw! Yapay qasa chayamun… llapanmi ismunqa.* / "¡Ay! Otra vez la helada… se malogra todo" |
| 0:10–0:30 | El problema | Mapa del Perú → zoom a la Cordillera Blanca → valle, puna y nevado dentro de un cuadro de 27 km | "Una sola cifra para 27 km" | "En los Andes, una sola cifra del pronóstico global cubre un valle, una puna y un nevado. Las heladas no se ven." |
| 0:30–0:50 | El costo | Tarjetas: papa, maíz y crías de alpaca en riesgo · la mamá · el municipio | "Sin aviso, se pierde todo" | "El agricultor no sabe si esta noche hiela ni a qué hora. El municipio llega tarde." |
| 0:50–1:10 | La solución (IA) | GFS 27 km → nuestro modelo → mapa de 3 km que se enfoca. Contador: "24 h de pronóstico en 23 s en una laptop" | "IA: de 27 km a 3 km" | "Qasa usa inteligencia artificial para convertir el pronóstico global en un mapa de 3 km, en segundos." |
| 1:10–1:25 | La prueba | Barras: detecta 36 → 65 % · falsas alarmas 70 → 19 · error 3.2 → 0.8 °C. Fuente en pantalla. "Kaggle 0.51058 · el mismo modelo de la app" | "Medido en 14 noches" | "De cada 100 avisos del pronóstico global, 70 son falsos. Con Qasa, 19." |
| 1:25–1:30 | Llega a la familia | Radio → la niña con el celular → zoom dentro de la pantalla | "6:00 p. m. · Chavín de Huántar" | "Esta noche, en Chavín de Huántar…" |
| 1:30–2:15 | **Demo del agricultor** (celular adelante, la historia detrás) | Elige su chacra → papa, maíz y alpacas → alerta "antes de las 9 p. m." → cada cosa con su hora → Quechua → Escuchar → Avisar por WhatsApp → próximas noches → Semana (chuño, fumigar, quemar, carretera, pastear) | Tarjeta por toque | "Qué hacer y antes de qué hora, para cada cultivo y cada animal. En español o quechua. Lo comparte por WhatsApp. Y planifica su semana." |
| 2:15–2:25 | Cualquier dispositivo | Celular, tablet y laptop con la misma alerta | "En cualquier dispositivo" | "En el celular de la chacra o en la computadora." |
| 2:25–2:40 | La vida cambia | El teléfono se aleja → tapan la papa con paja → amanece, papa sana → vecinos | "Protegieron a tiempo" · "Amanece: la papa está sana" | Subtítulo en quechua: *¡Papanchik allillam kaykan!* / "¡Nuestra papa está bien!" |
| 2:40–2:50 | El reporte | "¿Hubo helada?" → papa la mitad, 3 crías → Enviado | Tarjeta por toque | "Si hubo daño, lo reporta en 10 segundos. Llega al municipio." |
| 2:50–3:00 | Al municipio | Municipalidad → laptop en blanco → zoom dentro | "7:00 a. m. · Municipalidad distrital" | "7 de la mañana. Municipalidad distrital." |
| 3:00–3:45 | **Demo del municipio** (laptop adelante, la historia detrás) | 17 sectores en peligro → Plan (COE) → Enviar alerta a 17 sectores (demostración) → marco legal (Ley 29664) → zonas → Despachar heno y kit (10 ayudas) → Seguimiento con el aviso "Nuevo" de Chavín y los "ejemplo" → Distritos (INEI) → Informe PDF | Tarjeta por toque | "Sabe qué sectores atender primero, por qué y cuánta ayuda mandar. Con su informe listo y su marco legal." |
| 3:45–4:00 | La ayuda llega | Camión cargado → camino a la puna → la familia | "La ayuda sale primero" · "Llega a quien más la necesita" | "La ayuda llega antes, a quien más la necesita." |
| 4:00–4:15 | En vivo hoy | La app con el GFS de hoy, sello "En vivo · Open-Meteo", Kaggle 0.51058 | "Funciona hoy, en vivo" | "Y funciona hoy, con el pronóstico de esta misma noche." |
| 4:15–4:35 | Cómo crece Qasa | Línea de tiempo de 3 fases | "Cómo crece Qasa" | "Mismo modelo, nuevo cultivo o nueva zona: solo una nueva tabla de umbrales." |
| 4:35–4:45 | Quién paga | 4 íconos: municipios (PP 0068), gobiernos regionales, cooperativas, aseguradoras | "Gratis para el agricultor" | "Gratis para el agricultor. Lo financian quienes gestionan el riesgo." |
| 4:45–4:52 | Lo que sabemos | "Temperatura del aire, no de la hoja → por eso avisamos con margen" · "Umbrales: FAO + guía orientativa" | "Lo que sabemos" | "Avisamos con margen, porque la hoja se enfría más que el aire." |
| 4:52–5:00 | Cierre | Logo Qasa → integrantes → repo | "Que la helada no nos tome por sorpresa" | "Qasa. Que la helada no nos tome por sorpresa." |

### Qué va detrás de cada toque (bloques "app adelante, vida atrás")

**Agricultor:** elige chacra y cultivos → la mamá y la niña en la cocina · alerta → salen a tapar la papa con paja · Quechua y Escuchar → escuchan juntas el celular · WhatsApp → la chacra tapada y el pueblo (clip `i` cuando llegue) · próximas noches y Semana → amanece, la papa está sana.

**Municipio:** 17 sectores y plan → la municipalidad (clip `j`) · Enviar alerta → suena el celular en la casa · Despachar → el camión cargado (clip `k`) · Seguimiento → el camino a la puna (clip `l`) · Distritos e informe → la familia al amanecer (final del clip `l`).

### Lo que no entró y por qué

- **Rancha:** fuera de la demo (podía dar error o cargar lento).
- **Informe PDF:** la app lo abre en otra pestaña; se ve el toque en el botón, no el documento.
- **Clips f, i, j, k y l:** el 8 dic a las 7:50 p. m. no habían llegado; esos planos usan la imagen más parecida con parallax (lista en `video/LEEME.md`).

### Números que se ven en la demo (app congelada con E32, grabación del 8 dic, 7:18 p. m.)

| Dónde | Valor |
|---|---|
| Chavín de Huántar (3,703 m), papa + maíz + crías de alpaca | HELADA el domingo 28/7 · "Protege tu papa, tu maíz y tus crías de alpaca antes de las 9 p. m." · mínima −1.2 °C a las 6 a. m. |
| Próximas noches | lun 29: −0.6 °C · mar 30: 0.2 °C · mié 31: 0.3 °C |
| Municipio | 17 sectores en peligro: 4 en prioridad 1 y 13 en prioridad 2 · alerta registrada para 17 sectores (demostración, sin SMS) · heno y kit veterinario despachados a 10 sectores de la puna |
| Aviso del campo | Chavín de Huántar, grave: 1 familia, papa la mitad, 3 crías de alpaca perdidas (el reporte de la toma) |
| La prueba (`docs/TABLA_HELADAS.md`) | Detecta 36 → 65 % · falsas alarmas 70 → 19 de cada 100 avisos · error de la mínima 3.2 → 0.8 °C |
| Hoy en vivo (8 dic) | Chavín de Huántar: sin frío peligroso |

Las secciones "Cuidado con lo que se afirma" (al final) siguen valiendo para la voz.

---

# Versión 2 (histórica): montaje de 4:30 con voz

Lo que sigue es el guion anterior (8 dic, mañana). Se conserva como referencia; el video final sigue la versión 3 de arriba.

## Paleta de la historia (gradación de color)

| Escena | Luz |
|---|---|
| 1 a 2 | Frío: azul profundo, nieve blanca con bloom, personajes con borde ámbar |
| 2 → 3 | La pantalla del celular entibia la cara de la niña: entra el ámbar |
| 3 a 4 | Demo nítida, sin grano ni gradación encima |
| 5 | Atardecer naranja → noche azul → **amanecer dorado** en la misma toma |
| 6 a 9 | Dorado suave, mañana despejada |

---

## Escena por escena

Formato de cada escena: **Ve** (qué se ve) · **Diálogo** (quechua arriba en cursiva, español abajo) · **Voz en off** (español, la graba un integrante) · **Archivos**.

Los números entre «comillas angulares» son los que mostraba la app con el modelo E13 (6 dic). **Al grabar la demo se leen los que salgan en pantalla** y se corrigen aquí y en la voz. [PENDIENTE: volver a leerlos con el modelo final E32]

### 1 · La noche que hiela (0:00 a 0:30) · Dramatización

**Ve**
1. 0:00 a 0:10 · Plano enorme de la puna de noche (escena **a**): nevado al fondo, niebla en capas, nieve cayendo en 3 capas (una por delante de la cámara). Empuje lento de cámara. Viento.
2. 0:10 a 0:14 · **¡Pum!** La puerta de la casa de adobe se abre de golpe con el viento (escena **b**). Viñeta de trama de puntos y desfase de color de cómic en el golpe.
3. 0:14 a 0:30 · La mamá en la puerta, con la luz ámbar del fogón detrás, mira la chacra blanca. Primer plano.
4. Esquina inferior: "Dramatización". Texto pequeño arriba a la izquierda: "Cordillera Blanca, Áncash · 4,000 m".

**Diálogo** (mamá) [POR REVISAR]
> *¡Ananaw! Yapay qasa chayamun… llapanmi ismunqa. Manam imatapis rurayta atipaatsu.*
> ¡Ay! Otra vez la helada… se malogra todo. No hay nada que hacer.

**Voz en off** (entra a los 0:20, sobre el primer plano)
> En los Andes, la helada llega de noche y sin aviso. El pronóstico global da una sola cifra cada 27 kilómetros: la misma para el valle, la puna y el nevado.

**Archivos**: `personajes/a_fondo.png`, `personajes/b_fondo.png`, `personajes/b_mama.png`, `clips_ia/b_puerta.mp4` (si existe), `audio/dialogo_mama_1.wav`, `audio/sfx_viento.mp3`, `audio/sfx_puerta.mp3`, `audio/vo_01.wav`.

### 2 · La radio y el aplicativo (0:30 a 0:45) · Dramatización

**Ve**
1. 0:30 a 0:37 · Ráfaga de viento con nieve que cruza el cuadro y revela la cocina (escena **d**): una radio vieja sobre la mesa, la mamá sentada.
2. 0:37 a 0:42 · La niña (escena **e**) levanta un celular; la pantalla le ilumina la cara con luz cálida.
3. 0:42 a 0:45 · **Match cut**: la cámara se acerca a la pantalla, la pantalla llena el cuadro y se convierte en la grabación real de Qasa.

**Diálogo**
> Radio (en español, locutor genérico, sin nombre de emisora ni de institución): "…se esperan heladas fuertes esta noche en las partes altas de Áncash…"
>
> Niña [POR REVISAR]: *Mamá, kay aplicativuta rikay.*
> Mamá, mira este aplicativo.

**Voz en off**: ninguna (deja respirar la escena).

**Archivos**: `personajes/d_fondo.png`, `personajes/d_mama.png`, `personajes/e_fondo.png`, `personajes/e_nina.png`, `clips_ia/e_nina_celular.mp4` (si existe), `audio/radio.wav`, `audio/dialogo_nina_1.wav`, `audio/sfx_radio.mp3`.

### 3 · 6 p. m. · Mi chacra (0:45 a 1:47) · DEMO REAL

Recortada de 75 a 62 s para hacerle sitio a la 3b: el Plan se ve de paso, sin detenerse.

Grabación `demo/caso_chacra.mp4` (Playwright, celular 390×844), noche real del **28 jul 2024**, `?modo=caso`. Va dentro de un marco de celular, nítida y sin grano. Cada toque se marca con un círculo suave. A un lado, el reloj "6:00 p. m." con el cielo del atardecer.

**Ve**
1. Bienvenida "¿Dónde está tu chacra?": se elige **Pariay** de la lista.
2. "¿Qué quieres proteger?": **Papa**, en flor.
3. Pestaña **Alerta**: semáforo «ROJO» y la orden "Protege tu papa antes de las «9 p. m.»". **Zoom suave a la hora** de la alerta.
4. Toque en **Escuchar** (idioma quechua si la app lo ofrece; si no, español): se oye el audio de la app.
5. Pestaña **Plan**, de paso (3 s): las prácticas con su hora y **Ya lo hice**.
6. Pestaña **Avisar**: vista previa del SMS de 160 caracteres y el botón de WhatsApp con el mensaje ya escrito.

**Diálogo**: ninguno. Se escucha el audio de **Escuchar** de la app (bajar la música).

**Voz en off**
> Seis de la tarde. Qasa le pregunta dónde está su chacra y qué quiere proteger: papa, en flor.
>
> Y le responde con una sola pantalla: alerta roja. Protege tu papa antes de las «nueve de la noche». Una acción y una hora.
>
> Lo puede escuchar, también en quechua, y ver su plan: regar por la tarde y cubrir los surcos con paja.
>
> Y con un toque les pasa el aviso a sus vecinos, por SMS o por WhatsApp, aunque ellos no tengan la app.

**Archivos**: `demo/caso_chacra.mp4`, `audio/vo_03.wav`.

### 3b · Esta semana en tu chacra (1:47 a 2:05) · DEMO REAL

Grabación `demo/semana.mp4` (celular, Playwright). [PENDIENTE: la sección "Esta semana en tu chacra" todavía no estaba en la app el 8 dic en la mañana; se graba cuando la app esté congelada, con los nombres y textos que tenga.]

**Ve**
1. En Mi chacra, bajar a **Esta semana en tu chacra**.
2. Recorrer las tarjetas, una por segundo y medio: **chuño**, **fumigar**, **quemar**, **hielo en la carretera**, **pastear**. Cada una con su día o su hora.
3. Al costado, un rótulo: "Mismo modelo: temperatura, humedad y viento".

**Voz en off**
> Y no es solo la helada. Con la misma predicción, Qasa le dice cuándo hacer chuño, cuándo fumigar sin viento, cuándo no quemar, cuándo hay hielo en la carretera y cuándo sacar a pastear.

[CUIDADO: leer en pantalla qué tarjetas muestra la app esa semana y no afirmar más de lo que dicen. Si alguna es una muestra, decir "así se vería".]

**Archivos**: `demo/semana.mp4`, `audio/vo_03b.wav`.

### 4 · ¿Por qué Qasa sabe esto? (2:05 a 2:25) · Imagen real del modelo

**Ve**
1. Salida del match cut al revés: el celular se aleja y queda la pantalla partida.
2. Izquierda: **GFS · 27 km**, el mapa borroso de la temperatura mínima de esa noche. Derecha: **Qasa · 3 km**, el mismo mapa nítido que sale de nuestro modelo. Un barrido descubre el de la derecha.
3. Un punto en **Recuay**, fondo del valle: «−1.4 °C» del global contra «4.3 °C» de Qasa.
4. Rótulo: "En 12 noches de validación que el modelo nunca vio: error de la mínima «0.9 °C» (global «3.3 °C»)".

**Voz en off**
> ¿Por qué creerle? Porque Qasa no inventa el pronóstico: toma el mismo pronóstico global y, con nuestro modelo de la competencia, lo afina a 3 kilómetros. Recuay está en el fondo del valle: el global dice helada; Qasa dice «cuatro grados». Esa noche, el global ponía cero grados o menos en «30» de 49 sectores; Qasa, en «4».

**Archivos**: `demo/mapa_gfs27.png` y `demo/mapa_qasa3.png` (capturas de la app con **Global · 27 km** y **Qasa · 3 km**), `audio/vo_04.wav`.

### 5 · La noche y el amanecer (2:25 a 2:40) · Dramatización + toma real

**Ve**
1. 2:25 a 2:31 · Atardecer naranja (escena **f**): la mamá y la niña tapan los surcos con paja.
2. 2:31 a 2:36 · En la misma toma el cielo pasa a noche azul con escarcha y luego a **amanecer dorado** (escena **g**): la papa sana, verde, con el borde brillando.
3. 2:36 a 2:40 · Toma real corta: en la app, **¿Heló?** → **Sí heló, pero sin daño** → "Ya aparece en Municipio".

**Diálogo** (niña, al amanecer) [POR REVISAR]
> *¡Papanchik allillam kaykan!*
> ¡Nuestra papa está bien!

**Voz en off**
> Al día siguiente responde una sola pregunta: ¿heló?

**Archivos**: `personajes/f_fondo.png`, `personajes/f_mama.png`, `personajes/f_nina.png`, `personajes/g_fondo.png`, `personajes/g_papa.png`, `demo/caso_reporte.mp4`, `audio/dialogo_nina_2.wav`, `audio/vo_05.wav`.

### 6 · 7 a. m. · Municipio (2:40 a 3:15) · DEMO REAL

Grabación `demo/caso_municipio.mp4` (pantalla ancha, 1280×800), `?modo=caso&vista=muni`. Escena **h** (oficina municipal, Dramatización) solo 3 s al inicio como transición.

**Ve**
1. 2:40 a 2:43 · Escena **h**: el encargado de Defensa Civil con su café y la ventana dorada. Match cut a su monitor.
2. Vista **Municipio**, provincia **Recuay**: conteos por color, grupos **Prioridad 1 · Enviar ayuda hoy**, la columna **Enviar hoy: frazadas, heno y kit veterinario**.
3. El aviso que llegó de Pariay en **Reportes del campo**, con su hora.
4. Zoom a los tres primeros sectores.

**Voz en off**
> Siete de la mañana. En la municipalidad abren la misma predicción. De los «trece» sectores de Recuay, «cinco» están en prioridad uno. Qasa los ordena y dice qué mandar. Primero «Carpa»: para las crías, combina la temperatura con el viento del modelo. Frazadas, heno y kit veterinario. Y arriba, el reporte que acaba de llegar de Pariay.

**Archivos**: `personajes/h_fondo.png`, `personajes/h_funcionario.png`, `demo/caso_municipio.mp4`, `audio/vo_06.wav`.

### 7 · Hoy, en vivo (3:15 a 3:35) · DEMO REAL

Grabación `demo/vivo.mp4` (celular), modo **Hoy · en vivo**, con el GFS del día de la grabación.

**Ve**
1. La app en **Hoy · en vivo** con el pronóstico de esta noche y la nota de que el modelo se entrenó con febrero a junio.
2. Rótulo sobre el video: "Mismo modelo que enviamos a Kaggle · score público `SCORE_PUBLICO`".

**Voz en off**
> Y hoy, con el pronóstico de esta noche. Qasa baja el pronóstico global de Open-Meteo y lo pasa por el mismo modelo que enviamos a Kaggle, con los mismos pesos: una mezcla de redes convolucionales y regresiones con kernel, con un score público de «`SCORE_PUBLICO`». Mostramos una noche de julio porque en diciembre casi no hiela aquí.

**Archivos**: `demo/vivo.mp4`, `audio/vo_07.wav`.

### 8 · Su voz (3:35 a 4:00) · Audio o video real

**Ve**: fotos o video de los abuelitos y de 2 agricultoras (solo si dieron permiso), con su nombre o solo su lugar, como ellos prefieran. Subtítulos con lo que dicen de verdad. Sin estrellas ni calificaciones. Si no hay video, la foto fija con parallax y una onda de audio.

**Diálogo**: lo que digan en sus audios, transcrito tal cual. [PENDIENTE: transcribir cuando lleguen]

**Voz en off**: ninguna.

**Archivos**: `audio/opinion_1.wav` … `audio/opinion_4.wav`, `personajes/opinion_1.jpg` … (fotos opcionales).

### 9 · Cómo funciona, quién paga y cierre (4:00 a 4:30) · Motion

Recortada de 35 a 30 s.

**Ve**
1. 4:00 a 4:12 · Una sola imagen que se arma de izquierda a derecha: **GFS de Open-Meteo (27 km)** → **modelo de Kaggle (3 km: T, RH, U, V)** → **tabla de umbrales** (papa, crías) → **mensaje con hora** (SMS, voz, WhatsApp, quechua).
2. 4:12 a 4:19 · "Gratis para el agricultor · lo financian los municipios (presupuesto de gestión de riesgos)". Una línea de límites: "Predice el aire, la hoja se enfría más: avisa con margen · entrenado con feb a jun".
3. 4:19 a 4:30 · Las cinco decisiones del agricultor se encienden alrededor del mismo modelo (helada, chuño, fumigar, quemar, hielo en la carretera, pastear: las que tenga la app). Frase en pantalla: **"Un mismo modelo, cinco decisiones del agricultor. Otra región u otro cultivo = solo una nueva tabla de umbrales."** Logo Qasa · ESTADIPROS · integrantes · link del repositorio.

**Voz en off**
> Así funciona: el pronóstico global entra a nuestro modelo, el modelo da temperatura, humedad y viento cada 3 kilómetros, y una tabla de umbrales lo vuelve una orden con hora. El modelo queda congelado; los reportes no lo reentrenan, van al municipio. Para el agricultor es gratis; lo paga el municipio.
>
> Un mismo modelo, cinco decisiones del agricultor. Otra región u otro cultivo: solo una nueva tabla de umbrales. Somos ESTADIPROS, y esto es Qasa.

**Archivos**: `logo.svg` (copia de `app/web/assets/logo_qasa.svg`), `audio/vo_09.wav`, `audio/musica.mp3`.

---

## Antes de grabar la demo (Playwright)

**Grabada el 8 dic con la app congelada (commit b23097b).** Un comando la vuelve a grabar: `python video/grabar_demo.py` (o una toma: `chacra`, `semana`, `reporte`, `municipio`, `mapas`, `vivo`). Levanta su propio servidor en el puerto 8010, guarda aparte los CSV de `app/salidas`, graba con ellos vacíos (el municipio solo ve el reporte de la toma y los EJEMPLO de la app) y al final los devuelve como estaban. Los textos de las voces y sus tiempos viven en `video/src/datos.ts` y en `video/GUION_VOCES.md`; donde este archivo diga otra cosa, mandan esos dos.


- [ ] **Esperar el aviso de Stella de que la app está congelada (aprox. 2 p. m.).** La app carga el modelo final. Si cambia después, se vuelve a grabar con un solo comando (`video/grabar_demo.py`, ver `video/LEEME.md`).
- [ ] Primer arranque de `python app/servidor.py`: cerca de un minuto. La grabación espera a que aparezca la alerta.
- [ ] Que **Reportes del campo** empiece vacío en Municipio. Los reportes de prueba quedan en `app/salidas/reportes.csv` (no lo borra este chat: avisar a Stella).

Enlaces útiles (del guion v1):

| Para | Enlace |
|---|---|
| Mi chacra con bienvenida | `http://localhost:8000/?modo=caso` (perfil limpio) |
| Mi chacra directa | `http://localhost:8000/?modo=caso&sector=Pariay&perfil=papa&fase=floracion&quieto=1` |
| Global 27 km | `…&fuente=gfs&quieto=1` |
| Reporte | `http://localhost:8000/?modo=caso&sector=Pariay&perfil=papa&fase=floracion&abrir=reporte&quieto=1` |
| Municipio | `http://localhost:8000/?modo=caso&vista=muni&provincia=Recuay&quieto=1` |
| En vivo | `http://localhost:8000/?sector=Pariay&perfil=papa&fase=floracion&quieto=1` |

## Cuidado con lo que se afirma (del guion v1, se mantiene)

- **La familia es un personaje** y todo lo animado lleva "Dramatización". No decir que alguien ya usó Qasa: todavía no hay pruebas con agricultores ni con un municipio. Las opiniones de la escena 8 son lo que esas personas dicen al ver la app, no testimonios de uso.
- **No decir que el modelo "acertó" la noche del 28 de julio.** Es del periodo de test y no tiene dato observado. Lo medido es la validación de junio (escena 4).
- **No decir que el modelo aprende de los reportes.** El modelo está congelado. Los reportes arman el mapa de daños del municipio y más adelante servirán para ajustar el margen de la alerta.
- **El quechua es un borrador** hasta que lo revise un hablante.
- **"Más usos" y "Esta semana en tu chacra"**: afirmar solo lo que la app muestra; lo que sea muestra se dice "así se vería", no "ya funciona para".
- **"Otra región"** no es gratis: el modelo solo vale para la Cordillera Blanca, y otra región pide reentrenar con su WRF (fase 3). La frase del cierre se refiere a la capa de decisión; si el jurado pregunta, se dice así.
- **La papa en julio**: es el perfil elegido para la demostración; no afirmar que la papa está en flor en julio.
- **La radio** es un locutor genérico: sin nombre de emisora ni de SENAMHI ni de otra institución.
- **Pérdidas por helada**: no se dice ninguna cifra salvo que venga con fuente citada en pantalla. [PENDIENTE: si Entregables tiene una cifra con fuente en `REPORTE_PRODUCTO.md`, se usa esa]

## Números que salen en el video (8 dic, app congelada con E32)

| Dónde | Valor |
|---|---|
| Chavín de Huántar (3,703 m), papa + maíz + crías de alpaca | HELADA el domingo 28/7 · "Protege tu papa, tu maíz y tus crías de alpaca antes de las 9 p. m." · mínima −1.2 °C a las 6 a. m. |
| Escena 4 (de `docs/TABLA_HELADAS.md`, 14 noches de validación) | Falsas alarmas: global 70, Qasa 19 de cada 100 avisos · error de la mínima: 3.2 → 0.8 °C |
| Municipio | Prioridad 1: 4 sectores (Carpa, Querococha, Machac, Chavín de Huántar) · alerta a 17 sectores (prioridad 1 y 2), demostración |
| Hoy en vivo (8 dic) | Chavín de Huántar: sin frío peligroso |

## Números de referencia viejos (modelo E13, 6 dic) · ya no se usan

| Dónde se ve | Valor |
|---|---|
| Pariay (Recuay, 4,011 m), papa en flor | ROJO · "Protege tu papa antes de las 9 p. m." · mínima del aire 0.1 °C a las 5 a. m. |
| Recuay (3,533 m), papa en flor | VERDE · Qasa 4.3 °C · global −1.4 °C |
| Sectores con 0 °C o menos esa noche | Global: 30 de 49 · Qasa: 4 de 49 |
| Municipio, provincia de Recuay | 13 sectores: 5 en rojo · 1.º Carpa · 2.º Querococha · 3.º Pariay |
| Ventana **?** | Error de la mínima 0.9 °C (global 3.3 °C) · 82 % de heladas detectadas (global 38 %) · 12 noches de validación |
| Kaggle | E32 · público 0.51058 (puesto 29) → `SCORE_PUBLICO` |
