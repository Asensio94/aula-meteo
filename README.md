# Aula Meteo

Una clase diaria de meteorología con los mapas reales del día. Cada mañana descarga el modelo del
ECMWF para Europa y el Atlántico, detecta las borrascas, anticiclones, DANA, vaguadas y el chorro, y
genera una página con un mapa interactivo, una explicación escrita con Codex y enlaces a fichas de
conceptos. Se genera en local y se publica en <https://asensio94.github.io/aula-meteo/>.

> **Estado: activo.** Se actualiza solo y sigue en desarrollo.

## Mi predicción y meteorología dinámica

Abre la clase antes de las 00 h del día siguiente en tiempo universal (UTC). Elige Santander
o París-Orly y deja por escrito qué esperas, por qué y qué te haría cambiar de idea.
La predicción queda cerrada en ese navegador. Al abrir la clase siguiente en el mismo
dispositivo podrás revisar tu razonamiento. Borrar el almacenamiento local elimina el diario.
Las clases ya publicadas sin este ejercicio mantienen su formato anterior.

El modelo ofrece la celda más próxima a 24 horas. El contraste usa [partes aeronáuticos
METAR](https://aviationweather.gov/data/api/) del aeropuerto a las 00 h para temperatura y
viento sostenido (nudos × 1,852 para obtener km/h). La lluvia se refiere a lluvia o llovizna
codificada en los partes de cada media hora entre 00 y 05:30 inclusive. Basta un positivo.
Para verificar un negativo se necesitan los doce partes interpretables. Puede llover entre
partes. El error de Brier es el cuadrado de la diferencia entre la probabilidad en escala
de cero a uno y el resultado (uno si llovió, cero en caso contrario). Sin evidencia suficiente
queda pendiente. Se solicitan hasta siete días de partes recientes, sin garantía de recuperación.

El itinerario enlaza mapas, fichas y preguntas desde el gradiente de presión hasta la
convección. Cada respuesta correcta desbloquea el paso siguiente. Para profundizar,
véanse los materiales del servicio meteorológico estadounidense sobre [chorro](https://www.weather.gov/source/zhu/ZHU_Training_Page/winds/JetStream_Stuff/300_200_chart.htm)
y [movimiento vertical](https://www.weather.gov/source/zhu/ZHU_Training_Page/Miscellaneous/omega/omega.html).

## Instalar y estudiar sin conexión

Abre la última clase en el navegador y pulsa **Instalar app**. En iPhone o iPad usa Safari y elige
Compartir → Añadir a pantalla de inicio. Puedes seguir usando la web sin instalar nada.

- **Mapa** salta de la lectura al mapa. En el móvil, **Volver** recupera tu posición en el texto.
- **Guardar** descarga una clase por dispositivo y navegador, con sus mapas del modelo, la carta si existe,
  las fichas y el test. Espera la confirmación antes de cerrar. La siguiente descarga pide permiso para
  sustituirla y conserva la anterior si falla. Sin red, abre la aplicación desde su icono o la portada.
- El satélite, algunas etiquetas y el resto del archivo necesitan conexión. La copia local puede desaparecer
  si el navegador recupera espacio. Comprueba siempre la fecha del modelo.
- En **Archivo** puedes buscar por fecha, titular o concepto. Los días publicados antes de esta versión
  conservan su página original y no ofrecen la descarga hasta que se regeneren.

La app se publica al generar una clase nueva con esta versión del generador. El proceso de publicación
debe usar esa revisión. La rama de código y la rama que sirve la web son independientes.

## Mi profesor

Las clases se redactan con [Codex en modo no interactivo](https://developers.openai.com/codex/noninteractive/)
usando el acceso de ChatGPT de la cuenta local. El proceso comprueba el tipo de inicio de sesión antes
de enviar el material y se detiene si detecta autenticación por clave. Consume la cuota del plan.
Las clases ya publicadas conservan su redacción original.

Antes de leer el titular, abre **Mi profesor** y compara tu interpretación con el mapa.
Cada pregunta de las nuevas clases identifica el concepto que practica. El primer fallo vuelve
al día siguiente y un acierto avanza a intervalos de 3, 7, 14 y 30 días. Se muestran primero los
repasos vencidos. Los intervalos son una pauta inicial, no una medida del dominio de la materia.

El navegador guarda localmente las preguntas practicadas, las explicaciones, los errores y la
próxima fecha. Puedes repetirlas sin conexión desde una clase descargada. El mapa de otra fecha
requiere red y que siga en el archivo. Las clases antiguas sin etiqueta de concepto conservan su
test original. El progreso no se envía al generador ni se sincroniza entre dispositivos. Borrarlo
desde el panel retira solo los repasos y las respuestas asociadas a esas clases.

## Cómo funciona

1. **Descarga** (`fetch.py`): la pasada de las 00 UTC del modelo IFS del ECMWF (0,25°, datos abiertos)
   en siete pasos de +0 a +72 h: presión, temperatura a 2 m y 850 hPa, geopotencial de 500 hPa,
   viento a 10 m y a 250 hPa, precipitación y CAPE (unos 83 MB al día). También la última carta de
   análisis del DWD (con frentes) y una imagen infrarroja de Meteosat (EUMETSAT, con reintentos: el
   servidor responde 503 a veces).
2. **Campos** (`fields.py`): recorta al dominio 25–75° N, 45° O–50° E y pasa a unidades cómodas (hPa,
   °C, dam, mm en 12 h).
3. **Detección** (`detect.py`): reglas sencillas y a la vista (tabla en la sección «Cómo se hace» de
   cada página). Cada sistema queda unido a la ficha que lo explica.
4. **Capas** (`layers.py`): isobaras e isohipsas como GeoJSON, campos de color como PNG
   reproyectados a Mercator y el viento a 10 m como rejilla de 1° (velocidad y dirección), todo
   incrustado en la página.
5. **Explicación** (`explain.py`): Codex en modo no interactivo con la sesión personal de ChatGPT
   recibe los datos meteorológicos públicos, las láminas del modelo, la carta y el satélite disponibles.
   Se ejecuta en una carpeta temporal con configuración de usuario desactivada, entorno sin claves de
   proveedores, permisos de solo lectura y salida estructurada. Antes de publicar se comprueban
   conceptos, preguntas, opciones e índices de las respuestas. Si falla, se conserva la web publicada.
6. **Web** (`site.py`, `web/app.js`): una página por día con el mapa (MapLibre), deslizador de
   tiempo, capas (flechas de viento que se densifican al acercarse; satélite en vivo en infrarrojo,
   vapor de agua o color), cajón de fichas, enlaces «mira aquí» que mueven el mapa, una guía «Cómo leer
   el mapa de hoy» montada sin IA a partir de los sistemas detectados y las preguntas, que se corrigen
   en el navegador; además la página de conceptos y el archivo. Funciona abriendo los HTML desde disco.
7. **Publicación** (`publish.py`): sube `site/` a la rama `gh-pages` como un único commit sin
   historial, reescrito cada día (cada página lleva unos 2 MB de datos del mapa; con historial el repo
   crecería unos 700 MB al año). La web guarda los últimos 180 días; los textos se quedan en `data/`.
   No hay GitHub Actions: la explicación sale de la sesión de ChatGPT del ordenador que la genera.

## Contraste / validación

Pendiente de forma sistemática (comparar la detección con la carta del DWD día a día). Revisado a
mano el 20/10/2026: el texto generado usa las cifras de la detección (979 hPa, 89 mm en 12 h en el
Atlántico, 71,5 mm en el foco…) y no inventa otras. Se le pasan las regiones foco en todos los pasos de 12 h
para que no se pierda la lluvia que cae entre los pasos principales.

## Límites

- El modelo tiene unos 28 km de resolución: no ve tormentas concretas ni el efecto fino del relieve.
- Los frentes no se calculan; se ven en la carta del DWD, que no se puede superponer al mapa
  (proyección estereográfica).
- La detección es deliberadamente simple: puede marcar vaguadas débiles o perder sistemas pequeños.
- El texto lo redacta un modelo de lenguaje: es didáctico, no una predicción oficial ni un aviso.
- El ordenador tiene que encenderse para ejecutar la tarea. Requiere Codex con sesión de ChatGPT
  y cuota disponible. Si cambia la cuenta de Windows o caduca el acceso, comprueba `codex login status`
  desde el usuario de la tarea. No se usa un proveedor alternativo al fallar.

## Pendiente

- Radar y avisos de AEMET para la región foco (necesita una clave gratuita de AEMET OpenData).
- La composición de niebla de EUMETSAT (`mtg_fd:rgb_fog`) como cuarto canal de satélite.
- Rachas de viento (`10fg` del ECMWF) además del viento medio.

## Uso

```powershell
python -m venv .venv
.venv\Scripts\pip install -r requirements.txt
.venv\Scripts\python -m aulameteo.basemap          # una vez: costas y fronteras (Natural Earth)
.\register_task.ps1                                # una vez: tarea diaria a las 11:00
codex login                                        # elige ChatGPT en tu cuenta personal
codex login status                                 # debe indicar Logged in using ChatGPT
.\run_daily.ps1                                    # el día de hoy (y lo publica)
.\run_daily.ps1 --reuse-text                       # rehacer la página sin volver a llamar a Codex (misma carta del DWD)
.\run_daily.ps1 --rebuild-site                     # solo fichas y archivo (tras editar concepts/)
```

`run_daily.ps1` siempre publica; para probar sin publicar, `.venv\Scripts\python -m aulameteo.daily`
con las mismas opciones. Las regiones foco (`FOCI`) se cambian en `aulameteo/config.py`. Las fichas son Markdown
en `concepts/`; en el texto, `[[slug|palabra]]` enlaza una ficha y `[mira aquí](#ver:LAT,LON,ZOOM,CAPAS,PASO)`
mueve el mapa.

### Datos que se guardan

| Fichero | Contenido |
|---|---|
| `data/grib/AAAAMMDD/` | GRIB del modelo (se guardan los dos últimos días) |
| `data/days/AAAA-MM-DD/detections.json` | Sistemas detectados por paso |
| `data/days/AAAA-MM-DD/explain.json` | Texto generado y metadatos de la llamada |
| `data/days/AAAA-MM-DD/*.png` | Láminas del modelo, carta del DWD y satélite del día |
| `data/logs/AAAA-MM.log` | Registro de cada ejecución |
| `site/` | La web generada (últimos 180 días); se publica en la rama `gh-pages` |

### Fuentes y licencias

ECMWF Open Data (CC BY 4.0), EUMETSAT (© EUMETSAT, uso según su política de datos), Deutscher
Wetterdienst (CC BY 4.0), Natural Earth (dominio público), MapLibre GL JS (BSD-3). Código con
licencia MIT; textos y fichas propios con CC BY 4.0.
