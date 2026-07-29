/**
 * Conversación con el worker que ejecuta la búsqueda.
 *
 * Cada petición lleva un número correlativo y solo se acepta la respuesta que
 * coincide con la última enviada. Sin eso, si alguien cambia un ajuste y vuelve
 * a calcular antes de que termine la búsqueda anterior, la respuesta vieja
 * podría llegar después y pisar a la nueva.
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import type { Catalogo } from '../dominio/tipos';
import type { MensajeAlWorker, MensajeDelWorker } from '../optimizador/optimizador.worker';
import type { PeticionDeOptimizacion, ResultadoDeOptimizacion } from '../optimizador/tipos';

export interface EstadoDelOptimizador {
  calculando: boolean;
  resultado: ResultadoDeOptimizacion | null;
  fallo: string | null;
  /** Milisegundos que tardó la última búsqueda. */
  duracion: number | null;
  calcular: (peticion: PeticionDeOptimizacion) => void;
}

export function useOptimizador(catalogo: Catalogo | null): EstadoDelOptimizador {
  const workerRef = useRef<Worker | null>(null);
  const ultimaPeticionRef = useRef(0);
  const inicioRef = useRef(0);

  const [calculando, setCalculando] = useState(false);
  const [resultado, setResultado] = useState<ResultadoDeOptimizacion | null>(null);
  const [fallo, setFallo] = useState<string | null>(null);
  const [duracion, setDuracion] = useState<number | null>(null);

  useEffect(() => {
    const worker = new Worker(new URL('../optimizador/optimizador.worker.ts', import.meta.url), {
      type: 'module',
    });
    workerRef.current = worker;

    worker.addEventListener('message', (evento: MessageEvent<MensajeDelWorker>) => {
      const mensaje = evento.data;
      if (mensaje.tipo === 'catalogo-listo') return;

      // Respuesta de una búsqueda que ya quedó obsoleta: se ignora.
      if (mensaje.id !== ultimaPeticionRef.current) return;

      setCalculando(false);
      setDuracion(Math.round(performance.now() - inicioRef.current));

      if (mensaje.tipo === 'resultado') {
        setResultado(mensaje.resultado);
        setFallo(null);
      } else {
        setResultado(null);
        setFallo(mensaje.mensaje);
      }
    });

    return () => {
      worker.terminate();
      workerRef.current = null;
    };
  }, []);

  // Cada vez que cambia el catálogo hay que reconstruir las variantes dentro del
  // worker, y lo ya calculado deja de tener sentido.
  useEffect(() => {
    if (!catalogo || !workerRef.current) return;

    const mensaje: MensajeAlWorker = { tipo: 'cargar-catalogo', catalogo };
    workerRef.current.postMessage(mensaje);

    setResultado(null);
    setFallo(null);
    setDuracion(null);
  }, [catalogo]);

  const calcular = useCallback((peticion: PeticionDeOptimizacion) => {
    if (!workerRef.current) return;

    ultimaPeticionRef.current += 1;
    inicioRef.current = performance.now();
    setCalculando(true);
    setFallo(null);

    const mensaje: MensajeAlWorker = { tipo: 'optimizar', id: ultimaPeticionRef.current, peticion };
    workerRef.current.postMessage(mensaje);
  }, []);

  return { calculando, resultado, fallo, duracion, calcular };
}
