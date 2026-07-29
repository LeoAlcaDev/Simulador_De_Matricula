/**
 * Los planes guardados.
 *
 * Un plan es un horario que alguien apartó para volver a él más tarde o para
 * compararlo con otro. Se guardan en el navegador, como todo lo demás.
 *
 * Lo que se guarda son identificadores de variante, no los objetos completos.
 * Además de ocupar mucho menos, eso hace que cada plan se revalide contra el
 * catálogo que esté cargado en ese momento: si alguien sube el archivo de otro
 * ciclo, las secciones que ya no existen se caen solas en lugar de quedarse como
 * datos fantasma que parecen válidos.
 */

import { useCallback, useMemo } from 'react';

import type { Variante } from '../dominio/tipos';
import { useAlmacenLocal } from './useAlmacenLocal';

/** Tope de planes. Más allá de esto la lista deja de ser útil para comparar. */
export const MAXIMO_DE_PLANES = 10;

/** Un plan tal como queda guardado en el navegador. */
export interface PlanGuardado {
  id: string;
  nombre: string;
  /** Periodo del catálogo con el que se guardó, para avisar si ya no coincide. */
  periodo: string;
  /** Fecha en formato ISO, para poder ordenar por antigüedad. */
  guardadoEl: string;
  /** Identificador de la variante elegida, por código de curso. */
  variantes: Record<string, string>;
}

/** Un plan ya resuelto contra el catálogo actual, listo para mostrar. */
export interface PlanResuelto extends PlanGuardado {
  variantesResueltas: Variante[];
  /** Cursos que el plan guardaba pero que ya no existen en el catálogo cargado. */
  cursosPerdidos: string[];
}

/** Nombres por defecto: Plan A, Plan B… y si se acaban, Plan 27, Plan 28… */
function siguienteNombre(planes: readonly PlanGuardado[]): string {
  const usados = new Set(planes.map((plan) => plan.nombre));

  for (let posicion = 0; posicion < 26; posicion++) {
    const candidato = `Plan ${String.fromCharCode(65 + posicion)}`;
    if (!usados.has(candidato)) return candidato;
  }

  return `Plan ${planes.length + 1}`;
}

/** Dos planes son el mismo si eligen exactamente las mismas variantes. */
function mismaSeleccion(unas: Record<string, string>, otras: Record<string, string>): boolean {
  const clavesUnas = Object.keys(unas).sort();
  const clavesOtras = Object.keys(otras).sort();

  if (clavesUnas.length !== clavesOtras.length) return false;
  return clavesUnas.every((clave, indice) => clave === clavesOtras[indice] && unas[clave] === otras[clave]);
}

export interface GestorDePlanes {
  planes: PlanResuelto[];
  hayEspacio: boolean;
  /**
   * Guarda una selección como plan nuevo.
   * Devuelve el plan si se guardó, o el que ya existía si estaba repetido.
   */
  guardar: (variantes: readonly Variante[], periodo: string) => { plan: PlanGuardado; yaExistia: boolean } | null;
  renombrar: (id: string, nombre: string) => void;
  eliminar: (id: string) => void;
}

export function useHorariosGuardados(variantesPorCurso: ReadonlyMap<string, Variante[]>): GestorDePlanes {
  const [guardados, setGuardados] = useAlmacenLocal<PlanGuardado[]>('simulador:planes', []);

  const planes = useMemo<PlanResuelto[]>(
    () =>
      guardados.map((plan) => {
        const variantesResueltas: Variante[] = [];
        const cursosPerdidos: string[] = [];

        for (const [codigo, id] of Object.entries(plan.variantes)) {
          const variante = variantesPorCurso.get(codigo)?.find((candidata) => candidata.id === id);
          if (variante) variantesResueltas.push(variante);
          else cursosPerdidos.push(codigo);
        }

        variantesResueltas.sort((a, b) => a.nombreCurso.localeCompare(b.nombreCurso, 'es'));
        return { ...plan, variantesResueltas, cursosPerdidos };
      }),
    [guardados, variantesPorCurso],
  );

  const guardar = useCallback(
    (variantes: readonly Variante[], periodo: string) => {
      if (variantes.length === 0) return null;

      const seleccion: Record<string, string> = {};
      for (const variante of variantes) seleccion[variante.codigoCurso] = variante.id;

      const repetido = guardados.find((plan) => mismaSeleccion(plan.variantes, seleccion));
      if (repetido) return { plan: repetido, yaExistia: true };

      if (guardados.length >= MAXIMO_DE_PLANES) return null;

      const nuevo: PlanGuardado = {
        id: `plan-${Date.now()}`,
        nombre: siguienteNombre(guardados),
        periodo,
        guardadoEl: new Date().toISOString(),
        variantes: seleccion,
      };

      setGuardados([...guardados, nuevo]);
      return { plan: nuevo, yaExistia: false };
    },
    [guardados, setGuardados],
  );

  const renombrar = useCallback(
    (id: string, nombre: string) => {
      setGuardados((previos) => previos.map((plan) => (plan.id === id ? { ...plan, nombre } : plan)));
    },
    [setGuardados],
  );

  const eliminar = useCallback(
    (id: string) => {
      setGuardados((previos) => previos.filter((plan) => plan.id !== id));
    },
    [setGuardados],
  );

  return { planes, hayEspacio: guardados.length < MAXIMO_DE_PLANES, guardar, renombrar, eliminar };
}
