/**
 * Modelo de datos del simulador.
 *
 * Todo el vocabulario del proyecto vive acá. La jerarquía va de lo grande a lo
 * pequeño:
 *
 *   Catálogo → Curso → Sección → Bloque de elección → Grupo → Sesión
 *
 * La pieza menos obvia es el "bloque de elección", así que vale la pena
 * explicarla con un ejemplo real. Un curso como Interacción Humano Computador
 * tiene una sección 1 que se dicta así:
 *
 *   TEORÍA 1          martes 18:00-20:00      (obligatoria si eliges la sección)
 *   LABORATORIO 11    miércoles 18:00-22:00   ┐ eliges uno
 *   LABORATORIO 12    sábado 08:00-12:00      ┘ de los dos
 *
 * Es decir: dentro de una misma sección hay grupos que vienen sí o sí y grupos
 * entre los que hay que escoger. Un "bloque de elección" agrupa a estos últimos,
 * y matricularse siempre significa tomar exactamente una opción de cada bloque.
 * Los grupos obligatorios se modelan como un bloque de una sola opción, para que
 * el resto del código no tenga que distinguir dos casos.
 */

/** Día de la semana. 0 = lunes … 5 = sábado. El catálogo nunca trae domingos. */
export type Dia = 0 | 1 | 2 | 3 | 4 | 5;

/**
 * Semana en la que se dicta un grupo. Algunos laboratorios se parten en dos y
 * se turnan: el grupo A va una semana y el B la siguiente, en el mismo horario.
 * Por eso dos sesiones que se pisan en el calendario no siempre son un choque.
 */
export type Frecuencia = 'general' | 'A' | 'B';

export type Modalidad = 'presencial' | 'virtual';

export type TipoGrupo = 'teoria' | 'laboratorio';

/**
 * Un bloque de tiempo concreto: tal día, de tal hora a tal hora, en tal aula.
 * Las horas se guardan como minutos desde medianoche (8:30 → 510) porque así
 * comparar, restar y ordenar es aritmética simple, sin líos de zonas horarias.
 */
export interface Sesion {
  dia: Dia;
  inicio: number;
  fin: number;
  aula: string;
}

/**
 * Un grupo es la unidad que realmente se matricula: "LABORATORIO 11" con todas
 * sus sesiones de la semana, su docente y sus vacantes.
 */
export interface Grupo {
  nombre: string;
  tipo: TipoGrupo;
  modalidad: Modalidad;
  frecuencia: Frecuencia;
  vacantes: number;
  matriculados: number;
  docentes: string[];
  sesiones: Sesion[];
}

/** Conjunto de grupos entre los que hay que elegir exactamente uno. */
export interface BloqueDeEleccion {
  /** Identificador estable dentro de la sección, p. ej. "laboratorio-alterno". */
  clave: string;
  opciones: Grupo[];
}

export interface Seccion {
  numero: string;
  bloques: BloqueDeEleccion[];
}

export interface Curso {
  codigo: string;
  nombre: string;
  secciones: Seccion[];
}

/** Un ciclo completo tal como sale del reporte del portal académico. */
export interface Catalogo {
  /** Etiqueta del periodo tal cual viene en el reporte, p. ej. "2026 - 2". */
  periodo: string;
  /** De dónde salieron estos datos, para poder mostrarlo en la interfaz. */
  origen: string;
  cursos: Curso[];
}

/**
 * Una sesión ya situada dentro de un horario concreto: además del bloque de
 * tiempo, arrastra a qué curso y a qué grupo pertenece. Es lo que se dibuja en
 * el calendario y lo que se compara al buscar choques.
 */
export interface SesionPlanificada extends Sesion {
  codigoCurso: string;
  nombreCurso: string;
  seccion: string;
  nombreGrupo: string;
  tipo: TipoGrupo;
  modalidad: Modalidad;
  frecuencia: Frecuencia;
  docentes: string[];
}

/**
 * Una variante es una forma concreta y completa de llevar un curso: una sección
 * más una opción elegida en cada uno de sus bloques.
 *
 * Es la unidad con la que trabaja el optimizador. Armar un horario deja de ser
 * "elige sección y luego elige laboratorio" y pasa a ser simplemente "elige una
 * variante por curso", que es un problema mucho más fácil de razonar y de podar.
 */
export interface Variante {
  /** Identificador estable: se puede guardar y volver a resolver más tarde. */
  id: string;
  codigoCurso: string;
  nombreCurso: string;
  seccion: string;
  /** Los grupos elegidos, uno por bloque de la sección. */
  grupos: Grupo[];
  /**
   * Nombres de los grupos que sí fueron una elección real, es decir, los que
   * venían de un bloque con más de una opción. Son los únicos que hace falta
   * mostrar para distinguir dos variantes de la misma sección: si la sección 1
   * tiene una sola teoría y dos laboratorios, decir "Sección 1" no basta, pero
   * decir "Sección 1 · LABORATORIO 12" sí.
   */
  gruposElegidos: string[];
  /** Todas las sesiones de esos grupos, ordenadas por día y hora. */
  sesiones: SesionPlanificada[];

  // Estos campos se calculan una sola vez al construir la variante porque el
  // optimizador los consulta millones de veces y recalcularlos ahí dentro es
  // justo lo que convierte una búsqueda de un segundo en una de un minuto.

  /** Vacantes del grupo más ajustado: es el cuello de botella real al matricularse. */
  vacantesMinimas: number;
  docentes: string[];
  /** Minutos de clase efectiva a la semana. */
  minutosDeClase: number;
  tieneSabado: boolean;
  /** Hora de inicio más temprana de toda la semana, en minutos. */
  inicioMasTemprano: number;
  /** Hora de fin más tardía de toda la semana, en minutos. */
  finMasTardio: number;
}
