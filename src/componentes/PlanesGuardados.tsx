/**
 * Los planes guardados y la comparación entre ellos.
 *
 * La comparación tiene dos niveles y ese orden es deliberado.
 *
 * Primero los dos horarios dibujados enteros, uno al lado del otro, con el color
 * indicando qué se queda igual, qué cambia de sección y qué solo está en uno de
 * los dos. Un bloque que se mueve del martes por la mañana al jueves por la
 * noche se entiende de un vistazo, y no hay tabla que lo explique mejor.
 *
 * Debajo, el detalle en números, porque hay preguntas que el dibujo no responde:
 * cuántas horas muertas acumula cada uno o cuál deja menos días de campus. Los
 * cursos que cambian salen primero y marcados.
 */

import { useMemo, useState } from 'react';
import { AlertTriangle, ArrowRight, Layers, Trash2 } from 'lucide-react';

import {
  compararCursos,
  marcarCursos,
  mejoresEn,
  resumirHorario,
  type HorarioComparable,
} from '../dominio/comparacion';
import { calcularMetricas } from '../dominio/metricas';
import { INICIAL_DIA, formatearHora, formatearHoras } from '../dominio/tiempo';
import type { Variante } from '../dominio/tipos';
import type { PlanResuelto } from '../estado/useHorariosGuardados';
import { MAXIMO_DE_PLANES } from '../estado/useHorariosGuardados';
import { Calendario, CalendarioMiniatura, TirasDeDias, type BloqueDibujable } from './Calendario';
import { Aviso, Segmentado, Vacio } from './controles';

/**
 * Cuántos planes se comparan a la vez.
 *
 * Son dos porque la comparación enseña los calendarios completos uno al lado del
 * otro. Con tres, cada columna de día baja de setenta píxeles y deja de leerse;
 * y la pregunta "en qué se diferencian" tiene sentido natural entre dos, no
 * entre cinco.
 */
const MAXIMO_A_COMPARAR = 2;

/** Alto de una hora al comparar. Con esto la semana entera cabe sin desplazarse. */
const ALTO_DE_HORA_AL_COMPARAR = 34;

/** Cómo se colorean los bloques de los dos calendarios. */
type ModoDeColor = 'diferencias' | 'curso';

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

      {paraComparar.length >= 2 && <Comparacion horarios={paraComparar} tonos={tonos} />}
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

/**
 * Los dos horarios dibujados enteros, uno al lado del otro.
 *
 * Leer una tabla de diferencias funciona, pero ver la semana es otra cosa: un
 * bloque que se mueve del martes por la mañana al jueves por la noche se
 * entiende de un vistazo y no hay párrafo que lo explique mejor.
 *
 * El modo «diferencias» reduce los dos calendarios a tres estados: lo que se
 * queda igual pierde peso visual, lo que cambia de sección se marca, y lo que
 * solo existe en uno de los dos se marca de otra forma. Así la vista responde a
 * la única pregunta que importa aquí, que es qué cambia entre un plan y otro.
 */
function CalendariosEnParalelo({
  horarios,
  tonos,
  modo,
}: {
  horarios: HorarioComparable[];
  tonos: ReadonlyMap<string, number>;
  modo: ModoDeColor;
}) {
  return (
    <div className="comparacion-calendarios">
      {horarios.map((horario, indice) => {
        const otro = horarios[indice === 0 ? 1 : 0];
        const marcas = otro ? marcarCursos(horario.variantes, otro.variantes) : new Map();
        const metricas = calcularMetricas(horario.variantes.flatMap((variante) => variante.sesiones));

        const bloques: BloqueDibujable[] = horario.variantes.flatMap((variante) =>
          variante.sesiones.map((sesion, posicion) => ({
            clave: `${horario.id}-${variante.id}#${posicion}`,
            sesion,
            tono: tonos.get(variante.codigoCurso) ?? 0,
            enConflicto: false,
            ...(modo === 'diferencias' ? { marca: marcas.get(variante.codigoCurso) ?? 'solo' } : {}),
          })),
        );

        return (
          <figure key={horario.id} className="comparacion-columna">
            <figcaption className="comparacion-titulo">
              <strong>{horario.nombre}</strong>
              <span className="texto-tenue">
                {horario.variantes.length} cursos · {metricas.diasConClase.length} días ·{' '}
                {formatearHoras(metricas.minutosMuertos)} h muertas
              </span>
            </figcaption>
            <Calendario bloques={bloques} huecos={metricas.huecos} altoDeHora={ALTO_DE_HORA_AL_COMPARAR} compacto />
          </figure>
        );
      })}
    </div>
  );
}

function LeyendaDelDiff() {
  return (
    <ul className="leyenda-diff" aria-label="Qué significa cada color">
      <li>
        <span className="muestra-diff muestra-diff--igual" aria-hidden />
        Igual en los dos
      </li>
      <li>
        <span className="muestra-diff muestra-diff--cambia" aria-hidden />
        Cambia de sección
      </li>
      <li>
        <span className="muestra-diff muestra-diff--solo" aria-hidden />
        Solo en ese plan
      </li>
    </ul>
  );
}

function Comparacion({ horarios, tonos }: { horarios: HorarioComparable[]; tonos: ReadonlyMap<string, number> }) {
  const [modo, setModo] = useState<ModoDeColor>('diferencias');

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
        <div>
          <h3>
            {horarios[0]?.nombre} frente a {horarios[1]?.nombre}
          </h3>
          <p className="texto-tenue">
            {cuantosDifieren === 0
              ? 'Los dos planes llevan exactamente los mismos cursos en las mismas secciones.'
              : `${cuantosDifieren} ${cuantosDifieren === 1 ? 'curso cambia' : 'cursos cambian'} de un plan al otro.`}
          </p>
        </div>

        <Segmentado
          valor={modo}
          etiquetaAccesible="Cómo colorear los calendarios"
          opciones={[
            { valor: 'diferencias', texto: 'Resaltar diferencias', descripcion: 'Pinta según lo que cambia entre los dos planes.' },
            { valor: 'curso', texto: 'Color por curso', descripcion: 'Cada curso con su color, como en el resto de la aplicación.' },
          ]}
          onCambio={setModo}
        />
      </header>

      {modo === 'diferencias' && <LeyendaDelDiff />}

      <CalendariosEnParalelo horarios={horarios} tonos={tonos} modo={modo} />

      <h4 className="comparacion-subtitulo">El detalle, en números</h4>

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
