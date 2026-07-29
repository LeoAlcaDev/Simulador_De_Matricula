/**
 * Detección de choques entre sesiones y cálculo del tiempo ocupado.
 *
 * Es la operación más repetida de todo el simulador: el optimizador la ejecuta
 * cientos de miles de veces por búsqueda. Por eso las funciones de acá son
 * deliberadamente pequeñas y directas.
 */

import type { Dia, Frecuencia, Sesion, SesionPlanificada } from './tipos';

/** Lo mínimo que hace falta saber de una sesión para decidir si choca con otra. */
interface SesionComparable extends Sesion {
  frecuencia?: Frecuencia;
}

/**
 * Dos grupos que se dictan en semanas alternas nunca chocan, aunque en el
 * calendario ocupen exactamente el mismo recuadro: uno va la semana A y el otro
 * la B. Solo colisionan si comparten al menos una semana.
 */
function compartenSemana(a: Frecuencia, b: Frecuencia): boolean {
  if (a === 'general' || b === 'general') return true;
  return a === b;
}

/** ¿Estas dos sesiones se pisan en el tiempo? */
export function seSuperponen(a: SesionComparable, b: SesionComparable): boolean {
  if (a.dia !== b.dia) return false;
  if (!compartenSemana(a.frecuencia ?? 'general', b.frecuencia ?? 'general')) return false;

  // Dos intervalos se cruzan cuando cada uno empieza antes de que termine el
  // otro. Tocarse en el borde (una acaba 10:00 y la otra empieza 10:00) no
  // cuenta como choque: es la transición normal entre dos clases seguidas.
  return a.inicio < b.fin && b.inicio < a.fin;
}

/** Par de sesiones que se pisan, con el detalle de quién choca con quién. */
export interface Choque {
  primera: SesionPlanificada;
  segunda: SesionPlanificada;
}

/**
 * Primer choque entre dos listas de sesiones, o null si conviven bien.
 * Se devuelve el par culpable y no solo un booleano porque la interfaz necesita
 * poder decir "CS2023 choca con CC2104 el martes a las 11:00".
 */
export function buscarChoque(
  unas: readonly SesionPlanificada[],
  otras: readonly SesionPlanificada[],
): Choque | null {
  for (const a of unas) {
    for (const b of otras) {
      if (seSuperponen(a, b)) return { primera: a, segunda: b };
    }
  }
  return null;
}

/** Todos los choques dentro de un mismo horario, para listarlos en la interfaz. */
export function listarChoques(sesiones: readonly SesionPlanificada[]): Choque[] {
  const choques: Choque[] = [];

  for (let i = 0; i < sesiones.length; i++) {
    const a = sesiones[i];
    if (!a) continue;

    for (let j = i + 1; j < sesiones.length; j++) {
      const b = sesiones[j];
      if (!b) continue;

      // Dos sesiones del mismo curso no cuentan como choque entre sí: si el
      // catálogo las pone a la misma hora es cosa suya, y pintarlas en rojo solo
      // confundiría a quien mira su calendario.
      if (a.codigoCurso === b.codigoCurso) continue;
      if (seSuperponen(a, b)) choques.push({ primera: a, segunda: b });
    }
  }

  return choques;
}

/** Un tramo continuo de tiempo ocupado dentro de un día. */
export interface Tramo {
  inicio: number;
  fin: number;
}

/**
 * Agrupa las sesiones por día y fusiona las que se tocan o se superponen.
 *
 * Es el paso previo a cualquier métrica. Para saber a qué hora empieza tu
 * martes, cuántas horas muertas tienes o cuánto duras en el campus, primero hay
 * que reducir "clase de 8 a 10, clase de 10 a 12, clase de 15 a 17" a los dos
 * tramos reales que ocupan: 8-12 y 15-17.
 */
export function tramosOcupadosPorDia(sesiones: readonly Sesion[]): Map<Dia, Tramo[]> {
  const sinFusionar = new Map<Dia, Tramo[]>();

  for (const sesion of sesiones) {
    const tramo: Tramo = { inicio: sesion.inicio, fin: sesion.fin };
    const acumulados = sinFusionar.get(sesion.dia);
    if (acumulados) acumulados.push(tramo);
    else sinFusionar.set(sesion.dia, [tramo]);
  }

  const fusionados = new Map<Dia, Tramo[]>();

  for (const [dia, tramos] of sinFusionar) {
    tramos.sort((a, b) => a.inicio - b.inicio);

    // Recorremos en orden y vamos estirando el último tramo aceptado mientras el
    // siguiente empiece antes de que aquel termine.
    const resultado: Tramo[] = [];
    for (const tramo of tramos) {
      const ultimo = resultado[resultado.length - 1];
      if (ultimo && tramo.inicio <= ultimo.fin) {
        ultimo.fin = Math.max(ultimo.fin, tramo.fin);
      } else {
        resultado.push(tramo);
      }
    }

    fusionados.set(dia, resultado);
  }

  return fusionados;
}
