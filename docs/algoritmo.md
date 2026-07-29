# Cómo funciona el optimizador

Este documento explica la pieza central del proyecto: cómo se pasa de «tengo estos
cursos y estas manías» a «estos son los mejores horarios posibles». Está escrito para
que se entienda sin haber visto el código.

---

## 1. El problema, en números

Supón cinco cursos, cada uno con cinco secciones. Cada sección tiene su propio horario.
¿Cuántos horarios distintos puedes armar?

```
5 × 5 × 5 × 5 × 5 = 3 125
```

Ahora supón que en realidad tienes siete cursos candidatos y solo quieres llevar cinco.
Hay 21 formas de elegir cuáles cinco, y cada una tiene sus 3 125 combinaciones:

```
21 × 3 125 = 65 625 horarios
```

Y eso asumiendo que cada sección es un bloque único, cosa que no siempre pasa. Muchos
cursos tienen una clase magistral obligatoria más varios grupos de laboratorio entre
los que hay que escoger uno, lo que multiplica todavía más.

De todos esos horarios, la inmensa mayoría son basura: dos clases a la misma hora, o
seis días de campus, o cuatro horas muertas un martes. El trabajo del optimizador es
tirar toda esa basura rápido y ordenar lo que sobrevive.

## 2. La idea que lo simplifica todo: las variantes

El catálogo tiene una estructura anidada que es incómoda para razonar:

```
Curso
 └─ Sección
     └─ Grupos, algunos obligatorios y otros a elegir
         └─ Sesiones (día, hora, aula)
```

Un ejemplo real. El curso Interacción Humano Computador, sección 1, se dicta así:

```
TEORÍA 1          martes 18:00–20:00      ← obligatoria si eliges esta sección
LABORATORIO 11    miércoles 18:00–22:00   ┐ eliges
LABORATORIO 12    sábado 08:00–12:00      ┘ uno de los dos
```

Matricularse en «la sección 1» no es una sola cosa: son dos horarios muy distintos
según qué laboratorio te toque. Uno te quema el miércoles por la tarde y el otro te
quita el sábado entero.

Por eso, antes de buscar nada, el catálogo se aplana en **variantes**. Una variante es
una forma concreta y completa de llevar un curso: una sección más una elección hecha
en cada grupo alternativo. El ejemplo de arriba genera dos:

```
Variante A:  TEORÍA 1 + LABORATORIO 11
Variante B:  TEORÍA 1 + LABORATORIO 12
```

A partir de aquí, armar un horario deja de ser «elige sección, luego elige
laboratorio» y pasa a ser simplemente **elegir una variante por curso**. Un problema
plano, mucho más fácil de podar.

La traducción vive en [`src/dominio/variantes.ts`](../src/dominio/variantes.ts).

### Cómo se reconoce qué grupos son alternativas

La pista está en cómo el portal nombra los grupos: **el sufijo de un grupo empieza por
el número de su sección**. En la sección 1, `TEORÍA 1` es el grupo base (la clase
magistral) mientras que `TEORÍA 11`, `TEORÍA 12`… son los subgrupos entre los que hay
que escoger uno.

Con esa regla, los grupos de una sección se reparten primero por tipo (teoría o
laboratorio) y dentro de cada tipo se separa el base de sus alternativas. Salen como
mucho cuatro grupos de elección, y matricularse es tomar exactamente una opción de
cada uno.

Sobre el catálogo real, la regla se cumple en 1 509 de los 1 511 grupos. Los dos casos
que se salen quedan clasificados como alternativas, que es la lectura conservadora:
como mucho aparece una opción de más donde el portal no la ofrecía.

## 3. Las tres capas de la búsqueda

El motor ataca el problema en tres capas, de la más barata a la más cara. La idea de
fondo es la de cualquier filtro bien diseñado: **lo que se puede descartar barato, se
descarta antes**.

### Capa 1 — Filtrar variantes, una sola vez

Antes de empezar a combinar nada, cada variante se compara contra las reglas duras
que dependen solo de ella: hora mínima, hora máxima, sábado, franjas bloqueadas.

Si pediste «nada antes de las 09:00», todas las secciones de las 07:00 desaparecen en
esta pasada. Cada variante eliminada aquí borra de golpe miles de horarios que ni
siquiera habrá que construir.

Es la capa más rentable del sistema y cuesta una sola pasada lineal.

### Capa 2 — Elegir el conjunto de cursos

Se generan las combinaciones de cursos que cumplen lo pedido: todos los obligatorios,
más los opcionales que hagan falta para llegar a la cantidad, más los rellenos según
su cupo.

Los cursos que se quedaron sin ninguna variante viable se excluyen ya de este paso, y
si el que se quedó sin opciones era obligatorio, la búsqueda ni empieza: devuelve
directamente el diagnóstico.

### Capa 3 — Backtracking con poda

Aquí está el corazón. Para cada conjunto de cursos, el motor va colocando una variante
por curso y **abandona la rama en cuanto algo choca**.

La diferencia es enorme. Sin poda, construirías los 3 125 horarios completos para
después descartar 3 000. Con poda, si la variante del segundo curso ya se cruza con la
del primero, te ahorras las 125 combinaciones de los tres cursos restantes que colgaban
de esa rama.

```
Curso A ─┬─ variante 1 ─┬─ variante 1 de B  ✗ choca → se corta aquí
         │              └─ variante 2 de B  ✓ → sigue con C, D, E…
         └─ variante 2 ─┬─ …
```

### La poda que más rinde: ordenar por escasez

Antes de empezar a colocar, los cursos se ordenan **de menos a más variantes viables**.

La intuición es la misma que al armar un rompecabezas: primero colocas las piezas de
las esquinas, porque solo encajan en un sitio. Un curso con una sola sección posible
conviene ponerlo primero: cada choque que provoque mata la rama entera de inmediato,
en vez de después de haber probado cientos de combinaciones de los demás.

### Presupuesto de búsqueda

Alguien puede marcar veinte cursos como opcionales y pedir seis. Eso son cientos de
miles de horarios válidos y hay que poner un techo.

Se usan dos:

- **Tiempo (5 segundos)**, que es lo que la persona percibe. Un tope en segundos hace
  que la espera sea parecida en un portátil potente y en un móvil modesto, cosa que un
  tope en número de combinaciones no consigue.
- **Combinaciones (8 millones)**, como red de seguridad.

Si se agota el presupuesto, el motor devuelve lo mejor que encontró **y lo dice**. La
interfaz muestra un aviso explicando que la búsqueda no fue exhaustiva y qué hacer para
que lo sea. Un resultado incompleto presentado como completo sería peor que no dar
ninguno.

## 4. Qué hace bueno a un horario

Cada horario que sobrevive recibe un **costo**: cada cosa que molesta suma puntos, y
gana el que menos acumula. El número absoluto no significa nada por sí solo; solo sirve
para comparar candidatos de la misma búsqueda.

| Concepto | Puntos |
|---|---|
| Cada día que hay que ir al campus | 4 |
| Tener clase el sábado | 6 (además del día) |
| Cada hora de clase fuera de tu franja preferida | 3 |
| Cada hora muerta, si pediste **compacto** | 2,5 |
| Cada hora de aire que falta, si pediste **holgado** | 2 |
| Cada hora muerta, si te da **igual** | 0,8 |
| Por curso con la matrícula ajustada | hasta 2 |

Los pesos están fijos a propósito. Antes eran deslizadores, pero pedirle a alguien que
traduzca «odio los sábados» a un número del 0 al 20 es pedirle que adivine. Ahora las
decisiones que se toman son concretas y verificables, y los pesos solo desempatan entre
horarios que ya cumplen todo lo pedido.

### Tres detalles del costo que no son obvios

**«Me da igual» no vale cero.** En la primera versión, las horas muertas no puntuaban
cuando no había preferencia. El resultado fue que el mejor horario de la búsqueda de
prueba tenía **21 horas muertas a la semana**: nada las castigaba, así que el motor no
tenía motivo para evitarlas. «Me da igual» significa que no hay una preferencia fuerte,
no que dé lo mismo pasarse el ciclo esperando entre clases. Con un peso pequeño pero
distinto de cero, ese mismo caso bajó a 4 horas.

**«Holgado» tiene techo.** Si pedir aire entre clases solo restara puntos, el motor
devolvería horarios con huecos absurdos. Así que se busca alrededor de **hora y media
de aire por día de campus**: falta de aire penaliza fuerte, exceso penaliza suave.

**La franja cuenta el solapamiento parcial, no todo o nada.** Una clase de 13:00 a
15:00, con franja de mañana hasta las 14:00, aporta 60 minutos fuera, no 120. Así el
motor distingue una sección que se pasa un poquito de una que está en las antípodas.

### La franja se recorta a tus límites duros

Si pides «prefiero la mañana» y además «nada antes de las 09:00», la mañana relevante
es de 09:00 a 14:00, no de 07:00 a 14:00. Sin ese recorte, una clase de las 07:00 se
contaría como perfectamente dentro de la franja aunque la hubieras prohibido.

## 5. Reglas duras que necesitan el horario entero

Algunas condiciones no se pueden juzgar mirando un curso aislado. Estas se comprueban
cuando el horario ya está armado:

- **Máximo de días en campus.** Se poda también a mitad de la búsqueda: si la variante
  que se está probando ya obliga a pisar más días de los permitidos, ninguna rama que
  salga de ahí puede mejorar.
- **Topes de horas muertas**, por día y por semana. Son dos condiciones distintas y por
  eso hay dos campos. Cinco días con una hora muerta cada uno cumplen «máximo 2 horas
  al día» pero no «máximo 4 a la semana»; un solo martes con cuatro horas muertas
  cumple lo segundo y no lo primero.
- **Descanso flexible.** Un rato libre que debe existir todos los días con clase, sin
  fijar la hora exacta. Es lo que uno quiere para almorzar: da igual comer a las 12 o a
  la 1, lo que importa es tener la hora seguida.

### Cómo se comprueba el descanso flexible

Para cada día con clase se recorta lo ocupado al rango pedido y se mide el mayor espacio
que sobra. El tiempo antes de la primera clase y después de la última también cuenta.

```
Rango pedido: 12:00–15:00, mínimo 60 minutos

Día con clases 08:00–12:00 y 13:00–17:00
   → libre de 12:00 a 13:00 = 60 min  ✓

Día con clases 10:00–13:00 y 13:30–16:00
   → libre de 13:00 a 13:30 = 30 min  ✗

Día con clase 08:00–11:00 solamente
   → libre de 12:00 a 15:00 = 180 min ✓
```

## 6. Un detalle fácil de pasar por alto: las semanas alternas

Algunos laboratorios se parten en dos mitades que se turnan: el grupo de la semana A va
una semana y el de la semana B la siguiente, en el mismo horario y la misma aula.

En el calendario ocupan exactamente el mismo recuadro, pero **no chocan**. Si el
detector de conflictos no lo supiera, descartaría horarios perfectamente válidos.

Por eso la comprobación de choque mira tres cosas y no dos: mismo día, horas que se
cruzan, y semanas compatibles. `general` convive con todo; `A` y `B` nunca coinciden
entre sí. En el catálogo real hay 190 sesiones en esta situación.

## 7. Variedad en los resultados

Sin cuidado, las veinte primeras opciones acaban siendo el mismo horario con otro grupo
de laboratorio. Para evitarlo, de cada combinación de cursos se guardan **solo sus tres
mejores versiones**. Así la lista final ofrece alternativas de verdad distintas —otros
cursos, otras secciones— y no variaciones cosméticas de una sola.

## 8. Rendimiento medido

Sobre el catálogo real de 447 cursos, 798 secciones y 1 904 sesiones:

| Escenario | Horarios válidos | Combinaciones | Tiempo |
|---|---|---|---|
| 5 obligatorios + 1 relleno, sin preferencias | 3 115 | 9 848 | 35 ms |
| Los mismos, prefiriendo mañana y compacto | 3 115 | 9 848 | 27 ms |
| Con almuerzo obligatorio y tope de horas muertas | 7 | 9 848 | 13 ms |
| 24 candidatos, elige 6, ningún obligatorio | 603 055 | 3 669 844 | 4,5 s |

Las tres primeras filas son el uso normal y son instantáneas. La última es el peor caso
que alguien puede provocar sin querer, y sigue terminando dentro del presupuesto.

Vale la pena leer la tercera fila: pedir un almuerzo libre y un tope de horas muertas
redujo 3 115 horarios a 7. Ese es exactamente el tipo de recorte que hacer a mano es
imposible.

## 9. Por qué la lógica no toca React

Todo lo descrito aquí vive en `src/dominio` y `src/optimizador`, **sin una sola línea de
React**. La interfaz consume esas funciones, pero ellas no saben que existe un
navegador.

No es purismo: es lo que permite que los 100 tests prueben el comportamiento real
llamando funciones directamente, sin montar componentes, sin simular clics y sin
esperar a que algo se repinte. Cuando el motor tiene un fallo, el test que lo detecta se
escribe en cinco líneas.
