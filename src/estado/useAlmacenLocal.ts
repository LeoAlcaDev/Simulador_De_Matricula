/**
 * Estado que sobrevive a recargar la página.
 *
 * Se guarda en el navegador y solo en el navegador: nada de esto viaja a ningún
 * servidor. El simulador no tiene backend, así que lo que eliges vive en tu
 * equipo y desaparece si limpias los datos del sitio.
 */

import { useCallback, useEffect, useState } from 'react';

/**
 * Igual que useState, pero recordando el valor entre visitas.
 *
 * Si lo guardado no se puede leer o no encaja con lo esperado, se vuelve al
 * valor inicial en silencio. Un dato viejo de una versión anterior no debe
 * impedir que la aplicación arranque.
 */
export function useAlmacenLocal<T>(clave: string, valorInicial: T): [T, (nuevo: T | ((previo: T) => T)) => void] {
  const [valor, setValor] = useState<T>(() => {
    try {
      const guardado = localStorage.getItem(clave);
      return guardado === null ? valorInicial : (JSON.parse(guardado) as T);
    } catch {
      return valorInicial;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(clave, JSON.stringify(valor));
    } catch {
      // Sin espacio o en modo privado: se sigue funcionando sin persistencia.
    }
  }, [clave, valor]);

  const actualizar = useCallback((nuevo: T | ((previo: T) => T)) => {
    setValor(nuevo);
  }, []);

  return [valor, actualizar];
}

/** Borra todo lo que el simulador haya guardado en este navegador. */
export function olvidarTodo(): void {
  try {
    const claves = Object.keys(localStorage).filter((clave) => clave.startsWith('simulador:'));
    for (const clave of claves) localStorage.removeItem(clave);
  } catch {
    // Nada que hacer si el navegador no deja tocar el almacenamiento.
  }
}
