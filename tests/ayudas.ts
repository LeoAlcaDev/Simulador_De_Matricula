/**
 * Constructores cortos para armar datos de prueba.
 *
 * Sin ellos cada test empieza con treinta líneas de objetos anidados y lo que
 * realmente se está comprobando queda enterrado. Con ellos, un curso con dos
 * secciones cabe en dos líneas y el test se lee como lo que afirma.
 */

import type { Curso, Dia, Grupo, Modalidad, Seccion, Sesion, TipoGrupo } from '../src/dominio/tipos';
import { leerHora } from '../src/dominio/tiempo';

/** "08:30" → 510. Falla ruidosamente si el test escribió mal una hora. */
export function hora(texto: string): number {
  const minutos = leerHora(texto);
  if (minutos === null) throw new Error(`Hora inválida en el test: "${texto}"`);
  return minutos;
}

/** sesion(1, '11:00', '13:00') → martes de 11 a 13. */
export function sesion(dia: Dia, desde: string, hasta: string, aula = 'A101'): Sesion {
  return { dia, inicio: hora(desde), fin: hora(hasta), aula };
}

export function grupo(nombre: string, sesiones: Sesion[], extras: Partial<Grupo> = {}): Grupo {
  const tipo: TipoGrupo = nombre.toLowerCase().startsWith('laboratorio') ? 'laboratorio' : 'teoria';
  const modalidad: Modalidad = 'presencial';

  return {
    nombre,
    tipo,
    modalidad,
    frecuencia: 'general',
    vacantes: 30,
    matriculados: 0,
    docentes: ['Docente de prueba'],
    sesiones,
    ...extras,
  };
}

/** Una sección donde cada bloque recibido es un grupo de opciones excluyentes. */
export function seccion(numero: string, bloques: Grupo[][]): Seccion {
  return {
    numero,
    bloques: bloques.map((opciones, indice) => ({
      clave: `bloque-${indice}`,
      opciones,
    })),
  };
}

export function curso(codigo: string, secciones: Seccion[], nombre = `Curso ${codigo}`): Curso {
  return { codigo, nombre, secciones };
}
