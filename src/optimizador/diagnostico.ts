/**
 * Explicaciones de por qué la búsqueda no dio lo que se esperaba.
 *
 * Un optimizador que devuelve una lista vacía sin decir nada es inservible: el
 * usuario no sabe si pidió algo imposible, si se pasó con un límite o si hay un
 * error. Este módulo convierte el estado interno del filtrado en frases que se
 * pueden leer y accionar: "de las 9 secciones de Métodos Numéricos, 6 tienen
 * clase el sábado y las otras 3 empiezan antes de las 09:00".
 */

import { formatearHora } from '../dominio/tiempo';
import { motivosDeRechazo, varianteEsViable, type MotivoDeRechazo, type Restricciones } from '../dominio/restricciones';
import { minutosFueraDeFranja } from '../dominio/metricas';
import type { Variante } from '../dominio/tipos';
import type { AvisoDeFranja, CursoDescartado, RolDeCurso } from './tipos';

/** Cómo se cuenta cada motivo cuando hay que redactarlo. */
type Conteo = Record<MotivoDeRechazo, number>;

function frasePorMotivo(
  motivo: MotivoDeRechazo,
  cuantas: number,
  total: number,
  restricciones: Restricciones,
): string {
  const cuantificador = cuantas === total ? 'todas sus' : `${cuantas} de sus`;
  const opciones = total === 1 ? 'única opción' : 'opciones';

  switch (motivo) {
    case 'sabado':
      return `${cuantificador} ${opciones} tienen clase el sábado`;
    case 'muy-temprano':
      return `${cuantificador} ${opciones} empiezan antes de las ${formatearHora(restricciones.horaMinima)}`;
    case 'muy-tarde':
      return `${cuantificador} ${opciones} terminan después de las ${formatearHora(restricciones.horaMaxima)}`;
    case 'ventana-bloqueada':
      return `${cuantificador} ${opciones} caen dentro de una franja que bloqueaste`;
  }
}

/**
 * Lista los cursos que ninguna regla dura deja pasar, con el motivo redactado.
 * Solo aparecen los que se quedaron sin ninguna opción viable: si a un curso le
 * sobrevive aunque sea una sección, no hay nada que explicar.
 */
export function describirDescartes(
  roles: Record<string, RolDeCurso>,
  variantesPorCurso: ReadonlyMap<string, Variante[]>,
  nombresDeCurso: ReadonlyMap<string, string>,
  restricciones: Restricciones,
): CursoDescartado[] {
  const descartados: CursoDescartado[] = [];

  for (const codigo of Object.keys(roles)) {
    const variantes = variantesPorCurso.get(codigo) ?? [];
    if (variantes.length === 0) continue;
    if (variantes.some((variante) => varianteEsViable(variante, restricciones))) continue;

    const conteo: Conteo = { sabado: 0, 'muy-temprano': 0, 'muy-tarde': 0, 'ventana-bloqueada': 0 };
    for (const variante of variantes) {
      for (const motivo of motivosDeRechazo(variante, restricciones)) conteo[motivo]++;
    }

    const motivos = (Object.keys(conteo) as MotivoDeRechazo[])
      .filter((motivo) => conteo[motivo] > 0)
      .sort((a, b) => conteo[b] - conteo[a])
      .map((motivo) => frasePorMotivo(motivo, conteo[motivo], variantes.length, restricciones));

    descartados.push({
      codigo,
      nombre: nombresDeCurso.get(codigo) ?? codigo,
      variantesTotales: variantes.length,
      motivos,
    });
  }

  return descartados;
}

/**
 * Cursos que sí caben en el horario pero cuyas secciones no encajan en la franja
 * preferida.
 *
 * Es información, no un descarte: la franja es una preferencia y estos cursos
 * siguen entrando en los resultados. El aviso existe para que nadie se sorprenda
 * de pedir "prefiero mañana" y ver una clase de las ocho de la noche, cuando la
 * verdad es que ese curso simplemente no se dicta por la mañana.
 */
export function detectarAvisosDeFranja(
  roles: Record<string, RolDeCurso>,
  variantesViables: ReadonlyMap<string, Variante[]>,
  nombresDeCurso: ReadonlyMap<string, string>,
  franja: { inicio: number; fin: number },
): AvisoDeFranja[] {
  const avisos: AvisoDeFranja[] = [];

  for (const codigo of Object.keys(roles)) {
    const variantes = variantesViables.get(codigo) ?? [];
    if (variantes.length === 0) continue;

    // Basta con que una sola sección quepa entera en la franja para que no haya
    // nada que avisar: el motor puede elegir esa.
    const algunaCabe = variantes.some((variante) => minutosFueraDeFranja(variante.sesiones, franja) === 0);
    if (algunaCabe) continue;

    const mejor = variantes.reduce((mejorHastaAhora, variante) =>
      minutosFueraDeFranja(variante.sesiones, franja) < minutosFueraDeFranja(mejorHastaAhora.sesiones, franja)
        ? variante
        : mejorHastaAhora,
    );

    const horaMasTemprana = Math.min(...variantes.map((variante) => variante.inicioMasTemprano));
    const horaMasTardia = Math.max(...variantes.map((variante) => variante.finMasTardio));

    avisos.push({
      codigo,
      nombre: nombresDeCurso.get(codigo) ?? codigo,
      detalle:
        variantes.length === 1
          ? `Su única sección va de ${formatearHora(mejor.inicioMasTemprano)} a ${formatearHora(mejor.finMasTardio)}.`
          : `Sus ${variantes.length} opciones se reparten entre las ${formatearHora(horaMasTemprana)} y las ${formatearHora(horaMasTardia)}, y ninguna cabe entera en tu franja.`,
    });
  }

  return avisos;
}
