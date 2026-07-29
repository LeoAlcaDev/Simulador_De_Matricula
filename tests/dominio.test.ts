import { describe, expect, it } from 'vitest';

import { listarChoques, seSuperponen, tramosOcupadosPorDia } from '../src/dominio/colisiones';
import { calcularMetricas, minutosFueraDeFranja } from '../src/dominio/metricas';
import { construirVariantes, etiquetaCorta } from '../src/dominio/variantes';
import {
  RESTRICCIONES_LIBRES,
  motivoDeRechazoDelHorario,
  motivosDeRechazo,
  respetaDescanso,
  varianteEsViable,
} from '../src/dominio/restricciones';
import { formatearDuracion, formatearHora, leerHora } from '../src/dominio/tiempo';
import { coincideBusqueda, normalizarTexto } from '../src/dominio/texto';
import { curso, grupo, hora, seccion, sesion } from './ayudas';

describe('normalización de texto', () => {
  it('quita tildes y baja a minúsculas', () => {
    expect(normalizarTexto('Interacción Humano Computador')).toBe('interaccion humano computador');
    expect(normalizarTexto('TEORÍA')).toBe('teoria');
    expect(normalizarTexto('Perú: Temas de la sociedad')).toBe('peru: temas de la sociedad');
  });

  it('trata la ñ como n para que el buscador acepte ambas formas', () => {
    expect(normalizarTexto('Diseño')).toBe(normalizarTexto('diseno'));
  });

  it('colapsa los espacios de más y recorta los extremos', () => {
    expect(normalizarTexto('  Cloud   Computing  ')).toBe('cloud computing');
  });
});

describe('coincidencia de búsqueda', () => {
  const materia = normalizarTexto('CS2023 Algoritmos y Estructuras de Datos');

  it('encuentra sin escribir las tildes', () => {
    expect(coincideBusqueda(normalizarTexto('Interacción Humano Computador'), 'interaccion')).toBe(true);
    expect(coincideBusqueda(normalizarTexto('Métodos Numéricos'), 'metodos')).toBe(true);
  });

  it('encuentra aunque se escriba con tildes', () => {
    expect(coincideBusqueda(normalizarTexto('Metodos Numericos'), 'Métodos')).toBe(true);
  });

  it('acepta palabras sueltas y en cualquier orden', () => {
    expect(coincideBusqueda(materia, 'estructuras algoritmos')).toBe(true);
    expect(coincideBusqueda(materia, 'datos')).toBe(true);
  });

  it('exige que aparezcan todas las palabras', () => {
    expect(coincideBusqueda(materia, 'algoritmos cloud')).toBe(false);
  });

  it('también busca por código', () => {
    expect(coincideBusqueda(materia, 'cs2023')).toBe(true);
    expect(coincideBusqueda(materia, 'CS2023')).toBe(true);
  });

  it('con la búsqueda vacía no filtra nada', () => {
    expect(coincideBusqueda(materia, '   ')).toBe(true);
  });
});

describe('formato de horas', () => {
  it('convierte minutos a hora legible y vuelta', () => {
    expect(formatearHora(510)).toBe('08:30');
    expect(formatearHora(7 * 60)).toBe('07:00');
    expect(leerHora('08:30')).toBe(510);
    expect(leerHora('7:00')).toBe(420);
  });

  it('rechaza horas imposibles', () => {
    expect(leerHora('25:00')).toBeNull();
    expect(leerHora('08:75')).toBeNull();
    expect(leerHora('mañana')).toBeNull();
  });

  it('omite el decimal cuando la duración es exacta', () => {
    expect(formatearDuracion(120)).toBe('2 h');
    expect(formatearDuracion(90)).toBe('1.5 h');
  });
});

describe('superposición de sesiones', () => {
  it('detecta el cruce dentro del mismo día', () => {
    expect(seSuperponen(sesion(0, '08:00', '10:00'), sesion(0, '09:00', '11:00'))).toBe(true);
  });

  it('no considera choque dos clases seguidas que se tocan en el borde', () => {
    expect(seSuperponen(sesion(0, '08:00', '10:00'), sesion(0, '10:00', '12:00'))).toBe(false);
  });

  it('ignora sesiones de días distintos', () => {
    expect(seSuperponen(sesion(0, '08:00', '10:00'), sesion(1, '08:00', '10:00'))).toBe(false);
  });

  it('deja convivir dos grupos que van en semanas alternas', () => {
    const semanaA = { ...sesion(0, '09:00', '13:00'), frecuencia: 'A' as const };
    const semanaB = { ...sesion(0, '09:00', '13:00'), frecuencia: 'B' as const };
    const todasLasSemanas = { ...sesion(0, '09:00', '13:00'), frecuencia: 'general' as const };

    expect(seSuperponen(semanaA, semanaB)).toBe(false);
    expect(seSuperponen(semanaA, todasLasSemanas)).toBe(true);
  });
});

describe('tramos ocupados', () => {
  it('fusiona las clases pegadas en un solo tramo', () => {
    const tramos = tramosOcupadosPorDia([
      sesion(0, '08:00', '10:00'),
      sesion(0, '10:00', '12:00'),
      sesion(0, '15:00', '17:00'),
    ]);

    expect(tramos.get(0)).toEqual([
      { inicio: hora('08:00'), fin: hora('12:00') },
      { inicio: hora('15:00'), fin: hora('17:00') },
    ]);
  });

  it('fusiona también las que se superponen parcialmente', () => {
    const tramos = tramosOcupadosPorDia([sesion(2, '08:00', '11:00'), sesion(2, '10:00', '12:00')]);
    expect(tramos.get(2)).toEqual([{ inicio: hora('08:00'), fin: hora('12:00') }]);
  });
});

describe('métricas del horario', () => {
  it('resume un horario de dos días con un hueco', () => {
    const metricas = calcularMetricas([
      sesion(0, '08:00', '10:00'),
      sesion(0, '13:00', '15:00'),
      sesion(3, '09:00', '11:00'),
    ]);

    expect(metricas.diasConClase).toEqual([0, 3]);
    expect(metricas.diasLibres).toBe(4);
    expect(metricas.minutosDeClase).toBe(360);
    expect(metricas.minutosMuertos).toBe(180);
    expect(metricas.minutosMuertosPeorDia).toBe(180);
    expect(metricas.minutosEnCampus).toBe(420 + 120);
    expect(metricas.inicioMasTemprano).toBe(hora('08:00'));
    expect(metricas.finMasTardio).toBe(hora('15:00'));
    expect(metricas.tieneSabado).toBe(false);
  });

  it('devuelve valores neutros cuando no hay ninguna clase', () => {
    const metricas = calcularMetricas([]);
    expect(metricas.diasLibres).toBe(6);
    expect(metricas.inicioMasTemprano).toBeNull();
    expect(metricas.minutosMuertos).toBe(0);
  });

  it('separa el peor día del total de la semana', () => {
    const metricas = calcularMetricas([
      sesion(0, '08:00', '09:00'),
      sesion(0, '10:00', '11:00'),
      sesion(1, '08:00', '09:00'),
      sesion(1, '13:00', '14:00'),
    ]);

    expect(metricas.minutosMuertos).toBe(60 + 240);
    expect(metricas.minutosMuertosPeorDia).toBe(240);
  });
});

describe('minutos fuera de la franja preferida', () => {
  const manana = { inicio: hora('07:00'), fin: hora('14:00') };

  it('no cuenta nada cuando la clase cabe entera', () => {
    expect(minutosFueraDeFranja([sesion(0, '08:00', '10:00')], manana)).toBe(0);
  });

  it('cuenta solo la parte que se sale', () => {
    expect(minutosFueraDeFranja([sesion(0, '13:00', '15:00')], manana)).toBe(60);
  });

  it('cuenta la clase completa si está totalmente fuera', () => {
    expect(minutosFueraDeFranja([sesion(0, '18:00', '20:00')], manana)).toBe(120);
  });
});

describe('construcción de variantes', () => {
  const teoria = grupo('TEORÍA 1', [sesion(0, '08:00', '10:00')]);
  const laboratorioA = grupo('LABORATORIO 11', [sesion(1, '11:00', '13:00')], { vacantes: 20 });
  const laboratorioB = grupo('LABORATORIO 12', [sesion(5, '08:00', '10:00')], { vacantes: 12 });

  const materia = curso('CS9999', [seccion('1', [[teoria], [laboratorioA, laboratorioB]])]);

  it('genera una variante por cada combinación de opciones', () => {
    const variantes = construirVariantes(materia);
    expect(variantes).toHaveLength(2);
    expect(variantes.map((variante) => variante.id)).toEqual([
      'CS9999|1|TEORÍA 1+LABORATORIO 11',
      'CS9999|1|TEORÍA 1+LABORATORIO 12',
    ]);
  });

  it('calcula los datos derivados de cada variante', () => {
    const [conLaboratorioA, conLaboratorioB] = construirVariantes(materia);

    expect(conLaboratorioA?.minutosDeClase).toBe(240);
    expect(conLaboratorioA?.tieneSabado).toBe(false);
    expect(conLaboratorioA?.vacantesMinimas).toBe(20);

    expect(conLaboratorioB?.tieneSabado).toBe(true);
    expect(conLaboratorioB?.vacantesMinimas).toBe(12);
  });

  it('solo nombra en la etiqueta los grupos que fueron una elección real', () => {
    const [primera] = construirVariantes(materia);
    expect(primera?.gruposElegidos).toEqual(['LABORATORIO 11']);
    expect(primera && etiquetaCorta(primera)).toBe('S1 · LAB 11');
  });

  it('reduce la etiqueta al número de sección cuando no había nada que elegir', () => {
    const sinAlternativas = curso('CS0001', [seccion('3', [[teoria]])]);
    const [unica] = construirVariantes(sinAlternativas);
    expect(unica && etiquetaCorta(unica)).toBe('S3');
  });
});

describe('choques dentro de un horario armado', () => {
  it('encuentra el par culpable y lo describe', () => {
    const [primera] = construirVariantes(curso('AAA', [seccion('1', [[grupo('TEORÍA 1', [sesion(0, '08:00', '10:00')])]])]));
    const [segunda] = construirVariantes(curso('BBB', [seccion('1', [[grupo('TEORÍA 1', [sesion(0, '09:00', '11:00')])]])]));

    const choques = listarChoques([...(primera?.sesiones ?? []), ...(segunda?.sesiones ?? [])]);

    expect(choques).toHaveLength(1);
    expect(choques[0]?.primera.codigoCurso).toBe('AAA');
    expect(choques[0]?.segunda.codigoCurso).toBe('BBB');
  });

  it('no marca como choque dos sesiones del mismo curso', () => {
    const [variante] = construirVariantes(
      curso('AAA', [seccion('1', [[grupo('TEORÍA 1', [sesion(0, '08:00', '10:00'), sesion(0, '09:00', '11:00')])]])]),
    );

    expect(listarChoques(variante?.sesiones ?? [])).toHaveLength(0);
  });
});

describe('restricciones sobre una variante', () => {
  const [temprana] = construirVariantes(
    curso('AAA', [seccion('1', [[grupo('TEORÍA 1', [sesion(0, '07:00', '09:00')])]])]),
  );
  const [sabatina] = construirVariantes(
    curso('BBB', [seccion('1', [[grupo('TEORÍA 1', [sesion(5, '10:00', '12:00')])]])]),
  );

  it('descarta lo que empieza antes del límite', () => {
    const restricciones = { ...RESTRICCIONES_LIBRES, horaMinima: hora('09:00') };
    expect(temprana && varianteEsViable(temprana, restricciones)).toBe(false);
    expect(temprana && motivosDeRechazo(temprana, restricciones)).toEqual(['muy-temprano']);
  });

  it('descarta el sábado cuando se pide sin sábado', () => {
    const restricciones = { ...RESTRICCIONES_LIBRES, sinSabado: true };
    expect(sabatina && varianteEsViable(sabatina, restricciones)).toBe(false);
  });

  it('descarta lo que cae dentro de una franja bloqueada', () => {
    const restricciones = {
      ...RESTRICCIONES_LIBRES,
      ventanasBloqueadas: [
        { id: 'trabajo', dias: [0 as const], inicio: hora('08:00'), fin: hora('10:00'), etiqueta: 'trabajo' },
      ],
    };

    expect(temprana && varianteEsViable(temprana, restricciones)).toBe(false);
    expect(temprana && motivosDeRechazo(temprana, restricciones)).toContain('ventana-bloqueada');
  });

  it('deja pasar lo que respeta una franja bloqueada de otro día', () => {
    const restricciones = {
      ...RESTRICCIONES_LIBRES,
      ventanasBloqueadas: [
        { id: 'trabajo', dias: [3 as const], inicio: hora('08:00'), fin: hora('10:00'), etiqueta: 'trabajo' },
      ],
    };

    expect(temprana && varianteEsViable(temprana, restricciones)).toBe(true);
  });

  it('acumula todos los motivos de rechazo, no solo el primero', () => {
    const restricciones = { ...RESTRICCIONES_LIBRES, sinSabado: true, horaMaxima: hora('11:00') };
    expect(sabatina && motivosDeRechazo(sabatina, restricciones)).toEqual(['sabado', 'muy-tarde']);
  });
});

describe('descanso flexible', () => {
  const almuerzo = { minutos: 60, inicio: hora('12:00'), fin: hora('15:00') };

  it('acepta el día que deja una hora libre dentro del rango', () => {
    const tramos = tramosOcupadosPorDia([sesion(0, '08:00', '12:00'), sesion(0, '13:00', '17:00')]);
    expect(respetaDescanso(tramos, almuerzo)).toBe(true);
  });

  it('rechaza el día donde el mayor rato libre se queda corto', () => {
    const tramos = tramosOcupadosPorDia([sesion(0, '10:00', '13:00'), sesion(0, '13:30', '16:00')]);
    expect(respetaDescanso(tramos, almuerzo)).toBe(false);
  });

  it('cuenta como libre el tiempo posterior a la última clase del día', () => {
    const tramos = tramosOcupadosPorDia([sesion(0, '08:00', '11:00')]);
    expect(respetaDescanso(tramos, almuerzo)).toBe(true);
  });

  it('exige el descanso en todos los días con clase, no solo en uno', () => {
    const tramos = tramosOcupadosPorDia([
      sesion(0, '08:00', '11:00'),
      sesion(1, '11:00', '14:30'),
      sesion(1, '14:45', '18:00'),
    ]);
    expect(respetaDescanso(tramos, almuerzo)).toBe(false);
  });
});

describe('restricciones sobre el horario completo', () => {
  const sesiones = [
    sesion(0, '08:00', '10:00'),
    sesion(0, '14:00', '16:00'),
    sesion(1, '08:00', '10:00'),
    sesion(2, '08:00', '10:00'),
  ];
  const metricas = calcularMetricas(sesiones);

  it('rechaza por exceso de días en campus', () => {
    const restricciones = { ...RESTRICCIONES_LIBRES, maximoDiasEnCampus: 2 };
    expect(motivoDeRechazoDelHorario(metricas, restricciones)).toBe('demasiados-dias');
  });

  it('rechaza por horas muertas en un solo día', () => {
    const restricciones = { ...RESTRICCIONES_LIBRES, maximoMinutosMuertosPorDia: 120 };
    expect(motivoDeRechazoDelHorario(metricas, restricciones)).toBe('horas-muertas-en-un-dia');
  });

  it('rechaza por horas muertas acumuladas en la semana', () => {
    const restricciones = { ...RESTRICCIONES_LIBRES, maximoMinutosMuertosPorSemana: 60 };
    expect(motivoDeRechazoDelHorario(metricas, restricciones)).toBe('horas-muertas-en-la-semana');
  });

  it('acepta el horario cuando todos los topes se cumplen', () => {
    const restricciones = {
      ...RESTRICCIONES_LIBRES,
      maximoDiasEnCampus: 3,
      maximoMinutosMuertosPorDia: 300,
      maximoMinutosMuertosPorSemana: 300,
    };
    expect(motivoDeRechazoDelHorario(metricas, restricciones)).toBeNull();
  });
});
