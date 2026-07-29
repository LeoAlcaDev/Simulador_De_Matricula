/**
 * Construcción de variantes: pasar de "un curso con secciones y opciones" a
 * "la lista de todas las formas concretas de llevarlo".
 *
 * Esta traducción es la que hace manejable al optimizador. En vez de razonar
 * sobre secciones y bloques anidados, el motor solo elige una variante por curso
 * y compara horarios ya planos.
 */

import type { Curso, Grupo, Seccion, SesionPlanificada, Variante } from './tipos';

/**
 * Tope de seguridad por sección. Con los datos reales del portal el máximo
 * observado ronda las veinte variantes, así que este número no se alcanza nunca;
 * está para que un archivo con una estructura inesperada no haga explotar la
 * memoria del navegador en silencio.
 */
const MAXIMO_VARIANTES_POR_SECCION = 2000;

/**
 * Producto cartesiano: dado un bloque con 2 opciones y otro con 3, devuelve las
 * 6 combinaciones posibles tomando exactamente una opción de cada uno.
 */
function combinacionesDeGrupos(bloques: readonly Grupo[][]): Grupo[][] {
  let combinaciones: Grupo[][] = [[]];

  for (const opciones of bloques) {
    const siguiente: Grupo[][] = [];
    for (const combinacionParcial of combinaciones) {
      for (const opcion of opciones) {
        siguiente.push([...combinacionParcial, opcion]);
      }
    }
    combinaciones = siguiente;

    if (combinaciones.length > MAXIMO_VARIANTES_POR_SECCION) {
      return combinaciones.slice(0, MAXIMO_VARIANTES_POR_SECCION);
    }
  }

  return combinaciones;
}

/** Aplana los grupos elegidos en una sola lista de sesiones con su contexto. */
function planificarSesiones(curso: Curso, seccion: Seccion, grupos: readonly Grupo[]): SesionPlanificada[] {
  const sesiones: SesionPlanificada[] = [];

  for (const grupo of grupos) {
    for (const sesion of grupo.sesiones) {
      sesiones.push({
        ...sesion,
        codigoCurso: curso.codigo,
        nombreCurso: curso.nombre,
        seccion: seccion.numero,
        nombreGrupo: grupo.nombre,
        tipo: grupo.tipo,
        modalidad: grupo.modalidad,
        frecuencia: grupo.frecuencia,
        docentes: grupo.docentes,
      });
    }
  }

  sesiones.sort((a, b) => a.dia - b.dia || a.inicio - b.inicio);
  return sesiones;
}

function construirVariante(curso: Curso, seccion: Seccion, grupos: Grupo[]): Variante | null {
  const sesiones = planificarSesiones(curso, seccion, grupos);

  // Un grupo sin sesiones no se puede colocar en un calendario ni evaluar, así
  // que la variante entera se descarta en vez de arrastrar valores imposibles.
  if (sesiones.length === 0) return null;

  const docentes = [...new Set(grupos.flatMap((grupo) => grupo.docentes))];

  // Los bloques y los grupos van en el mismo orden porque la combinación se
  // generó recorriendo los bloques de izquierda a derecha.
  const gruposElegidos = grupos
    .filter((_, indice) => (seccion.bloques[indice]?.opciones.length ?? 0) > 1)
    .map((grupo) => grupo.nombre);

  return {
    id: `${curso.codigo}|${seccion.numero}|${grupos.map((grupo) => grupo.nombre).join('+')}`,
    codigoCurso: curso.codigo,
    nombreCurso: curso.nombre,
    seccion: seccion.numero,
    grupos,
    gruposElegidos,
    sesiones,
    vacantesMinimas: Math.min(...grupos.map((grupo) => grupo.vacantes)),
    docentes,
    minutosDeClase: sesiones.reduce((total, sesion) => total + (sesion.fin - sesion.inicio), 0),
    tieneSabado: sesiones.some((sesion) => sesion.dia === 5),
    inicioMasTemprano: Math.min(...sesiones.map((sesion) => sesion.inicio)),
    finMasTardio: Math.max(...sesiones.map((sesion) => sesion.fin)),
  };
}

/** Todas las formas concretas de llevar un curso, en el orden en que vienen sus secciones. */
export function construirVariantes(curso: Curso): Variante[] {
  const variantes: Variante[] = [];

  for (const seccion of curso.secciones) {
    const opcionesPorBloque = seccion.bloques.map((bloque) => bloque.opciones);

    for (const grupos of combinacionesDeGrupos(opcionesPorBloque)) {
      const variante = construirVariante(curso, seccion, grupos);
      if (variante) variantes.push(variante);
    }
  }

  return variantes;
}

/**
 * Etiqueta corta de una variante para listas apretadas: "S3 · LAB 365".
 * Solo se nombran los grupos que fueron una elección real; si la sección no
 * ofrecía alternativas, con el número de sección basta.
 */
export function etiquetaCorta(variante: Variante): string {
  if (variante.gruposElegidos.length === 0) return `S${variante.seccion}`;

  const abreviados = variante.gruposElegidos.map((nombre) =>
    nombre.replace('LABORATORIO', 'LAB').replace('TEORÍA', 'TEO'),
  );

  return `S${variante.seccion} · ${abreviados.join(' · ')}`;
}
