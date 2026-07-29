import { describe, expect, it } from 'vitest';

import { ErrorDeLectura, indiceDeColumna, leerXlsx } from '../src/datos/lectorXlsx';
import { ErrorDeFormato, catalogoDesdeFilas, leerHorario } from '../src/datos/normalizarCatalogo';
import { construirVariantes } from '../src/dominio/variantes';
import { ENCABEZADOS_DEL_PORTAL, construirXlsx } from './construirXlsx';
import { hora } from './ayudas';

/** Cabecera del reporte tal como llega: datos del alumno arriba y luego la tabla. */
function reporteDePrueba(filasDeDatos: string[][]): string[][] {
  return [
    ['Alumno', 'Nombre Apellido Del Alumno'],
    ['Programa', 'Pregrado'],
    ['Carrera', 'Ciencia de la Computación'],
    ['Periodo', '2026 - 2'],
    ['Turno de matrícula', '31/07/2026 03:30 pm'],
    [],
    [],
    ENCABEZADOS_DEL_PORTAL,
    ...filasDeDatos,
  ];
}

function filaDeSesion(
  codigo: string,
  nombre: string,
  seccion: string,
  grupo: string,
  horario: string,
  extras: { modalidad?: string; frecuencia?: string; aula?: string; vacantes?: string; docente?: string } = {},
): string[] {
  return [
    codigo,
    nombre,
    seccion,
    grupo,
    extras.modalidad ?? 'Presencial',
    horario,
    extras.frecuencia ?? 'Semana General',
    extras.aula ?? 'UTEC-BA A101',
    extras.vacantes ?? '30',
    '0',
    extras.docente ?? 'Apellido Apellido, Nombre',
    'docente@universidad.edu.pe',
  ];
}

describe('índice de columna', () => {
  it('traduce las letras de la hoja a posiciones', () => {
    expect(indiceDeColumna('A1')).toBe(0);
    expect(indiceDeColumna('L9')).toBe(11);
    expect(indiceDeColumna('AA100')).toBe(26);
    expect(indiceDeColumna('AB1')).toBe(27);
  });
});

describe('lectura de horarios', () => {
  it('interpreta el formato del portal', () => {
    expect(leerHorario('Mar. 15:00 - 17:00')).toEqual({ dia: 1, inicio: hora('15:00'), fin: hora('17:00') });
    expect(leerHorario('Lun. 07:00 - 09:00')).toEqual({ dia: 0, inicio: hora('07:00'), fin: hora('09:00') });
    expect(leerHorario('Sab. 08:00 - 12:00')).toEqual({ dia: 5, inicio: hora('08:00'), fin: hora('12:00') });
  });

  it('tolera tildes, el día completo y la falta de punto', () => {
    expect(leerHorario('Mié. 11:00 - 13:00')?.dia).toBe(2);
    expect(leerHorario('Miercoles 11:00 - 13:00')?.dia).toBe(2);
    expect(leerHorario('Jue 09:00 - 11:00')?.dia).toBe(3);
  });

  it('rechaza lo que no describe una clase', () => {
    expect(leerHorario('')).toBeNull();
    expect(leerHorario('Por definir')).toBeNull();
    expect(leerHorario('Dom. 09:00 - 11:00')).toBeNull();
    expect(leerHorario('Lun. 11:00 - 09:00')).toBeNull();
  });
});

describe('lector de xlsx', () => {
  it('recupera la tabla que se escribió', () => {
    const filas = leerXlsx(
      construirXlsx([
        ['Alumno', 'Alguien'],
        ['Código Curso', 'Curso'],
        ['CS2023', 'Algoritmos y Estructuras de Datos'],
      ]),
    );

    expect(filas[0]).toEqual(['Alumno', 'Alguien']);
    expect(filas[2]).toEqual(['CS2023', 'Algoritmos y Estructuras de Datos']);
  });

  it('también entiende los textos escritos dentro de la celda', () => {
    const filas = leerXlsx(construirXlsx([['Hola', 'Mundo']], { usarTextosEnLinea: true }));
    expect(filas[0]).toEqual(['Hola', 'Mundo']);
  });

  it('conserva la posición de las columnas vacías', () => {
    const filas = leerXlsx(construirXlsx([['A', '', 'C']]));
    expect(filas[0]).toEqual(['A', '', 'C']);
  });

  it('descodifica los caracteres escapados del XML', () => {
    const filas = leerXlsx(construirXlsx([['Economía & Gobernanza <2026>']]));
    expect(filas[0]?.[0]).toBe('Economía & Gobernanza <2026>');
  });

  it('avisa con un mensaje claro si el archivo no es un xlsx', () => {
    const basura = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(() => leerXlsx(basura)).toThrow(ErrorDeLectura);
  });
});

describe('normalización del catálogo', () => {
  it('agrupa las filas sueltas en cursos, secciones y grupos', () => {
    const filas = reporteDePrueba([
      filaDeSesion('CS2023', 'Algoritmos', '1', 'TEORÍA 1', 'Lun. 12:00 - 14:00'),
      filaDeSesion('CS2023', 'Algoritmos', '1', 'LABORATORIO 11', 'Mar. 11:00 - 13:00'),
      filaDeSesion('CS2023', 'Algoritmos', '1', 'LABORATORIO 11', 'Mie. 11:00 - 13:00'),
      filaDeSesion('CS2023', 'Algoritmos', '2', 'TEORÍA 2', 'Lun. 07:00 - 09:00'),
      filaDeSesion('CS2023', 'Algoritmos', '2', 'LABORATORIO 21', 'Mie. 07:00 - 09:00'),
    ]);

    const catalogo = catalogoDesdeFilas(filas, 'prueba');
    const materia = catalogo.cursos[0];

    expect(catalogo.periodo).toBe('2026 - 2');
    expect(catalogo.cursos).toHaveLength(1);
    expect(materia?.secciones).toHaveLength(2);

    const primeraSeccion = materia?.secciones[0];
    expect(primeraSeccion?.bloques.map((bloque) => bloque.clave)).toEqual(['teoria-base', 'laboratorio-alterno']);

    // Las dos filas del LABORATORIO 11 son un mismo grupo con dos sesiones.
    const laboratorio = primeraSeccion?.bloques[1]?.opciones[0];
    expect(laboratorio?.sesiones).toHaveLength(2);
  });

  it('reconoce los subgrupos de una clase magistral como alternativas excluyentes', () => {
    const filas = reporteDePrueba([
      filaDeSesion('GI3101', 'Finanzas', '1', 'TEORÍA 1', 'Mar. 07:00 - 08:00'),
      filaDeSesion('GI3101', 'Finanzas', '1', 'TEORÍA 145', 'Mie. 19:00 - 21:00'),
      filaDeSesion('GI3101', 'Finanzas', '1', 'TEORÍA 146', 'Jue. 15:00 - 17:00'),
    ]);

    const catalogo = catalogoDesdeFilas(filas, 'prueba');
    const seccion = catalogo.cursos[0]?.secciones[0];

    expect(seccion?.bloques.map((bloque) => bloque.clave)).toEqual(['teoria-base', 'teoria-alterno']);
    expect(seccion?.bloques[1]?.opciones).toHaveLength(2);

    // La magistral es obligatoria y se elige uno de los dos subgrupos: dos variantes.
    const curso = catalogo.cursos[0];
    expect(curso && construirVariantes(curso)).toHaveLength(2);
  });

  it('no arrastra el correo del docente al resultado', () => {
    const filas = reporteDePrueba([filaDeSesion('CS2023', 'Algoritmos', '1', 'TEORÍA 1', 'Lun. 12:00 - 14:00')]);
    const catalogo = catalogoDesdeFilas(filas, 'prueba');

    expect(JSON.stringify(catalogo)).not.toContain('@');
  });

  it('traduce modalidad, frecuencia y aula', () => {
    const filas = reporteDePrueba([
      filaDeSesion('DS3021', 'Análisis', '1', 'TEORÍA VIRTUAL 1', 'Lun. 18:00 - 20:00', {
        modalidad: 'Sincronico',
        frecuencia: 'Semana A',
        aula: 'UTEC-BA Virtual',
      }),
    ]);

    const grupo = catalogoDesdeFilas(filas, 'prueba').cursos[0]?.secciones[0]?.bloques[0]?.opciones[0];

    expect(grupo?.modalidad).toBe('virtual');
    expect(grupo?.frecuencia).toBe('A');
    expect(grupo?.tipo).toBe('teoria');
    expect(grupo?.sesiones[0]?.aula).toBe('Virtual');
  });

  it('encuentra los encabezados aunque cambie el alto de la cabecera', () => {
    const filas = [
      ['Reporte de horarios'],
      ['Periodo', '2027 - 1'],
      [],
      ENCABEZADOS_DEL_PORTAL,
      filaDeSesion('CS1000', 'Cálculo', '1', 'TEORÍA 1', 'Vie. 09:00 - 11:00'),
    ];

    const catalogo = catalogoDesdeFilas(filas, 'prueba');
    expect(catalogo.periodo).toBe('2027 - 1');
    expect(catalogo.cursos).toHaveLength(1);
  });

  it('se salta las filas sin horario legible en vez de romperse', () => {
    const filas = reporteDePrueba([
      filaDeSesion('CS2023', 'Algoritmos', '1', 'TEORÍA 1', 'Lun. 12:00 - 14:00'),
      filaDeSesion('CS2023', 'Algoritmos', '1', 'TEORÍA 1', 'Por definir'),
      ['', '', '', '', '', '', '', '', '', '', '', ''],
    ]);

    const grupo = catalogoDesdeFilas(filas, 'prueba').cursos[0]?.secciones[0]?.bloques[0]?.opciones[0];
    expect(grupo?.sesiones).toHaveLength(1);
  });

  it('explica qué columnas faltan cuando el archivo no es el reporte esperado', () => {
    const filas = [
      ['Nombre', 'Nota'],
      ['Alguien', '18'],
    ];

    expect(() => catalogoDesdeFilas(filas, 'prueba')).toThrow(ErrorDeFormato);
    expect(() => catalogoDesdeFilas(filas, 'prueba')).toThrow(/encabezados/i);
  });

  it('avisa cuando hay encabezados pero ninguna fila con horario', () => {
    const filas = reporteDePrueba([filaDeSesion('CS2023', 'Algoritmos', '1', 'TEORÍA 1', 'sin definir')]);
    expect(() => catalogoDesdeFilas(filas, 'prueba')).toThrow(/formato/i);
  });

  it('lee de punta a punta un xlsx generado como el del portal', () => {
    const archivo = construirXlsx(
      reporteDePrueba([
        filaDeSesion('CS2024', 'Teoría de la Computación', '1', 'TEORÍA 1', 'Jue. 17:00 - 19:00'),
        filaDeSesion('CS2024', 'Teoría de la Computación', '1', 'LABORATORIO 11', 'Vie. 15:00 - 17:00'),
      ]),
    );

    const catalogo = catalogoDesdeFilas(leerXlsx(archivo), 'archivo de prueba');

    expect(catalogo.cursos[0]?.nombre).toBe('Teoría de la Computación');
    expect(catalogo.origen).toBe('archivo de prueba');
    expect(catalogo.cursos[0] && construirVariantes(catalogo.cursos[0])).toHaveLength(1);
  });
});
