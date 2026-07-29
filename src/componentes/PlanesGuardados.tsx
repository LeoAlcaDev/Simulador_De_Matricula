/**
 * Los planes guardados y la comparación entre ellos.
 *
 * La comparación está construida alrededor de una idea: lo interesante no es ver
 * dos horarios completos uno al lado del otro, sino ver en qué se diferencian.
 * Por eso los cursos que cambian salen primero y marcados, y los que coinciden
 * quedan abajo como contexto. Con cinco cursos iguales y uno distinto, ese uno
 * es todo lo que hay que mirar para decidir.
 */

import { useMemo, useState } from 'react';
import { AlertTriangle, ArrowRight, Layers, Trash2 } from 'lucide-react';

import { compararCursos, mejoresEn, resumirHorario, type HorarioComparable } from '../dominio/comparacion';
import { INICIAL_DIA, formatearHora, formatearHoras } from '../dominio/tiempo';
import type { Variante } from '../dominio/tipos';
import type { PlanResuelto } from '../estado/useHorariosGuardados';
import { MAXIMO_DE_PLANES } from '../estado/useHorariosGuardados';
import { CalendarioMiniatura, TirasDeDias, type BloqueDibujable } from './Calendario';
import { Aviso, Vacio } from './controles';

/** Cuántos planes se pueden comparar a la vez sin que la tabla se vuelva ilegible. */
const MAXIMO_A_COMPARAR = 4;

interface Props {
  planes: PlanResuelto[];
  periodoActual: string;
  tonos: ReadonlyMap<string, number>;
  onUsar: (variantes: Variante[]) => void;
  onRenombrar: (id: string, nombre: string) => void;
  onEliminar: (id: string) => void;
}

export function PlanesGuardados({ planes, periodoActual, tonos, onUsar, onRenombrar, onEliminar }: Props) {
  const [seleccionados, setSeleccionados] = useState<string[]>([]);

  const paraComparar = useMemo<HorarioComparable[]>(
    () =>
      seleccionados
        .map((id) => planes.find((plan) => plan.id === id))
        .filter((plan): plan is PlanResuelto => plan !== undefined)
        .map((plan) => ({ id: plan.id, nombre: plan.nombre, variantes: plan.variantesResueltas })),
    [seleccionados, planes],
  );

  const alternarComparacion = (id: string): void => {
    setSeleccionados((previos) => {
      if (previos.includes(id)) return previos.filter((otro) => otro !== id);
      if (previos.length >= MAXIMO_A_COMPARAR) return previos;
      return [...previos, id];
    });
  };

  if (planes.length === 0) {
    return (
      <Vacio icono={<Layers size={22} aria-hidden />} titulo="Todavía no guardaste ningún plan">
        Un plan es un horario que apartas para volver a él o para compararlo con otro. Puedes guardarlo desde «Mi
        horario», o directamente desde cualquier resultado del optimizador. Caben {MAXIMO_DE_PLANES}.
      </Vacio>
    );
  }

  return (
    <div className="planes">
      <div className="planes-cabecera">
        <p className="texto-tenue">
          {planes.length} de {MAXIMO_DE_PLANES} planes guardados. Marca al menos dos para ver en qué se diferencian.
        </p>
        {seleccionados.length > 0 && (
          <button type="button" className="boton boton--discreto" onClick={() => setSeleccionados([])}>
            Quitar selección
          </button>
        )}
      </div>

      <div className="rejilla-planes">
        {planes.map((plan) => (
          <TarjetaDePlan
            key={plan.id}
            plan={plan}
            periodoActual={periodoActual}
            tonos={tonos}
            marcado={seleccionados.includes(plan.id)}
            puedeMarcar={seleccionados.length < MAXIMO_A_COMPARAR || seleccionados.includes(plan.id)}
            onAlternar={() => alternarComparacion(plan.id)}
            onUsar={() => onUsar(plan.variantesResueltas)}
            onRenombrar={(nombre) => onRenombrar(plan.id, nombre)}
            onEliminar={() => onEliminar(plan.id)}
          />
        ))}
      </div>

      {seleccionados.length === 1 && (
        <Aviso tono="neutro">Marca otro plan para compararlo con «{paraComparar[0]?.nombre}».</Aviso>
      )}

      {paraComparar.length >= 2 && <TablaDeComparacion horarios={paraComparar} />}
    </div>
  );
}

function TarjetaDePlan({
  plan,
  periodoActual,
  tonos,
  marcado,
  puedeMarcar,
  onAlternar,
  onUsar,
  onRenombrar,
  onEliminar,
}: {
  plan: PlanResuelto;
  periodoActual: string;
  tonos: ReadonlyMap<string, number>;
  marcado: boolean;
  puedeMarcar: boolean;
  onAlternar: () => void;
  onUsar: () => void;
  onRenombrar: (nombre: string) => void;
  onEliminar: () => void;
}) {
  const resumen = resumirHorario(plan.variantesResueltas);

  const bloques: BloqueDibujable[] = plan.variantesResueltas.flatMap((variante) =>
    variante.sesiones.map((sesion, indice) => ({
      clave: `${plan.id}-${variante.id}#${indice}`,
      sesion,
      tono: tonos.get(variante.codigoCurso) ?? 0,
      enConflicto: false,
    })),
  );

  const esDeOtroPeriodo = plan.periodo !== periodoActual;

  return (
    <article className={`plan${marcado ? ' plan--marcado' : ''}`}>
      <header className="plan-cabecera">
        <input
          className="plan-nombre"
          value={plan.nombre}
          maxLength={28}
          aria-label="Nombre del plan"
          onChange={(evento) => onRenombrar(evento.target.value)}
        />
        <button type="button" className="boton-icono" onClick={onEliminar} aria-label={`Eliminar ${plan.nombre}`}>
          <Trash2 size={14} aria-hidden />
        </button>
      </header>

      {(esDeOtroPeriodo || plan.cursosPerdidos.length > 0) && (
        <p className="plan-alerta">
          <AlertTriangle size={12} aria-hidden />
          {esDeOtroPeriodo
            ? `Lo guardaste con el catálogo de ${plan.periodo}.`
            : plan.cursosPerdidos.length === 1
              ? 'Uno de sus cursos ya no está en el catálogo cargado.'
              : `${plan.cursosPerdidos.length} de sus cursos ya no están en el catálogo cargado.`}
        </p>
      )}

      <CalendarioMiniatura bloques={bloques} />
      <TirasDeDias diasOcupados={resumen.diasConClase} />

      <dl className="plan-datos">
        <div>
          <dt>Cursos</dt>
          <dd>{resumen.cursos}</dd>
        </div>
        <div>
          <dt>Días</dt>
          <dd>{resumen.diasConClase.length}</dd>
        </div>
        <div>
          <dt>H. muertas</dt>
          <dd>{formatearHoras(resumen.minutosMuertos)}</dd>
        </div>
        <div>
          <dt>Rango</dt>
          <dd>
            {resumen.inicioMasTemprano === null
              ? '—'
              : `${formatearHora(resumen.inicioMasTemprano)}–${formatearHora(resumen.finMasTardio ?? 0)}`}
          </dd>
        </div>
      </dl>

      <div className="plan-acciones">
        <label className={`plan-comparar${puedeMarcar ? '' : ' plan-comparar--tope'}`}>
          <input type="checkbox" checked={marcado} disabled={!puedeMarcar} onChange={onAlternar} />
          Comparar
        </label>
        <button type="button" className="boton boton--principal" onClick={onUsar} disabled={resumen.cursos === 0}>
          Usar
          <ArrowRight size={13} aria-hidden />
        </button>
      </div>
    </article>
  );
}

function TablaDeComparacion({ horarios }: { horarios: HorarioComparable[] }) {
  const resumenes = horarios.map((horario) => resumirHorario(horario.variantes));
  const cursos = compararCursos(horarios);
  const cuantosDifieren = cursos.filter((curso) => curso.difiere).length;

  /** Una fila de la tabla de métricas, con los ganadores ya calculados. */
  const fila = (
    etiqueta: string,
    valores: number[],
    sentido: 'menor' | 'mayor',
    formatear: (valor: number) => string,
  ) => ({ etiqueta, textos: valores.map(formatear), mejores: mejoresEn(valores, sentido) });

  const filas = [
    fila('Cursos', resumenes.map((r) => r.cursos), 'mayor', String),
    fila('Horas de clase', resumenes.map((r) => r.minutosDeClase), 'mayor', formatearHoras),
    fila('Días en campus', resumenes.map((r) => r.diasConClase.length), 'menor', String),
    fila('Horas muertas', resumenes.map((r) => r.minutosMuertos), 'menor', formatearHoras),
    fila('Peor día de espera', resumenes.map((r) => r.minutosMuertosPeorDia), 'menor', formatearHoras),
    fila('Vacantes mínimas', resumenes.map((r) => r.vacantesMinimas), 'mayor', String),
  ];

  return (
    <section className="comparacion">
      <header className="comparacion-cabecera">
        <h3>Diferencias entre {horarios.length} planes</h3>
        <p className="texto-tenue">
          {cuantosDifieren === 0
            ? 'Llevan exactamente los mismos cursos en las mismas secciones.'
            : `${cuantosDifieren} ${cuantosDifieren === 1 ? 'curso cambia' : 'cursos cambian'} de un plan a otro. Salen primero, marcados.`}
        </p>
      </header>

      <div className="comparacion-desplazable">
        <table className="comparacion-tabla">
          <thead>
            <tr>
              <th scope="col">Curso</th>
              {horarios.map((horario) => (
                <th key={horario.id} scope="col">
                  {horario.nombre}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {cursos.map((curso) => (
              <tr key={curso.codigo} className={curso.difiere ? 'fila-difiere' : ''}>
                <th scope="row">
                  <span className="comparacion-codigo">{curso.codigo}</span>
                  <span className="comparacion-nombre">{curso.nombre}</span>
                </th>
                {curso.seccionPorHorario.map((seccion, indice) => (
                  <td key={horarios[indice]?.id ?? indice} className={seccion === null ? 'celda-ausente' : ''}>
                    {seccion ?? 'no lo lleva'}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>

          <tbody className="comparacion-metricas">
            {filas.map((f) => (
              <tr key={f.etiqueta}>
                <th scope="row">{f.etiqueta}</th>
                {f.textos.map((texto, indice) => (
                  <td key={horarios[indice]?.id ?? indice} className={f.mejores.includes(indice) ? 'celda-mejor' : ''}>
                    {texto}
                  </td>
                ))}
              </tr>
            ))}
            <tr>
              <th scope="row">Días</th>
              {resumenes.map((resumen, indice) => (
                <td key={horarios[indice]?.id ?? indice} className="celda-dias">
                  {resumen.diasConClase.map((dia) => INICIAL_DIA[dia]).join(' ') || '—'}
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row">Empieza / termina</th>
              {resumenes.map((resumen, indice) => (
                <td key={horarios[indice]?.id ?? indice}>
                  {resumen.inicioMasTemprano === null
                    ? '—'
                    : `${formatearHora(resumen.inicioMasTemprano)} · ${formatearHora(resumen.finMasTardio ?? 0)}`}
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row">Sábado</th>
              {resumenes.map((resumen, indice) => (
                <td key={horarios[indice]?.id ?? indice} className={resumen.tieneSabado ? '' : 'celda-mejor'}>
                  {resumen.tieneSabado ? 'sí' : 'no'}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>

      <p className="nota-al-pie">
        Lo resaltado es lo mejor de cada fila entre los planes comparados. Si todos empatan no se marca nada, porque
        entonces esa fila no ayuda a decidir.
      </p>
    </section>
  );
}
