/**
 * Tema claro u oscuro.
 *
 * El tema inicial ya lo fija un script pequeño en index.html, antes de que React
 * monte, para evitar el fogonazo blanco al abrir la página en modo oscuro. Este
 * hook solo lee lo que ese script decidió y se encarga de los cambios posteriores.
 */

import { useCallback, useEffect, useState } from 'react';

export type Tema = 'claro' | 'oscuro';

const CLAVE_GUARDADA = 'simulador:tema';

function temaActualDelDocumento(): Tema {
  return document.documentElement.dataset.tema === 'oscuro' ? 'oscuro' : 'claro';
}

export function useTema(): { tema: Tema; alternarTema: () => void } {
  const [tema, setTema] = useState<Tema>(temaActualDelDocumento);

  useEffect(() => {
    document.documentElement.dataset.tema = tema;
    try {
      localStorage.setItem(CLAVE_GUARDADA, tema);
    } catch {
      // Navegar en privado puede bloquear el almacenamiento. El tema seguirá
      // funcionando en esta sesión, simplemente no se recordará en la siguiente.
    }
  }, [tema]);

  const alternarTema = useCallback(() => {
    setTema((actual) => (actual === 'claro' ? 'oscuro' : 'claro'));
  }, []);

  return { tema, alternarTema };
}
