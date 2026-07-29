/**
 * El motor de búsqueda.
 *
 * El problema es este: tienes una lista de cursos que puedes llevar, cada uno
 * con varias formas de cursarlo (variantes), y quieres los mejores horarios
 * posibles sin que nada choque. Es un problema combinatorio: con 7 cursos de 5
 * variantes cada uno hay 78 125 horarios imaginables, y eso antes de decidir
 * cuáles 5 de los 7 cursos llevar.
 *
 * La estrategia tiene tres capas, de la más barata a la más cara:
 *
 *   1. Filtrar variantes. Cada variante se compara una sola vez contra las
 *      reglas duras. Una sección de las 7 de la mañana, con un límite de "nada
 *      antes de las 9", desaparece antes de que empiece la búsqueda de verdad.
 *
 *   2. Elegir el conjunto de cursos. Se generan las combinaciones de cursos que
 *      cumplen lo pedido (todos los obligatorios, hasta completar el cupo con
 *      opcionales, más los rellenos).
 *
 *   3. Backtracking con poda. Para cada conjunto se prueban las variantes curso
 *      a curso, abandonando una rama en cuanto choca. Es la diferencia entre
 *      construir 78 125 horarios completos para luego descartarlos, y darse
 *      cuenta al segundo curso de que esa rama no lleva a ninguna parte.
 *
 * La poda más rentable es ordenar los cursos de menos a más variantes viables.
 * Si un curso tiene una sola sección posible, conviene colocarlo primero: cada
 * choque que provoque mata la rama entera de inmediato en vez de después de
 * haber probado cientos de combinaciones de los demás.
 */

import { calcularMetricas } from '../dominio/metricas';
import { motivoDeRechazoDelHorario, varianteEsViable } from '../dominio/restricciones';
import { seSuperponen } from '../dominio/colisiones';
import type { SesionPlanificada, Variante } from '../dominio/tipos';
import { calcularCosto, calcularDesglose, franjaEfectiva } from './costo';
import { describirDescartes, detectarAvisosDeFranja } from './diagnostico';
import type { HorarioPropuesto, PeticionDeOptimizacion, ResultadoDeOptimizacion, RolDeCurso } from './tipos';

/**
 * Presupuesto de búsqueda.
 *
 * Marcar veinte cursos como opcionales y pedir seis genera cientos de miles de
 * horarios válidos, así que hace falta un techo. Se usan dos:
 *
 *   - Tiempo, que es lo que el usuario percibe. Un tope en segundos hace que la
 *     espera sea parecida en un portátil potente y en un móvil modesto, cosa que
 *     un tope en número de nodos no consigue.
 *   - Nodos, como red de seguridad por si medir el tiempo saliera caro.
 *
 * Cuando se agota el presupuesto la búsqueda devuelve lo mejor que encontró y lo
 * dice claramente, en lugar de fingir que revisó todas las posibilidades.
 */
const LIMITE_DE_TIEMPO_MS = 5000;
const MAXIMO_DE_NODOS = 8_000_000;

/** Cada cuántos nodos se mira el reloj. Mirarlo en cada nodo costaría más que buscar. */
const NODOS_ENTRE_MEDICIONES = 8192;

/** Cuántos horarios se guardan como mucho por cada combinación de cursos. */
const HORARIOS_POR_COMBINACION = 3;

/** Todas las formas de elegir `cantidad` elementos de una lista. */
export function combinaciones<T>(elementos: readonly T[], cantidad: number): T[][] {
  if (cantidad < 0 || cantidad > elementos.length) return [];
  if (cantidad === 0) return [[]];

  const resultado: T[][] = [];
  const enCurso: T[] = [];

  const explorar = (desde: number): void => {
    if (enCurso.length === cantidad) {
      resultado.push([...enCurso]);
      return;
    }
    // Si ni tomando todos los que quedan se llega a la cantidad pedida, se corta.
    if (elementos.length - desde < cantidad - enCurso.length) return;

    for (let indice = desde; indice < elementos.length; indice++) {
      const elemento = elementos[indice];
      if (elemento === undefined) continue;

      enCurso.push(elemento);
      explorar(indice + 1);
      enCurso.pop();
    }
  };

  explorar(0);
  return resultado;
}

function codigosConRol(roles: Record<string, RolDeCurso>, rol: RolDeCurso): string[] {
  return Object.keys(roles).filter((codigo) => roles[codigo] === rol);
}

/** Conjuntos de cursos de relleno admisibles según el modo elegido. */
function conjuntosDeRelleno(disponibles: readonly string[], cupos: PeticionDeOptimizacion['relleno']): string[][] {
  const cantidad = Math.min(cupos.cantidad, disponibles.length);

  if (cupos.modo === 'exacto') return combinaciones(disponibles, cantidad);

  const conjuntos: string[][] = [];
  for (let cuantos = 0; cuantos <= cantidad; cuantos++) {
    conjuntos.push(...combinaciones(disponibles, cuantos));
  }
  return conjuntos;
}

/** ¿Esta variante convive con todo lo que ya se colocó en la rama actual? */
function encajaSinChocar(candidata: Variante, yaColocadas: readonly SesionPlanificada[]): boolean {
  for (const sesionNueva of candidata.sesiones) {
    for (const sesionExistente of yaColocadas) {
      if (seSuperponen(sesionNueva, sesionExistente)) return false;
    }
  }
  return true;
}

export function optimizar(
  variantesPorCurso: ReadonlyMap<string, Variante[]>,
  nombresDeCurso: ReadonlyMap<string, string>,
  peticion: PeticionDeOptimizacion,
): ResultadoDeOptimizacion {
  const { roles, cantidadDePrincipales, relleno, restricciones, preferencias, maximoDeResultados } = peticion;

  const obligatorios = codigosConRol(roles, 'obligatorio');
  const opcionales = codigosConRol(roles, 'opcional');
  const rellenos = codigosConRol(roles, 'relleno');

  const vacio: ResultadoDeOptimizacion = {
    horarios: [],
    totalEncontrados: 0,
    combinacionesExploradas: 0,
    busquedaIncompleta: false,
    descartados: [],
    avisosDeFranja: [],
  };

  if (obligatorios.length > cantidadDePrincipales) {
    return {
      ...vacio,
      error: `Marcaste ${obligatorios.length} cursos como obligatorios pero pediste un horario de ${cantidadDePrincipales}.`,
    };
  }
  if (obligatorios.length + opcionales.length < cantidadDePrincipales) {
    return {
      ...vacio,
      error: `Pediste ${cantidadDePrincipales} cursos principales pero solo marcaste ${obligatorios.length + opcionales.length} candidatos.`,
    };
  }

  // Capa 1: cada variante pasa una sola vez por las reglas duras.
  const viables = new Map<string, Variante[]>();
  for (const codigo of Object.keys(roles)) {
    const todas = variantesPorCurso.get(codigo) ?? [];
    viables.set(
      codigo,
      todas.filter((variante) => varianteEsViable(variante, restricciones)),
    );
  }

  const descartados = describirDescartes(roles, variantesPorCurso, nombresDeCurso, restricciones);
  const franja = franjaEfectiva(preferencias.franja, restricciones);
  const avisosDeFranja = franja
    ? detectarAvisosDeFranja(roles, viables, nombresDeCurso, franja)
    : [];

  const hayObligatorioImposible = obligatorios.some((codigo) => (viables.get(codigo) ?? []).length === 0);
  if (hayObligatorioImposible) {
    return { ...vacio, descartados, avisosDeFranja };
  }

  // Capa 2: los conjuntos de cursos que cumplen lo pedido.
  const opcionalesUtiles = opcionales.filter((codigo) => (viables.get(codigo) ?? []).length > 0);
  const rellenosUtiles = rellenos.filter((codigo) => (viables.get(codigo) ?? []).length > 0);

  const conjuntosPrincipales = combinaciones(opcionalesUtiles, cantidadDePrincipales - obligatorios.length).map(
    (elegidos) => [...obligatorios, ...elegidos],
  );
  const conjuntosDeApoyo = conjuntosDeRelleno(rellenosUtiles, relleno);

  // Capa 3: backtracking sobre cada conjunto.
  const encontrados: HorarioPropuesto[] = [];
  let totalEncontrados = 0;
  let nodos = 0;

  const arranque = Date.now();
  let proximaMedicion = NODOS_ENTRE_MEDICIONES;
  let presupuestoAgotado = false;

  const quedaPresupuesto = (): boolean => {
    if (presupuestoAgotado) return false;

    if (nodos >= proximaMedicion) {
      proximaMedicion = nodos + NODOS_ENTRE_MEDICIONES;
      if (Date.now() - arranque > LIMITE_DE_TIEMPO_MS) presupuestoAgotado = true;
    }
    if (nodos > MAXIMO_DE_NODOS) presupuestoAgotado = true;

    return !presupuestoAgotado;
  };

  for (const principales of conjuntosPrincipales) {
    if (presupuestoAgotado) break;

    for (const apoyo of conjuntosDeApoyo) {
      if (presupuestoAgotado) break;

      const cursos = [...principales, ...apoyo].sort(
        (a, b) => (viables.get(a)?.length ?? 0) - (viables.get(b)?.length ?? 0),
      );

      const deEsteConjunto: HorarioPropuesto[] = [];
      const elegidas: Variante[] = [];
      const sesionesColocadas: SesionPlanificada[] = [];

      const colocar = (posicion: number): void => {
        if (presupuestoAgotado) return;

        if (posicion === cursos.length) {
          const metricas = calcularMetricas(sesionesColocadas);
          if (motivoDeRechazoDelHorario(metricas, restricciones) !== null) return;

          totalEncontrados++;
          const desglose = calcularDesglose(elegidas, metricas, franja);
          deEsteConjunto.push({
            variantes: [...elegidas],
            metricas,
            desglose,
            costo: calcularCosto(elegidas, metricas, desglose, preferencias),
          });
          return;
        }

        const codigo = cursos[posicion];
        if (codigo === undefined) return;

        for (const variante of viables.get(codigo) ?? []) {
          nodos++;
          if (!quedaPresupuesto()) return;
          if (!encajaSinChocar(variante, sesionesColocadas)) continue;

          // Poda por número de días: si esta variante ya obliga a pisar más días
          // de los permitidos, ninguna rama que salga de aquí puede mejorar.
          if (restricciones.maximoDiasEnCampus !== null) {
            const dias = new Set(sesionesColocadas.map((sesion) => sesion.dia));
            for (const sesion of variante.sesiones) dias.add(sesion.dia);
            if (dias.size > restricciones.maximoDiasEnCampus) continue;
          }

          elegidas.push(variante);
          const sesionesPrevias = sesionesColocadas.length;
          for (const sesion of variante.sesiones) sesionesColocadas.push(sesion);

          colocar(posicion + 1);

          sesionesColocadas.length = sesionesPrevias;
          elegidas.pop();
        }
      };

      colocar(0);

      // De cada conjunto de cursos se guardan solo sus mejores variantes, para
      // que la lista final muestre alternativas de verdad distintas y no
      // veinte versiones del mismo horario con otro grupo de laboratorio.
      deEsteConjunto.sort((a, b) => a.costo - b.costo);
      encontrados.push(...deEsteConjunto.slice(0, HORARIOS_POR_COMBINACION));
    }
  }

  encontrados.sort((a, b) => a.costo - b.costo);

  return {
    horarios: encontrados.slice(0, maximoDeResultados),
    totalEncontrados,
    combinacionesExploradas: nodos,
    busquedaIncompleta: presupuestoAgotado,
    descartados,
    avisosDeFranja,
  };
}
