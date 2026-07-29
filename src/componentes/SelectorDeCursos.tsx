/**
 * Elección de los cursos a evaluar.
 *
 * El catálogo trae los cientos de cursos que la universidad dicta este ciclo,
 * pero ninguno de esos datos dice cuáles puedes llevar tú: no hay información de
 * carrera, de ciclo ni de prerrequisitos cumplidos. Así que esa parte la pone la
 * persona, y este panel existe para que hacerlo sea rápido.
 *
 * Una vez elegidos, a cada curso se le asigna un rol. Ese rol es lo que después
 * le da libertad al optimizador: sabe qué no puede tocar, entre qué puede elegir
 * y qué es puro relleno.
 */

import { useMemo, useState } from 'react';
import { Check, ListChecks, Search, X } from 'lucide-react';

import { coincideBusqueda, normalizarTexto } from '../dominio/texto';
import type { Curso, Variante } from '../dominio/tipos';
import type { RolDeCurso } from '../optimizador/tipos';
import { Segmentado, Tarjeta, Vacio } from './controles';

/** Cuántos resultados se pintan antes de pedir que se afine la búsqueda. */
const MAXIMO_RESULTADOS_VISIBLES = 50;

const DESCRIPCION_DE_ROL: Record<RolDeCurso, { texto: string; explicacion: string }> = {
  obligatorio: { texto: 'Obligatorio', explicacion: 'Tiene que estar en el horario, sin excepción.' },
  opcional: { texto: 'Opcional', explicacion: 'El optimizador decide si entra, según lo bien que encaje.' },
  relleno: { texto: 'Relleno', explicacion: 'Solo para completar, y con su propio cupo aparte.' },
};

const ORDEN_DE_ROLES: RolDeCurso[] = ['obligatorio', 'opcional', 'relleno'];

interface Props {
  cursos: Curso[];
  variantesPorCurso: ReadonlyMap<string, Variante[]>;
  roles: Record<string, RolDeCurso>;
  onCambiarRol: (codigo: string, rol: RolDeCurso) => void;
  onQuitar: (codigo: string) => void;
  onVaciar: () => void;
}

export function SelectorDeCursos({ cursos, variantesPorCurso, roles, onCambiarRol, onQuitar, onVaciar }: Props) {
  const [busqueda, setBusqueda] = useState('');

  const seleccionados = useMemo(() => {
    const codigos = Object.keys(roles);
    return codigos
      .map((codigo) => cursos.find((curso) => curso.codigo === codigo))
      .filter((curso): curso is Curso => curso !== undefined)
      .sort((a, b) => {
        const rolA = ORDEN_DE_ROLES.indexOf(roles[a.codigo] ?? 'opcional');
        const rolB = ORDEN_DE_ROLES.indexOf(roles[b.codigo] ?? 'opcional');
        return rolA - rolB || a.nombre.localeCompare(b.nombre, 'es');
      });
  }, [cursos, roles]);

  // El texto sobre el que se busca se prepara una sola vez por catálogo. Son
  // cientos de cursos y normalizarlos en cada pulsación de tecla se nota.
  const cursosBuscables = useMemo(
    () => cursos.map((curso) => ({ curso, texto: normalizarTexto(`${curso.codigo} ${curso.nombre}`) })),
    [cursos],
  );

  const coincidencias = useMemo(() => {
    if (busqueda.trim() === '') return [];

    return cursosBuscables
      .filter(({ curso, texto }) => !roles[curso.codigo] && coincideBusqueda(texto, busqueda))
      .map(({ curso }) => curso);
  }, [busqueda, cursosBuscables, roles]);

  return (
    <div className="selector">
      <Tarjeta
        titulo="Busca los cursos que puedes llevar"
        descripcion={`El catálogo tiene ${cursos.length} cursos de todas las carreras. Escribe el nombre o el código de los que te toca llevar este ciclo y añádelos a tu lista.`}
        icono={<Search size={15} aria-hidden />}
      >
        <div className="buscador">
          <Search size={15} aria-hidden />
          <input
            type="search"
            value={busqueda}
            onChange={(evento) => setBusqueda(evento.target.value)}
            placeholder="Por ejemplo: algoritmos, CS2023, cloud…"
            aria-label="Buscar cursos en el catálogo"
          />
          {busqueda && (
            <button type="button" className="buscador-limpiar" onClick={() => setBusqueda('')} aria-label="Limpiar búsqueda">
              <X size={14} aria-hidden />
            </button>
          )}
        </div>

        {busqueda.trim() !== '' && (
          <div className="resultados-busqueda">
            {coincidencias.length === 0 && <p className="texto-tenue">Ningún curso coincide con esa búsqueda.</p>}

            {coincidencias.slice(0, MAXIMO_RESULTADOS_VISIBLES).map((curso) => (
              <button
                key={curso.codigo}
                type="button"
                className="resultado"
                onClick={() => onCambiarRol(curso.codigo, 'obligatorio')}
              >
                <span className="resultado-codigo">{curso.codigo}</span>
                <span className="resultado-nombre">{curso.nombre}</span>
                <span className="resultado-detalle">
                  {curso.secciones.length} {curso.secciones.length === 1 ? 'sección' : 'secciones'}
                </span>
                <span className="resultado-anadir">Añadir</span>
              </button>
            ))}

            {coincidencias.length > MAXIMO_RESULTADOS_VISIBLES && (
              <p className="texto-tenue">
                Hay {coincidencias.length - MAXIMO_RESULTADOS_VISIBLES} coincidencias más. Escribe algo más concreto para verlas.
              </p>
            )}
          </div>
        )}
      </Tarjeta>

      <Tarjeta
        titulo={`Tu lista (${seleccionados.length})`}
        descripcion="Marca qué papel juega cada curso. Es lo que decide cuánta libertad tiene el optimizador."
        icono={<ListChecks size={15} aria-hidden />}
        acciones={
          seleccionados.length > 0 && (
            <button type="button" className="boton boton--discreto" onClick={onVaciar}>
              Vaciar lista
            </button>
          )
        }
      >
        {seleccionados.length === 0 ? (
          <Vacio icono={<ListChecks size={22} aria-hidden />} titulo="Todavía no elegiste ningún curso">
            Usa el buscador de arriba. Añade los que estés en condiciones de matricular este ciclo, incluidos los que
            solo te interesan como reemplazo o como relleno.
          </Vacio>
        ) : (
          <ul className="lista-cursos">
            {seleccionados.map((curso) => {
              const rol = roles[curso.codigo] ?? 'opcional';
              const variantes = variantesPorCurso.get(curso.codigo)?.length ?? 0;

              return (
                <li key={curso.codigo} className="curso-elegido">
                  <div className="curso-elegido-identidad">
                    <span className="curso-elegido-codigo">{curso.codigo}</span>
                    <span className="curso-elegido-nombre">{curso.nombre}</span>
                    <span className="curso-elegido-detalle">
                      {curso.secciones.length} {curso.secciones.length === 1 ? 'sección' : 'secciones'} ·{' '}
                      {variantes} {variantes === 1 ? 'forma de llevarlo' : 'formas de llevarlo'}
                    </span>
                  </div>

                  <div className="curso-elegido-acciones">
                    <Segmentado
                      valor={rol}
                      etiquetaAccesible={`Papel de ${curso.nombre}`}
                      opciones={ORDEN_DE_ROLES.map((posible) => ({
                        valor: posible,
                        texto: DESCRIPCION_DE_ROL[posible].texto,
                        descripcion: DESCRIPCION_DE_ROL[posible].explicacion,
                      }))}
                      onCambio={(nuevo) => onCambiarRol(curso.codigo, nuevo)}
                    />
                    <button
                      type="button"
                      className="boton-icono"
                      onClick={() => onQuitar(curso.codigo)}
                      aria-label={`Quitar ${curso.nombre} de la lista`}
                    >
                      <X size={15} aria-hidden />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {seleccionados.length > 0 && (
          <div className="leyenda-roles">
            {ORDEN_DE_ROLES.map((rol) => (
              <p key={rol}>
                <Check size={12} aria-hidden />
                <strong>{DESCRIPCION_DE_ROL[rol].texto}:</strong> {DESCRIPCION_DE_ROL[rol].explicacion}
              </p>
            ))}
          </div>
        )}
      </Tarjeta>
    </div>
  );
}
