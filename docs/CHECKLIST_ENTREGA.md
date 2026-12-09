# Checklist de entrega · ESTADIPROS

**Cierre de Kaggle y del formulario: martes 8 de diciembre de 2026, 23:59 (Lima). No hay prórroga.**
Meta del equipo: formulario enviado a las 22:00. Sin los 4 entregables (A, B, C y D) no hay preselección.

## Lo que hoy bloquea la entrega

Estado al 6 de diciembre, 22:00.

1. **`main` en GitHub solo tiene la plantilla.** Todo el trabajo está en la rama `producto`. Quien clone el repositorio no encuentra la app, los pesos ni el notebook. Además, el notebook reproducible clona `main` cuando corre en Kaggle, así que hoy fallaría ahí.
2. **El modelo final no está congelado.** La app carga E13 y el último envío es E15. La app, los pesos de `models/` y el notebook deben ser del mismo modelo que una de las 2 submissions finales.
3. **El notebook reproducible no tiene salidas guardadas** y todavía entrena E13. Correrlo completo en la GPU de Kaggle tarda unas 2.5 horas.
4. **El video no está grabado.**
5. **Las inscripciones cierran antes:** lunes 7 de diciembre, 23:59.

## Orden recomendado

Cada paso depende del anterior. El paso 4 es el más largo: hay que lanzarlo el martes antes del mediodía.

1. Congelar el modelo y elegir cuál carga la app.
2. Pesos y receta del modelo final en `models/`, y `app/calibrar.py` corrido con ese modelo.
3. Pull request de `producto` a `main`, y push.
4. Notebook reproducible corrido en Kaggle, descargado con sus salidas y subido al repositorio.
5. Grabar y subir el video.
6. Quitar todos los [PENDIENTE] de `README.md` y `REPORTE_PRODUCTO.md`.
7. Prueba del clon limpio (sección F).
8. Marcar las 2 submissions finales en Kaggle.
9. Enviar el formulario de entregables.

## 0. Inscripción (lunes 7 de diciembre, 23:59)

- [ ] Cada integrante está inscrito en Luma.
- [ ] El equipo está registrado en el formulario de equipos.
- [ ] El equipo en Kaggle se llama exactamente `ESTADIPROS`, igual que en el registro. Si no coincide, las submissions no cuentan.

## A. Kaggle

- [ ] Están marcadas las **2 submissions finales**: la segura (la mejor en la validación local) y la arriesgada (la mezcla).
- [ ] Las dos tienen score mayor que 0.
- [ ] Las dos se hicieron solo con la data oficial de la competencia.
- [ ] Las dos están anotadas en `EXPERIMENTOS.md`, con el nombre del archivo CSV y su score local y público.
- [ ] Una de las dos es el modelo que entrena el notebook y que carga la app.

## B. Repositorio público de GitHub

- [ ] El repositorio es **público**: el link abre en una ventana de incógnito.
- [ ] Fue creado desde la plantilla oficial.
- [ ] **`main` tiene todo el trabajo** (hoy solo tiene el commit inicial).
- [ ] `README.md` dice qué hace el producto y para quién, cómo instalarlo y correrlo, el link del video y los integrantes.
- [ ] **Notebook reproducible:** `train/submission_notebook.ipynb`, con ese nombre exacto.
  - [ ] Entrena el modelo final y genera el `submission.csv` de la submission final.
  - [ ] Corrió de principio a fin y **tiene las salidas guardadas** (hoy no tiene ninguna).
  - [ ] Usa solo la data oficial, semillas fijas y rutas relativas, y corre en Kaggle o en Colab.
- [ ] **Pesos del modelo final en `models/`.**
  - [ ] Solo los pesos, sin el estado del optimizador.
  - [ ] Cada archivo pesa menos de 100 MB. Si alguno pasa, va a Google Drive o Hugging Face con acceso por link, y el link va en el README.
  - [ ] `models/README.md` describe los archivos del modelo final.
- [ ] **La app carga esos mismos pesos.** `app/servidor.py` usa `models/modelo_final.json` si existe; si no, usa `models/modelo_E13.json`. Para comprobarlo, abrir `http://localhost:8000/api/malla` y buscar el campo `"modelo"`.
- [ ] Se repitió con el modelo final la comprobación de que la app devuelve la misma predicción que la submission.
- [ ] `app/calibrar.py` corrió con el modelo final y `app/datos/calibracion.json` está actualizado. De ahí salen los números de aciertos del reporte, del README y del video.
- [ ] `requirements.txt` tiene las versiones de las librerías usadas. Hoy solo fija pandas.
- [ ] No hay claves en el código. Revisado el 6 de diciembre: no hay claves ni rutas absolutas en los archivos versionados, y `.env`, `kaggle.json`, `kaggle_e2/` y `kaggle_e3/` están en `.gitignore`. Repetir si se agregan archivos.
- [ ] La data de la competencia no está en el repositorio.
- [ ] **`REPORTE_PRODUCTO.md` está completo:** las 6 preguntas, sin [PENDIENTE] y sin la nota de borrador del inicio.
- [ ] Las capturas `docs/qasa_chacra.png` y `docs/qasa_municipio.png` muestran la interfaz final. Si la interfaz cambió, volver a tomarlas.
- [ ] Los documentos de trabajo que quedan públicos (`PLAN.md`, `EXPERIMENTOS.md`, `docs/`) no tienen datos personales ni notas que el equipo no quiera publicar.

## C. Producto

Se entrega como app que corre en local con el README. Si se despliega, agregar el link al README y al formulario.

- [ ] La prueba del clon limpio pasa (sección F).
- [ ] **Hoy · en vivo** carga el día de la entrega: Open-Meteo responde y se ve "Esta noche".
- [ ] **Noche real · 28 jul 2024** carga y muestra sectores en rojo.
- [ ] Un reporte **¿Heló?** enviado desde Mi chacra aparece en **Municipio**.
- [ ] La app dice sus límites: el aviso de febrero a junio en modo en vivo y la ventana **?**.
- [ ] Los textos de la app coinciden con lo que hace. Hoy dice que los reportes "afinan el margen de la alerta", pero ese ajuste todavía no se aplica solo.
- [ ] Quechua: si un hablante revisó las plantillas, poner `"quechua_revisado": true` y su nombre en `app/datos/mensajes.json`. Si no, el aviso de borrador se queda.
- [ ] Umbral de las crías: tiene una fuente citable o sigue marcado como provisional.

## D. Video pitch

- [ ] Dura **5:00 o menos** (el guion apunta a 4:40).
- [ ] Sigue `docs/GUION_VIDEO.md`: más demo que diapositivas.
- [ ] Muestra el modo en vivo y dice que es el mismo modelo de Kaggle.
- [ ] No afirma nada que no esté medido: revisar la sección "Cuidado con lo que se afirma" del guion.
- [ ] Está subido como público o no listado, y el link abre en una ventana de incógnito.
- [ ] El link está en `README.md`, en `REPORTE_PRODUCTO.md` y en el formulario.

## E. Formulario de entregables

- [ ] A · Las 2 submissions finales de Kaggle, con el equipo `ESTADIPROS`.
- [ ] B · Link del repositorio público.
- [ ] C · Producto: "se ejecuta en local, ver el README", o el link de la app desplegada.
- [ ] D · Link del video.
- [ ] Enviado antes de las 22:00 del martes, con una captura de la confirmación.

## F. Prueba del clon limpio

Se hace al final, cuando `main` ya tiene todo y el modelo está congelado. La idea es seguir el README en una carpeta nueva, como lo hará el jurado. Si algo falla, no está listo.

En PowerShell, un comando a la vez:

```powershell
cd $env:TEMP
git clone https://github.com/stella5555/ESTADIPROS.git prueba_limpia
cd prueba_limpia
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
```

Después, la data. Lo más fiel es bajarla de Kaggle como dice el README. Para ahorrar tiempo se puede descomprimir el zip ya bajado:

```powershell
Expand-Archive "RUTA\DEL\REPO\DE\TRABAJO\data\hackathon-ia-pucp-2026.zip" -DestinationPath data
.venv\Scripts\python app\servidor.py --puerto 8010
```

Qué debe pasar:

- [ ] La terminal dice "Qasa está en http://localhost:8010" y el navegador se abre solo.
- [ ] En cerca de un minuto aparece el pronóstico, sin errores en la terminal.
- [ ] Sale la bienvenida "Hola. ¿Dónde está tu chacra?" y se puede elegir sector y qué proteger.
- [ ] La luna y la manta se pueden arrastrar.
- [ ] El botón **Hoy · en vivo** pasa a **Noche real · 28 jul 2024** (la primera vez tarda cerca de un minuto).
- [ ] **Municipio** muestra el ranking, el filtro por provincia y qué enviar.
- [ ] Un reporte **¿Heló?** aparece en Municipio.
- [ ] `http://localhost:8010/api/malla` dice el modelo final en el campo `"modelo"`.

Al terminar, cerrar la terminal con Ctrl+C y borrar la carpeta `prueba_limpia`.

**Prueba hecha el 6 de diciembre** con la rama `producto` (commit `a8262ac`, modelo E13), en Windows 11 con Python 3.12:

| Qué se probó | Resultado |
|---|---|
| Clon de la rama, más la data descomprimida en `data/` | Arranca sin ningún archivo fuera del repositorio |
| Primer pronóstico en vivo (ajusta los ridges y baja el GFS) | Listo en 64 segundos |
| Noche real del 28 de julio de 2024, primera vez | Lista en 63 segundos |
| Segunda consulta, ya en caché | Menos de 1 segundo |
| Reporte ¿Heló? | Se guarda y la vista Municipio lo lee |
| Tocar un punto cualquiera del relieve | Responde para esa celda de 3 km |

Lo que esa prueba **no** cubrió y hay que repetir el martes: instalar las librerías desde cero con `pip install -r requirements.txt` (se usó el entorno ya instalado: torch 2.15, numpy 2.5 y pandas 2.2.3), bajar la data con la API de Kaggle, clonar `main` desde GitHub y usar el modelo final.

## G. Última pasada

- [ ] `git grep -n "PENDIENTE"` no devuelve nada en `README.md` ni en `REPORTE_PRODUCTO.md`.
- [ ] `git status` no muestra cambios sin subir, y GitHub muestra el último commit en `main`.
- [ ] Reglas que descalifican, revisadas: solo data oficial en Kaggle; el producto usa el mismo modelo; el GFS de Open-Meteo es solo la entrada; no se compartió código ni predicciones con otros equipos.
