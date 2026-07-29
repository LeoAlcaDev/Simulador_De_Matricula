/**
 * Utilidades de tiempo y de días.
 *
 * En todo el proyecto las horas viajan como minutos desde medianoche. Este
 * archivo es la única frontera donde eso se traduce a algo que un humano lee.
 */

import type { Dia } from './tipos';

/** Primera y última hora que puede ocupar una clase, según el catálogo. */
export const HORA_MINIMA = 7 * 60;
export const HORA_MAXIMA = 22 * 60;

export const DIAS: readonly Dia[] = [0, 1, 2, 3, 4, 5];

export const NOMBRE_DIA: Record<Dia, string> = {
  0: 'Lunes',
  1: 'Martes',
  2: 'Miércoles',
  3: 'Jueves',
  4: 'Viernes',
  5: 'Sábado',
};

export const NOMBRE_DIA_CORTO: Record<Dia, string> = {
  0: 'Lun',
  1: 'Mar',
  2: 'Mié',
  3: 'Jue',
  4: 'Vie',
  5: 'Sáb',
};

export const INICIAL_DIA: Record<Dia, string> = {
  0: 'L',
  1: 'M',
  2: 'X',
  3: 'J',
  4: 'V',
  5: 'S',
};

export function esDiaValido(valor: number): valor is Dia {
  return Number.isInteger(valor) && valor >= 0 && valor <= 5;
}

function conDosCifras(n: number): string {
  return String(n).padStart(2, '0');
}

/** 510 → "08:30" */
export function formatearHora(minutos: number): string {
  return `${conDosCifras(Math.floor(minutos / 60))}:${conDosCifras(minutos % 60)}`;
}

/** "08:30" → 510. Devuelve null si el texto no tiene la forma esperada. */
export function leerHora(texto: string): number | null {
  const partes = /^(\d{1,2}):(\d{2})$/.exec(texto.trim());
  if (!partes) return null;

  const horas = Number(partes[1]);
  const minutos = Number(partes[2]);
  if (horas > 23 || minutos > 59) return null;

  return horas * 60 + minutos;
}

/**
 * 90 → "1.5 h", 120 → "2 h".
 * Se evita el decimal cuando la cantidad es exacta porque "2 h" se lee mejor
 * que "2.0 h" en una tarjeta de resultados llena de números.
 */
export function formatearDuracion(minutos: number): string {
  const horas = minutos / 60;
  return `${minutos % 60 === 0 ? horas.toFixed(0) : horas.toFixed(1)} h`;
}

/** Igual que formatearDuracion pero sin la unidad, para tablas compactas. */
export function formatearHoras(minutos: number): string {
  const horas = minutos / 60;
  return minutos % 60 === 0 ? horas.toFixed(0) : horas.toFixed(1);
}
