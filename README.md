# Simulador de matrícula

Arma tu horario del ciclo antes de que abra la matrícula, o deja que el optimizador
encuentre el mejor posible según lo que de verdad te importa: entrar temprano, salir
temprano, no quedarte tirado entre clases o tener siempre libre la hora del almuerzo.

Funciona entero dentro del navegador. No hay servidor, no hay cuenta que crear y
ningún dato sale de tu equipo.

---

## El problema que resuelve

Matricularse tiene una parte que nadie te ayuda a resolver: **elegir entre miles de
combinaciones posibles**.

Cinco cursos con cinco secciones cada uno dan 3 125 horarios distintos. Si además
puedes elegir cuáles cinco cursos llevar de una lista de siete, la cifra se multiplica.
La mayoría son inviables porque algo se cruza, pero eso no lo sabes hasta que lo
pruebas, y probarlos a mano en un papel es una tarde entera.

Este simulador hace esas dos cosas por ti: descarta todo lo que choca y ordena lo que
queda según tus preferencias, en menos de un segundo.

## Qué hace

**Elige tus cursos del catálogo completo.** El archivo del portal trae los cientos de
cursos que la universidad dicta este ciclo, pero ninguno de esos datos dice cuáles
puedes llevar tú: no hay información de carrera, de ciclo ni de prerrequisitos. Así
que buscas los tuyos una sola vez y a cada uno le pones un papel:

| Papel | Qué significa |
|---|---|
| **Obligatorio** | Tiene que estar en el horario, sin excepción |
| **Opcional** | El motor decide si entra, según lo bien que encaje |
| **Relleno** | Solo para completar, con su propio cupo aparte |

Con eso puedes pedir cosas como *«estos tres sí o sí, dos más de entre estos cuatro, y
un relleno si cabe»*, que es exactamente cómo se piensa una matrícula de verdad.

**Dile qué prefieres, en dos ejes independientes.**

- **Franja del día**: mañana (07:00–14:00), tarde (14:00–22:00) o me da igual.
- **Tiempo entre clases**: compacto, holgado o me da igual.

Se pueden combinar: *mañana y compacto* es una petición perfectamente válida.

**Y qué no estás dispuesto a aceptar, con números concretos.** Aquí no hay
deslizadores del 0 al 10 que nadie sabe cómo calibrar, sino condiciones que se
pueden verificar de un vistazo:

- Nada empieza antes de las 09:00 · nada termina después de las 20:00
- Sin clases el sábado
- Como mucho 4 días en el campus
- Máximo 2 horas muertas en un día, y 6 en toda la semana
- Al menos 60 minutos libres seguidos en algún momento entre las 12:00 y las 15:00
- Los martes de 08:00 a 10:00 no puedo: ahí trabajo

**Reglas duras y preferencias no son lo mismo, y el simulador lo repite en todas
partes.** Una preferencia ordena los resultados; una regla dura los elimina. Si pides
«prefiero la mañana» y un curso solo se dicta de noche, ese curso **seguirá
apareciendo** y verás un aviso explicando por qué:

> ⚠ Cloud Computing no encaja en tu franja preferida
> Sus 3 opciones se reparten entre las 07:00 y las 22:00, y ninguna cabe entera en tu franja.

**Cuando no hay resultados, te dice exactamente por qué.** Un optimizador que
devuelve una lista vacía sin explicación es inservible, así que en vez de eso verás
cuál es el curso que rompe todo y qué regla lo está matando:

> Teoría de la Computación — todas sus opciones tienen clase el sábado

**Guarda planes y compáralos.** Un plan es un horario que apartas para volver a él más
tarde. Se guardan hasta diez, desde «Mi horario» o directamente desde cualquier
resultado del optimizador, y luego se pueden poner lado a lado.

La comparación tiene dos niveles, y ese orden es deliberado.

**Primero las dos semanas completas, una al lado de la otra**, con el color diciendo
qué pasa con cada bloque:

| | |
|---|---|
| **Gris apagado** | Igual en los dos planes |
| **Ocre** | El curso está en los dos, pero en otra sección |
| **Violeta** | Ese curso solo está en ese plan |

Un bloque que se mueve del martes por la mañana al jueves por la noche se entiende de
un vistazo, y no hay tabla que lo explique mejor. Un interruptor permite volver al
color normal por curso cuando lo que quieres es leer el horario, no compararlo.

**Debajo, el detalle en números**, porque hay preguntas que el dibujo no responde:
cuántas horas muertas acumula cada uno o cuál deja menos días de campus. Los cursos que
cambian salen primero y marcados:

> | Curso | Plan A | Plan B |
> |---|---|---|
> | **CS2024** Teoría de la Computación | **S1** | **S2** |
> | CS2023 Algoritmos y Estructuras | S1 | S1 |

Lo mejor de cada fila queda resaltado. Si los dos planes empatan en algo, esa fila no se
marca: no ayuda a decidir.

Se comparan de dos en dos. Con tres semanas a lo ancho, cada columna de día baja de
setenta píxeles y deja de leerse, y la pregunta «en qué se diferencian» tiene sentido
natural entre dos.

**Sirve para cualquier ciclo.** El catálogo incluido caduca. Cuando salga el del
próximo semestre, descargas el Excel del portal, lo sueltas en la pestaña «Datos» y el
simulador entero pasa a trabajar con esos horarios. Sin tocar código y sin esperar a
que nadie publique una versión nueva.

## Cómo se usa

1. **Mis cursos** — busca las materias que puedes llevar y ponle un papel a cada una.
2. **Optimizador** — ajusta preferencias y reglas duras, y calcula.
3. **Mi horario** — usa uno de los resultados, retócalo a mano si quieres, guárdalo como
   plan y expórtalo a tu calendario en formato `.ics`.
4. **Planes guardados** — vuelve a cualquiera de ellos o compáralos entre sí.

Las pestañas **Catálogo** y **Datos** son de consulta: la primera muestra todas las
sesiones del ciclo con un buscador, y la segunda es donde se carga el archivo de otro
periodo.

## Sobre tus datos

- **Nada se sube a ningún sitio.** No hay servidor. El Excel se lee dentro del
  navegador y ahí se queda.
- **El correo de los docentes no se lee.** El lector ignora esa columna por completo;
  ese dato ni siquiera llega a cargarse en memoria.
- **Lo que eliges se guarda solo en tu navegador**, para que no tengas que empezar de
  cero al recargar. Se borra si limpias los datos del sitio.
- **El catálogo incluido está saneado**: se generó a partir de un reporte real
  eliminando el nombre del alumno, su turno de matrícula y todos los correos.

## Cómo está construido

```
src/
  dominio/       lógica pura, sin una línea de React
    tipos.ts         el modelo de datos y por qué es así
    tiempo.ts        horas como minutos desde medianoche
    colisiones.ts    detección de choques y tramos ocupados
    metricas.ts      días, horas muertas, rango de la semana
    comparacion.ts   en qué se diferencian dos horarios
    variantes.ts     de "curso con secciones" a "formas de llevarlo"
    restricciones.ts las reglas duras
  datos/         lectura del Excel del portal
    xml.ts               lectura mínima del XML de una hoja de cálculo
    lectorXlsx.ts        el .xlsx es un ZIP con XML dentro
    normalizarCatalogo.ts de tabla plana a catálogo estructurado
  optimizador/   la búsqueda
    motor.ts             backtracking con poda
    costo.ts             qué hace bueno a un horario
    diagnostico.ts       por qué no salió lo que esperabas
    optimizador.worker.ts para no congelar la interfaz
  componentes/   la interfaz
  estado/        hooks de React
  estilos/       CSS propio, sin framework
```

La separación importa: **toda la lógica de negocio vive fuera de React**. El motor de
optimización no sabe que existe un navegador, y por eso se puede probar directamente,
sin montar componentes ni simular clics.

Hay **100 tests** cubriendo las dos piezas donde un error pasaría desapercibido: el
lector del Excel y el motor de búsqueda.

### Decisiones que vale la pena explicar

**El Excel se lee sin librerías de terceros.** Un `.xlsx` no es un formato binario
misterioso: es un ZIP con archivos XML dentro. Como el formato que exporta el portal
es siempre el mismo y muy simple, se escribió un lector propio de unas 150 líneas. La
única dependencia es `fflate`, que solo descomprime el ZIP. Se gana en tres frentes:
el bundle no crece cientos de kilobytes, no hay riesgo de cadena de suministro en un
archivo que viene de fuera, y el mismo código corre igual en Node y en el navegador,
así que los tests ejercitan exactamente la ruta de producción.

**La búsqueda corre en un hilo aparte.** Una búsqueda difícil puede tardar varios
segundos de cálculo continuo. En el hilo principal eso congelaría la página entera.
En un *worker*, la interfaz sigue viva.

**El presupuesto de búsqueda se mide en tiempo, no en número de combinaciones.** Un
tope de cinco segundos hace que la espera sea parecida en un portátil potente y en un
móvil modesto. Si se agota, el resultado lo dice claramente en vez de fingir que
revisó todas las posibilidades.

**Los colores son solo un tono.** En una paleta blanco y negro, el color cumple una
única función: distinguir un bloque del calendario del de al lado. Por eso a cada
curso se le asigna únicamente el tono; cuánta saturación y cuánta luz lleva lo decide
el tema. Así el mismo curso se ve correcto en claro y en oscuro sin mantener dos
paletas en paralelo.

Los detalles del algoritmo están en **[docs/algoritmo.md](docs/algoritmo.md)**, y el
formato del archivo de entrada en **[docs/formato-de-datos.md](docs/formato-de-datos.md)**.

## Ejecutarlo en tu equipo

Hacen falta Node 20 o superior y **pnpm**. Si tienes Node reciente, ya viene con
Corepack y no hay que instalar nada:

```bash
corepack enable
```

Corepack lee el campo `packageManager` del `package.json` y usa exactamente la versión
de pnpm con la que se desarrolló el proyecto.

```bash
pnpm install
pnpm dev
```

Otros comandos:

```bash
pnpm test    # los 100 tests
pnpm lint    # revisión de estilo y errores comunes
pnpm build   # compilación para producción
```

### Por qué pnpm

Además de ser más rápido y ocupar bastante menos disco, pnpm **bloquea por defecto los
scripts de instalación de las dependencias**, que es por donde entra la mayoría de los
ataques a la cadena de suministro. Un paquete comprometido no puede ejecutar nada solo
por estar en el árbol de dependencias.

Las excepciones se declaran a mano en [`pnpm-workspace.yaml`](pnpm-workspace.yaml), y
aquí hay exactamente una: `esbuild`, que es el compilador que Vite usa por dentro y
necesita enlazar su binario nativo. Cualquier otro paquete que intente ejecutar algo al
instalarse queda ignorado.

### Regenerar el catálogo incluido

El catálogo se genera a partir de un reporte `.xlsx` del portal. El archivo de origen
**nunca entra al repositorio**: lleva datos personales.

```bash
pnpm generar-catalogo ruta/a/tu/reporte.xlsx
```

El script imprime un resumen para revisar la conversión y se niega a terminar si
detecta algo con forma de correo electrónico en el resultado.

## Tecnologías

React · TypeScript · Vite · Vitest · pnpm · CSS propio · fflate · lucide-react

Se despliega en Cloudflare Pages desde GitHub Actions, en cada push a `main`.

## Licencia

MIT — ver [LICENSE](LICENSE).

## Aviso

Proyecto personal sin relación ni afiliación con ninguna universidad. Los horarios que
muestra son una referencia para planificar; la matrícula real y la información oficial
del portal académico siempre mandan.
