import { describe, expect, it } from 'vitest';

import { compararCursos, mejoresEn, resumirHorario, type HorarioComparable } from '../src/dominio/comparacion';
import { construirVariantes } from '../src/dominio/variantes';
import type { Variante } from '../src/dominio/tipos';
import { curso, grupo, seccion, sesion } from './ayudas';

/** Devuelve la variante número `indice` de un curso con varias secciones. */
function variantesDe(codigo: string, nombre: string, horarios: Array<[0 | 1 | 2 | 3 | 4 | 5, string, string]>): Variante[] {
  const secciones = horarios.map(([dia, desde, hasta], posicion) =>
    seccion(String(posicion + 1), [[grupo(`TEORÍA ${posicion + 1}`, [sesion(dia, desde, hasta)])]]),
  );
  return construirVariantes(curso(codigo, secciones, nombre));
}

function tomar(variantes: Variante[], indice: number): Variante {
  const variante = variantes[indice];
  if (!variante) throw new Error(`No existe la variante ${indice}`);
  return variante;
}

describe('resumen de un horario', () => {
  it('cuenta cursos, días y horas muertas', () => {
    const algoritmos = variantesDe('CS2023', 'Algoritmos', [[0, '08:00', '10:00']]);
    const cloud = variantesDe('CS2032', 'Cloud', [[0, '13:00', '15:00']]);

    const resumen = resumirHorario([tomar(algoritmos, 0), tomar(cloud, 0)]);

    expect(resumen.cursos).toBe(2);
    expect(resumen.diasConClase).toEqual([0]);
    expect(resumen.minutosDeClase).toBe(240);
    expect(resumen.minutosMuertos).toBe(180);
    expect(resumen.tieneSabado).toBe(false);
  });

  it('no se rompe con un horario vacío', () => {
    const resumen = resumirHorario([]);
    expect(resumen.cursos).toBe(0);
    expect(resumen.vacantesMinimas).toBe(0);
    expect(resumen.inicioMasTemprano).toBeNull();
  });
});

describe('comparación de cursos entre planes', () => {
  const algoritmos = variantesDe('CS2023', 'Algoritmos', [
    [0, '08:00', '10:00'],
    [1, '15:00', '17:00'],
  ]);
  const cloud = variantesDe('CS2032', 'Cloud', [[3, '18:00', '20:00']]);
  const teoria = variantesDe('CS2024', 'Teoría', [[4, '09:00', '11:00']]);

  const plan = (id: string, variantes: Variante[]): HorarioComparable => ({ id, nombre: id, variantes });

  it('marca el curso que cambia de sección', () => {
    const filas = compararCursos([
      plan('A', [tomar(algoritmos, 0), tomar(cloud, 0)]),
      plan('B', [tomar(algoritmos, 1), tomar(cloud, 0)]),
    ]);

    const fila = filas.find((f) => f.codigo === 'CS2023');
    expect(fila?.difiere).toBe(true);
    expect(fila?.seccionPorHorario).toEqual(['S1', 'S2']);
  });

  it('no marca el curso que ambos llevan igual', () => {
    const filas = compararCursos([
      plan('A', [tomar(algoritmos, 0), tomar(cloud, 0)]),
      plan('B', [tomar(algoritmos, 1), tomar(cloud, 0)]),
    ]);

    expect(filas.find((f) => f.codigo === 'CS2032')?.difiere).toBe(false);
  });

  it('trata como diferencia que un plan no lleve el curso', () => {
    const filas = compararCursos([
      plan('A', [tomar(algoritmos, 0), tomar(teoria, 0)]),
      plan('B', [tomar(algoritmos, 0)]),
    ]);

    const fila = filas.find((f) => f.codigo === 'CS2024');
    expect(fila?.difiere).toBe(true);
    expect(fila?.seccionPorHorario).toEqual(['S1', null]);
  });

  it('pone primero los cursos que difieren', () => {
    const filas = compararCursos([
      plan('A', [tomar(cloud, 0), tomar(algoritmos, 0)]),
      plan('B', [tomar(cloud, 0), tomar(algoritmos, 1)]),
    ]);

    expect(filas[0]?.codigo).toBe('CS2023');
    expect(filas[0]?.difiere).toBe(true);
    expect(filas[1]?.difiere).toBe(false);
  });

  it('con planes idénticos no señala ninguna diferencia', () => {
    const mismos = [tomar(algoritmos, 0), tomar(cloud, 0)];
    const filas = compararCursos([plan('A', mismos), plan('B', [...mismos])]);

    expect(filas.every((f) => !f.difiere)).toBe(true);
  });
});

describe('quién gana en cada métrica', () => {
  it('devuelve el índice del mejor cuando hay que minimizar', () => {
    expect(mejoresEn([5, 3, 8], 'menor')).toEqual([1]);
  });

  it('devuelve el índice del mejor cuando hay que maximizar', () => {
    expect(mejoresEn([5, 3, 8], 'mayor')).toEqual([2]);
  });

  it('devuelve a todos los empatados en el primer puesto', () => {
    expect(mejoresEn([3, 5, 3], 'menor')).toEqual([0, 2]);
  });

  it('no marca a nadie si todos empatan, porque esa fila no ayuda a decidir', () => {
    expect(mejoresEn([4, 4, 4], 'menor')).toEqual([]);
  });

  it('no marca nada cuando se compara un solo horario', () => {
    expect(mejoresEn([7], 'menor')).toEqual([]);
  });
});
