/**
 * El catálogo completo, fila por fila.
 *
 * Es la vista de consulta cruda: lo mismo que trae el reporte del portal, pero
 * ordenado y con un buscador que filtra por curso, docente o aula. Sirve para
 * verificar un dato concreto sin salir de la aplicación.
 *
 * Se pinta solo un trozo de la tabla. Con casi dos mil sesiones, dibujarlas
 * todas a la vez hace que escribir en el buscador se sienta pegajoso.
 */

import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';

import { coincideBusqueda, normalizarTexto } from '../dominio/texto';
import { NOMBRE_DIA_CORTO, formatearHora } from '../dominio/tiempo';
import type { Catalogo, Dia } from '../dominio/tipos';

const FILAS_POR_PAGINA = 120;

interface FilaDeTabla {
  clave: string;
  codigo: string;
  nombreCurso: string;
  seccion: string;
  grupo: string;
  modalidad: string;
  dia: Dia;
  inicio: number;
  fin: number;
  aula: string;
  frecuencia: string;
  vacantes: number;
  matriculados: number;
  docentes: string;
  textoBuscable: string;
}

function aplanar(catalogo: Catalogo): FilaDeTabla[] {
  const filas: FilaDeTabla[] = [];

  for (const curso of catalogo.cursos) {
    for (const seccion of curso.secciones) {
      for (const bloque of seccion.bloques) {
        for (const grupo of bloque.opciones) {
          grupo.sesiones.forEach((sesion, indice) => {
            const docentes = grupo.docentes.join(' / ');
            filas.push({
              clave: `${curso.codigo}|${seccion.numero}|${grupo.nombre}|${indice}`,
              codigo: curso.codigo,
              nombreCurso: curso.nombre,
              seccion: seccion.numero,
              grupo: grupo.nombre,
              modalidad: grupo.modalidad === 'virtual' ? 'Virtual' : 'Presencial',
              dia: sesion.dia,
              inicio: sesion.inicio,
              fin: sesion.fin,
              aula: sesion.aula,
              frecuencia: grupo.frecuencia === 'general' ? 'Todas' : `Semana ${grupo.frecuencia}`,
              vacantes: grupo.vacantes,
              matriculados: grupo.matriculados,
              docentes,
              textoBuscable: normalizarTexto(
                `${curso.codigo} ${curso.nombre} ${grupo.nombre} ${sesion.aula} ${docentes}`,
              ),
            });
          });
        }
      }
    }
  }

  return filas.sort(
    (a, b) =>
      a.nombreCurso.localeCompare(b.nombreCurso, 'es') ||
      a.seccion.localeCompare(b.seccion, 'es', { numeric: true }) ||
      a.dia - b.dia ||
      a.inicio - b.inicio,
  );
}

export function TablaDeCatalogo({ catalogo }: { catalogo: Catalogo }) {
  const [busqueda, setBusqueda] = useState('');
  const [filasVisibles, setFilasVisibles] = useState(FILAS_POR_PAGINA);

  const todas = useMemo(() => aplanar(catalogo), [catalogo]);

  const filtradas = useMemo(() => {
    if (busqueda.trim() === '') return todas;
    return todas.filter((fila) => coincideBusqueda(fila.textoBuscable, busqueda));
  }, [busqueda, todas]);

  return (
    <div className="catalogo">
      <div className="catalogo-cabecera">
        <div className="buscador">
          <Search size={15} aria-hidden />
          <input
            type="search"
            value={busqueda}
            onChange={(evento) => {
              setBusqueda(evento.target.value);
              setFilasVisibles(FILAS_POR_PAGINA);
            }}
            placeholder="Filtrar por curso, docente o aula…"
            aria-label="Filtrar el catálogo"
          />
        </div>
        <span className="texto-tenue">
          {filtradas.length.toLocaleString('es-PE')} de {todas.length.toLocaleString('es-PE')} sesiones · periodo{' '}
          {catalogo.periodo}
        </span>
      </div>

      <div className="catalogo-tabla">
        <table>
          <thead>
            <tr>
              <th scope="col">Curso</th>
              <th scope="col">Sec.</th>
              <th scope="col">Grupo</th>
              <th scope="col">Modalidad</th>
              <th scope="col">Día</th>
              <th scope="col">Horario</th>
              <th scope="col">Aula</th>
              <th scope="col">Semana</th>
              <th scope="col">Vac.</th>
              <th scope="col">Docente</th>
            </tr>
          </thead>
          <tbody>
            {filtradas.slice(0, filasVisibles).map((fila) => (
              <tr key={fila.clave}>
                <td>
                  <span className="tabla-codigo">{fila.codigo}</span>
                  <span className="tabla-nombre">{fila.nombreCurso}</span>
                </td>
                <td>{fila.seccion}</td>
                <td className="tabla-grupo">{fila.grupo}</td>
                <td>{fila.modalidad}</td>
                <td>{NOMBRE_DIA_CORTO[fila.dia]}</td>
                <td className="tabla-horas">
                  {formatearHora(fila.inicio)}–{formatearHora(fila.fin)}
                </td>
                <td>{fila.aula}</td>
                <td>{fila.frecuencia}</td>
                <td>{fila.vacantes}</td>
                <td className="tabla-docente">{fila.docentes}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {filtradas.length === 0 && <p className="texto-tenue catalogo-vacio">Ninguna sesión coincide con ese filtro.</p>}

        {filasVisibles < filtradas.length && (
          <button
            type="button"
            className="boton boton--discreto catalogo-mas"
            onClick={() => setFilasVisibles((actual) => actual + FILAS_POR_PAGINA)}
          >
            Mostrar {Math.min(FILAS_POR_PAGINA, filtradas.length - filasVisibles)} sesiones más
          </button>
        )}
      </div>
    </div>
  );
}
