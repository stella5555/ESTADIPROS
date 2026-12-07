# Guion del video pitch · Qasa · ESTADIPROS

Duración objetivo: **4:40**. El máximo es 5:00, así quedan 20 segundos de colchón.
Regla: menos diapositivas, más demo. Todo se graba sobre la app, salvo la tarjeta final.

La historia tiene cuatro momentos: a las 6 p. m. una agricultora recibe la alerta y cubre su chacra; se compara el pronóstico de 27 km con el de 3 km; a las 7 a. m. el municipio ve el ranking y los reportes; y el cierre muestra que el mismo modelo sirve para otros usuarios.

## Resumen de tiempos

| # | Tiempo | Dura | Escena | Qué demuestra |
|---|---|---|---|---|
| 1 | 0:00 a 0:20 | 20 s | El problema: una cifra cada 27 km | Por qué hace falta |
| 2 | 0:20 a 0:35 | 15 s | Qasa en una frase | Qué es |
| 3 | 0:35 a 1:50 | 75 s | 6 p. m. · La agricultora recibe la alerta y cubre su chacra | Usuario concreto y decisión con hora |
| 4 | 1:50 a 2:30 | 40 s | 27 km contra 3 km | Valor del modelo |
| 5 | 2:30 a 3:20 | 50 s | 7 a. m. · El municipio ve el ranking y los reportes | Segundo usuario, conectado al primero |
| 6 | 3:20 a 3:55 | 35 s | En vivo, con el mismo modelo de Kaggle | Uso del modelo de punta a punta |
| 7 | 3:55 a 4:20 | 25 s | Límites y lo que sigue | Honestidad y negocio |
| 8 | 4:20 a 4:40 | 20 s | Cierre: mismo modelo, nuevo perfil, nueva tabla de umbrales | Escalamiento |

La voz suma unas 530 palabras. A ritmo normal son menos de 4 minutos; el resto se va en los gestos sobre la app.

## Antes de grabar

- [ ] El modelo final está congelado y la app lo carga. Revisar todo lo marcado con [PENDIENTE] en este guion.
- [ ] Abrir la app una vez antes (`python app/servidor.py`) y entrar a **Noche real**, para que las dos descargas queden en caché. El primer arranque tarda cerca de un minuto.
- [ ] Que **Reportes del campo** empiece vacío en la vista Municipio. Los reportes de prueba quedan guardados en `app/salidas/reportes.csv`.
- [ ] Navegador Chrome, zoom al 100 %, sin otras pestañas ni notificaciones. Sonido activado para el botón **Escuchar**.
- [ ] Dos tamaños de ventana: angosta (menos de 860 px de ancho, se ve como en celular) para la agricultora y ancha para el municipio.
- [ ] Ensayar una vez con cronómetro. Si pasa de 4:50, recortar la escena 7.
- [ ] Grabar la pantalla a 1080p y la voz aparte o encima. Subir el video como público o no listado y probar el link en una ventana de incógnito.

Enlaces para saltar directo a cada escena (útil para repetir una toma):

| Escena | Enlace |
|---|---|
| 1 | `http://localhost:8000/?modo=caso&sector=Pariay&perfil=papa&fase=floracion&fuente=gfs&quieto=1` |
| 3 | `http://localhost:8000/?modo=caso` en una ventana de incógnito, para que salga la bienvenida |
| 4 | `http://localhost:8000/?modo=caso&sector=Recuay&perfil=papa&fase=floracion&quieto=1` |
| 5 (reporte) | `http://localhost:8000/?modo=caso&sector=Pariay&perfil=papa&fase=floracion&abrir=reporte&quieto=1` |
| 5 (municipio) | `http://localhost:8000/?modo=caso&vista=muni&provincia=Recuay&quieto=1` |
| 8 | `http://localhost:8000/?modo=caso&sector=Pariay&perfil=papa&fase=floracion&modal=escalar&quieto=1` |

`quieto=1` quita la bienvenida, el tutorial y el giro inicial.

## Escena por escena

Los números entre corchetes angulares, como «−1.4», son los que mostraba la app el 6 de diciembre con el modelo E13. **Al grabar, leer el número que aparezca en pantalla.** [PENDIENTE: revisarlos con el modelo final; la tabla de referencia está al final]

### 1 · El problema (0:00 a 0:20)

**En pantalla**

1. Qasa en **Noche real · 28 jul 2024**, con el botón **Global · 27 km** activo.
2. El relieve 3D se ve con manchas grandes de frío y el rótulo "Así lo ve el pronóstico global solo: una cifra cada 27 km".
3. Girar el relieve despacio con el mouse.

**Voz**

> Seis de la tarde en la Cordillera Blanca. Una agricultora de Pariay, a cuatro mil metros, debe decidir si esta noche cubre su papa. El pronóstico global le da una sola cifra cada 27 kilómetros: la misma para el valle, la puna y el nevado.

### 2 · Qasa en una frase (0:20 a 0:35)

**En pantalla**

1. Clic en **Qasa · 3 km**: el frío se recoge en las partes altas.

**Voz**

> Qasa toma ese mismo pronóstico y, con nuestro modelo de la competencia, lo convierte en un mapa de 3 kilómetros. Pero no le entrega un mapa: le entrega una decisión, con hora.

### 3 · 6 p. m. · La agricultora (0:35 a 1:50)

Ventana angosta, como en celular.

**En pantalla**

1. Bienvenida "Hola. ¿Dónde está tu chacra?". Se ve el botón **Usar mi ubicación**. Escribir "Pariay" y tocarlo.
2. "¿Qué quieres proteger?": **Papa**, **En flor**, **Listo**.
3. Aparece la chacra viva: la alpaca guía con chullo y poncho, y su globo con **ROJO · PROTEGE HOY** y la orden "Protege tu papa antes de las «9 p. m.»". Si corre el tutorial de la manito, dejarlo correr mientras se lee la alerta, o tocar **Saltar**.
4. **Arrastrar la luna** de las 6 p. m. hacia la madrugada. Hacia las «3 a. m.» la papa se escarcha y el relieve se enfría al mismo tiempo.
5. Tocar **Quechua** (se ve el mensaje y la nota de borrador), volver a **ES** y tocar **Escuchar** dos o tres segundos.
6. **Arrastrar la manta** sobre la papa. Sale "Listo: registraste 'protegí mi chacra'" y la alpaca sonríe.
7. Tocar **WhatsApp**: se abre el mensaje ya escrito.

**Voz**

> Abre Qasa en su celular. Dice dónde está su chacra, o usa su ubicación, y qué quiere proteger: papa, en flor.
>
> La alpaca guía ya se puso chullo y poncho: alerta roja. Y la orden, en grande: protege tu papa antes de las «nueve de la noche». Una acción y una hora.
>
> Arrastra la luna y recorre la noche: a las «tres de la mañana», su papa se escarcha.
>
> El aviso está en español y en quechua ancashino, que todavía es un borrador, y se puede escuchar.
>
> Arrastra la manta sobre su chacra: protegida. Y con un toque le pasa el aviso a sus vecinos por WhatsApp.

### 4 · 27 km contra 3 km (1:50 a 2:30)

**En pantalla**

1. Cambiar de sector a **Recuay**. El semáforo pasa a **VERDE · sin helada**.
2. Tocar **¿Por qué en mi chacra?**: se ven las dos cifras lado a lado, «−1.4 °C» del pronóstico global y «4.3 °C» de Qasa, con la altura frente a Huaraz.
3. Cerrar y tocar **?** arriba a la derecha. Se ven los tres números de aciertos.

**Voz**

> ¿Por qué creerle? Recuay está en el fondo del valle. El pronóstico global dice «menos uno coma cuatro»: helada. Qasa dice «cuatro grados»: hoy no hace falta gastar agua ni paja. Esa noche, el global daba cero grados o menos en «30» de los 49 sectores; Qasa, en «4».
>
> En doce noches que el modelo nunca vio, Qasa falla «0.9» grados en la mínima; el global, «3.3». Detecta el «82» por ciento de las heladas; el global, el «38».

### 5 · 7 a. m. · El municipio (2:30 a 3:20)

**En pantalla**

1. Ventana angosta, sector Pariay. Abrir la pestaña **¿Heló?** y tocar **Sí heló, pero sin daño**. Sale "Guardado en el servidor para Pariay… Ya aparece en Municipio".
2. Pasar a ventana ancha y a la vista **Municipio**. Elegir **Provincia: Recuay (13)**.
3. Se ven los conteos («5» en rojo, «4» en ámbar, «4» en verde), el reporte de Pariay en **Reportes del campo** y la lista **A dónde mandar ayuda primero**, con **Enviar: frazadas, heno y kit veterinario** en los tres primeros.
4. Tocar **Enviar el orden a las brigadas**: se abre el mensaje de WhatsApp.

**Voz**

> Siete de la mañana. Ella responde una sola pregunta: ¿heló? Sí heló, pero sin daño.
>
> En la provincia de Recuay, Defensa Civil abre la misma predicción. De sus trece sectores, «cinco» están en rojo. Qasa los ordena y dice qué mandar. Primero «Carpa»: para las crías, Qasa combina la temperatura con el viento del modelo, y ahí se sienten «siete grados y medio bajo cero». Frazadas, heno y kit veterinario. Arriba está el reporte que acaba de llegar de Pariay. Y con un botón, el orden de despacho sale a las brigadas por WhatsApp.

### 6 · En vivo, con el mismo modelo de Kaggle (3:20 a 3:55)

**En pantalla**

1. Tocar **Noche real · 28 jul 2024**: cambia a **Hoy · en vivo**. Se ve el pronóstico de hoy y la nota "Modelo entrenado con datos de febrero a junio de 2024: en esta época del año tómalo con margen".
2. Opcional, 5 segundos: el leaderboard de Kaggle con el equipo ESTADIPROS.

**Voz**

> Todo esto corre hoy, en vivo. Qasa baja el pronóstico global de Open-Meteo y lo pasa por el mismo modelo que enviamos a Kaggle, con los mismos pesos: [PENDIENTE: una frase con la receta del modelo final; con E15 sería "una mezcla de redes convolucionales y regresiones ridge"], con un score público de [PENDIENTE: score final]. Un pronóstico de 24 horas tarda [PENDIENTE: segundos con el modelo final; con E13 son 7] segundos en una laptop, sin GPU. Mostramos la noche de julio porque en diciembre casi no hiela aquí.

### 7 · Límites y lo que sigue (3:55 a 4:20)

**En pantalla**

1. Tocar **?** y bajar hasta "Lo que conviene saber".

**Voz**

> También decimos sus límites. Predice el aire, y la hoja se enfría más: por eso avisa dos grados antes. Se entrenó con datos de febrero a junio, y la app lo advierte. Los reportes no reentrenan el modelo: van al municipio y servirán para ajustar el margen de la alerta. Para el agricultor es gratis; lo pagaría el municipio.

### 8 · Cierre (4:20 a 4:40)

**En pantalla**

1. Tocar **Más usos**: se abre "Escalamiento · mismo modelo, más usos" con los cinco perfiles. Bajar despacio.
2. Tarjeta final: Qasa · ESTADIPROS · nombres de los integrantes · link del repositorio.

**Voz**

> El modelo queda congelado y da cuatro variables cada hora, cada 3 kilómetros. La helada que daña la papa sirve para hacer chuño. Quemas, fumigación, guías de montaña, transporte en las abras: mismo modelo, nuevo perfil, nueva tabla de umbrales. Somos ESTADIPROS, y esto es Qasa.

## Cuidado con lo que se afirma

- **La agricultora es un personaje del guion.** No decir que alguien ya usó Qasa: todavía no hay pruebas con agricultores ni con un municipio.
- **No decir que el modelo "acertó" la noche del 28 de julio.** Esa noche es del periodo de test y no tiene dato observado. Lo medido es la validación de junio (escena 4).
- **No decir que el modelo aprende de los reportes.** El modelo está congelado. Los reportes arman el mapa de daños del municipio. Más adelante servirán para ajustar el margen de la alerta: ese ajuste todavía no es automático.
- **El quechua es un borrador** hasta que lo revise un hablante, y la voz es la del navegador, en español. Si antes de grabar lo revisa un hablante, cambiar la frase de la escena 3.
- **"Más usos" es una muestra.** Sus umbrales son ilustrativos: decir "así se vería", no "ya funciona para".
- **La papa en julio.** El 28 de julio se usa porque es una helada real con GFS archivado. En esa fecha muchas chacras de secano ya cosecharon, así que no conviene afirmar que la papa está en flor en julio: en el video es el perfil que se eligió para la demostración.
- **"Usar mi ubicación"** solo funciona en `localhost` o con HTTPS, y solo dentro de la Cordillera Blanca. Desde Lima responde "Qasa todavía no cubre tu zona". Por eso en la escena 3 se elige el sector de la lista.

## Números de referencia (modelo E13, medidos el 6 de diciembre)

[PENDIENTE: volver a leerlos en la app con el modelo final. Si Pariay deja de salir en rojo, usar otro sector en rojo de la provincia que se muestre en Municipio.]

| Dónde se ve | Valor |
|---|---|
| Pariay (Recuay, 4,011 m), papa en flor | ROJO · "Riesgo de helada en la hoja" · "Protege tu papa antes de las 9 p. m." · mínima del aire 0.1 °C a las 5 a. m. · la papa se escarcha desde las 3 a. m. |
| Recuay (3,533 m), papa en flor | VERDE · Qasa 4.3 °C · pronóstico global −1.4 °C |
| Sectores con 0 °C o menos esa noche | Pronóstico global: 30 de 49 · Qasa: 4 de 49 |
| Municipio, provincia de Recuay | 13 sectores: 5 en rojo, 4 en ámbar, 4 en verde · 1.º Carpa −7.5 °C · 2.º Querococha −5.3 °C · 3.º Pariay −3.8 °C · los tres con "frazadas, heno y kit veterinario (riesgo por crías)" |
| Ventana **?** | Error de la mínima 0.9 °C (global: 3.3 °C) · 82 % de heladas detectadas (global: 38 %) · 16 % de falsas alarmas (global: 60 %) · 12 noches de validación |
