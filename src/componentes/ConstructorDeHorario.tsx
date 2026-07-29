/**
 * Armado manual del horario.
 *
 * Es la vista para cuando ya sabes lo que quieres, o para retocar a mano lo que
 * propuso el optimizador. Cada sección del panel izquierdo se puede previsualizar
 * pasando el cursor por encima: aparece dibujada con trazo discontinuo sobre el
 * calendario, y si se cruza con algo ya elegido se marca en el acto.
 *
 * Las secciones que chocan no se ocultan, se muestran atenuadas y diciendo con
 * qué curso chocan. Saber que la sección 3 existe pero se cruza con Cloud es
 * información útil; que desaparezca sin explicación, no.
 */

import { useMemo, useState } from 'react';
import { AlertTriangle, Bookmark, CalendarRange, Check, Users, X } from 'lucide-react';

import { buscarChoque, listarChoques } from '../dominio/colisiones';
import { calcularMetricas } from '../dominio/metricas';
import { INICIAL_DIA, formatearHora, formatearHoras } from '../dominio/tiempo';
import type { Curso, Variante } from '../dominio/tipos';
import type { Restricciones } from '../dominio/restricciones';
import { Calendario, type BloqueDibujable } from './Calendario';
import { Exportar } from './Exportar';
import { Vacio } from './controles';

interface Props {
  cursos: Curso[];
  variantesPorCurso: ReadonlyMap<string, Variante[]>;
  seleccion: Record<string, Variante>;
  onElegirVariante: (codigo: string, variante: Variante) => void;
  onQuitarCurso: (codigo: string) => void;
  onVaciar: () => void;
  tonos: ReadonlyMap<string, number>;
  restricciones: Restricciones;
  periodo: string;
  onGuardarPlan: (variantes: Variante[]) => void;
}

export function ConstructorDeHorario({
  cursos,
  variantesPorCurso,
  seleccion,
  onElegirVariante,
  onQuitarCurso,
  onVaciar,
  tonos,
  restricciones,
  periodo,
  onGuardarPlan,
}: Props) {
  const [previsualizada, setPrevisualizada] = useState<Variante | null>(null);

  const elegidas = useMemo(() => Object.values(seleccion), [seleccion]);
  const sesiones = useMemo(() => elegidas.flatMap((variante) => variante.sesiones), [elegidas]);
  const metricas = useMemo(() => calcularMetricas(sesiones), [sesiones]);
  const choques = useMemo(() => listarChoques(sesiones), [sesiones]);

  const clavesEnConflicto = useMemo(() => {
    const claves = new Set<string>();
    for (const choque of choques) {
      claves.add(`${choque.primera.codigoCurso}#${choque.primera.dia}#${choque.primera.inicio}`);
      claves.add(`${choque.segunda.codigoCurso}#${choque.segunda.dia}#${choque.segunda.inicio}`);
    }
    return claves;
  }, [choques]);

  const bloques: BloqueDibujable[] = elegidas.flatMap((variante) =>
    variante.sesiones.map((sesion, indice) => ({
      clave: `${variante.id}#${indice}`,
      sesion,
      tono: tonos.get(variante.codigoCurso) ?? 0,
      enConflicto: clavesEnConflicto.has(`${sesion.codigoCurso}#${sesion.dia}#${sesion.inicio}`),
    })),
  );

  const vistaPrevia: BloqueDibujable[] = useMemo(() => {
    if (!previsualizada || seleccion[previsualizada.codigoCurso]?.id === previsualizada.id) return [];

    const otras = elegidas.filter((variante) => variante.codigoCurso !== previsualizada.codigoCurso);

    return previsualizada.sesiones.map((sesion, indice) => ({
      clave: `previa#${indice}`,
      sesion,
      tono: tonos.get(previsualizada.codigoCurso) ?? 0,
      enConflicto: otras.some((otra) => buscarChoque([sesion], otra.sesiones) !== null),
    }));
  }, [previsualizada, elegidas, seleccion, tonos]);

  if (cursos.length === 0) {
    return (
      <Vacio icono={<CalendarRange size={22} aria-hidden />} titulo="Primero elige tus cursos">
        En la pestaña «Mis cursos» busca las materias que puedes llevar este ciclo. Después vuelve aquí y elige la
        sección de cada una, o deja que el optimizador lo haga por ti.
      </Vacio>
    );
  }

  return (
    <div className="constructor">
      <aside className="constructor-panel" onMouseLeave={() => setPrevisualizada(null)}>
        {cursos.map((curso) => (
          <TarjetaDeCurso
            key={curso.codigo}
            curso={curso}
            variantes={variantesPorCurso.get(curso.codigo) ?? []}
            elegida={seleccion[curso.codigo] ?? null}
            otrasElegidas={elegidas.filter((variante) => variante.codigoCurso !== curso.codigo)}
            tono={tonos.get(curso.codigo) ?? 0}
            onElegir={(variante) => onElegirVariante(curso.codigo, variante)}
            onQuitar={() => onQuitarCurso(curso.codigo)}
            onPrevisualizar={setPrevisualizada}
          />
        ))}
      </aside>

      <main className="constructor-principal">
        <div className="resumen-metricas">
          <Metrica etiqueta="Cursos" valor={String(elegidas.length)} detalle={`de ${cursos.length} en tu lista`} />
          <Metrica etiqueta="Horas de clase" valor={formatearHoras(metricas.minutosDeClase)} detalle="a la semana" />
          <Metrica
            etiqueta="Días en campus"
            valor={String(metricas.diasConClase.length)}
            detalle={metricas.diasConClase.map((dia) => INICIAL_DIA[dia]).join(' ') || 'ninguno'}
          />
          <Metrica
            etiqueta="Horas muertas"
            valor={formatearHoras(metricas.minutosMuertos)}
            detalle={`peor día: ${formatearHoras(metricas.minutosMuertosPeorDia)} h`}
          />
          <Metrica
            etiqueta="Rango"
            valor={
              metricas.inicioMasTemprano === null
                ? '—'
                : `${formatearHora(metricas.inicioMasTemprano)}–${formatearHora(metricas.finMasTardio ?? 0)}`
            }
            detalle="de tu semana"
          />
          <Metrica
            etiqueta="Choques"
            valor={String(choques.length)}
            detalle={choques.length === 0 ? 'todo limpio' : 'revisa el calendario'}
            alerta={choques.length > 0}
          />
        </div>

        <Calendario
          bloques={bloques}
          vistaPrevia={vistaPrevia}
          huecos={metricas.huecos}
          ventanasBloqueadas={restricciones.ventanasBloqueadas}
          choques={choques}
        />

        {elegidas.length > 0 && (
          <>
            <Exportar variantes={elegidas} periodo={periodo} />
            <div className="constructor-pie">
              <button type="button" className="boton" onClick={() => onGuardarPlan(elegidas)}>
                <Bookmark size={14} aria-hidden />
                Guardar como plan
              </button>
              <button type="button" className="boton boton--discreto" onClick={onVaciar}>
                Vaciar el horario
              </button>
            </div>
          </>
        )}
      </main>
    </div>
  );
}

function Metrica({
  etiqueta,
  valor,
  detalle,
  alerta,
}: {
  etiqueta: string;
  valor: string;
  detalle: string;
  alerta?: boolean;
}) {
  return (
    <div className="metrica">
      <span className="metrica-etiqueta">{etiqueta}</span>
      <span className={alerta ? 'metrica-valor metrica-valor--alerta' : 'metrica-valor'}>{valor}</span>
      <span className="metrica-detalle">{detalle}</span>
    </div>
  );
}

function TarjetaDeCurso({
  curso,
  variantes,
  elegida,
  otrasElegidas,
  tono,
  onElegir,
  onQuitar,
  onPrevisualizar,
}: {
  curso: Curso;
  variantes: Variante[];
  elegida: Variante | null;
  otrasElegidas: Variante[];
  tono: number;
  onElegir: (variante: Variante) => void;
  onQuitar: () => void;
  onPrevisualizar: (variante: Variante | null) => void;
}) {
  const [abierta, setAbierta] = useState(false);

  // Se calcula una sola vez por repintado con qué choca cada variante, porque
  // esa información se necesita tanto para atenuar la fila como para explicarla.
  const evaluadas = useMemo(
    () =>
      variantes.map((variante) => ({
        variante,
        choqueCon: otrasElegidas.find((otra) => buscarChoque(variante.sesiones, otra.sesiones) !== null) ?? null,
      })),
    [variantes, otrasElegidas],
  );

  const libres = evaluadas.filter((evaluada) => evaluada.choqueCon === null).length;

  const porSeccion = useMemo(() => {
    const agrupadas = new Map<string, typeof evaluadas>();
    for (const evaluada of evaluadas) {
      const acumuladas = agrupadas.get(evaluada.variante.seccion);
      if (acumuladas) acumuladas.push(evaluada);
      else agrupadas.set(evaluada.variante.seccion, [evaluada]);
    }
    return [...agrupadas.entries()];
  }, [evaluadas]);

  return (
    <section className={`curso-tarjeta${elegida ? ' curso-tarjeta--elegida' : ''}`} style={{ ['--tono' as string]: tono }}>
      <button type="button" className="curso-tarjeta-cabecera" onClick={() => setAbierta(!abierta)} aria-expanded={abierta}>
        <span className="punto-curso" aria-hidden />
        <span className="curso-tarjeta-identidad">
          <span className="curso-tarjeta-codigo">{curso.codigo}</span>
          <span className="curso-tarjeta-nombre">{curso.nombre}</span>
        </span>
        <span className="curso-tarjeta-estado">
          {elegida ? `Sección ${elegida.seccion}` : `${libres}/${variantes.length} libres`}
        </span>
      </button>

      {elegida && (
        <div className="curso-tarjeta-elegida">
          <span className="curso-tarjeta-horas">
            {elegida.sesiones.map((sesion, indice) => (
              <span key={indice} className="pastilla-hora">
                <strong>{INICIAL_DIA[sesion.dia]}</strong>
                {formatearHora(sesion.inicio)}–{formatearHora(sesion.fin)}
              </span>
            ))}
          </span>
          <button type="button" className="boton-icono" onClick={onQuitar} aria-label={`Quitar ${curso.nombre} del horario`}>
            <X size={14} aria-hidden />
          </button>
        </div>
      )}

      {abierta && (
        <div className="curso-tarjeta-secciones">
          {porSeccion.map(([numero, opciones]) => (
            <div key={numero} className="grupo-seccion">
              <h4>
                Sección {numero}
                {opciones.length > 1 && <em>{opciones.length} combinaciones de grupo</em>}
              </h4>

              {opciones.map(({ variante, choqueCon }) => {
                const estaElegida = elegida?.id === variante.id;

                return (
                  <button
                    key={variante.id}
                    type="button"
                    className={`opcion${estaElegida ? ' opcion--elegida' : ''}${choqueCon && !estaElegida ? ' opcion--choca' : ''}`}
                    onClick={() => onElegir(variante)}
                    onMouseEnter={() => onPrevisualizar(variante)}
                    onFocus={() => onPrevisualizar(variante)}
                  >
                    {variante.gruposElegidos.length > 0 && (
                      <span className="opcion-grupos">{variante.gruposElegidos.join(' + ')}</span>
                    )}

                    <span className="opcion-horas">
                      {variante.sesiones.map((sesion, indice) => (
                        <span key={indice} className="pastilla-hora">
                          <strong>{INICIAL_DIA[sesion.dia]}</strong>
                          {formatearHora(sesion.inicio)}–{formatearHora(sesion.fin)}
                          <em>{sesion.modalidad === 'virtual' ? 'virtual' : sesion.aula}</em>
                        </span>
                      ))}
                    </span>

                    <span className="opcion-pie">
                      <span className="opcion-docentes">
                        <Users size={11} aria-hidden />
                        {variante.docentes.join(' / ')}
                      </span>
                      <span className="opcion-vacantes">{variante.vacantesMinimas} vac.</span>
                      {estaElegida && <Check size={14} aria-hidden />}
                    </span>

                    {choqueCon && !estaElegida && (
                      <span className="opcion-alerta">
                        <AlertTriangle size={11} aria-hidden />
                        Se cruza con {choqueCon.codigoCurso}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
