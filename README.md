# Qasa · Escudo contra Heladas

**Equipo ESTADIPROS · Hackathon IA PUCP 2026**

Qasa ("helada" en quechua) le dice al agricultor o ganadero de altura de Áncash si esta noche hiela en su sector y hasta qué hora puede proteger su chacra o sus crías. Con la misma predicción, le dice al municipio a qué sectores mandar ayuda primero.

Por dentro usa nuestro modelo de la competencia de Kaggle: convierte el pronóstico global GFS (celdas de 27 km) en un mapa de 3 km de temperatura, humedad y viento para la Cordillera Blanca.

![Qasa: el relieve de la Cordillera Blanca en 3D con la helada de la noche y la orden para el agricultor](docs/qasa.png)

- **Integrantes:** [PENDIENTE: nombres de los integrantes]
- **Video pitch:** [PENDIENTE: link]
- **Reporte del producto:** [REPORTE_PRODUCTO.md](REPORTE_PRODUCTO.md)

## Cómo correr la app en local

Necesitas Python 3.10 o superior y conexión a internet (la app baja el GFS de Open-Meteo). No hace falta GPU.

```bash
# 1. Clonar el repositorio (incluye los pesos del modelo en models/)
git clone https://github.com/stella5555/ESTADIPROS.git
cd ESTADIPROS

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

La app se abre sola en `http://localhost:8000`. Para verla también en un celular conectado al mismo wifi, usa `python app/servidor.py --host 0.0.0.0` y abre en el celular `http://<IP de la laptop>:8000`.

- El paso 3 también se puede hacer a mano: baja los archivos desde la pestaña *Data* de la competencia y déjalos en `data/`. La app usa `static.npz` (el relieve) y `train.npz`.
- El primer arranque tarda cerca de un minuto, porque la app ajusta las regresiones ridge con `train.npz` y baja el GFS. Las dos cosas quedan en caché y después carga en pocos segundos.
- Un pronóstico de 24 horas tarda unos 7 segundos en la CPU de una laptop.

## Qué vas a ver

Una sola pantalla: el relieve de la Cordillera Blanca en 3D, con la helada de la noche pintada encima, y una tarjeta con la respuesta.

| Vista | Para quién | Qué decide |
|---|---|---|
| **Mi chacra** | Quien cuida papa, maíz o crías de alpaca u ovino | Si protege esta noche y antes de qué hora. Elige su sector, o toca el lugar exacto de su chacra en el relieve, y qué protege. Recibe la orden en grande, los pasos, la noche hora por hora, el aviso en voz alta y el mensaje para WhatsApp en español y en quechua |
| **Municipio** | Quien reparte frazadas, kits veterinarios y heno | A qué sectores manda ayuda primero. Ve los sectores ordenados por riesgo, los reportes "¿heló en tu chacra?" que enviaron los agricultores y el mensaje para las brigadas |

- **Toca cualquier punto del relieve** y Qasa responde para esa celda de 3 km, aunque no sea un pueblo de la lista.
- **¿Me conviene proteger?** El agricultor pone cuánto le cuesta proteger y cuánto perdería. Qasa le dice si esta noche le sale a cuenta, con el riesgo de su chacra.
- **El botón ▶** reproduce la noche hora por hora: se ve cómo el frío baja desde la puna.
- **Qasa · 3 km / Global · 27 km** cambia entre nuestro modelo y el pronóstico global solo, sobre el mismo relieve.
- **Hoy · en vivo / Noche real** cambia entre el GFS de hoy y la noche del 28 de julio de 2024. En diciembre casi no hiela en la zona, así que la noche real muestra la app con alertas de verdad.
- **El botón ?** explica cómo funciona, cuánto acierta el modelo y sus límites.
- El relieve se gira arrastrando y se acerca con la rueda o con dos dedos.

## Cómo usa el modelo

```text
GFS de Open-Meteo (17×13, 27 km)          app/gfs_forecast.py, app/pronostico.py
        │
        ▼
Modelo de Kaggle (20 redes + 3 ridges)    app/modelo_final.py, pesos en models/
        │   mapa de 3 km: RH, T, U, V por hora
        ▼
Capa de decisión                          app/heladas.py
        │   mínima de la noche en el sector, umbral del cultivo y su etapa (FAO),
        │   sensación térmica para las crías, probabilidad de daño y semáforo
        ▼
App                                       app/servidor.py + app/web/ (HTML y JavaScript, sin librerías)
```

- El modelo es **el mismo de la submission de Kaggle**: mismas redes, mismos ridges y mismos pesos de mezcla. Con el GFS de julio de 2024, la app devuelve la misma predicción que la submission (diferencia máxima de 0.0001).
- El GFS de Open-Meteo es solo la **entrada** del modelo. El modelo se entrenó únicamente con la data oficial y no se reentrena con los reportes de los usuarios: esos reportes solo ajustan el margen de la alerta y arman el mapa de daños del municipio.

## El modelo

| | |
|---|---|
| Arquitectura | 20 redes convolucionales (3 variantes residuales y 1 U-Net, 5 semillas cada una) + 2 regresiones ridge con kernel, mezcladas con un peso por variable, + 1 ridge dedicado a las 00 UTC, la hora en que el modelo regional arranca desde el GFS |
| Score público en Kaggle | [PENDIENTE: score de E13] (la versión anterior, E11, sacó 0.48975) |
| Score en nuestra validación (16 al 30 de junio de 2024) | 0.3954 (0.4005 en las horas que evalúa Kaggle) |
| Tamaño | 83 millones de parámetros, 332 MB en 20 archivos |

En la validación, sobre 3,000 m, la mínima de la noche del modelo se equivoca en promedio 0.9 °C; la del GFS solo, 3.3 °C.

### Reproducir la submission

[train/submission_notebook.ipynb](train/submission_notebook.ipynb) entrena todo de principio a fin solo con la data oficial y genera el `submission.csv`. Tarda unas 2.5 horas en la GPU T4 de Kaggle: agrega la competencia como *Input*, elige *GPU T4* y activa *Internet*.

El historial de experimentos, con el score local y el público de cada uno, está en [EXPERIMENTOS.md](EXPERIMENTOS.md).

## Estructura

```text
├── README.md
├── REPORTE_PRODUCTO.md          ← las 6 preguntas del reporte
├── EXPERIMENTOS.md              ← registro de experimentos del modelo
├── requirements.txt
├── data/                        ← data oficial de Kaggle (no se sube)
├── train/
│   ├── submission_notebook.ipynb   ← notebook reproducible de la submission
│   ├── e2_train.py                 ← redes
│   ├── e11_ridge.py                ← ridges y mezcla
│   ├── e13_hora0.py                ← modelo dedicado a las 00 UTC
│   └── starter_notebook.ipynb      ← starter de la plantilla
├── models/
│   ├── modelo_E13.json          ← qué redes y ridges se mezclan, y con qué pesos
│   └── E{6,7,8,9}full_s{0..4}.pt   ← pesos de las 20 redes
└── app/
    ├── servidor.py              ← servidor local de la app (solo biblioteca estándar de Python)
    ├── web/                     ← la interfaz: relieve 3D, tarjeta de decisión y vista del municipio
    ├── modelo_final.py          ← carga el modelo de Kaggle
    ├── pronostico.py            ← GFS en vivo o de una fecha pasada, con caché
    ├── heladas.py               ← umbrales, probabilidad, semáforo y mensajes
    ├── calibrar.py              ← mide el error de la mínima nocturna en la validación
    └── datos/                   ← sectores, plantillas de mensajes y calibración
```

## Límites que conviene saber

- El modelo predice la temperatura del aire a 2 m en celdas de 3 km. Sobre la hoja puede hacer más frío, y por eso el umbral lleva un margen.
- Se entrenó con datos de febrero a junio de 2024. Fuera de esos meses esperamos más error.
- Los umbrales de papa y maíz vienen de la FAO (tabla 4.5 de *Frost Protection*). El de las crías es provisional.
- Las plantillas en quechua ancashino están en borrador, a la espera de la revisión de un hablante.

## Referencia

Carhuancho, C., Villanueva, E., Yarlequé, C., Principe, R. E., & Castromonte, M. (2025). *Generating high-resolution climate data in the Andes using artificial intelligence: A lightweight alternative to the WRF model.* Artificial Intelligence in Geosciences, 6, 100143. https://doi.org/10.1016/j.aiig.2025.100143

Repositorio creado desde la plantilla oficial de la Hackathon IA PUCP 2026 (DSC PUCP e IA-PUCP).
