/**
 * De la tabla cruda del reporte al catálogo que entiende el simulador.
 *
 * El reporte del portal es una lista plana: cada fila es una sesión suelta.
 *
 *   CS2023 | Algoritmos... | 1 | LABORATORIO 11 | Presencial | Mar. 11:00 - 13:00 | ...
 *   CS2023 | Algoritmos... | 1 | LABORATORIO 11 | Presencial | Mie. 11:00 - 13:00 | ...
 *
 * Acá se reconstruye la jerarquía real que hay detrás: esas dos filas son el
 * mismo grupo con dos sesiones, ese grupo pertenece a la sección 1, y esa
 * sección pertenece al curso CS2023.
 *
 * El correo del docente se ignora deliberadamente y no llega a existir en
 * memoria en ningún momento. Es el único dato del reporte que es estrictamente
 * personal y el simulador no lo necesita para nada.
 */

import { esDiaValido, leerHora } from '../dominio/tiempo';
import type { BloqueDeEleccion, Catalogo, Curso, Dia, Frecuencia, Grupo, Modalidad, Seccion, Sesion, TipoGrupo } from '../dominio/tipos';

export class ErrorDeFormato extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = 'ErrorDeFormato';
  }
}

/** Cada columna que el simulador necesita, con las variantes de nombre aceptadas. */
const COLUMNAS_REQUERIDAS = {
  codigo: ['codigo curso', 'codigo del curso', 'codigo'],
  nombre: ['curso', 'nombre del curso'],
  seccion: ['seccion'],
  grupo: ['sesion grupo', 'grupo', 'sesion'],
  modalidad: ['modalidad'],
  horario: ['horario'],
} as const;

/** Columnas que enriquecen el resultado pero cuya ausencia no rompe nada. */
const COLUMNAS_OPCIONALES = {
  frecuencia: ['frecuencia'],
  ubicacion: ['ubicacion', 'aula', 'ambiente'],
  vacantes: ['vacantes'],
  matriculados: ['matriculados'],
  docente: ['docente', 'profesor'],
} as const;

type NombreDeColumna = keyof typeof COLUMNAS_REQUERIDAS | keyof typeof COLUMNAS_OPCIONALES;
type MapaDeColumnas = Partial<Record<NombreDeColumna, number>>;

/**
 * Quita tildes, espacios de más y mayúsculas para poder comparar textos sin
 * sorpresas. Descomponer en NFD separa la letra de su tilde y así "Sección" y
 * "SECCION" acaban siendo la misma cadena.
 */
function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

const DIAS_POR_ABREVIATURA: Record<string, Dia> = {
  lun: 0,
  mar: 1,
  mie: 2,
  jue: 3,
  vie: 4,
  sab: 5,
};

/**
 * "Mar. 15:00 - 17:00" → martes, de 900 a 1020 minutos.
 * Devuelve null si el texto no encaja, para poder saltarse la fila y seguir.
 */
export function leerHorario(texto: string): { dia: Dia; inicio: number; fin: number } | null {
  // El día puede venir como "Mar.", "Mar", "Mié." o "Miercoles": se captura la
  // palabra entera y luego se normaliza, en vez de intentar cubrir cada forma
  // en la propia expresión regular.
  const partes = /^\s*(\p{L}+)\.?\s+(\d{1,2}:\d{2})\s*[-–]\s*(\d{1,2}:\d{2})\s*$/u.exec(texto);
  if (!partes) return null;

  const dia = DIAS_POR_ABREVIATURA[normalizar(partes[1] ?? '').slice(0, 3)];
  const inicio = leerHora(partes[2] ?? '');
  const fin = leerHora(partes[3] ?? '');

  if (dia === undefined || inicio === null || fin === null) return null;
  if (!esDiaValido(dia) || fin <= inicio) return null;

  return { dia, inicio, fin };
}

function leerModalidad(texto: string): Modalidad {
  // El portal usa "Sincronico" para las clases por videollamada y "Presencial"
  // para las de campus. Cualquier cosa que no sea presencial se trata como
  // virtual, que es la lectura conservadora: como mucho se muestra un aula de más.
  return normalizar(texto).startsWith('presencial') ? 'presencial' : 'virtual';
}

function leerFrecuencia(texto: string): Frecuencia {
  const limpio = normalizar(texto);
  if (limpio === 'semana a') return 'A';
  if (limpio === 'semana b') return 'B';
  return 'general';
}

function leerTipoDeGrupo(nombreDelGrupo: string): TipoGrupo {
  return normalizar(nombreDelGrupo).startsWith('laboratorio') ? 'laboratorio' : 'teoria';
}

/** "UTEC-BA A1003" → "A1003". El prefijo del campus no aporta nada al horario. */
function leerAula(texto: string): string {
  const limpio = texto.trim();
  if (!limpio) return 'Por confirmar';

  const sinCampus = /^[A-Za-z]+-[A-Za-z]+\s+(.*)$/.exec(limpio);
  return (sinCampus?.[1] ?? limpio).trim();
}

function leerEntero(texto: string | undefined): number {
  const numero = Number.parseInt((texto ?? '').trim(), 10);
  return Number.isFinite(numero) ? numero : 0;
}

/**
 * Busca la fila de encabezados y anota en qué columna cayó cada dato.
 *
 * Se localiza por contenido y no por número de fila fijo porque el reporte trae
 * arriba un bloque de datos del alumno cuya altura puede cambiar entre ciclos.
 */
function ubicarColumnas(filas: readonly string[][]): { fila: number; columnas: MapaDeColumnas } {
  const todas = { ...COLUMNAS_REQUERIDAS, ...COLUMNAS_OPCIONALES };

  for (let indice = 0; indice < filas.length; indice++) {
    const fila = filas[indice];
    if (!fila) continue;

    const columnas: MapaDeColumnas = {};

    for (let columna = 0; columna < fila.length; columna++) {
      const encabezado = normalizar(fila[columna] ?? '');
      if (!encabezado) continue;

      for (const [nombre, alias] of Object.entries(todas) as Array<[NombreDeColumna, readonly string[]]>) {
        if (columnas[nombre] === undefined && alias.includes(encabezado)) {
          columnas[nombre] = columna;
        }
      }
    }

    const faltantes = Object.keys(COLUMNAS_REQUERIDAS).filter(
      (nombre) => columnas[nombre as NombreDeColumna] === undefined,
    );
    if (faltantes.length === 0) return { fila: indice, columnas };
  }

  throw new ErrorDeFormato(
    'No encontré la fila de encabezados. El archivo debe tener una fila con las columnas ' +
      '"Código Curso", "Curso", "Sección", "Sesión Grupo", "Modalidad" y "Horario".',
  );
}

/** El periodo aparece arriba del todo, en una fila con la etiqueta a la izquierda. */
function buscarPeriodo(filas: readonly string[][], hastaFila: number): string {
  for (let indice = 0; indice < hastaFila; indice++) {
    const fila = filas[indice];
    if (!fila) continue;

    for (let columna = 0; columna < fila.length - 1; columna++) {
      if (normalizar(fila[columna] ?? '') === 'periodo') {
        const valor = (fila[columna + 1] ?? '').trim();
        if (valor) return valor;
      }
    }
  }
  return 'Periodo sin identificar';
}

/** Una fila del reporte ya interpretada, antes de agruparla con sus hermanas. */
interface FilaDeSesion {
  codigo: string;
  nombreCurso: string;
  seccion: string;
  nombreGrupo: string;
  modalidad: Modalidad;
  frecuencia: Frecuencia;
  docente: string;
  vacantes: number;
  matriculados: number;
  sesion: Sesion;
}

function interpretarFila(fila: readonly string[], columnas: MapaDeColumnas): FilaDeSesion | null {
  const valor = (nombre: NombreDeColumna): string => {
    const columna = columnas[nombre];
    return columna === undefined ? '' : (fila[columna] ?? '').trim();
  };

  const codigo = valor('codigo');
  const nombreGrupo = valor('grupo');
  const horario = leerHorario(valor('horario'));

  // Sin código, sin grupo o sin un horario legible la fila no describe una clase:
  // suele ser una fila de relleno o el pie del reporte.
  if (!codigo || !nombreGrupo || !horario) return null;

  return {
    codigo,
    nombreCurso: valor('nombre') || codigo,
    seccion: valor('seccion') || '1',
    nombreGrupo,
    modalidad: leerModalidad(valor('modalidad')),
    frecuencia: leerFrecuencia(valor('frecuencia')),
    docente: valor('docente') || 'Por asignar',
    vacantes: leerEntero(valor('vacantes')),
    matriculados: leerEntero(valor('matriculados')),
    sesion: { ...horario, aula: leerAula(valor('ubicacion')) },
  };
}

/**
 * Reparte los grupos de una sección en bloques de elección.
 *
 * La regla viene de cómo nombra los grupos el portal: el sufijo de un grupo
 * empieza por el número de su sección. En la sección 1, "TEORÍA 1" es el grupo
 * base (la clase magistral, obligatoria) mientras que "TEORÍA 11", "TEORÍA 12"…
 * son los subgrupos entre los que hay que escoger uno.
 *
 * Así, los grupos se separan primero por tipo (teoría o laboratorio) y dentro de
 * cada tipo se distingue el base de sus alternativas. Como mucho salen cuatro
 * bloques, y matricularse es tomar exactamente una opción de cada uno.
 */
function repartirEnBloques(numeroDeSeccion: string, grupos: readonly Grupo[]): BloqueDeEleccion[] {
  const porClave = new Map<string, Grupo[]>();

  for (const grupo of grupos) {
    const sufijo = grupo.nombre.trim().split(/\s+/).pop() ?? '';
    const esBase = sufijo === numeroDeSeccion;
    const clave = `${grupo.tipo}-${esBase ? 'base' : 'alterno'}`;

    const acumulados = porClave.get(clave);
    if (acumulados) acumulados.push(grupo);
    else porClave.set(clave, [grupo]);
  }

  // Un orden fijo mantiene estables los identificadores de variante entre
  // ejecuciones, que es lo que permite guardar un horario y recuperarlo luego.
  const ordenDeClaves = ['teoria-base', 'teoria-alterno', 'laboratorio-base', 'laboratorio-alterno'];

  return ordenDeClaves
    .filter((clave) => porClave.has(clave))
    .map((clave) => ({
      clave,
      opciones: (porClave.get(clave) ?? []).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
    }));
}

function ordenarSecciones(a: Seccion, b: Seccion): number {
  const numeroA = Number.parseInt(a.numero, 10);
  const numeroB = Number.parseInt(b.numero, 10);

  if (Number.isFinite(numeroA) && Number.isFinite(numeroB) && numeroA !== numeroB) {
    return numeroA - numeroB;
  }
  return a.numero.localeCompare(b.numero, 'es');
}

/**
 * Construye el catálogo completo a partir de la tabla cruda del reporte.
 * `origen` es solo una etiqueta para mostrar de dónde salieron los datos.
 */
export function catalogoDesdeFilas(filas: readonly string[][], origen: string): Catalogo {
  const { fila: filaDeEncabezados, columnas } = ubicarColumnas(filas);
  const periodo = buscarPeriodo(filas, filaDeEncabezados);

  // Un grupo se identifica por curso + sección + nombre del grupo. Todas las
  // filas que compartan esa terna son sesiones del mismo grupo.
  const gruposPorClave = new Map<string, Grupo>();
  const nombresDeCurso = new Map<string, string>();
  const gruposPorCursoYSeccion = new Map<string, string[]>();

  for (let indice = filaDeEncabezados + 1; indice < filas.length; indice++) {
    const fila = filas[indice];
    if (!fila || fila.length === 0) continue;

    const datos = interpretarFila(fila, columnas);
    if (!datos) continue;

    nombresDeCurso.set(datos.codigo, datos.nombreCurso);

    const claveDeGrupo = `${datos.codigo}|${datos.seccion}|${datos.nombreGrupo}`;
    const grupoExistente = gruposPorClave.get(claveDeGrupo);

    if (grupoExistente) {
      grupoExistente.sesiones.push(datos.sesion);
      if (!grupoExistente.docentes.includes(datos.docente)) grupoExistente.docentes.push(datos.docente);
      continue;
    }

    gruposPorClave.set(claveDeGrupo, {
      nombre: datos.nombreGrupo,
      tipo: leerTipoDeGrupo(datos.nombreGrupo),
      modalidad: datos.modalidad,
      frecuencia: datos.frecuencia,
      vacantes: datos.vacantes,
      matriculados: datos.matriculados,
      docentes: [datos.docente],
      sesiones: [datos.sesion],
    });

    const claveDeSeccion = `${datos.codigo}|${datos.seccion}`;
    const acumulados = gruposPorCursoYSeccion.get(claveDeSeccion);
    if (acumulados) acumulados.push(claveDeGrupo);
    else gruposPorCursoYSeccion.set(claveDeSeccion, [claveDeGrupo]);
  }

  if (gruposPorClave.size === 0) {
    throw new ErrorDeFormato(
      'Encontré los encabezados pero ninguna fila con horario válido. ' +
        'Revisa que la columna "Horario" tenga el formato "Lun. 08:00 - 10:00".',
    );
  }

  const seccionesPorCurso = new Map<string, Seccion[]>();

  for (const [claveDeSeccion, clavesDeGrupo] of gruposPorCursoYSeccion) {
    const [codigo = '', numeroDeSeccion = ''] = claveDeSeccion.split('|');
    const grupos = clavesDeGrupo
      .map((clave) => gruposPorClave.get(clave))
      .filter((grupo): grupo is Grupo => grupo !== undefined);

    for (const grupo of grupos) {
      grupo.sesiones.sort((a, b) => a.dia - b.dia || a.inicio - b.inicio);
    }

    const seccion: Seccion = { numero: numeroDeSeccion, bloques: repartirEnBloques(numeroDeSeccion, grupos) };
    const acumuladas = seccionesPorCurso.get(codigo);
    if (acumuladas) acumuladas.push(seccion);
    else seccionesPorCurso.set(codigo, [seccion]);
  }

  const cursos: Curso[] = [...seccionesPorCurso.entries()]
    .map(([codigo, secciones]) => ({
      codigo,
      nombre: nombresDeCurso.get(codigo) ?? codigo,
      secciones: secciones.sort(ordenarSecciones),
    }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));

  return { periodo, origen, cursos };
}
