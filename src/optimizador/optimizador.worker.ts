/**
 * El optimizador, corriendo fuera del hilo de la interfaz.
 *
 * Una búsqueda difícil puede tardar varios segundos de cálculo continuo. Si eso
 * ocurriera en el hilo principal, la página se congelaría: ni el botón de
 * cancelar respondería. En un worker, la interfaz sigue viva y puede mostrar que
 * está trabajando.
 *
 * El catálogo se envía una sola vez y el worker se queda con las variantes ya
 * construidas. Cada búsqueda posterior solo manda la petición, que son cuatro
 * números y un par de listas, en vez de repetir medio megabyte de datos.
 */

import { construirVariantes } from '../dominio/variantes';
import type { Catalogo, Variante } from '../dominio/tipos';
import { optimizar } from './motor';
import type { PeticionDeOptimizacion, ResultadoDeOptimizacion } from './tipos';

export type MensajeAlWorker =
  | { tipo: 'cargar-catalogo'; catalogo: Catalogo }
  | { tipo: 'optimizar'; id: number; peticion: PeticionDeOptimizacion };

export type MensajeDelWorker =
  | { tipo: 'catalogo-listo'; cursos: number; variantes: number }
  | { tipo: 'resultado'; id: number; resultado: ResultadoDeOptimizacion }
  | { tipo: 'fallo'; id: number; mensaje: string };

const variantesPorCurso = new Map<string, Variante[]>();
const nombresDeCurso = new Map<string, string>();

function cargarCatalogo(catalogo: Catalogo): MensajeDelWorker {
  variantesPorCurso.clear();
  nombresDeCurso.clear();

  let variantes = 0;
  for (const curso of catalogo.cursos) {
    const construidas = construirVariantes(curso);
    variantesPorCurso.set(curso.codigo, construidas);
    nombresDeCurso.set(curso.codigo, curso.nombre);
    variantes += construidas.length;
  }

  return { tipo: 'catalogo-listo', cursos: catalogo.cursos.length, variantes };
}

self.addEventListener('message', (evento: MessageEvent<MensajeAlWorker>) => {
  const mensaje = evento.data;

  if (mensaje.tipo === 'cargar-catalogo') {
    self.postMessage(cargarCatalogo(mensaje.catalogo));
    return;
  }

  try {
    const resultado = optimizar(variantesPorCurso, nombresDeCurso, mensaje.peticion);
    const respuesta: MensajeDelWorker = { tipo: 'resultado', id: mensaje.id, resultado };
    self.postMessage(respuesta);
  } catch (error) {
    const respuesta: MensajeDelWorker = {
      tipo: 'fallo',
      id: mensaje.id,
      mensaje: error instanceof Error ? error.message : 'El cálculo falló por un motivo desconocido.',
    };
    self.postMessage(respuesta);
  }
});
