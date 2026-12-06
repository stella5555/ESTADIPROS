# Qasa · Escudo contra Heladas

**Equipo ESTADIPROS · Hackathon IA PUCP 2026**

Qasa ("helada" en quechua) le dice al agricultor o ganadero de altura de Áncash si esta noche hiela en su sector y hasta qué hora puede proteger su chacra o sus crías. Con la misma predicción, le dice al municipio a qué sectores mandar ayuda primero.

Por dentro usa nuestro modelo de la competencia de Kaggle: convierte el pronóstico global GFS (celdas de 27 km) en un mapa de 3 km de temperatura, humedad y viento para la Cordillera Blanca.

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
python -m streamlit run app/app.py
```

La app se abre en `http://localhost:8501`.

- El paso 3 también se puede hacer a mano: baja los archivos desde la pestaña *Data* de la competencia y déjalos en `data/`. La app usa `static.npz` (el relieve) y `train.npz`.
- El primer arranque tarda cerca de un minuto, porque la app ajusta las regresiones ridge con `train.npz` y baja el GFS. Las dos cosas quedan en caché y después carga en pocos segundos.
- Un pronóstico de 24 horas tarda unos 7 segundos en la CPU de una laptop.

## Qué vas a ver

La barra lateral tiene tres vistas:

| Vista | Para quién | Qué decide |
|---|---|---|
| **Agricultor o ganadero** | Quien cuida papa, maíz o crías de alpaca u ovino | Si protege esta noche y antes de qué hora. Recibe un semáforo, la acción, un mensaje en español y en quechua listo para WhatsApp, y la comparación con el GFS solo |
| **Municipio o Defensa Civil** | Quien reparte frazadas, kits veterinarios y heno | A qué sectores despacha primero. Ve los sectores ordenados por riesgo, el mapa y los reportes de daño que enviaron los agricultores |
| **Cómo funciona** | Jurado y curiosos | El flujo de datos, los umbrales con su fuente y cuánto acierta el modelo |

Y dos modos de datos:

- **En vivo:** el GFS de hoy, para las próximas 48 horas.
- **Caso real:** una noche fría de julio de 2024. En diciembre casi no hiela en la zona, así que este modo muestra la app con alertas de verdad.

## Cómo usa el modelo

```text
GFS de Open-Meteo (17×13, 27 km)          app/gfs_forecast.py, app/pronostico.py
        │
        ▼
Modelo de Kaggle (20 redes + 2 ridges)    app/modelo_final.py, pesos en models/
        │   mapa de 3 km: RH, T, U, V por hora
        ▼
Capa de decisión                          app/heladas.py
        │   mínima de la noche en el sector, umbral del cultivo y su etapa (FAO),
        │   sensación térmica para las crías, probabilidad de daño y semáforo
        ▼
App                                       app/app.py (Streamlit)
```

- El modelo es **el mismo de la submission de Kaggle**: mismas redes, mismos ridges y mismos pesos de mezcla. Con el GFS de julio de 2024, la app devuelve la misma predicción que la submission (diferencia máxima de 0.0001).
- El GFS de Open-Meteo es solo la **entrada** del modelo. El modelo se entrenó únicamente con la data oficial y no se reentrena con los reportes de los usuarios: esos reportes solo ajustan el margen de la alerta y arman el mapa de daños del municipio.

## El modelo

| | |
|---|---|
| Arquitectura | 20 redes convolucionales (3 variantes residuales y 1 U-Net, 5 semillas cada una) + 2 regresiones ridge con kernel, mezcladas con un peso por variable |
| Score público en Kaggle | 0.48975 |
| Score en nuestra validación (16 al 30 de junio de 2024) | 0.3925 |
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
│   └── starter_notebook.ipynb      ← starter de la plantilla
├── models/
│   ├── modelo_E11.json          ← qué redes y ridges se mezclan, y con qué pesos
│   └── E{6,7,8,9}full_s{0..4}.pt   ← pesos de las 20 redes
└── app/
    ├── app.py                   ← la app (Streamlit)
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
