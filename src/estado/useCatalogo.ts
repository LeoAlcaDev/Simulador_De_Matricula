/**
 * Carga y sustitución del catálogo de cursos.
 *
 * Hay dos orígenes posibles: el catálogo que viene incluido con la aplicación y
 * el archivo que el usuario suba. En ambos casos el resultado es el mismo tipo
 * de dato, así que el resto de la aplicación no necesita saber de dónde salió.
 *
 * El catálogo incluido se carga con un import dinámico, es decir, en un archivo
 * aparte que el navegador pide solo cuando hace falta. Son cerca de medio
 * megabyte de JSON: cargarlo junto al resto retrasaría la primera pantalla sin
 * ninguna necesidad.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';

import { ErrorDeLectura, leerXlsx } from '../datos/lectorXlsx';
import { ErrorDeFormato, catalogoDesdeFilas } from '../datos/normalizarCatalogo';
import { construirVariantes } from '../dominio/variantes';
import type { Catalogo, Curso, Variante } from '../dominio/tipos';

export type EstadoDelCatalogo = 'cargando' | 'listo' | 'error';

export interface CatalogoEnUso {
  estado: EstadoDelCatalogo;
  catalogo: Catalogo | null;
  /** Variantes ya construidas por código de curso, que es lo que consulta la interfaz. */
  variantesPorCurso: Map<string, Variante[]>;
  cursosPorCodigo: Map<string, Curso>;
  /** Mensaje de error listo para mostrar, si algo salió mal al cargar un archivo. */
  error: string | null;
  /** True mientras se está leyendo un archivo subido por el usuario. */
  leyendoArchivo: boolean;
  cargarArchivo: (archivo: File) => Promise<void>;
  volverAlCatalogoIncluido: () => void;
}

async function leerCatalogoIncluido(): Promise<Catalogo> {
  const modulo = await import('../datos/catalogo-incluido.json');
  return modulo.default as Catalogo;
}

export function useCatalogo(): CatalogoEnUso {
  const [catalogo, setCatalogo] = useState<Catalogo | null>(null);
  const [estado, setEstado] = useState<EstadoDelCatalogo>('cargando');
  const [error, setError] = useState<string | null>(null);
  const [leyendoArchivo, setLeyendoArchivo] = useState(false);

  // Pide el catálogo incluido y aplica el resultado cuando llega. No toca el
  // estado de forma síncrona, para que llamarla desde un efecto no encadene
  // repintados innecesarios.
  const pedirCatalogoIncluido = useCallback(() => {
    leerCatalogoIncluido()
      .then((incluido) => {
        setCatalogo(incluido);
        setEstado('listo');
        setError(null);
      })
      .catch(() => {
        setEstado('error');
        setError('No se pudo cargar el catálogo incluido. Recarga la página o sube tu propio archivo.');
      });
  }, []);

  useEffect(() => {
    pedirCatalogoIncluido();
  }, [pedirCatalogoIncluido]);

  const volverAlCatalogoIncluido = useCallback(() => {
    setEstado('cargando');
    setError(null);
    pedirCatalogoIncluido();
  }, [pedirCatalogoIncluido]);

  const cargarArchivo = useCallback(async (archivo: File) => {
    setLeyendoArchivo(true);
    setError(null);

    try {
      const contenido = new Uint8Array(await archivo.arrayBuffer());
      const filas = leerXlsx(contenido);
      // El nombre del archivo suele llevar el código del alumno, así que no se
      // usa como etiqueta de origen: se muestra el periodo que trae dentro.
      const nuevo = catalogoDesdeFilas(filas, 'Archivo cargado por ti');

      setCatalogo(nuevo);
      setEstado('listo');
    } catch (fallo) {
      if (fallo instanceof ErrorDeLectura || fallo instanceof ErrorDeFormato) {
        setError(fallo.message);
      } else {
        setError('No pude leer ese archivo. Asegúrate de que sea el .xlsx que descargas del portal.');
      }
    } finally {
      setLeyendoArchivo(false);
    }
  }, []);

  // Construir las variantes de 447 cursos cuesta lo suyo, así que se hace una
  // sola vez por catálogo y no en cada repintado.
  const { variantesPorCurso, cursosPorCodigo } = useMemo(() => {
    const variantes = new Map<string, Variante[]>();
    const cursos = new Map<string, Curso>();

    for (const curso of catalogo?.cursos ?? []) {
      variantes.set(curso.codigo, construirVariantes(curso));
      cursos.set(curso.codigo, curso);
    }

    return { variantesPorCurso: variantes, cursosPorCodigo: cursos };
  }, [catalogo]);

  return {
    estado,
    catalogo,
    variantesPorCurso,
    cursosPorCodigo,
    error,
    leyendoArchivo,
    cargarArchivo,
    volverAlCatalogoIncluido,
  };
}
