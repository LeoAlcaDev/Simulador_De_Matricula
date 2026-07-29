/**
 * Vocabulario del optimizador: qué se le pide y qué devuelve.
 */

import type { MetricasHorario } from '../dominio/metricas';
import type { Restricciones } from '../dominio/restricciones';
import type { Variante } from '../dominio/tipos';

/**
 * Papel que juega un curso en la búsqueda.
 *
 *   obligatorio  tiene que entrar sí o sí en todo horario propuesto
 *   opcional     el motor decide si entra, según lo bien que encaje
 *   relleno      solo para completar, y con su propio tope aparte
 */
export type RolDeCurso = 'obligatorio' | 'opcional' | 'relleno';

/** Franja del día que se prefiere. Es una preferencia, nunca un filtro. */
export type Franja = 'manana' | 'tarde' | 'indiferente';

/** Cómo se quiere el tiempo entre clases. */
export type EstiloDeHuecos = 'compacto' | 'holgado' | 'indiferente';

export interface Preferencias {
  franja: Franja;
  huecos: EstiloDeHuecos;
}

/** Cuántos cursos de relleno se aceptan y si la cifra es exacta o un techo. */
export interface CuposDeRelleno {
  cantidad: number;
  modo: 'exacto' | 'hasta';
}

export interface PeticionDeOptimizacion {
  /** Rol de cada curso a evaluar, por código. Los que no estén aquí se ignoran. */
  roles: Record<string, RolDeCurso>;
  /** Cuántos cursos principales (obligatorios + opcionales) debe tener el horario. */
  cantidadDePrincipales: number;
  relleno: CuposDeRelleno;
  restricciones: Restricciones;
  preferencias: Preferencias;
  /** Cuántos horarios devolver como mucho. */
  maximoDeResultados: number;
}

/** Un horario propuesto, con todo lo necesario para mostrarlo y justificarlo. */
export interface HorarioPropuesto {
  variantes: Variante[];
  metricas: MetricasHorario;
  /** Cuanto más bajo, mejor. Solo tiene sentido comparado con otros del mismo cálculo. */
  costo: number;
  /** De dónde salió cada punto del costo, para poder explicárselo al usuario. */
  desglose: DesgloseDeCosto;
}

export interface DesgloseDeCosto {
  minutosFueraDeFranja: number;
  minutosMuertos: number;
  diasEnCampus: number;
  tieneSabado: boolean;
  /** Vacantes del grupo más ajustado de todo el horario. */
  vacantesMasAjustadas: number;
}

/** Por qué un curso no pudo entrar en ningún horario. */
export interface CursoDescartado {
  codigo: string;
  nombre: string;
  variantesTotales: number;
  /** Explicaciones ya en lenguaje natural, listas para mostrar. */
  motivos: string[];
}

/** Curso que sí entra, pero cuyas secciones caen fuera de la franja preferida. */
export interface AvisoDeFranja {
  codigo: string;
  nombre: string;
  detalle: string;
}

export interface ResultadoDeOptimizacion {
  horarios: HorarioPropuesto[];
  /** Cuántos horarios válidos se encontraron en total, antes de recortar la lista. */
  totalEncontrados: number;
  /** Combinaciones exploradas. Sirve para mostrar el esfuerzo real del cálculo. */
  combinacionesExploradas: number;
  /** True si se alcanzó el tope de exploración y la búsqueda no fue exhaustiva. */
  busquedaIncompleta: boolean;
  /** Cursos que ninguna regla dura deja pasar, con el motivo. */
  descartados: CursoDescartado[];
  avisosDeFranja: AvisoDeFranja[];
  /** Mensaje de error si la petición en sí no tenía sentido. */
  error?: string;
}
