# Plan de trabajo · ESTADIPROS

Cierre de Kaggle y del formulario de entregables: **martes 8 de diciembre, 23:59 (Lima)**. No hay prórroga.
Plan escrito el domingo 6 a las 00:35. Quedan unas 71 horas.

## Roles

Si somos 3, C y D se fusionan. Si somos 2, una persona lleva A+B y la otra C+D.

| Rol | Persona | Responsable de |
|---|---|---|
| **A · Modelo principal** | `<nombre>` | La CNN o U-Net, los envíos a Kaggle y `train/submission_notebook.ipynb` |
| **B · Experimentos** | `<nombre>` | La validación local, las variantes (objetivo, pérdida, semillas), el ensamble y `EXPERIMENTOS.md` |
| **C · Producto** | `<nombre>` | `app/`: GFS de Open-Meteo → nuestro modelo → decisión del usuario |
| **D · Entregables** | `<nombre>` | El usuario y la decisión, `README.md`, `REPORTE_PRODUCTO.md`, el video, el formulario y el equipo en Kaggle |

## Puertas (lo que no puede fallar)

1. **Hoy:** el equipo `ESTADIPROS` está creado en Kaggle y tiene **un envío con score > 0**. Con eso el entregable A ya existe.
2. **Lunes 23:59:** cada integrante está inscrito en Luma y el equipo está registrado en el formulario.
3. **Martes 20:00:** el modelo está congelado y la app corre con **esos mismos pesos**.
4. **Martes 22:00:** el formulario está enviado con los 4 entregables. La hora y media que queda hasta el cierre es de colchón.

---

## Domingo 6 · Base que funciona de punta a punta

| Quién | Tarea | Listo cuando |
|---|---|---|
| Todos | Cada uno se inscribe en Luma, abre cuenta en Kaggle y acepta las reglas de la competencia. Alguien crea el equipo **`ESTADIPROS`** (nombre exacto) e invita al resto. Todos se agregan como colaboradores del repo `stella5555/ESTADIPROS`. | Todos aparecen en el equipo de Kaggle y en el repo |
| A | Correr el starter en Kaggle con GPU T4 y enviarlo. | **Primer envío en el leaderboard (≈ 0.40)**, anotado en `EXPERIMENTOS.md` |
| B | Bajar la data a `data/` y reproducir en local el score de validación del starter. Anotar el RMSE por variable para ver dónde está el margen. | El score local se parece al público (diferencia < 0.03) |
| C | Correr `python app/ejemplo_producto.py` con el `models/modelo.pt` del starter y reemplazar su `predecir()` por la carga de nuestra `Net`. | El flujo GFS de hoy → nuestro modelo → mapa funciona |
| D | Reunión de 30 min con todos para **decidir el usuario y la decisión** (ver propuesta abajo). Después, llenar el formulario de registro del equipo. | La sección 7 del `CLAUDE.md` está completa |
| A + B | **Noche:** primeros experimentos de la lista de abajo (E1 a E3). | 2 o 3 envíos más |

## Lunes 7 · Mejorar el modelo y construir el producto

| Quién | Tarea | Listo cuando |
|---|---|---|
| A | Seguir con E4 a E6 (más capacidad, U-Net y contexto temporal). Usar como máximo 10 envíos al día, solo con lo que mejora en validación. | Score público ≥ 0.50 (meta) |
| B | E7: ensamble de 3 a 5 semillas de la mejor configuración. Mantener el registro al día. | El ensamble supera al modelo individual en validación |
| C | Producto v1: app web local (`app/servidor.py`) con caché del GFS (refresco cada 3 h), relieve de 3 km y **semáforo o mensaje para la decisión**. | Corre en local con `python app/servidor.py` siguiendo el README |
| D | Primer borrador de `REPORTE_PRODUCTO.md` y del README, y guion del video (ver estructura abajo). Buscar **un caso real donde el GFS falla y nuestro modelo acierta**, con datos de validación, para el pitch. | Guion listo; caso elegido con su imagen |
| Todos | **23:59: cierran las inscripciones.** D confirma que todo está hecho. | — |

## Martes 8 · Congelar, documentar y entregar

| Hora | Quién | Tarea |
|---|---|---|
| hasta 12:00 | A + B | Último experimento: reentrenar la mejor configuración con **todo el train** (incluida la validación), con las épocas fijas que dio la validación. |
| 12:00 | A + B | **Congelar el modelo.** Pesos finales en `models/` y `train/submission_notebook.ipynb` corrido de principio a fin con las salidas guardadas, las semillas fijas y rutas relativas. |
| 14:00 | C | La app carga los pesos finales. Probar en una **carpeta limpia**: `git clone` y seguir el README. |
| 14:00 a 18:00 | D (+ todos) | Grabar el video: 5 min como máximo, poco de láminas y mucho de demo. Subirlo como público o no listado. |
| 18:00 | Todos | `requirements.txt` con versiones fijas, revisar que no haya claves en el código y terminar el reporte y el README. PR a `main`. |
| 20:00 | A | Elegir las **2 submissions finales** en Kaggle: la **segura** (la mejor en validación) y la **arriesgada** (el ensamble o el reentrenado con todo). |
| 21:00 | D | **Enviar el formulario de entregables** con Kaggle, el repo, el producto y el video. |
| 21:00 a 23:59 | — | Solo colchón. No se cambia nada salvo una emergencia. |

---

## Experimentos priorizados (A + B)

Hay que medir cada uno en la validación local (desde `2024061600`) y anotarlo en `EXPERIMENTOS.md`. Solo se adopta lo que mejora.

| # | Experimento | Por qué | Costo |
|---|---|---|---|
| E1 | Más épocas (40 a 60) y early stopping con la validación | El starter se queda en 25 épocas y probablemente le falta entrenamiento | Bajo |
| E2 | Pérdida pesada por variable (`1/RMSE_clim_v²`) | La métrica normaliza cada variable por su climatología; entrenar con la misma escala alinea la pérdida con la métrica | Bajo |
| E3 | Más canales estáticos del relieve: pendiente, orientación (seno y coseno) y DEM suavizado restado al DEM | El viento (U, V) depende del relieve y es donde más margen hay | Bajo |
| E4 | Decoder más ancho y profundo, con bloques residuales (w = 96 o 128) | El starter es una red chica | Medio |
| E5 | U-Net sobre la grilla de 70×35 después de `grid_sample` | Capta patrones multiescala (valle y ladera) | Medio |
| E6 | Más contexto temporal: ventana de 6 h y día del año (seno y coseno) | El ciclo diario y la tendencia | Bajo |
| E7 | Ensamble de 3 a 5 semillas y promedio | Mejora casi segura, sin riesgo | Bajo (solo cómputo) |
| E8 | Objetivo = WRF − GFS interpolado, en vez de la anomalía climatológica | Alternativa a la anomalía; puede ayudar en T y RH | Bajo |
| E9 | Aumento con giro horizontal | **No hacerlo:** el relieve no es simétrico | — |

LightGBM por píxel (estrategia 5a del `CLAUDE.md`): **solo si el martes a las 08:00 sobra tiempo.** Tiene muchas filas (7 millones) y es poco probable que le gane a la red bien ajustada en 2 días.

## Producto · Escudo contra Heladas (decidido el 6 dic)

Tiene dos vistas conectadas: agricultor o ganadero, y municipio. El detalle está en la sección 7 del `CLAUDE.md`. El perfil ganado (crías de alpaca u ovino) es una opción más en el selector de la vista 1, con su propia fila de umbrales (temperatura y viento).

| Pieza | Se construye | Responsable | Para cuándo |
|---|---|---|---|
| Motor: GFS → nuestro modelo → T mínima nocturna y hora de la mínima por píxel | Sí | C | Domingo |
| Perfil **parcela**: la persona elige zona, cultivo (papa o maíz) y fase, y recibe un semáforo y una acción con su hora | Sí | C | Lunes |
| Tabla de umbrales por cultivo y fase, con fuente citada (INIA, SENAMHI o FAO) | Sí | D | Domingo |
| 6 a 8 plantillas de mensaje en español y quechua, más el botón de WhatsApp | Sí | D | Lunes |
| Vista **municipio**: ranking de unos 20 anexos (coordenadas cargadas a mano) por riesgo en las próximas 24 h | Sí | C | Lunes |
| Botón "¿hubo helada?" que guarda el reporte en un CSV local (el ciclo de la fase 1) | Sí, simple | C | Martes en la mañana |
| **Modo caso real:** una noche fría de julio de 2024 desde el GFS de Open-Meteo | Sí | C | Lunes |
| Rutas de montaña y hielo en carretera | **No**, solo los últimos 20 s del pitch | D | Video |
| Audio en quechua | Solo si hay un hablante que grabe | D | Martes |

**Límite de alcance:** si el lunes a las 18:00 la vista municipio no está, se corta y se queda solo el perfil parcela bien hecho.

## Estructura del video (5 min)

1. **0:00 a 0:30 · El problema con una persona.** Una agricultora de un anexo del Callejón de Huaylas, con su papa en plena fase, frente a un pronóstico que da una sola cifra para el fondo del valle y la puna. No sabe si esta noche hiela en su parcela.
2. **0:30 a 1:00 · La solución en una frase,** con la imagen del GFS borroso al lado de nuestro mapa nítido de temperatura mínima nocturna.
3. **1:00 a 3:30 · Demo en vivo,** con el GFS de hoy:
   - **Perfil parcela:** se elige la zona, el cultivo y la fase, y se ve el semáforo, la acción con su hora (por ejemplo, "riega antes de las 4 a. m.") y el mensaje en español y quechua listo para WhatsApp.
   - **Vista municipio:** el ranking de anexos por riesgo de helada en las próximas 24 h.
   - **Modo caso real:** una noche fría de julio de 2024 donde el GFS no ve la helada y nuestro modelo sí.
4. **3:30 a 4:20 · El modelo:** arquitectura, score y por qué acierta (altura, valle).
5. **4:20 a 5:00 · Impacto, limitaciones y próximos pasos.** En los últimos 20 s, la extensión a otros usuarios: crías de alpaca u ovino, y rutas de montaña y hielo en carretera.
