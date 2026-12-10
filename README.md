# Qasa · Escudo contra Heladas

**Equipo ESTADIPROS · Hackathon IA PUCP 2026**

Qasa ("helada" en quechua) le dice al agricultor o ganadero de altura de Áncash si esta noche hiela en su chacra y hasta qué hora puede protegerla. Con la misma predicción, le dice al municipio a qué sectores mandar ayuda primero.

| Para quién | Qué decide con Qasa |
|---|---|
| **Agricultor o ganadero** de la Cordillera Blanca (papa, maíz y otros cultivos; alpacas, ovejas y otros animales) | Si protege su chacra o sus animales esta noche, y antes de qué hora |
| **Municipio o Defensa Civil** | A qué sectores manda primero frazadas, heno y kits veterinarios |

Además de la alerta de helada, la app responde otras cinco decisiones del mismo agricultor con esa misma predicción: si la noche sirve para hacer chuño, cuándo fumigar, si puede quemar rastrojo, si habrá hielo en la carretera a la feria y con cuánto abrigo salir a pastear.

Por dentro usa nuestro modelo de la competencia de Kaggle: convierte el pronóstico global GFS (celdas de 27 km) en un mapa de 3 km de temperatura, humedad y viento para la Cordillera Blanca.

![Mi chacra en la noche real del 28 de julio de 2024: alerta roja para la papa de Pariay, con la orden y la hora, y el mapa de 3 km de la Cordillera Blanca](docs/qasa_chacra.png)

- **Integrantes:** Hilary Penelope Cruz Cruz, Yuriko Odalis Paucar Diaz
- **Demo en línea, sin instalar nada:** https://stella5555.github.io/ESTADIPROS/demo/?modo=caso (noche real del 28 de julio de 2024). Vista del municipio: botón "Soy del municipio", código `qasa2026`. Es la misma app con las predicciones del modelo E32 ya calculadas (`app/armar_demo_web.py`); al tocar el mapa usa el sector más cercano. La app completa, con el GFS de hoy en vivo y cualquier cuadro de 3 km, se corre en local con los pasos de abajo.
- **Video pitch:** https://youtu.be/NMe85dwuZZ8
- **Pesos del modelo:** en Drive, ver [Pesos del modelo](#pesos-del-modelo)
- **Reporte del producto:** [REPORTE_PRODUCTO.md](REPORTE_PRODUCTO.md)

## Cómo instalarla y correrla

Necesitas Git, Python 3.10 o superior, conexión a internet (la app baja el GFS de Open-Meteo) y unos 3 GB libres en disco (librerías, pesos y data). No hace falta GPU.

Son cinco pasos. Los comandos se escriben uno por uno, dentro de la carpeta del repositorio.

**1. Clona el repositorio**

```bash
git clone https://github.com/stella5555/ESTADIPROS.git
cd ESTADIPROS
```

**2. Baja los pesos del modelo.** Están en Drive: el link y la lista están en [Pesos del modelo](#pesos-del-modelo). Deja los 32 archivos `.pt` sueltos dentro de `models/`.

**3. Instala las librerías**

En Windows (PowerShell):

```powershell
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
```

En Mac o Linux:

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

**4. Baja la data oficial de la competencia a `data/`**

En Windows (PowerShell):

```powershell
.venv\Scripts\python -m pip install kaggle
.venv\Scripts\kaggle competitions download -c hackathon-ia-pucp-2026
Expand-Archive hackathon-ia-pucp-2026.zip -DestinationPath data
```

En Mac o Linux:

```bash
pip install kaggle
kaggle competitions download -c hackathon-ia-pucp-2026
unzip hackathon-ia-pucp-2026.zip -d data/
```

La API de Kaggle pide tu token (`kaggle.json`) y haber aceptado las reglas de la competencia. Si no la usas, baja los archivos a mano desde la pestaña *Data* de la competencia y déjalos en `data/`. La app solo necesita `data/static.npz` (el relieve) y `data/train.npz`.

**5. Abre la app**

En Windows (PowerShell):

```powershell
.venv\Scripts\python app\servidor.py
```

En Mac o Linux:

```bash
python app/servidor.py
```

La terminal dice `Qasa está en http://localhost:8000` y la app se abre sola en el navegador. **La primera vez, el pronóstico tarda entre 2 y 3 minutos**: la app carga las 32 redes, ajusta las regresiones ridge con `train.npz` y baja el GFS. Todo queda guardado y después abre en pocos segundos. Un pronóstico de 24 horas tarda unos 23 segundos en la CPU de una laptop.

Si Open-Meteo no responde, Qasa usa la última descarga que guardó y dice en pantalla de cuándo es. La primera vez sí hace falta conexión.

### Cómo ver una noche con helada (caso real)

En diciembre casi no hiela en la zona. Para ver la app con alertas de verdad, abre la **noche real del 28 de julio de 2024**:

```text
http://localhost:8000/?modo=caso
```

También se llega desde la app: el botón **Hoy · en vivo** de arriba cambia a **Noche real · 28 jul 2024**. La primera vez tarda cerca de 2 minutos, porque baja de Open-Meteo el GFS de esa fecha y lo pasa por el modelo.

### Cómo entrar a la vista del municipio (código de demostración)

Toca **Soy del municipio** y escribe el código de demostración: **`qasa2026`**. La misma pantalla lo recuerda. También puedes entrar directo:

```text
http://localhost:8000/?modo=caso&vista=muni&clave=qasa2026
```

Ese código es solo para la demostración. En un municipio real, quien instala Qasa define el suyo con la variable de entorno `QASA_CLAVE_MUNI`.

### Pesos del modelo

Las 32 redes pesan 563 MB en total. Como pasan de 100 MB, están en Drive y no en el repositorio:

**[Pesos del modelo en Google Drive](https://drive.google.com/drive/folders/16onxOSuAGOdsneBTK6UDBS6Tu179FOFv?usp=sharing)**

Baja solo los 32 archivos de la tabla (los que tienen `Afull`, `Pfull` o `Qfull` en el nombre). Si en la carpeta ves archivos `E*resfull_s*.pt`, son de una versión anterior y la app no los usa.

| Qué bajar | Cuántos | Dónde ponerlos |
|---|---|---|
| `E6Afull_s0.pt` … `E9Afull_s2.pt` (redes A: E6, E7, E8 y E9, semillas 0 a 2) | 12 | `models/` |
| `E6Pfull_s0.pt` … `E9Pfull_s1.pt` (redes P: semillas 0 y 1) | 8 | `models/` |
| `E6Qfull_s0.pt` … `E9Qfull_s2.pt` (redes Q: semillas 0 a 2) | 12 | `models/` |

Los archivos van sueltos en `models/`, sin subcarpetas, al lado de `modelo_final.json`. Ese archivo ya viene en el repositorio y dice qué redes se cargan y con qué pesos se mezclan. Si Drive te los entrega en un `.zip`, descomprímelo y mueve los `.pt` a `models/`.

### Si algo no sale

| Qué ves | Qué hacer |
|---|---|
| En la pantalla, "No se pudo leer el pronóstico" y el nombre de un archivo `.pt` | Faltan los pesos en `models/` (paso 2). El aviso también pide revisar internet, pero lo que falta son los pesos |
| En la terminal, un error que termina en `static.npz` o `train.npz` | Falta la data en `data/` (paso 4) |
| "No se pudo leer el pronóstico" en la pantalla, sin nombre de archivo | Revisa la conexión a internet y toca **Intentar otra vez** |
| "El puerto 8000 ya está ocupado" | Qasa ya está abierto en otra terminal. Ciérralo ahí con Ctrl+C o usa otro puerto: `python app/servidor.py --puerto 8010` |
| En Mac o Linux, `python` no existe | Usa `python3` para crear el entorno (paso 3). Con el entorno activado, `python` ya funciona |

Para verla también en un celular conectado al mismo wifi, agrega `--host 0.0.0.0` al comando del paso 5 y abre en el celular `http://<IP de la laptop>:8000`. Por wifi, el navegador del celular no permite "Usar mi ubicación": eso solo funciona en `localhost` o con HTTPS.

### Probado en un clon limpio

El 8 de diciembre de 2026 instalamos Qasa desde cero en una carpeta nueva, en Windows 11 con Python 3.12.10 (numpy 2.5.5, pandas 2.2.3, torch 2.15.0):

| Paso | Resultado |
|---|---|
| Instalar las librerías | 2 minutos |
| Bajar la data con la API de Kaggle | 22 segundos (113 MB) |
| Primer pronóstico en vivo | 155 segundos |
| Noche real del 28 de julio de 2024, primera vez | 100 segundos |
| Segunda consulta de cualquiera de los dos | Menos de 1 segundo |
| "Ya lo hice" y "¿hubo helada?" desde Mi chacra | Aparecen en Municipio, en Avisos del campo |

Los comandos de Mac y Linux no se probaron en esta máquina.

## Qué vas a ver

La primera vez, Qasa pregunta dónde está tu chacra y qué siembras o crías. Después responde en una sola pantalla.

| Vista | Para quién | Qué decide |
|---|---|---|
| **Mi chacra** (fondo oscuro, pensada para el celular) | El agricultor o ganadero, o quien le pasa el aviso: un promotor, un familiar, la autoridad de la comunidad | Si protege esta noche y antes de qué hora. La alerta es un color, una orden y una hora: "Protege tu papa antes de las 9 p. m.". Se puede escuchar, sale en español y en quechua, y se pasa a los vecinos por SMS o por WhatsApp |
| **Municipio** (fondo claro, pensada para la computadora) | Defensa Civil o el municipio | A qué sectores manda ayuda primero y qué manda. Agrupa los sectores en Prioridad 1, 2 y 3, muestra los avisos que llegan del campo y arma un informe en PDF |

<img src="docs/qasa_celular.png" alt="Mi chacra en el celular: alerta roja, la orden con su hora y los botones Ya lo hice, Escuchar y Avisar" width="280">

![Vista Municipio en la noche real: Prioridad 1, 2 y 3 para los 13 sectores de Recuay, qué enviar, y abajo un aviso de prueba enviado desde Mi chacra](docs/qasa_municipio.png)

Un recorrido de tres minutos con la noche real (`http://localhost:8000/?modo=caso`):

1. **Elige tu chacra.** Busca tu pueblo, toca **Usar mi ubicación** o toca el mapa: Qasa responde para esa zona de 3 km, aunque no sea un pueblo de la lista. Para seguir este recorrido, elige **Pariay**. Luego marca qué siembras o crías (por ejemplo, **Papa**) y toca **Listo**.
2. **Alerta.** Verás el color, la orden y la hora límite. **Escuchar** la lee en voz alta y **Quechua** cambia el idioma. **Ver más** abre la noche hora por hora, la comparación entre el pronóstico global de 27 km y Qasa a 3 km, y "¿Por qué en mi chacra?".
3. **Plan.** Las prácticas de esta noche, cada una con su hora. Toca **Ya lo hice** en una y, más abajo, responde **¿hubo helada?**. Con una respuesta guardada, la app arma una constancia de helada en PDF.
4. **Semana.** "Esta semana en tu chacra": las otras cinco decisiones del agricultor (ver la tabla de abajo) y el clima del día.
5. **Avisar.** La vista previa del SMS de 160 caracteres, el mensaje para WhatsApp y la voz, para quien no tiene la app.
6. **Mapa.** Está a la derecha en la computadora; en el celular se abre desde **Ver más**. El botón **Qasa · 3 km / Global · 27 km** compara los dos pronósticos, y las flechas recorren la noche hora por hora.
7. **Municipio.** Toca **Soy del municipio** y escribe `qasa2026`. Verás las prioridades, qué enviar y, en **Avisos del campo**, lo que marcaste en el paso 3.
8. **Hoy.** El botón **Noche real · 28 jul 2024** vuelve al pronóstico de hoy. El **?** explica cómo funciona, cuánto acierta el modelo y sus límites.

Si elegiste papa, el botón **Rancha** muestra otro riesgo con el mismo modelo: el de la rancha (tizón tardío), que depende de las horas seguidas de humedad alta.

En la vista del municipio, los botones que mandan alertas son una demostración: queda el registro con la hora, pero no sale ningún SMS.

### Cinco decisiones más del mismo agricultor

No son usuarios nuevos: es el mismo agricultor o ganadero en otro momento de su semana. Están en la pestaña **Semana**, y las cinco respuestas salen de la misma predicción del modelo para su zona de 3 km.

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
Capa de decisión                          app/heladas.py, app/usos.py, app/rancha.py
        │   helada: mínima de la noche en la chacra, umbral del cultivo o animal y su etapa,
        │           sensación térmica para los animales, riesgo de daño, semáforo y hora límite
        │   semana: chuño, fumigar, quemar rastrojo, hielo en la carretera y abrigo para pastear
        │   rancha: horas seguidas de humedad alta en la papa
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

Nuestra segunda submission final es **E45** (público **0.51120**): la misma cadena con 100 redes en vez de 32 y, en los ridges de la humedad, más peso a las semanas recientes. La app se queda con E32, que es la que comprobamos de punta a punta dentro del producto.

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

[train/submission_notebook.ipynb](train/submission_notebook.ipynb) entrena todo de principio a fin solo con la data oficial y genera los dos archivos: `submission.csv` (E45) y `submission_producto.csv` (E32, el de la app).

- **En Kaggle:** agrega la competencia `hackathon-ia-pucp-2026` como *Input*, elige *GPU T4* y activa *Internet*.
- **Tiempo:** unas 19 horas de GPU para las redes y 2.5 horas de CPU para los ridges y las mezclas. Como una sesión de Kaggle dura 12 horas como máximo, el notebook se puede correr por partes: cada red que ya tiene su resultado se salta.
- **Prueba rápida:** con la variable de entorno `RAPIDO=1` corre la cadena completa en CPU en unos 45 minutos, con redes chicas. Sirve para comprobar que todo funciona; ese resultado no se envía.
- En GPU, el resultado puede cambiar en el cuarto decimal de una corrida a otra.

El historial de experimentos, con el score local y el público de cada uno, está en [EXPERIMENTOS.md](EXPERIMENTOS.md).

## Estructura

```text
├── README.md
├── REPORTE_PRODUCTO.md          ← las 6 preguntas del reporte
├── EXPERIMENTOS.md              ← registro de experimentos del modelo
├── requirements.txt
├── docs/                        ← capturas de la app, tabla de heladas, guion del video y checklist de entrega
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
    ├── web/                     ← la interfaz: Mi chacra (celular) y Municipio (computadora), sin librerías
    ├── modelo_final.py          ← carga el modelo de Kaggle
    ├── gfs_forecast.py          ← script de la plantilla: baja el GFS de Open-Meteo
    ├── pronostico.py            ← GFS en vivo o de una fecha pasada, con caché
    ├── heladas.py               ← alerta de helada: umbrales, riesgo, semáforo, hora límite y mensajes
    ├── usos.py                  ← las cinco decisiones de la semana
    ├── rancha.py                ← riesgo de rancha de la papa
    ├── calibrar.py              ← mide el error de la mínima nocturna en la validación
    ├── pruebas_motor.py         ← pruebas de la capa de decisión
    └── datos/                   ← sectores, plantillas de mensajes, calibración y tablas de umbrales
                                   (umbrales_chacra.json, usos_umbrales.json, rancha_umbrales.json)
```

## Límites que conviene saber

- **Aire, no hoja.** El modelo predice la temperatura del aire a 2 m en celdas de 3 km. Sobre la hoja puede hacer más frío, y por eso el umbral de los cultivos lleva 2 °C de margen. Ese margen es un supuesto del equipo.
- **Época y zona.** El modelo se entrenó con datos de febrero a junio de 2024 y solo cubre la Cordillera Blanca. Fuera de esos meses, como en diciembre, esperamos más error.
- **Umbrales.** Los de papa, maíz y cebada vienen de la FAO (tabla 4.5 de *Frost Protection*). Los de habas, quinua, oca u olluco, alpacas, ovejas, vacas y cuyes todavía no tienen una fuente verificada: son supuestos del equipo y la app los muestra como "Guía orientativa". Pasa lo mismo con cuatro de las otras cinco decisiones (chuño, fumigar, quemar y hielo). Las tablas están en `app/datos/umbrales_chacra.json` y `app/datos/usos_umbrales.json`.
- **Municipio en modo demostración.** La vista del municipio se abre con un código de demostración. El botón que envía la alerta a los agricultores deja el registro con la hora, pero no sale ningún SMS. Los avisos del campo se guardan en un archivo del servidor, sin cuentas ni verificación. Los sectores son 49 centros poblados con coordenadas de GeoNames, no la lista oficial de anexos de cada distrito.
- **Rancha.** Es un aviso para revisar las hojas y decidir cuándo fumigar, calculado con la humedad y la temperatura del modelo y la tabla de Fry et al. (1983). El modelo da la humedad del aire a 2 m, y dentro del cultivo suele haber más: el aviso puede quedarse corto. Tampoco ve la lluvia.
- **Viento.** U y V son lo que el modelo predice con más error, así que la sensación térmica de los animales es menos confiable que la temperatura.
- **Referencia simulada.** Los aciertos se midieron contra el mapa de 3 km de la data oficial, que es una simulación, no contra estaciones en el campo.
- **Quechua.** Las plantillas en quechua ancashino están en borrador, a la espera de la revisión de un hablante. La app lo dice en pantalla.
- **Sin piloto en campo.** Todavía no hicimos un piloto con agricultores ni con un municipio durante una campaña de heladas.

## Referencia

Carhuancho, C., Villanueva, E., Yarlequé, C., Principe, R. E., & Castromonte, M. (2025). *Generating high-resolution climate data in the Andes using artificial intelligence: A lightweight alternative to the WRF model.* Artificial Intelligence in Geosciences, 6, 100143. https://doi.org/10.1016/j.aiig.2025.100143

Repositorio creado desde la plantilla oficial de la Hackathon IA PUCP 2026 (DSC PUCP e IA-PUCP).
