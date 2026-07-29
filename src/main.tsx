import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import App from './App';
import './estilos/base.css';
import './estilos/disposicion.css';
import './estilos/controles.css';
import './estilos/paneles.css';
import './estilos/calendario.css';

const contenedor = document.getElementById('root');
if (!contenedor) throw new Error('No se encontró el elemento raíz donde montar la aplicación.');

createRoot(contenedor).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
