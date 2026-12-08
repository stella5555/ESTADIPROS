# Qasa · Escudo contra Heladas

**Equipo ESTADIPROS · Hackathon IA PUCP 2026**

Qasa ("helada" en quechua) le dice al agricultor o ganadero de altura de Áncash si esta noche hiela en su sector y hasta qué hora puede proteger su chacra o sus crías. Con la misma predicción, le dice al municipio a qué sectores mandar ayuda primero.

Además de la alerta de helada, la app responde otras cinco decisiones del mismo agricultor con esa misma predicción: si la noche sirve para hacer chuño, cuándo fumigar, si puede quemar rastrojo, si habrá hielo en la carretera a la feria y con cuánto abrigo salir a pastear.

Por dentro usa nuestro modelo de la competencia de Kaggle: convierte el pronóstico global GFS (celdas de 27 km) en un mapa de 3 km de temperatura, humedad y viento para la Cordillera Blanca.

![Qasa: la chacra dibujada, la alpaca guía con la orden para el agricultor y el relieve de la Cordillera Blanca en 3D con la helada de la noche](docs/qasa_chacra.png)

- **Integrantes:** Hilary Penelope Cruz Cruz, Yuriko Odalis Paucar Dias
- **Video pitch:** [PENDIENTE: link]
- **Reporte del producto:** [REPORTE_PRODUCTO.md](REPORTE_PRODUCTO.md)

## Cómo correr la app en local

Necesitas Python 3.10 o superior, conexión a internet (la app baja el GFS de Open-Meteo) y unos 3 GB libres en disco (librerías, pesos y data). No hace falta GPU.

```bash
# 1. Clonar el repositorio y copiar los pesos del modelo a models/
git clone https://github.com/stella5555/ESTADIPROS.git
cd ESTADIPROS
#    Los pesos están en Drive (ver "Pesos del modelo", más abajo):
#    baja los 32 archivos .pt y déjalos sueltos dentro de models/

# 2. Instalar las librerías
python -m venv .venv
source .venv/bin/activate            # en Windows: .venv\Scripts\activate
pip install -r requirements.txt

# 3. Bajar la data oficial de la competencia a data/
pip install kaggle
kaggle competitions download -c hackathon-ia-pucp-2026
unzip hackathon-ia-pucp-2026.zip -d data/

# 4. Abrir la app
python app/servidor.py
```

La terminal dice `Qasa está en http://localhost:8000` y la app se abre sola en el navegador. El primer arranque tarda cerca de un minuto, porque la app ajusta las regresiones ridge con `train.npz` y baja el GFS. Las dos cosas quedan en caché y después carga en pocos segundos. Un pronóstico de 24 horas tarda unos 23 segundos en la CPU de una laptop.

### Pesos del modelo

Las 32 redes pesan 563 MB en total. Como pasan de 100 MB, están en Drive y no en el repositorio:

**[PENDIENTE: link de Drive]**

| Qué bajar | Cuántos | Dónde ponerlos |
|---|---|---|
| `E6Afull_s0.pt` … `E9Afull_s2.pt` (redes A: E6, E7, E8 y E9, semillas 0 a 2) | 12 | `models/` |
| `E6Pfull_s0.pt` … `E9Pfull_s1.pt` (redes P: semillas 0 y 1) | 8 | `models/` |
| `E6Qfull_s0.pt` … `E9Qfull_s2.pt` (redes Q: semillas 0 a 2) | 12 | `models/` |

Los archivos van sueltos en `models/`, sin subcarpetas, al lado de `modelo_final.json`. Ese archivo ya viene en el repositorio y dice qué redes se cargan y con qué pesos se mezclan. Si Drive te los entrega en un `.zip`, descomprímelo y mueve los `.pt` a `models/`.

Sobre el paso 3:

- La API de Kaggle pide tu token (`kaggle.json`) y haber aceptado las reglas de la competencia. Si no la usas, baja los archivos a mano desde la pestaña *Data* de la competencia y déjalos en `data/`.
- La app solo necesita `data/static.npz` (el relieve) y `data/train.npz`.
- En Windows, PowerShell no tiene `unzip`: usa `Expand-Archive hackathon-ia-pucp-2026.zip -DestinationPath data`.

Si algo no sale:

| Qué ves | Qué hacer |
|---|---|
| Un error que menciona `static.npz` o `train.npz` | Falta la data en `data/` (paso 3) |
| Un error que menciona un archivo `.pt` | Faltan los pesos en `models/` (paso 1) |
| "No se pudo leer el pronóstico" en la pantalla | Revisa la conexión a internet y recarga la página |
| El puerto 8000 está ocupado | `python app/servidor.py --puerto 8010` |
| PowerShell no deja activar el entorno | Sáltate la activación: `.venv\Scripts\python -m pip install -r requirements.txt` y luego `.venv\Scripts\python app\servidor.py` |

Para verla también en un celular conectado al mismo wifi, usa `python app/servidor.py --host 0.0.0.0` y abre en el celular `http://<IP de la laptop>:8000`. Por wifi, el navegador del celular no permite "Usar mi ubicación": eso solo funciona en `localhost` o con HTTPS.

Probado el 6 de diciembre de 2026 en un clon limpio, en Windows 11 con Python 3.12, torch 2.15, numpy 2.5 y pandas 2.2.3: el primer pronóstico estuvo listo en 64 segundos.

## Qué vas a ver

La primera vez, Qasa pregunta dónde está tu chacra y qué quieres proteger. Después todo pasa en una sola pantalla: a un lado, la respuesta; al otro, el relieve de la Cordillera Blanca en 3D con la helada de la noche pintada encima.

| Vista | Para quién | Qué decide |
|---|---|---|
| **Mi chacra** | Quien cuida papa, maíz o crías de alpaca u ovino | Si protege esta noche y antes de qué hora. Ve su chacra dibujada: la papa se escarcha a la hora en que hiela, la cría entra al cobertizo y la alpaca guía se abriga según el riesgo. Recibe la orden en grande, el aviso en voz alta y el mensaje para WhatsApp en español y en quechua |
| **Municipio** | Quien reparte frazadas, kits veterinarios y heno | A qué sectores manda ayuda primero y qué manda. Filtra por provincia y ve los sectores ordenados por riesgo, los reportes "¿Heló?" que enviaron los agricultores y el mensaje para las brigadas |

![Vista Municipio: los sectores de la provincia de Recuay ordenados por riesgo, con qué enviar a los tres primeros](docs/qasa_municipio.png)

Un recorrido de dos minutos:

1. **Elige tu chacra.** Busca tu pueblo, toca **Usar mi ubicación** o toca el lugar exacto en el relieve: Qasa responde para esa celda de 3 km, aunque no sea un pueblo de la lista.
2. **Pasa a una noche con helada.** El botón **Hoy · en vivo** cambia a **Noche real · 28 jul 2024**. En diciembre casi no hiela en la zona, así que la noche real muestra la app con alertas de verdad. La primera vez tarda cerca de un minuto.
3. **Arrastra la luna** para recorrer la noche hora por hora. El botón ▶ hace lo mismo solo.
4. **Arrastra la manta** sobre la chacra para marcar "protegí mi chacra".
5. **¿Por qué en mi chacra?** muestra la altura de tu chacra y las dos cifras lado a lado: la del pronóstico global de 27 km y la de Qasa a 3 km. El botón **Qasa · 3 km / Global · 27 km** hace la misma comparación sobre el relieve.
6. **Costo** responde "¿me conviene proteger?": pones cuánto te cuesta proteger y cuánto perderías.
7. **¿Heló?** guarda tu reporte de la mañana siguiente. Pasa a **Municipio** y lo verás ahí.
8. **Esta semana en tu chacra** responde otras cinco decisiones del mismo agricultor (ver la tabla de abajo), y **?** explica cómo funciona, cuánto acierta el modelo y sus límites.

El relieve se gira arrastrando y se acerca con la rueda o con dos dedos.

### Cinco decisiones más del mismo agricultor

No son usuarios nuevos: es el mismo agricultor o ganadero en otro momento de su semana. Las cinco respuestas salen de la misma predicción del modelo para su zona de 3 km.

| Decisión | Qué usa del modelo |
|---|---|
| ¿Buena noche para hacer chuño? | Temperatura mínima de la noche y humedad |
| ¿Cuándo fumigar? | Viento hora por hora durante el día |
| ¿Puedo quemar rastrojo? | Viento y humedad durante el día (la app nunca responde "sí") |
| ¿Habrá hielo en la carretera a la feria? | Temperatura de la noche y la madrugada |
| ¿Con cuánto abrigo salgo a pastear? | Sensación térmica de la madrugada (temperatura y viento) |

Los umbrales están en [app/datos/usos_umbrales.json](app/datos/usos_umbrales.json). Cada uno lleva su fuente; cuando no hay una fuente verificada, la respuesta lleva en pantalla la etiqueta **Guía orientativa**. El modelo es el mismo: solo cambia la tabla de umbrales.

## Cómo usa el modelo

```text
GFS de Open-Meteo (17×13, 27 km)          app/gfs_forecast.py, app/pronostico.py
        │
        ▼
Modelo de Kaggle (32 redes + 6 ridges)    app/modelo_final.py, pesos en models/
        │   mapa de 3 km: RH, T, U, V por hora
        ▼
Capa de decisión                          app/heladas.py
        │   mínima de la noche en el sector, umbral del cultivo y su etapa (FAO),
        │   sensación térmica para las crías, probabilidad de daño y semáforo
        ▼
App                                       app/servidor.py + app/web/ (HTML y JavaScript, sin librerías)
```

- El modelo es **el mismo de la submission de Kaggle**: mismas redes, mismos ridges y mismos pesos de mezcla. Lo comprobamos con el GFS del test (julio de 2024): la app devuelve la misma predicción que la submission E32 en las 264 horas que evalúa Kaggle (diferencia máxima de 0.0006, por redondeo).
- El GFS de Open-Meteo es solo la **entrada** del modelo. El modelo se entrenó únicamente con la data oficial y no se reentrena con los reportes de los usuarios: esos reportes arman el mapa de daños del municipio y servirán para ajustar el margen de la alerta (ese ajuste todavía no es automático).

## El modelo

El modelo se entrenó solo con la data oficial de la competencia (`train.npz`, `test.npz` sin etiquetas y `static.npz`). Mezcla dos familias que se equivocan en cosas distintas:

- **Redes convolucionales (32).** Cada red lee el GFS de varias horas alrededor de la hora que predice, lo lleva a la malla de 3 km y lo refina con el relieve oficial (altura, pendiente y orientación) y la hora del día. No predice la variable completa, sino la corrección sobre el GFS interpolado. Hay 4 configuraciones (3 con decodificador residual y 1 U-Net) y 3 tandas: A (12 redes), P (8) y Q (12). Las tandas P y Q son "alumnas": aprenden también del GFS de julio, usando como etiqueta la predicción de los modelos anteriores, nunca un dato externo.
- **Regresión ridge con kernel (6).** Es el downscaling estadístico clásico, con más peso a las semanas recientes del train.
- **Un modelo aparte para las 00 UTC.** El modelo regional de 3 km arranca cada día a esa hora desde el GFS, y un ridge dedicado acierta ahí mucho más que la mezcla general.

Las piezas se mezclan con un peso distinto para cada variable (RH, T, U, V). Los pesos se eligieron en validación con corte temporal, nunca con el leaderboard. El modelo final, **E32**, es el promedio de dos de esas mezclas (E19 y E31).

| | |
|---|---|
| Modelo que carga la app | **E32** · receta en `models/modelo_final.json` |
| Score público en Kaggle | **0.51058** (el starter saca 0.428) |
| Score en nuestra validación (16 al 30 de junio de 2024) | 0.4122 (0.4168 en las horas que evalúa Kaggle). El starter saca 0.338 |
| Tamaño | 141 millones de parámetros, 563 MB en 32 archivos |
| Inferencia | 24 horas de pronóstico en unos 23 segundos, en la CPU de una laptop (8 hilos, sin GPU) |

Nuestra segunda submission final es **E39** (público **0.51118**): la misma cadena con 24 redes más y, en los ridges de la humedad, más peso a las semanas recientes. La app se queda con E32, que es la que comprobamos de punta a punta dentro del producto.

La validación local es más exigente que el leaderboard: se entrena hasta el 15 de junio y se mide del 16 al 30 de junio. También medimos a un mes de distancia (entrenar hasta el 15 de mayo), porque el test es julio.

### Heladas detectadas: Qasa frente al GFS

Medido en las 14 noches de la validación (15 al 29 de junio de 2024), que el modelo no vio al entrenar, en la zona agrícola y ganadera (2,500 a 4,800 m). Una helada es una celda de 3 km cuya mínima de la noche llega a 0 °C o menos. La referencia es el mapa de 3 km de la data oficial, no una estación en el campo.

| | GFS solo | Qasa |
|---|---|---|
| Heladas detectadas | 36 % | **65 %** |
| Falsas alarmas (de cada 100 avisos) | 70 | **19** |
| Error de la mínima de la noche | 3.2 °C | **0.8 °C** |

Si se avisa con 1 °C de margen, Qasa detecta el 93 % de las heladas, con 44 falsas alarmas de cada 100 avisos. El detalle por franja de altura está en [docs/TABLA_HELADAS.md](docs/TABLA_HELADAS.md) y se repite con `python train/e40_heladas.py`.

### Reproducir las submissions

[train/submission_notebook.ipynb](train/submission_notebook.ipynb) entrena todo de principio a fin solo con la data oficial y genera los dos archivos: `submission.csv` (E39) y `submission_producto.csv` (E32, el de la app).

- **En Kaggle:** agrega la competencia `hackathon-ia-pucp-2026` como *Input*, elige *GPU T4* y activa *Internet*.
- **Tiempo:** unas 13 horas de GPU para las redes y 2.5 horas de CPU para los ridges y las mezclas. Como una sesión de Kaggle dura 12 horas como máximo, el notebook se puede correr por partes: cada red que ya tiene su resultado se salta.
- **Prueba rápida:** con la variable de entorno `RAPIDO=1` corre la cadena completa en CPU en unos 45 minutos, con redes chicas. Sirve para comprobar que todo funciona; ese resultado no se envía.
- En GPU, el resultado puede cambiar en el cuarto decimal de una corrida a otra.

El historial de experimentos, con el score local y el público de cada uno, está en [EXPERIMENTOS.md](EXPERIMENTOS.md).

## Estructura

```text
├── README.md
├── REPORTE_PRODUCTO.md          ← las 6 preguntas del reporte
├── EXPERIMENTOS.md              ← registro de experimentos del modelo
├── requirements.txt
├── docs/                        ← capturas de la app, guion del video y checklist de entrega
├── data/                        ← data oficial de Kaggle (no se sube)
├── train/
│   ├── submission_notebook.ipynb   ← notebook reproducible de las dos submissions finales
│   ├── e2_train.py                 ← redes
│   ├── e20_ridge_pesos.py          ← kernels de los ridges
│   ├── e12_mezcla.py               ← ridges y mezcla por variable
│   ├── e13_hora0.py                ← modelo dedicado a las 00 UTC
│   ├── e40_heladas.py              ← tabla de heladas detectadas (Qasa frente al GFS)
│   └── starter_notebook.ipynb      ← starter de la plantilla
├── models/
│   ├── modelo_final.json        ← el modelo de la app (E32): promedia modelo_E19.json y modelo_E31.json
│   ├── modelo_E19.json, modelo_E31.json   ← qué redes y ridges se mezclan, y con qué pesos
│   └── E{6,7,8,9}{A,P,Q}full_s*.pt   ← pesos de las 32 redes (se bajan de Drive)
└── app/
    ├── servidor.py              ← servidor local de la app (solo biblioteca estándar de Python)
    ├── web/                     ← la interfaz: chacra viva, relieve 3D y vista del municipio
    ├── modelo_final.py          ← carga el modelo de Kaggle
    ├── pronostico.py            ← GFS en vivo o de una fecha pasada, con caché
    ├── heladas.py               ← umbrales, probabilidad, semáforo y mensajes
    ├── calibrar.py              ← mide el error de la mínima nocturna en la validación
    └── datos/                   ← sectores, plantillas de mensajes, calibración y umbrales de las cinco decisiones (usos_umbrales.json)
```

## Límites que conviene saber

- El modelo predice la temperatura del aire a 2 m en celdas de 3 km. Sobre la hoja puede hacer más frío, y por eso el umbral lleva un margen.
- Se entrenó con datos de febrero a junio de 2024 y solo cubre la Cordillera Blanca. Fuera de esos meses esperamos más error, y la app lo avisa en modo en vivo.
- Los umbrales de papa y maíz vienen de la FAO (tabla 4.5 de *Frost Protection*). El de las crías es provisional. Los de las otras cinco decisiones llevan su fuente en `app/datos/usos_umbrales.json`; los que no tienen una fuente verificada son supuestos del equipo y la app los muestra como "Guía orientativa".
- El viento (U y V) es lo que el modelo predice con más error, así que la sensación térmica de las crías es menos confiable que la temperatura.
- Los aciertos se midieron contra el mapa de 3 km de la data oficial, que es una simulación, no contra estaciones en el campo.
- Las plantillas en quechua ancashino están en borrador, a la espera de la revisión de un hablante.
- Todavía no lo probamos con agricultores ni con un municipio.

## Referencia

Carhuancho, C., Villanueva, E., Yarlequé, C., Principe, R. E., & Castromonte, M. (2025). *Generating high-resolution climate data in the Andes using artificial intelligence: A lightweight alternative to the WRF model.* Artificial Intelligence in Geosciences, 6, 100143. https://doi.org/10.1016/j.aiig.2025.100143

Repositorio creado desde la plantilla oficial de la Hackathon IA PUCP 2026 (DSC PUCP e IA-PUCP).
