import { describe, expect, it } from 'vitest';

import { RESTRICCIONES_LIBRES } from '../src/dominio/restricciones';
import { construirVariantes } from '../src/dominio/variantes';
import type { Curso, Variante } from '../src/dominio/tipos';
import { franjaEfectiva, notaRelativa } from '../src/optimizador/costo';
import { combinaciones, optimizar } from '../src/optimizador/motor';
import type { PeticionDeOptimizacion, Preferencias } from '../src/optimizador/tipos';
import { curso, grupo, hora, seccion, sesion } from './ayudas';

/** Curso de una sola sección con un único horario: el caso más simple posible. */
function cursoSimple(codigo: string, dia: 0 | 1 | 2 | 3 | 4 | 5, desde: string, hasta: string): Curso {
  return curso(codigo, [seccion('1', [[grupo('TEORÍA 1', [sesion(dia, desde, hasta)])]])]);
}

/** Prepara los mapas que el motor espera a partir de una lista de cursos. */
function prepararCatalogo(cursos: Curso[]): {
  variantesPorCurso: Map<string, Variante[]>;
  nombresDeCurso: Map<string, string>;
} {
  const variantesPorCurso = new Map<string, Variante[]>();
  const nombresDeCurso = new Map<string, string>();

  for (const materia of cursos) {
    variantesPorCurso.set(materia.codigo, construirVariantes(materia));
    nombresDeCurso.set(materia.codigo, materia.nombre);
  }

  return { variantesPorCurso, nombresDeCurso };
}

const SIN_PREFERENCIAS: Preferencias = { franja: 'indiferente', huecos: 'indiferente' };

function peticion(parcial: Partial<PeticionDeOptimizacion>): PeticionDeOptimizacion {
  return {
    roles: {},
    cantidadDePrincipales: 1,
    relleno: { cantidad: 0, modo: 'hasta' },
    restricciones: RESTRICCIONES_LIBRES,
    preferencias: SIN_PREFERENCIAS,
    maximoDeResultados: 20,
    ...parcial,
  };
}

describe('combinaciones', () => {
  it('genera todos los subconjuntos del tamaño pedido', () => {
    expect(combinaciones(['a', 'b', 'c'], 2)).toEqual([
      ['a', 'b'],
      ['a', 'c'],
      ['b', 'c'],
    ]);
  });

  it('devuelve el conjunto vacío cuando se piden cero elementos', () => {
    expect(combinaciones(['a', 'b'], 0)).toEqual([[]]);
  });

  it('devuelve nada cuando se piden más elementos de los que hay', () => {
    expect(combinaciones(['a'], 3)).toEqual([]);
  });
});

describe('franja efectiva', () => {
  it('recorta la mañana según el límite de hora mínima', () => {
    const restricciones = { ...RESTRICCIONES_LIBRES, horaMinima: hora('09:00') };
    expect(franjaEfectiva('manana', restricciones)).toEqual({ inicio: hora('09:00'), fin: hora('14:00') });
  });

  it('desaparece cuando los límites duros la dejan sin ancho', () => {
    const restricciones = { ...RESTRICCIONES_LIBRES, horaMinima: hora('15:00') };
    expect(franjaEfectiva('manana', restricciones)).toBeNull();
  });

  it('no aplica cuando no hay preferencia', () => {
    expect(franjaEfectiva('indiferente', RESTRICCIONES_LIBRES)).toBeNull();
  });
});

describe('búsqueda de horarios', () => {
  it('encuentra el horario cuando los cursos no chocan', () => {
    const catalogo = prepararCatalogo([
      cursoSimple('AAA', 0, '08:00', '10:00'),
      cursoSimple('BBB', 1, '08:00', '10:00'),
    ]);

    const resultado = optimizar(
      catalogo.variantesPorCurso,
      catalogo.nombresDeCurso,
      peticion({ roles: { AAA: 'obligatorio', BBB: 'obligatorio' }, cantidadDePrincipales: 2 }),
    );

    expect(resultado.horarios).toHaveLength(1);
    expect(resultado.horarios[0]?.variantes.map((variante) => variante.codigoCurso).sort()).toEqual(['AAA', 'BBB']);
  });

  it('no devuelve nada si dos obligatorios se pisan', () => {
    const catalogo = prepararCatalogo([
      cursoSimple('AAA', 0, '08:00', '10:00'),
      cursoSimple('BBB', 0, '09:00', '11:00'),
    ]);

    const resultado = optimizar(
      catalogo.variantesPorCurso,
      catalogo.nombresDeCurso,
      peticion({ roles: { AAA: 'obligatorio', BBB: 'obligatorio' }, cantidadDePrincipales: 2 }),
    );

    expect(resultado.horarios).toHaveLength(0);
    expect(resultado.totalEncontrados).toBe(0);
  });

  it('elige entre los opcionales el que mejor encaja', () => {
    // El obligatorio ocupa el lunes por la mañana. De los dos opcionales, uno
    // choca de frente y el otro cabe: la búsqueda tiene una sola salida.
    const catalogo = prepararCatalogo([
      cursoSimple('FIJO', 0, '08:00', '10:00'),
      cursoSimple('CHOCA', 0, '09:00', '11:00'),
      cursoSimple('CABE', 0, '10:00', '12:00'),
    ]);

    const resultado = optimizar(
      catalogo.variantesPorCurso,
      catalogo.nombresDeCurso,
      peticion({
        roles: { FIJO: 'obligatorio', CHOCA: 'opcional', CABE: 'opcional' },
        cantidadDePrincipales: 2,
      }),
    );

    expect(resultado.horarios).toHaveLength(1);
    expect(resultado.horarios[0]?.variantes.map((variante) => variante.codigoCurso).sort()).toEqual(['CABE', 'FIJO']);
  });

  it('respeta el modo "hasta" del relleno devolviendo también horarios sin él', () => {
    const catalogo = prepararCatalogo([cursoSimple('FIJO', 0, '08:00', '10:00'), cursoSimple('EXTRA', 2, '08:00', '10:00')]);

    const resultado = optimizar(
      catalogo.variantesPorCurso,
      catalogo.nombresDeCurso,
      peticion({
        roles: { FIJO: 'obligatorio', EXTRA: 'relleno' },
        cantidadDePrincipales: 1,
        relleno: { cantidad: 1, modo: 'hasta' },
      }),
    );

    const tamanos = resultado.horarios.map((horario) => horario.variantes.length).sort();
    expect(tamanos).toEqual([1, 2]);
  });

  it('exige el relleno cuando el modo es exacto', () => {
    const catalogo = prepararCatalogo([cursoSimple('FIJO', 0, '08:00', '10:00'), cursoSimple('EXTRA', 2, '08:00', '10:00')]);

    const resultado = optimizar(
      catalogo.variantesPorCurso,
      catalogo.nombresDeCurso,
      peticion({
        roles: { FIJO: 'obligatorio', EXTRA: 'relleno' },
        cantidadDePrincipales: 1,
        relleno: { cantidad: 1, modo: 'exacto' },
      }),
    );

    expect(resultado.horarios.every((horario) => horario.variantes.length === 2)).toBe(true);
  });
});

describe('preferencias', () => {
  const catalogoDeFranja = prepararCatalogo([
    cursoSimple('FIJO', 0, '08:00', '10:00'),
    curso('ELIGE', [
      seccion('1', [[grupo('TEORÍA 1', [sesion(1, '08:00', '10:00')])]]),
      seccion('2', [[grupo('TEORÍA 2', [sesion(1, '19:00', '21:00')])]]),
    ]),
  ]);

  it('pone primero la sección de mañana cuando se prefiere la mañana', () => {
    const resultado = optimizar(
      catalogoDeFranja.variantesPorCurso,
      catalogoDeFranja.nombresDeCurso,
      peticion({
        roles: { FIJO: 'obligatorio', ELIGE: 'obligatorio' },
        cantidadDePrincipales: 2,
        preferencias: { franja: 'manana', huecos: 'indiferente' },
      }),
    );

    const mejor = resultado.horarios[0]?.variantes.find((variante) => variante.codigoCurso === 'ELIGE');
    expect(mejor?.seccion).toBe('1');
  });

  it('pone primero la sección de tarde cuando se prefiere la tarde', () => {
    const resultado = optimizar(
      catalogoDeFranja.variantesPorCurso,
      catalogoDeFranja.nombresDeCurso,
      peticion({
        roles: { FIJO: 'obligatorio', ELIGE: 'obligatorio' },
        cantidadDePrincipales: 2,
        preferencias: { franja: 'tarde', huecos: 'indiferente' },
      }),
    );

    const mejor = resultado.horarios[0]?.variantes.find((variante) => variante.codigoCurso === 'ELIGE');
    expect(mejor?.seccion).toBe('2');
  });

  it('prefiere clases pegadas cuando se pide un horario compacto', () => {
    const catalogo = prepararCatalogo([
      cursoSimple('FIJO', 0, '08:00', '10:00'),
      curso('ELIGE', [
        seccion('1', [[grupo('TEORÍA 1', [sesion(0, '10:00', '12:00')])]]),
        seccion('2', [[grupo('TEORÍA 2', [sesion(0, '16:00', '18:00')])]]),
      ]),
    ]);

    const resultado = optimizar(
      catalogo.variantesPorCurso,
      catalogo.nombresDeCurso,
      peticion({
        roles: { FIJO: 'obligatorio', ELIGE: 'obligatorio' },
        cantidadDePrincipales: 2,
        preferencias: { franja: 'indiferente', huecos: 'compacto' },
      }),
    );

    expect(resultado.horarios[0]?.desglose.minutosMuertos).toBe(0);
  });

  it('prefiere dejar aire entre clases cuando se pide un horario holgado', () => {
    const catalogo = prepararCatalogo([
      cursoSimple('FIJO', 0, '08:00', '10:00'),
      curso('ELIGE', [
        seccion('1', [[grupo('TEORÍA 1', [sesion(0, '10:00', '12:00')])]]),
        seccion('2', [[grupo('TEORÍA 2', [sesion(0, '11:30', '13:30')])]]),
      ]),
    ]);

    const resultado = optimizar(
      catalogo.variantesPorCurso,
      catalogo.nombresDeCurso,
      peticion({
        roles: { FIJO: 'obligatorio', ELIGE: 'obligatorio' },
        cantidadDePrincipales: 2,
        preferencias: { franja: 'indiferente', huecos: 'holgado' },
      }),
    );

    expect(resultado.horarios[0]?.desglose.minutosMuertos).toBe(90);
  });
});

describe('restricciones aplicadas a la búsqueda', () => {
  it('descarta las secciones fuera del rango horario permitido', () => {
    const catalogo = prepararCatalogo([
      curso('ELIGE', [
        seccion('1', [[grupo('TEORÍA 1', [sesion(0, '07:00', '09:00')])]]),
        seccion('2', [[grupo('TEORÍA 2', [sesion(0, '10:00', '12:00')])]]),
      ]),
    ]);

    const resultado = optimizar(
      catalogo.variantesPorCurso,
      catalogo.nombresDeCurso,
      peticion({
        roles: { ELIGE: 'obligatorio' },
        cantidadDePrincipales: 1,
        restricciones: { ...RESTRICCIONES_LIBRES, horaMinima: hora('09:00') },
      }),
    );

    expect(resultado.horarios).toHaveLength(1);
    expect(resultado.horarios[0]?.variantes[0]?.seccion).toBe('2');
  });

  it('respeta el tope de horas muertas en un día', () => {
    const catalogo = prepararCatalogo([
      cursoSimple('FIJO', 0, '08:00', '10:00'),
      curso('ELIGE', [
        seccion('1', [[grupo('TEORÍA 1', [sesion(0, '16:00', '18:00')])]]),
        seccion('2', [[grupo('TEORÍA 2', [sesion(0, '11:00', '13:00')])]]),
      ]),
    ]);

    const resultado = optimizar(
      catalogo.variantesPorCurso,
      catalogo.nombresDeCurso,
      peticion({
        roles: { FIJO: 'obligatorio', ELIGE: 'obligatorio' },
        cantidadDePrincipales: 2,
        restricciones: { ...RESTRICCIONES_LIBRES, maximoMinutosMuertosPorDia: 60 },
      }),
    );

    expect(resultado.horarios).toHaveLength(1);
    expect(resultado.horarios[0]?.variantes.find((v) => v.codigoCurso === 'ELIGE')?.seccion).toBe('2');
  });

  it('exige el descanso flexible en todos los días con clase', () => {
    const catalogo = prepararCatalogo([
      cursoSimple('FIJO', 0, '10:00', '13:00'),
      curso('ELIGE', [
        // Esta sección deja solo media hora al mediodía.
        seccion('1', [[grupo('TEORÍA 1', [sesion(0, '13:30', '16:00')])]]),
        // Esta deja la hora completa.
        seccion('2', [[grupo('TEORÍA 2', [sesion(0, '14:00', '16:00')])]]),
      ]),
    ]);

    const resultado = optimizar(
      catalogo.variantesPorCurso,
      catalogo.nombresDeCurso,
      peticion({
        roles: { FIJO: 'obligatorio', ELIGE: 'obligatorio' },
        cantidadDePrincipales: 2,
        restricciones: {
          ...RESTRICCIONES_LIBRES,
          descanso: { minutos: 60, inicio: hora('12:00'), fin: hora('15:00') },
        },
      }),
    );

    expect(resultado.horarios).toHaveLength(1);
    expect(resultado.horarios[0]?.variantes.find((v) => v.codigoCurso === 'ELIGE')?.seccion).toBe('2');
  });
});

describe('explicaciones cuando no hay resultados', () => {
  it('nombra el curso descartado y el motivo', () => {
    const catalogo = prepararCatalogo([cursoSimple('MADRUGA', 0, '07:00', '09:00')]);

    const resultado = optimizar(
      catalogo.variantesPorCurso,
      catalogo.nombresDeCurso,
      peticion({
        roles: { MADRUGA: 'obligatorio' },
        cantidadDePrincipales: 1,
        restricciones: { ...RESTRICCIONES_LIBRES, horaMinima: hora('09:00') },
      }),
    );

    expect(resultado.horarios).toHaveLength(0);
    expect(resultado.descartados[0]?.codigo).toBe('MADRUGA');
    expect(resultado.descartados[0]?.motivos[0]).toContain('09:00');
  });

  it('avisa del curso que no cabe en la franja preferida sin excluirlo', () => {
    const catalogo = prepararCatalogo([cursoSimple('NOCTURNO', 0, '20:00', '22:00')]);

    const resultado = optimizar(
      catalogo.variantesPorCurso,
      catalogo.nombresDeCurso,
      peticion({
        roles: { NOCTURNO: 'obligatorio' },
        cantidadDePrincipales: 1,
        preferencias: { franja: 'manana', huecos: 'indiferente' },
      }),
    );

    expect(resultado.horarios).toHaveLength(1);
    expect(resultado.avisosDeFranja[0]?.codigo).toBe('NOCTURNO');
  });

  it('rechaza peticiones incoherentes con un mensaje entendible', () => {
    const catalogo = prepararCatalogo([cursoSimple('AAA', 0, '08:00', '10:00'), cursoSimple('BBB', 1, '08:00', '10:00')]);

    const resultado = optimizar(
      catalogo.variantesPorCurso,
      catalogo.nombresDeCurso,
      peticion({ roles: { AAA: 'obligatorio', BBB: 'obligatorio' }, cantidadDePrincipales: 1 }),
    );

    expect(resultado.error).toContain('obligatorios');
  });
});

describe('nota relativa', () => {
  it('da 100 al mejor y baja con el costo', () => {
    expect(notaRelativa(10, 10, 30)).toBe(100);
    expect(notaRelativa(30, 10, 30)).toBe(5);
    expect(notaRelativa(10, 10, 10)).toBe(100);
  });
});
