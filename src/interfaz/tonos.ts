/**
 * Asignación de tonos a los cursos.
 *
 * En un diseño monocromo el color cumple una única función: que en el calendario
 * se distinga de un vistazo dónde acaba un curso y empieza otro. Para eso no
 * hace falta color vivo, basta con que dos bloques vecinos no se confundan.
 *
 * Por eso lo que se asigna a cada curso no es un color completo sino solo el
 * tono (el ángulo del círculo cromático). Cuánta saturación y cuánta luz lleva
 * ese tono lo decide el tema en las variables CSS, así que el mismo curso se ve
 * correcto en claro y en oscuro sin mantener dos paletas.
 *
 * Los doce tonos están repartidos por todo el círculo con saltos irregulares:
 * los saltos regulares producen parejas casi idénticas en la zona de los verdes,
 * donde el ojo distingue peor.
 */

const TONOS = [30, 200, 95, 320, 220, 60, 150, 265, 15, 180, 285, 120];

/**
 * Reparte tonos entre los cursos dados.
 *
 * El reparto depende del orden alfabético de los códigos y no del orden en que
 * se seleccionaron, para que un curso no cambie de color solo porque se añadió
 * otro antes en la lista.
 */
export function repartirTonos(codigos: readonly string[]): Map<string, number> {
  const ordenados = [...codigos].sort((a, b) => a.localeCompare(b, 'es'));
  const tonos = new Map<string, number>();

  ordenados.forEach((codigo, posicion) => {
    tonos.set(codigo, TONOS[posicion % TONOS.length] ?? 0);
  });

  return tonos;
}

/** Tono de un curso, o un gris neutro si no está entre los seleccionados. */
export function tonoDe(tonos: ReadonlyMap<string, number>, codigo: string): number {
  return tonos.get(codigo) ?? 0;
}
