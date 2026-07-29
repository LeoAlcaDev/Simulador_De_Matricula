/**
 * Métricas de un horario completo.
 *
 * Son los números con los que se compara un horario contra otro: cuántos días
 * pisas el campus, cuánto tiempo muerto acumulas, a qué hora empiezas. Tanto la
 * interfaz como la función de costo del optimizador leen de acá, para que lo que
 * ves en pantalla y lo que el motor usa para ordenar sean exactamente lo mismo.
 */

import { tramosOcupadosPorDia, type Tramo } from './colisiones';
import type { Dia, Sesion } from './tipos';

/** Un rato libre entre dos clases del mismo día. */
export interface Hueco {
  dia: Dia;
  inicio: number;
  fin: number;
}

export interface MetricasHorario {
  /** Días con al menos una clase, en orden. */
  diasConClase: Dia[];
  /** Días de lunes a sábado sin ninguna clase. */
  diasLibres: number;

  /** Minutos de clase efectiva a la semana. */
  minutosDeClase: number;
  /**
   * Minutos desde la primera clase hasta la última, sumando todos los días.
   * Es el tiempo real que el campus te ocupa, incluyendo los ratos muertos.
   */
  minutosEnCampus: number;
  /** Minutos de espera entre clases, sumando todos los días. */
  minutosMuertos: number;
  /** El peor día: minutos muertos del día que más acumula. */
  minutosMuertosPeorDia: number;
  huecos: Hueco[];

  /** Hora a la que empieza tu día más madrugador, o null si no hay clases. */
  inicioMasTemprano: number | null;
  /** Hora a la que termina tu día más largo, o null si no hay clases. */
  finMasTardio: number | null;

  tieneSabado: boolean;
  /** Tramos ocupados ya fusionados, por si la interfaz los quiere dibujar. */
  tramosPorDia: Map<Dia, Tramo[]>;
}

const METRICAS_VACIAS: MetricasHorario = {
  diasConClase: [],
  diasLibres: 6,
  minutosDeClase: 0,
  minutosEnCampus: 0,
  minutosMuertos: 0,
  minutosMuertosPeorDia: 0,
  huecos: [],
  inicioMasTemprano: null,
  finMasTardio: null,
  tieneSabado: false,
  tramosPorDia: new Map(),
};

export function calcularMetricas(sesiones: readonly Sesion[]): MetricasHorario {
  if (sesiones.length === 0) return { ...METRICAS_VACIAS, tramosPorDia: new Map() };

  const tramosPorDia = tramosOcupadosPorDia(sesiones);
  const diasConClase = [...tramosPorDia.keys()].sort((a, b) => a - b);

  const huecos: Hueco[] = [];
  let minutosEnCampus = 0;
  let minutosMuertos = 0;
  let minutosMuertosPeorDia = 0;
  let inicioMasTemprano = Number.POSITIVE_INFINITY;
  let finMasTardio = Number.NEGATIVE_INFINITY;

  for (const dia of diasConClase) {
    const tramos = tramosPorDia.get(dia);
    const primero = tramos?.[0];
    const ultimo = tramos?.[tramos.length - 1];
    if (!tramos || !primero || !ultimo) continue;

    minutosEnCampus += ultimo.fin - primero.inicio;
    inicioMasTemprano = Math.min(inicioMasTemprano, primero.inicio);
    finMasTardio = Math.max(finMasTardio, ultimo.fin);

    // El espacio entre el final de un tramo y el inicio del siguiente es tiempo
    // muerto: estás en el campus pero sin clase.
    let muertosDelDia = 0;
    for (let i = 1; i < tramos.length; i++) {
      const anterior = tramos[i - 1];
      const actual = tramos[i];
      if (!anterior || !actual) continue;

      const duracion = actual.inicio - anterior.fin;
      muertosDelDia += duracion;
      huecos.push({ dia, inicio: anterior.fin, fin: actual.inicio });
    }

    minutosMuertos += muertosDelDia;
    minutosMuertosPeorDia = Math.max(minutosMuertosPeorDia, muertosDelDia);
  }

  return {
    diasConClase,
    diasLibres: 6 - diasConClase.length,
    minutosDeClase: sesiones.reduce((total, sesion) => total + (sesion.fin - sesion.inicio), 0),
    minutosEnCampus,
    minutosMuertos,
    minutosMuertosPeorDia,
    huecos,
    inicioMasTemprano: Number.isFinite(inicioMasTemprano) ? inicioMasTemprano : null,
    finMasTardio: Number.isFinite(finMasTardio) ? finMasTardio : null,
    tieneSabado: diasConClase.includes(5),
    tramosPorDia,
  };
}

/**
 * Minutos de clase que caen fuera de una franja horaria.
 *
 * Es la medida que traduce "prefiero mañana" en un número comparable. Se cuenta
 * el solapamiento parcial, no todo o nada: una clase de 13:00 a 15:00 con franja
 * de mañana hasta las 14:00 aporta 60 minutos fuera, no 120. Así el motor sabe
 * distinguir una sección que se pasa un poquito de una que está en las antípodas.
 */
export function minutosFueraDeFranja(
  sesiones: readonly Sesion[],
  franja: { inicio: number; fin: number },
): number {
  let fuera = 0;

  for (const sesion of sesiones) {
    const dentro = Math.max(
      0,
      Math.min(sesion.fin, franja.fin) - Math.max(sesion.inicio, franja.inicio),
    );
    fuera += sesion.fin - sesion.inicio - dentro;
  }

  return fuera;
}

/** Cuántos días arrancan antes de cierta hora. Sirve para avisar, no para penalizar. */
export function diasQueEmpiezanAntesDe(metricas: MetricasHorario, hora: number): number {
  let cuenta = 0;
  for (const tramos of metricas.tramosPorDia.values()) {
    const primero = tramos[0];
    if (primero && primero.inicio < hora) cuenta++;
  }
  return cuenta;
}

/** Cuántos días terminan después de cierta hora. */
export function diasQueTerminanDespuesDe(metricas: MetricasHorario, hora: number): number {
  let cuenta = 0;
  for (const tramos of metricas.tramosPorDia.values()) {
    const ultimo = tramos[tramos.length - 1];
    if (ultimo && ultimo.fin > hora) cuenta++;
  }
  return cuenta;
}
