/**
 * Función de costo: el número que ordena un horario frente a otro.
 *
 * La idea es sencilla: cada cosa que molesta suma puntos, y el horario con menos
 * puntos gana. Lo importante no es la escala absoluta (un costo de 40 no
 * significa nada por sí solo) sino la comparación entre candidatos del mismo
 * cálculo.
 *
 * Los pesos están fijos a propósito. Antes eran deslizadores, pero pedirle a
 * alguien que traduzca "odio los sábados" a un número del 0 al 20 es pedirle que
 * adivine. Ahora las decisiones que el usuario toma son concretas y verificables
 * ("nada después de las 20:00", "máximo 2 horas muertas al día") y los pesos solo
 * desempatan entre horarios que ya cumplen todo lo que pidió.
 */

import { minutosFueraDeFranja, type MetricasHorario } from '../dominio/metricas';
import type { Restricciones } from '../dominio/restricciones';
import type { Variante } from '../dominio/tipos';
import type { DesgloseDeCosto, EstiloDeHuecos, Franja, Preferencias } from './tipos';

/** Definición de las franjas, tal como se explican en la interfaz. */
export const FRANJA_MANANA = { inicio: 7 * 60, fin: 14 * 60 };
export const FRANJA_TARDE = { inicio: 14 * 60, fin: 22 * 60 };

/**
 * Cuánto "aire" entre clases se considera cómodo cuando se pide un horario
 * holgado: hora y media por día de campus. Pasado ese punto, más tiempo muerto
 * ya no suma nada; para eso están los topes duros de horas muertas.
 */
const AIRE_COMODO_POR_DIA = 90;

const PESOS = {
  /** Por cada hora de clase que cae fuera de la franja preferida. */
  horaFueraDeFranja: 3,
  /** Por cada hora muerta cuando se pide un horario compacto. */
  horaMuertaSiCompacto: 2.5,
  /**
   * Por cada hora muerta cuando da igual el estilo de huecos.
   *
   * No es cero a propósito. "Me da igual" significa que no hay una preferencia
   * fuerte, no que dé lo mismo pasar veinte horas a la semana esperando entre
   * clases. Sin este peso mínimo, el motor devolvía como mejor opción horarios
   * con más de veinte horas muertas simplemente porque nada las castigaba.
   */
  horaMuertaSiIndiferente: 0.8,
  /** Por cada hora de aire que falta para llegar al mínimo cómodo, si se pide holgado. */
  horaDeAireQueFalta: 2,
  /** Por cada hora muerta que pasa de lo cómodo, si se pide holgado. Castigo suave. */
  horaDeAireDeMas: 0.5,
  /** Por cada día que hay que ir al campus. */
  diaEnCampus: 4,
  /** Por tener clase el sábado. */
  sabado: 6,
  /** Por cada curso con la matrícula ajustada. */
  riesgoDeVacantes: 2,
};

/**
 * Umbral por debajo del cual las vacantes empiezan a preocupar.
 * Una sección con 40 cupos libres no es un riesgo; una con 8 sí, porque para
 * cuando llegue tu turno de matrícula puede que ya no quede sitio.
 */
const VACANTES_TRANQUILAS = 25;

/**
 * La franja preferida se recorta a los límites duros que el usuario ya puso.
 *
 * Si pides "prefiero la mañana" pero además "nada antes de las 9", la mañana
 * relevante es de 9:00 a 14:00. Sin este recorte, una clase de 7:00 se contaría
 * como perfectamente dentro de la franja aunque el usuario la haya prohibido.
 */
export function franjaEfectiva(
  franja: Franja,
  restricciones: Restricciones,
): { inicio: number; fin: number } | null {
  if (franja === 'indiferente') return null;

  const base = franja === 'manana' ? FRANJA_MANANA : FRANJA_TARDE;
  const inicio = Math.max(base.inicio, restricciones.horaMinima);
  const fin = Math.min(base.fin, restricciones.horaMaxima);

  // Los límites duros pueden dejar la franja sin ancho (pedir mañana pero nada
  // antes de las 15:00). En ese caso la preferencia deja de tener sentido.
  return fin > inicio ? { inicio, fin } : null;
}

/** Riesgo acumulado de quedarse sin cupo, entre 0 y el número de cursos. */
function riesgoDeVacantes(variantes: readonly Variante[]): number {
  let riesgo = 0;
  for (const variante of variantes) {
    riesgo += Math.max(0, VACANTES_TRANQUILAS - variante.vacantesMinimas) / VACANTES_TRANQUILAS;
  }
  return riesgo;
}

export function calcularDesglose(
  variantes: readonly Variante[],
  metricas: MetricasHorario,
  franja: { inicio: number; fin: number } | null,
): DesgloseDeCosto {
  const sesiones = variantes.flatMap((variante) => variante.sesiones);

  return {
    minutosFueraDeFranja: franja ? minutosFueraDeFranja(sesiones, franja) : 0,
    minutosMuertos: metricas.minutosMuertos,
    diasEnCampus: metricas.diasConClase.length,
    tieneSabado: metricas.tieneSabado,
    vacantesMasAjustadas: variantes.length
      ? Math.min(...variantes.map((variante) => variante.vacantesMinimas))
      : 0,
  };
}

/**
 * Lo que aporta al costo el tiempo entre clases, según el estilo pedido.
 *
 *   compacto      cada hora muerta duele
 *   holgado       duele que falte aire, y molesta un poco que sobre demasiado
 *   indiferente   las horas muertas cuentan poco, pero cuentan
 */
function costoDeLosHuecos(estilo: EstiloDeHuecos, metricas: MetricasHorario): number {
  const horasMuertas = metricas.minutosMuertos / 60;

  if (estilo === 'compacto') return PESOS.horaMuertaSiCompacto * horasMuertas;
  if (estilo === 'indiferente') return PESOS.horaMuertaSiIndiferente * horasMuertas;

  const aireDeseado = (AIRE_COMODO_POR_DIA * metricas.diasConClase.length) / 60;
  const aireQueFalta = Math.max(0, aireDeseado - horasMuertas);
  const aireDeMas = Math.max(0, horasMuertas - aireDeseado);

  return PESOS.horaDeAireQueFalta * aireQueFalta + PESOS.horaDeAireDeMas * aireDeMas;
}

export function calcularCosto(
  variantes: readonly Variante[],
  metricas: MetricasHorario,
  desglose: DesgloseDeCosto,
  preferencias: Preferencias,
): number {
  return (
    PESOS.horaFueraDeFranja * (desglose.minutosFueraDeFranja / 60) +
    PESOS.diaEnCampus * desglose.diasEnCampus +
    PESOS.sabado * (desglose.tieneSabado ? 1 : 0) +
    PESOS.riesgoDeVacantes * riesgoDeVacantes(variantes) +
    costoDeLosHuecos(preferencias.huecos, metricas)
  );
}

/**
 * Traduce el costo a una nota de 0 a 100 dentro de un conjunto de resultados.
 *
 * Es puramente informativo y siempre relativo: el mejor horario de una búsqueda
 * saca 100 aunque sea mediocre en términos absolutos. Sirve para ver de un
 * vistazo cuánta diferencia real hay entre la primera opción y la quinta.
 */
export function notaRelativa(costo: number, mejorCosto: number, peorCosto: number): number {
  if (peorCosto <= mejorCosto) return 100;
  return Math.round(100 - (95 * (costo - mejorCosto)) / (peorCosto - mejorCosto));
}
