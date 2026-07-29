/**
 * Ensamblaje de la aplicación.
 *
 * Aquí vive el estado que comparten las distintas vistas y poco más: cada
 * pestaña es un componente independiente que recibe lo que necesita. La lógica
 * de verdad (armar variantes, detectar choques, buscar horarios) está en las
 * carpetas dominio y optimizador, sin una sola línea de React, para poder
 * probarla sin montar una interfaz.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Calendar, Database, Layers, ListChecks, Moon, SlidersHorizontal, Sun, Table2 } from 'lucide-react';

import { ConstructorDeHorario } from './componentes/ConstructorDeHorario';
import { PanelDeDatos } from './componentes/PanelDeDatos';
import { PlanesGuardados } from './componentes/PlanesGuardados';
import { PanelDeOptimizador } from './componentes/PanelDeOptimizador';
import { ResultadosDeOptimizacion, ExplicacionDeLaNota } from './componentes/ResultadosDeOptimizacion';
import { SelectorDeCursos } from './componentes/SelectorDeCursos';
import { TablaDeCatalogo } from './componentes/TablaDeCatalogo';
import { Vacio } from './componentes/controles';
import { RESTRICCIONES_LIBRES, type Restricciones } from './dominio/restricciones';
import type { Curso, Variante } from './dominio/tipos';
import { useAlmacenLocal } from './estado/useAlmacenLocal';
import { useCatalogo } from './estado/useCatalogo';
import { MAXIMO_DE_PLANES, useHorariosGuardados } from './estado/useHorariosGuardados';
import { useOptimizador } from './estado/useOptimizador';
import { useTema } from './estado/useTema';
import { repartirTonos } from './interfaz/tonos';
import type { CuposDeRelleno, PeticionDeOptimizacion, Preferencias, RolDeCurso } from './optimizador/tipos';

type Pestana = 'cursos' | 'optimizador' | 'horario' | 'planes' | 'catalogo' | 'datos';

const PESTANAS: ReadonlyArray<{ clave: Pestana; texto: string; icono: typeof Calendar }> = [
  { clave: 'cursos', texto: 'Mis cursos', icono: ListChecks },
  { clave: 'optimizador', texto: 'Optimizador', icono: SlidersHorizontal },
  { clave: 'horario', texto: 'Mi horario', icono: Calendar },
  { clave: 'planes', texto: 'Planes guardados', icono: Layers },
  { clave: 'catalogo', texto: 'Catálogo', icono: Table2 },
  { clave: 'datos', texto: 'Datos', icono: Database },
];

const MAXIMO_DE_RESULTADOS = 24;

/**
 * Completa lo que venga guardado del navegador con los valores por defecto.
 *
 * Si una versión futura añade una restricción nueva, lo guardado por una versión
 * anterior no la tendrá. Sin esta mezcla, ese campo llegaría como undefined y
 * reventaría en el primer cálculo.
 */
function normalizarRestricciones(guardadas: Partial<Restricciones>): Restricciones {
  return {
    ...RESTRICCIONES_LIBRES,
    ...guardadas,
    ventanasBloqueadas: guardadas.ventanasBloqueadas ?? [],
  };
}

export default function App() {
  const { tema, alternarTema } = useTema();
  const { estado, catalogo, variantesPorCurso, cursosPorCodigo, error, leyendoArchivo, cargarArchivo, volverAlCatalogoIncluido } =
    useCatalogo();
  const optimizador = useOptimizador(catalogo);

  const [pestana, setPestana] = useState<Pestana>('cursos');
  const [roles, setRoles] = useAlmacenLocal<Record<string, RolDeCurso>>('simulador:roles', {});
  const [seleccionGuardada, setSeleccionGuardada] = useAlmacenLocal<Record<string, string>>('simulador:seleccion', {});
  const [cantidadDePrincipales, setCantidadDePrincipales] = useAlmacenLocal('simulador:principales', 5);
  const [relleno, setRelleno] = useAlmacenLocal<CuposDeRelleno>('simulador:relleno', { cantidad: 1, modo: 'hasta' });
  const [preferencias, setPreferencias] = useAlmacenLocal<Preferencias>('simulador:preferencias', {
    franja: 'indiferente',
    huecos: 'compacto',
  });
  const [restriccionesGuardadas, setRestricciones] = useAlmacenLocal<Restricciones>(
    'simulador:restricciones',
    RESTRICCIONES_LIBRES,
  );

  const restricciones = useMemo(() => normalizarRestricciones(restriccionesGuardadas), [restriccionesGuardadas]);

  const cursosElegidos = useMemo<Curso[]>(
    () =>
      Object.keys(roles)
        .map((codigo) => cursosPorCodigo.get(codigo))
        .filter((curso): curso is Curso => curso !== undefined)
        .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
    [roles, cursosPorCodigo],
  );

  const tonos = useMemo(() => repartirTonos(cursosElegidos.map((curso) => curso.codigo)), [cursosElegidos]);

  /**
   * El horario armado se guarda como identificadores, no como objetos: así
   * ocupa poco y, sobre todo, se revalida contra el catálogo actual. Si alguien
   * carga el archivo de otro ciclo, las secciones que ya no existen se caen
   * solas en vez de quedarse como datos fantasma.
   */
  const seleccion = useMemo<Record<string, Variante>>(() => {
    const resuelta: Record<string, Variante> = {};

    for (const [codigo, id] of Object.entries(seleccionGuardada)) {
      const variante = variantesPorCurso.get(codigo)?.find((candidata) => candidata.id === id);
      if (variante) resuelta[codigo] = variante;
    }

    return resuelta;
  }, [seleccionGuardada, variantesPorCurso]);

  const cambiarRol = useCallback(
    (codigo: string, rol: RolDeCurso) => setRoles((previos) => ({ ...previos, [codigo]: rol })),
    [setRoles],
  );

  const quitarCurso = useCallback(
    (codigo: string) => {
      setRoles((previos) => {
        const copia = { ...previos };
        delete copia[codigo];
        return copia;
      });
      setSeleccionGuardada((previa) => {
        const copia = { ...previa };
        delete copia[codigo];
        return copia;
      });
    },
    [setRoles, setSeleccionGuardada],
  );

  const vaciarLista = useCallback(() => {
    setRoles({});
    setSeleccionGuardada({});
  }, [setRoles, setSeleccionGuardada]);

  /** Elegir la sección ya elegida la quita: el mismo clic sirve para poner y sacar. */
  const elegirVariante = useCallback(
    (codigo: string, variante: Variante) => {
      setSeleccionGuardada((previa) => {
        if (previa[codigo] === variante.id) {
          const copia = { ...previa };
          delete copia[codigo];
          return copia;
        }
        return { ...previa, [codigo]: variante.id };
      });
    },
    [setSeleccionGuardada],
  );

  const usarHorarioPropuesto = useCallback(
    (variantes: Variante[]) => {
      const nueva: Record<string, string> = {};
      for (const variante of variantes) nueva[variante.codigoCurso] = variante.id;

      setSeleccionGuardada(nueva);
      setPestana('horario');
    },
    [setSeleccionGuardada],
  );

  const planes = useHorariosGuardados(variantesPorCurso);

  /**
   * Mensaje breve que confirma una acción y desaparece solo.
   * Guardar un plan no cambia nada visible en la pantalla donde estás, así que
   * sin este aviso no habría forma de saber si el botón hizo algo.
   */
  const [aviso, setAviso] = useState<string | null>(null);

  useEffect(() => {
    if (!aviso) return;
    const temporizador = setTimeout(() => setAviso(null), 3500);
    return () => clearTimeout(temporizador);
  }, [aviso]);

  const guardarPlan = useCallback(
    (variantes: Variante[]) => {
      if (!catalogo) return;

      const resultado = planes.guardar(variantes, catalogo.periodo);

      if (!resultado) {
        setAviso(`Ya tienes ${MAXIMO_DE_PLANES} planes guardados. Elimina alguno para guardar este.`);
        return;
      }
      setAviso(
        resultado.yaExistia
          ? `Ese horario ya estaba guardado como «${resultado.plan.nombre}».`
          : `Guardado como «${resultado.plan.nombre}».`,
      );
    },
    [catalogo, planes],
  );

  const contarPorRol = (rol: RolDeCurso): number => Object.values(roles).filter((otro) => otro === rol).length;

  const calcular = useCallback(() => {
    const peticion: PeticionDeOptimizacion = {
      roles,
      cantidadDePrincipales,
      relleno,
      restricciones,
      preferencias,
      maximoDeResultados: MAXIMO_DE_RESULTADOS,
    };
    optimizador.calcular(peticion);
  }, [roles, cantidadDePrincipales, relleno, restricciones, preferencias, optimizador]);

  return (
    <div className="aplicacion">
      <header className="cabecera">
        <div className="cabecera-marca">
          <h1>Simulador de matrícula</h1>
          <p>
            Arma tu horario del ciclo o deja que el optimizador encuentre el mejor posible.
            {catalogo && <span className="cabecera-periodo">Periodo {catalogo.periodo}</span>}
          </p>
        </div>

        <button type="button" className="boton-icono boton-icono--borde" onClick={alternarTema} aria-label={`Cambiar a tema ${tema === 'claro' ? 'oscuro' : 'claro'}`}>
          {tema === 'claro' ? <Moon size={16} aria-hidden /> : <Sun size={16} aria-hidden />}
        </button>
      </header>

      <nav className="navegacion" aria-label="Secciones del simulador">
        {PESTANAS.map(({ clave, texto, icono: Icono }) => (
          <button
            key={clave}
            type="button"
            className={pestana === clave ? 'navegacion-boton navegacion-boton--activo' : 'navegacion-boton'}
            aria-current={pestana === clave ? 'page' : undefined}
            onClick={() => setPestana(clave)}
          >
            <Icono size={15} aria-hidden />
            {texto}
            {clave === 'cursos' && cursosElegidos.length > 0 && <span className="insignia">{cursosElegidos.length}</span>}
            {clave === 'planes' && planes.planes.length > 0 && <span className="insignia">{planes.planes.length}</span>}
          </button>
        ))}
      </nav>

      <main className="contenido">
        {estado === 'cargando' && <Vacio icono={<Database size={22} aria-hidden />} titulo="Cargando el catálogo…" />}

        {estado === 'error' && (
          <Vacio icono={<Database size={22} aria-hidden />} titulo="No se pudo cargar el catálogo">
            {error}
          </Vacio>
        )}

        {estado === 'listo' && catalogo && (
          <>
            {pestana === 'cursos' && (
              <SelectorDeCursos
                cursos={catalogo.cursos}
                variantesPorCurso={variantesPorCurso}
                roles={roles}
                onCambiarRol={cambiarRol}
                onQuitar={quitarCurso}
                onVaciar={vaciarLista}
              />
            )}

            {pestana === 'optimizador' &&
              (cursosElegidos.length === 0 ? (
                <Vacio icono={<SlidersHorizontal size={22} aria-hidden />} titulo="El optimizador necesita saber qué puedes llevar">
                  Ve a «Mis cursos» y añade las materias que estás en condiciones de matricular. El catálogo no sabe qué
                  cursos te tocan a ti, así que esa parte la pones tú una sola vez.
                </Vacio>
              ) : (
                <div className="disposicion-optimizador">
                  <PanelDeOptimizador
                    cantidadDePrincipales={cantidadDePrincipales}
                    onCantidadDePrincipales={setCantidadDePrincipales}
                    relleno={relleno}
                    onRelleno={setRelleno}
                    preferencias={preferencias}
                    onPreferencias={setPreferencias}
                    restricciones={restricciones}
                    onRestricciones={setRestricciones}
                    cursosObligatorios={contarPorRol('obligatorio')}
                    cursosOpcionales={contarPorRol('opcional')}
                    cursosDeRelleno={contarPorRol('relleno')}
                    calculando={optimizador.calculando}
                    onCalcular={calcular}
                  />

                  <div className="columna-resultados">
                    <ResultadosDeOptimizacion
                      resultado={optimizador.resultado}
                      calculando={optimizador.calculando}
                      fallo={optimizador.fallo}
                      duracion={optimizador.duracion}
                      tonos={tonos}
                      onUsarHorario={usarHorarioPropuesto}
                      onGuardarHorario={guardarPlan}
                    />
                    {optimizador.resultado && optimizador.resultado.horarios.length > 0 && <ExplicacionDeLaNota />}
                  </div>
                </div>
              ))}

            {pestana === 'horario' && (
              <ConstructorDeHorario
                cursos={cursosElegidos}
                variantesPorCurso={variantesPorCurso}
                seleccion={seleccion}
                onElegirVariante={elegirVariante}
                onQuitarCurso={(codigo) =>
                  setSeleccionGuardada((previa) => {
                    const copia = { ...previa };
                    delete copia[codigo];
                    return copia;
                  })
                }
                onVaciar={() => setSeleccionGuardada({})}
                tonos={tonos}
                restricciones={restricciones}
                periodo={catalogo.periodo}
                onGuardarPlan={guardarPlan}
              />
            )}

            {pestana === 'planes' && (
              <PlanesGuardados
                planes={planes.planes}
                periodoActual={catalogo.periodo}
                tonos={tonos}
                onUsar={usarHorarioPropuesto}
                onRenombrar={planes.renombrar}
                onEliminar={planes.eliminar}
              />
            )}

            {pestana === 'catalogo' && <TablaDeCatalogo catalogo={catalogo} />}

            {pestana === 'datos' && (
              <PanelDeDatos
                catalogo={catalogo}
                error={error}
                leyendoArchivo={leyendoArchivo}
                onCargarArchivo={cargarArchivo}
                onVolverAlIncluido={volverAlCatalogoIncluido}
              />
            )}
          </>
        )}
      </main>

      {aviso && (
        <div className="aviso-flotante" role="status">
          {aviso}
        </div>
      )}

      <footer className="pie">
        <p>
          Proyecto personal sin relación con ninguna universidad. Los horarios son una referencia para planificar; la
          matrícula real siempre manda.
        </p>
        <p>Todo se procesa en tu navegador. No hay servidor ni se guarda nada fuera de tu equipo.</p>
      </footer>
    </div>
  );
}
