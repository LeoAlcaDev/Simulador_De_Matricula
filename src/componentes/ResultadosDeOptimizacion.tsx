/**
 * Los horarios que encontró el motor.
 *
 * Cada tarjeta muestra por qué ese horario quedó donde quedó: los números que
 * entraron en el cálculo, no solo el veredicto. Un ranking que no se puede
 * auditar obliga a confiar a ciegas, y aquí lo que está en juego es el ciclo
 * entero de alguien.
 */

import { ArrowRight, Ban, Bookmark, CalendarDays, Clock, Info, ListOrdered, Search, Sunrise } from 'lucide-react';

import { formatearHora, formatearHoras } from '../dominio/tiempo';
import { etiquetaCorta } from '../dominio/variantes';
import type { Variante } from '../dominio/tipos';
import { notaRelativa } from '../optimizador/costo';
import type { HorarioPropuesto, ResultadoDeOptimizacion } from '../optimizador/tipos';
import { CalendarioMiniatura, TirasDeDias, type BloqueDibujable } from './Calendario';
import { Aviso, Vacio } from './controles';

interface Props {
  resultado: ResultadoDeOptimizacion | null;
  calculando: boolean;
  fallo: string | null;
  duracion: number | null;
  tonos: ReadonlyMap<string, number>;
  onUsarHorario: (variantes: Variante[]) => void;
  onGuardarHorario: (variantes: Variante[]) => void;
}

export function ResultadosDeOptimizacion({
  resultado,
  calculando,
  fallo,
  duracion,
  tonos,
  onUsarHorario,
  onGuardarHorario,
}: Props) {
  if (calculando) {
    return (
      <div className="resultados">
        <Vacio icono={<Search size={22} aria-hidden />} titulo="Buscando…">
          El motor está probando combinaciones de secciones y descartando las que chocan.
        </Vacio>
      </div>
    );
  }

  if (fallo) {
    return (
      <div className="resultados">
        <Aviso tono="alerta">{fallo}</Aviso>
      </div>
    );
  }

  if (!resultado) {
    return (
      <div className="resultados">
        <Vacio icono={<ListOrdered size={22} aria-hidden />} titulo="Todavía no calculaste nada">
          Ajusta lo que quieres a la izquierda y pulsa «Buscar los mejores horarios». El motor probará todas las
          combinaciones posibles de secciones, descartará las que se cruzan y ordenará el resto según tus preferencias.
        </Vacio>
      </div>
    );
  }

  if (resultado.error) {
    return (
      <div className="resultados">
        <Aviso tono="alerta">{resultado.error}</Aviso>
      </div>
    );
  }

  const costos = resultado.horarios.map((horario) => horario.costo);
  const mejorCosto = Math.min(...costos);
  const peorCosto = Math.max(...costos);

  return (
    <div className="resultados">
      {resultado.horarios.length > 0 && (
        <div className="resultados-resumen">
          <span>
            <strong>{resultado.totalEncontrados.toLocaleString('es-PE')}</strong> horarios válidos · te muestro los{' '}
            {resultado.horarios.length} mejores
          </span>
          <span className="texto-tenue">
            {resultado.combinacionesExploradas.toLocaleString('es-PE')} combinaciones evaluadas
            {duracion !== null && ` en ${duracion} ms`}
          </span>
        </div>
      )}

      {resultado.busquedaIncompleta && (
        <Aviso tono="atencion">
          La búsqueda se detuvo al llegar a su tope de tiempo, así que puede haber quedado alguna combinación sin
          revisar. Lo que ves es lo mejor de lo explorado. Para una búsqueda exhaustiva, marca menos cursos como
          opcionales o añade alguna regla dura que recorte el terreno.
        </Aviso>
      )}

      {resultado.avisosDeFranja.length > 0 && (
        <div className="bloque-avisos">
          <h4>
            <Sunrise size={14} aria-hidden />
            {resultado.avisosDeFranja.length === 1
              ? 'Un curso no encaja en tu franja preferida'
              : `${resultado.avisosDeFranja.length} cursos no encajan en tu franja preferida`}
          </h4>
          <p className="texto-tenue">
            Siguen entrando en los resultados: la franja es una preferencia, no un filtro. Si quieres excluirlos de
            verdad, usa las horas límite de las reglas duras.
          </p>
          <ul>
            {resultado.avisosDeFranja.map((aviso) => (
              <li key={aviso.codigo}>
                <span className="aviso-codigo">{aviso.codigo}</span>
                <span className="aviso-nombre">{aviso.nombre}</span>
                <span className="texto-tenue">{aviso.detalle}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {resultado.horarios.length === 0 && (
        <div className="bloque-avisos bloque-avisos--alerta">
          <h4>
            <Ban size={14} aria-hidden />
            Ninguna combinación cumple todo lo que pediste
          </h4>

          {resultado.descartados.length > 0 ? (
            <>
              <p className="texto-tenue">
                Estos cursos se quedaron sin ninguna sección posible. Suelta la regla que los está matando, o bájalos a
                opcional para que el motor pueda dejarlos fuera.
              </p>
              <ul>
                {resultado.descartados.map((descarte) => (
                  <li key={descarte.codigo}>
                    <span className="aviso-codigo">{descarte.codigo}</span>
                    <span className="aviso-nombre">{descarte.nombre}</span>
                    <span className="texto-tenue">{descarte.motivos.join(' · ')}</span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="texto-tenue">
              Cada curso por separado tiene secciones válidas, pero no hay forma de combinarlos sin que se crucen entre
              sí. Prueba a bajar algún obligatorio a opcional, a pedir un curso menos, o a relajar los topes de horas
              muertas y de días en campus.
            </p>
          )}
        </div>
      )}

      <div className="rejilla-resultados">
        {resultado.horarios.map((horario, posicion) => (
          <TarjetaDeHorario
            key={horario.variantes.map((variante) => variante.id).join('~')}
            horario={horario}
            posicion={posicion}
            nota={notaRelativa(horario.costo, mejorCosto, peorCosto)}
            tonos={tonos}
            onUsar={() => onUsarHorario(horario.variantes)}
            onGuardar={() => onGuardarHorario(horario.variantes)}
          />
        ))}
      </div>
    </div>
  );
}

function TarjetaDeHorario({
  horario,
  posicion,
  nota,
  tonos,
  onUsar,
  onGuardar,
}: {
  horario: HorarioPropuesto;
  posicion: number;
  nota: number;
  tonos: ReadonlyMap<string, number>;
  onUsar: () => void;
  onGuardar: () => void;
}) {
  const bloques: BloqueDibujable[] = horario.variantes.flatMap((variante) =>
    variante.sesiones.map((sesion, indice) => ({
      clave: `${variante.id}#${indice}`,
      sesion,
      tono: tonos.get(variante.codigoCurso) ?? 0,
      enConflicto: false,
    })),
  );

  const { metricas, desglose } = horario;

  return (
    <article className={`tarjeta-horario${posicion === 0 ? ' tarjeta-horario--mejor' : ''}`}>
      <header className="tarjeta-horario-cabecera">
        <span className="tarjeta-horario-puesto">
          #{posicion + 1}
        </span>
        <span className="tarjeta-horario-nota" title="Nota relativa dentro de esta búsqueda">
          {nota}
        </span>
      </header>

      <CalendarioMiniatura bloques={bloques} />
      <TirasDeDias diasOcupados={metricas.diasConClase} />

      <dl className="tarjeta-horario-datos">
        <div>
          <dt>
            <CalendarDays size={11} aria-hidden />
            Días
          </dt>
          <dd>{metricas.diasConClase.length}</dd>
        </div>
        <div>
          <dt>
            <Clock size={11} aria-hidden />
            Horas muertas
          </dt>
          <dd>{formatearHoras(metricas.minutosMuertos)}</dd>
        </div>
        <div>
          <dt>Rango</dt>
          <dd>
            {metricas.inicioMasTemprano === null
              ? '—'
              : `${formatearHora(metricas.inicioMasTemprano)}–${formatearHora(metricas.finMasTardio ?? 0)}`}
          </dd>
        </div>
        <div>
          <dt>Vacantes mín.</dt>
          <dd>{desglose.vacantesMasAjustadas}</dd>
        </div>
      </dl>

      {(desglose.tieneSabado || desglose.minutosFueraDeFranja > 0) && (
        <div className="tarjeta-horario-notas">
          {desglose.tieneSabado && <span>Incluye sábado</span>}
          {desglose.minutosFueraDeFranja > 0 && (
            <span>{formatearHoras(desglose.minutosFueraDeFranja)} h fuera de tu franja</span>
          )}
        </div>
      )}

      <ul className="tarjeta-horario-cursos">
        {horario.variantes.map((variante) => (
          <li key={variante.id} style={{ ['--tono' as string]: tonos.get(variante.codigoCurso) ?? 0 }}>
            <span className="punto-curso" aria-hidden />
            <span className="tarjeta-horario-codigo">{variante.codigoCurso}</span>
            <span className="tarjeta-horario-nombre">{variante.nombreCurso}</span>
            <span className="tarjeta-horario-seccion">{etiquetaCorta(variante)}</span>
          </li>
        ))}
      </ul>

      <div className="tarjeta-horario-acciones">
        <button type="button" className="boton" onClick={onGuardar} title="Guardarlo como plan para compararlo luego">
          <Bookmark size={13} aria-hidden />
          Guardar
        </button>
        <button type="button" className="boton boton--principal" onClick={onUsar}>
          Usar
          <ArrowRight size={13} aria-hidden />
        </button>
      </div>
    </article>
  );
}

/** Nota al pie que explica de dónde sale la nota, para no dejarla como un número mágico. */
export function ExplicacionDeLaNota() {
  return (
    <p className="nota-al-pie">
      <Info size={12} aria-hidden />
      La nota es relativa a esta búsqueda: el mejor horario encontrado siempre saca 100. Sirve para ver cuánta
      diferencia real hay entre la primera opción y las demás, no para comparar entre búsquedas distintas.
    </p>
  );
}
