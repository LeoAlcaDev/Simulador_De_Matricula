# El archivo de horarios

Cómo obtener el archivo, qué tiene dentro y cómo lo interpreta el simulador.

---

## De dónde sale

Del portal académico, en la consulta de horarios del periodo, exportando a Excel. Ese
archivo se puede soltar tal cual en la pestaña **Datos** del simulador: no hay que
editarlo, ni renombrarlo, ni quitarle nada.

Es el mismo archivo del que se generó el catálogo incluido.

## Qué trae dentro

Una cabecera con los datos del alumno y, debajo, una tabla donde **cada fila es una
sesión suelta**:

```
Alumno              Nombre del alumno
Programa            Pregrado
Carrera             …
Periodo             2026 - 2
Turno de matrícula  31/07/2026 03:30 pm

Código Curso │ Curso      │ Sección │ Sesión Grupo   │ Modalidad  │ Horario            │ …
CS2023       │ Algoritmos │ 1       │ TEORÍA 1       │ Presencial │ Lun. 12:00 - 14:00 │ …
CS2023       │ Algoritmos │ 1       │ LABORATORIO 11 │ Presencial │ Mar. 11:00 - 13:00 │ …
CS2023       │ Algoritmos │ 1       │ LABORATORIO 11 │ Presencial │ Mie. 11:00 - 13:00 │ …
```

Las dos últimas filas son **el mismo grupo con dos sesiones**, no dos grupos. Esa
reconstrucción es buena parte del trabajo del normalizador.

### Las columnas

| Columna | Se usa para | ¿Obligatoria? |
|---|---|---|
| Código Curso | Identificar el curso | Sí |
| Curso | Nombre a mostrar | Sí |
| Sección | Agrupar los grupos | Sí |
| Sesión Grupo | Distinguir teoría de laboratorio y detectar alternativas | Sí |
| Modalidad | `Presencial` o `Sincronico` | Sí |
| Horario | Día y hora de la sesión | Sí |
| Frecuencia | `Semana General`, `Semana A` o `Semana B` | No |
| Ubicación | Aula, con el prefijo del campus | No |
| Vacantes | Riesgo de quedarse sin cupo | No |
| Matriculados | Solo informativo | No |
| Docente | Mostrar quién dicta | No |
| **Correo** | **Nada. Se ignora por completo** | — |

El correo del docente es el único dato estrictamente personal de la tabla y el
simulador no lo necesita para nada, así que el normalizador nunca lo lee. No es que se
borre después: es que no llega a existir en memoria.

### Formatos que hay que interpretar

**Horario** llega como `Mar. 15:00 - 17:00`. Se acepta el día abreviado o completo, con
punto o sin él, con tilde o sin ella: `Mié.`, `Mie`, `Miercoles` funcionan igual. El
domingo no existe en el catálogo y se rechaza.

**Modalidad** usa `Sincronico` para las clases por videollamada. Cualquier cosa que no
empiece por `Presencial` se trata como virtual, que es la lectura conservadora: como
mucho se muestra un aula de más.

**Ubicación** llega como `UTEC-BA A1003` y se queda en `A1003`. El prefijo del campus
no aporta nada a un horario.

**Frecuencia** distingue los laboratorios que se turnan por semanas. Dos grupos con
frecuencias `A` y `B` ocupan el mismo recuadro del calendario pero no chocan.

## Qué pasa si el formato cambia

El simulador es tolerante en las cosas que suelen cambiar y estricto en las que no
puede adivinar.

**Los encabezados se buscan por contenido, no por número de fila.** El bloque de datos
del alumno puede crecer o encogerse entre periodos y el lector lo encontrará igual.
Además acepta variantes de nombre (`Ubicación`, `Aula` o `Ambiente` valen lo mismo) y
compara sin tildes ni mayúsculas.

**Las filas que no describen una clase se ignoran en silencio.** Una fila sin código de
curso, sin grupo o con un horario ilegible (`Por definir`) se salta y la lectura
continúa. Un pie de página no debería impedir cargar un archivo entero.

**Si falta una columna imprescindible, el error lo dice.** No un «algo salió mal», sino
qué columnas tenían que estar:

> No encontré la fila de encabezados. El archivo debe tener una fila con las columnas
> «Código Curso», «Curso», «Sección», «Sesión Grupo», «Modalidad» y «Horario».

**Si hay encabezados pero ninguna fila con horario válido**, también se avisa con el
formato esperado, porque casi siempre es la columna `Horario` la que cambió.

## Cómo se lee un `.xlsx` sin librerías

Un archivo `.xlsx` es un ZIP con XML dentro. Los tres archivos que importan son:

```
xl/workbook.xml           la lista de hojas del libro
xl/sharedStrings.xml      todos los textos, guardados una sola vez
xl/worksheets/sheet1.xml  las celdas
```

Ese último detalle explica por qué hacen falta los tres. Para ahorrar espacio, una
celda con texto **no guarda el texto**: guarda su posición en la tabla compartida. La
celda dice «el texto número 412» y hay que ir a buscarlo.

```xml
<c r="B9" t="s"><v>412</v></c>
```

Saber en qué hoja mirar tiene un rodeo parecido. El orden de las hojas está en
`workbook.xml`, pero ahí no aparece el nombre del archivo, sino un identificador de
relación que hay que traducir con `xl/_rels/workbook.xml.rels`. Es un paso de más, pero
es la forma correcta: asumir que la primera hoja es siempre `sheet1.xml` falla en libros
reordenados.

### Por qué no se usó una librería

- **Peso.** Las librerías de hojas de cálculo cargan cientos de kilobytes para soportar
  fórmulas, formatos, gráficos y decenas de casos que aquí no existen.
- **Superficie de terceros.** El archivo viene de fuera. Cuanto menos código ajeno lo
  toque, mejor.
- **Testabilidad.** Sin depender del DOM, el mismo lector corre en Node y en el
  navegador, así que los tests ejercitan exactamente la ruta de producción. Los tests
  incluso **generan un `.xlsx` de verdad** con `fflate` en lugar de meter un binario de
  ejemplo en el repositorio, que no se podría revisar en un diff.

### Protecciones

Un ZIP puede ser diminuto y expandirse a gigabytes. Para que un archivo malformado o
malicioso no tumbe la pestaña, el lector rechaza archivos de más de 25 MB y corta si lo
descomprimido supera los 120 MB. Solo se descomprimen los archivos que hacen falta, no
el ZIP entero.

## Regenerar el catálogo incluido

```bash
npm run generar-catalogo -- ruta/a/tu/reporte.xlsx
```

El archivo de origen **nunca entra al repositorio**: lleva el nombre del alumno, su
turno de matrícula y los correos de los docentes. El `.gitignore` bloquea `*.xlsx` y
`*.pdf`, y el script imprime un resumen para revisar la conversión antes de publicar
nada:

```
Catálogo escrito en src/datos/catalogo-incluido.json
  Periodo              2026 - 2
  Cursos               447
  Secciones            798
  Grupos               1511
  Sesiones             1904
  Franja horaria       07:00 a 22:00
  Máx. variantes/curso 24

  Sin correos ni datos del alumno en el resultado.
```

Esa última línea no es decorativa: el script busca cualquier cosa con forma de correo
electrónico en el JSON generado y **se niega a terminar** si encuentra algo. Es la red
de seguridad por si el normalizador cambiara en el futuro y alguien olvidara este
detalle.
