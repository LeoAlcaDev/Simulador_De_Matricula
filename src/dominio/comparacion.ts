/**
 * Comparación entre varios horarios guardados.
 *
 * Poner dos horarios lado a lado y que la persona busque a ojo qué cambió es
 * justo el trabajo que una máquina hace mejor. Lo interesante casi nunca es el
 * horario entero, sino las tres líneas donde se diferencian: un curso que en un
 * plan va en la sección 1 y en el otro en la 3, o uno que directamente no está.
 *
 * Por eso lo que se calcula acá no es "cómo es cada horario" sino "en qué se
 * distinguen", que es una pregunta distinta y bastante más útil.
 */

import { calcularMetricas } from './metricas';
import type { Dia, Variante } from './tipos';
import { etiquetaCorta } from './variantes';

/** Un horario listo para comparar: su nombre y las variantes que lo componen. */
export interface HorarioComparable {
  id: string;
  nombre: string;
  variantes: Variante[];
}

/** Las cifras de un horario, en crudo. Formatearlas es cosa de la interfaz. */
export interface ResumenDeHorario {
  cursos: number;
  minutosDeClase: number;
  diasConClase: Dia[];
  minutosMuertos: number;
  minutosMuertosPeorDia: number;
  inicioMasTemprano: number | null;
  finMasTardio: number | null;
  tieneSabado: boolean;
  /** Vacantes del grupo más ajustado de todo el horario. */
  vacantesMinimas: number;
}

export function resumirHorario(variantes: readonly Variante[]): ResumenDeHorario {
  const metricas = calcularMetricas(variantes.flatMap((variante) => variante.sesiones));

  return {
    cursos: variantes.length,
    minutosDeClase: metricas.minutosDeClase,
    diasConClase: metricas.diasConClase,
    minutosMuertos: metricas.minutosMuertos,
    minutosMuertosPeorDia: metricas.minutosMuertosPeorDia,
    inicioMasTemprano: metricas.inicioMasTemprano,
    finMasTardio: metricas.finMasTardio,
    tieneSabado: metricas.tieneSabado,
    vacantesMinimas: variantes.length
      ? Math.min(...variantes.map((variante) => variante.vacantesMinimas))
      : 0,
  };
}

/** Cómo aparece un curso en cada uno de los horarios comparados. */
export interface FilaDeCurso {
  codigo: string;
  nombre: string;
  /**
   * Qué sección lleva ese curso en cada horario, en el mismo orden en que se
   * pasaron. null significa que ese horario no incluye el curso.
   */
  seccionPorHorario: (string | null)[];
  /** True si no todos los horarios lo llevan igual. */
  difiere: boolean;
}

/**
 * Una fila por curso, con lo que hace cada horario con él.
 *
 * Los cursos se ordenan poniendo primero los que difieren, porque son los que
 * la persona vino a ver. Los que coinciden en todos los horarios quedan abajo
 * como contexto.
 */
export function compararCursos(horarios: readonly HorarioComparable[]): FilaDeCurso[] {
  const nombresPorCodigo = new Map<string, string>();
  const codigos: string[] = [];

  for (const horario of horarios) {
    for (const variante of horario.variantes) {
      if (!nombresPorCodigo.has(variante.codigoCurso)) {
        nombresPorCodigo.set(variante.codigoCurso, variante.nombreCurso);
        codigos.push(variante.codigoCurso);
      }
    }
  }

  const filas: FilaDeCurso[] = codigos.map((codigo) => {
    const seccionPorHorario = horarios.map((horario) => {
      const variante = horario.variantes.find((candidata) => candidata.codigoCurso === codigo);
      return variante ? etiquetaCorta(variante) : null;
    });

    // Difiere si hay más de un valor distinto entre todos los horarios. Un null
    // cuenta como valor propio: no llevar el curso también es una diferencia.
    const difiere = new Set(seccionPorHorario.map((seccion) => seccion ?? '')).size > 1;

    return {
      codigo,
      nombre: nombresPorCodigo.get(codigo) ?? codigo,
      seccionPorHorario,
      difiere,
    };
  });

  return filas.sort((a, b) => {
    if (a.difiere !== b.difiere) return a.difiere ? -1 : 1;
    return a.nombre.localeCompare(b.nombre, 'es');
  });
}

/**
 * En qué situación queda un curso al comparar dos horarios.
 *
 *   igual   está en los dos y con exactamente la misma sección y grupos
 *   cambia  está en los dos, pero cursado de forma distinta
 *   solo    está en este horario y no en el otro
 */
export type MarcaDeDiferencia = 'igual' | 'cambia' | 'solo';

/**
 * Marca cada curso de un horario según cómo aparece en el otro.
 *
 * Es lo que permite pintar el diff sobre el calendario: leer una tabla de
 * diferencias funciona, pero ver de un vistazo qué bloques de tu semana se
 * mueven y cuáles se quedan donde están es mucho más directo.
 *
 * La comparación es por identificador de variante y no por número de sección,
 * porque dos horarios pueden coincidir en la sección 1 y aun así diferir en el
 * grupo de laboratorio, que es un cambio real en la semana de alguien.
 */
export function marcarCursos(
  propias: readonly Variante[],
  ajenas: readonly Variante[],
): Map<string, MarcaDeDiferencia> {
  const idsAjenos = new Map(ajenas.map((variante) => [variante.codigoCurso, variante.id]));
  const marcas = new Map<string, MarcaDeDiferencia>();

  for (const variante of propias) {
    const idAjeno = idsAjenos.get(variante.codigoCurso);

    if (idAjeno === undefined) marcas.set(variante.codigoCurso, 'solo');
    else if (idAjeno === variante.id) marcas.set(variante.codigoCurso, 'igual');
    else marcas.set(variante.codigoCurso, 'cambia');
  }

  return marcas;
}

/**
 * Índices de los horarios que ganan en una métrica.
 *
 * Se devuelven todos los empatados y no solo el primero, porque marcar a uno
 * como ganador cuando otro tiene exactamente el mismo valor sería engañoso.
 * Si todos empatan, no gana nadie: destacar la columna entera no informa.
 */
export function mejoresEn(valores: readonly number[], sentido: 'menor' | 'mayor'): number[] {
  if (valores.length < 2) return [];

  const optimo = sentido === 'menor' ? Math.min(...valores) : Math.max(...valores);
  if (valores.every((valor) => valor === optimo)) return [];

  const ganadores: number[] = [];
  valores.forEach((valor, indice) => {
    if (valor === optimo) ganadores.push(indice);
  });
  return ganadores;
}

/** ¿Los horarios comparados son todos iguales en este aspecto? */
export function todosIguales<T>(valores: readonly T[]): boolean {
  return new Set(valores).size <= 1;
}
