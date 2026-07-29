/**
 * Restricciones duras: las reglas que un horario tiene que cumplir sí o sí.
 *
 * La diferencia con las preferencias es importante y se mantiene en todo el
 * proyecto: una preferencia ordena los resultados, una restricción los elimina.
 * Si pides "prefiero mañana", un horario de tarde aparecerá abajo del ranking;
 * si pides "nada antes de las 9", una sección de las 7 simplemente no existe.
 *
 * Las restricciones se dividen en dos familias según cuánta información hace
 * falta para evaluarlas:
 *
 *   - De variante: dependen solo de las sesiones de un curso, así que se pueden
 *     comprobar una única vez antes de empezar a buscar y descartar de golpe
 *     miles de combinaciones.
 *   - De horario completo: dependen de cómo encajan todos los cursos juntos, así
 *     que solo se pueden comprobar cuando el horario ya está armado.
 */

import type { MetricasHorario } from './metricas';
import type { Tramo } from './colisiones';
import type { Dia, Sesion, Variante } from './tipos';

/** Franja que debe quedar completamente libre en ciertos días. */
export interface VentanaBloqueada {
  id: string;
  dias: Dia[];
  inicio: number;
  fin: number;
  /** Texto libre para recordar por qué la bloqueaste ("trabajo", "gimnasio"). */
  etiqueta: string;
}

/**
 * Un rato libre que debe existir dentro de un rango, sin fijar la hora exacta.
 * Es lo que uno quiere para almorzar: da igual comer a las 12 o a la 1, lo que
 * importa es tener una hora seguida en algún momento del mediodía.
 */
export interface DescansoFlexible {
  /** Minutos seguidos que hacen falta. */
  minutos: number;
  /** Rango dentro del cual debe caber ese rato libre. */
  inicio: number;
  fin: number;
}

export interface Restricciones {
  /** Ninguna clase puede empezar antes de esta hora. */
  horaMinima: number;
  /** Ninguna clase puede terminar después de esta hora. */
  horaMaxima: number;
  sinSabado: boolean;
  /** null = sin tope. */
  maximoDiasEnCampus: number | null;
  ventanasBloqueadas: VentanaBloqueada[];
  /** null = no se exige ningún descanso. */
  descanso: DescansoFlexible | null;
  /** null = sin tope. Minutos muertos permitidos en el peor día. */
  maximoMinutosMuertosPorDia: number | null;
  /** null = sin tope. Minutos muertos permitidos en toda la semana. */
  maximoMinutosMuertosPorSemana: number | null;
}

export const RESTRICCIONES_LIBRES: Restricciones = {
  horaMinima: 7 * 60,
  horaMaxima: 22 * 60,
  sinSabado: false,
  maximoDiasEnCampus: null,
  ventanasBloqueadas: [],
  descanso: null,
  maximoMinutosMuertosPorDia: null,
  maximoMinutosMuertosPorSemana: null,
};

/** Por qué se descartó una variante. Se usa para explicárselo al usuario. */
export type MotivoDeRechazo = 'sabado' | 'muy-temprano' | 'muy-tarde' | 'ventana-bloqueada';

function chocaConVentana(sesion: Sesion, ventana: VentanaBloqueada): boolean {
  if (!ventana.dias.includes(sesion.dia)) return false;
  return sesion.inicio < ventana.fin && ventana.inicio < sesion.fin;
}

/** ¿Esta forma de llevar el curso sobrevive a las reglas duras? */
export function varianteEsViable(variante: Variante, restricciones: Restricciones): boolean {
  if (restricciones.sinSabado && variante.tieneSabado) return false;
  if (variante.inicioMasTemprano < restricciones.horaMinima) return false;
  if (variante.finMasTardio > restricciones.horaMaxima) return false;

  for (const sesion of variante.sesiones) {
    for (const ventana of restricciones.ventanasBloqueadas) {
      if (chocaConVentana(sesion, ventana)) return false;
    }
  }

  return true;
}

/**
 * Todos los motivos por los que una variante no pasa el filtro.
 *
 * varianteEsViable corta en el primer fallo porque se llama millones de veces;
 * esta versión recorre todo para poder decir "de las 9 secciones, 6 tienen
 * sábado y 3 empiezan muy temprano", que es lo que de verdad ayuda a entender
 * por qué la búsqueda no devolvió nada.
 */
export function motivosDeRechazo(variante: Variante, restricciones: Restricciones): MotivoDeRechazo[] {
  const motivos: MotivoDeRechazo[] = [];

  if (restricciones.sinSabado && variante.tieneSabado) motivos.push('sabado');
  if (variante.inicioMasTemprano < restricciones.horaMinima) motivos.push('muy-temprano');
  if (variante.finMasTardio > restricciones.horaMaxima) motivos.push('muy-tarde');

  const pisaVentana = variante.sesiones.some((sesion) =>
    restricciones.ventanasBloqueadas.some((ventana) => chocaConVentana(sesion, ventana)),
  );
  if (pisaVentana) motivos.push('ventana-bloqueada');

  return motivos;
}

/**
 * El rato libre seguido más largo que queda dentro de un rango, en un día.
 *
 * Se recorta lo ocupado al rango pedido y se mide el mayor espacio que sobra.
 * El tiempo antes de la primera clase y después de la última también cuenta: si
 * tu martes termina a las 12 y preguntas por el rango 12:00-15:00, tienes tres
 * horas libres, no cero.
 *
 * Espera los tramos ya fusionados y ordenados por hora de inicio, que es tal
 * cual como los deja tramosOcupadosPorDia.
 */
function mayorRatoLibre(ocupado: readonly Tramo[], desde: number, hasta: number): number {
  let mayor = 0;
  let cursor = desde;

  for (const tramo of ocupado) {
    if (tramo.fin <= desde || tramo.inicio >= hasta) continue;

    const inicioRecortado = Math.max(tramo.inicio, desde);
    mayor = Math.max(mayor, inicioRecortado - cursor);
    cursor = Math.max(cursor, Math.min(tramo.fin, hasta));
  }

  // Lo que queda entre la última clase del rango y el final del rango.
  return Math.max(mayor, hasta - cursor);
}

/** ¿Todos los días con clase respetan el descanso pedido? */
export function respetaDescanso(tramosPorDia: ReadonlyMap<Dia, Tramo[]>, descanso: DescansoFlexible): boolean {
  for (const tramos of tramosPorDia.values()) {
    if (mayorRatoLibre(tramos, descanso.inicio, descanso.fin) < descanso.minutos) return false;
  }

  return true;
}

/** Por qué se descartó un horario completo. */
export type MotivoDeRechazoDeHorario =
  | 'demasiados-dias'
  | 'sin-descanso'
  | 'horas-muertas-en-un-dia'
  | 'horas-muertas-en-la-semana';

/**
 * Reglas que solo se pueden juzgar con el horario entero sobre la mesa.
 * Devuelve el primer motivo de rechazo, o null si el horario es válido.
 */
export function motivoDeRechazoDelHorario(
  metricas: MetricasHorario,
  restricciones: Restricciones,
): MotivoDeRechazoDeHorario | null {
  const { maximoDiasEnCampus, maximoMinutosMuertosPorDia, maximoMinutosMuertosPorSemana, descanso } = restricciones;

  if (maximoDiasEnCampus !== null && metricas.diasConClase.length > maximoDiasEnCampus) {
    return 'demasiados-dias';
  }
  if (maximoMinutosMuertosPorDia !== null && metricas.minutosMuertosPeorDia > maximoMinutosMuertosPorDia) {
    return 'horas-muertas-en-un-dia';
  }
  if (maximoMinutosMuertosPorSemana !== null && metricas.minutosMuertos > maximoMinutosMuertosPorSemana) {
    return 'horas-muertas-en-la-semana';
  }
  if (descanso && !respetaDescanso(metricas.tramosPorDia, descanso)) {
    return 'sin-descanso';
  }

  return null;
}

export function horarioCumple(metricas: MetricasHorario, restricciones: Restricciones): boolean {
  return motivoDeRechazoDelHorario(metricas, restricciones) === null;
}
