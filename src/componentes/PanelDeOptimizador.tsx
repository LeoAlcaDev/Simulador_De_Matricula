/**
 * Los ajustes de la búsqueda.
 *
 * El panel está partido en dos mitades con una diferencia importante entre
 * ellas, y esa diferencia se repite en los textos porque es la fuente número uno
 * de confusión:
 *
 *   Preferencias  ordenan los resultados. Nada se elimina.
 *   Reglas duras  eliminan resultados. Lo que no cumple, no aparece.
 *
 * Pedir "prefiero la mañana" y encontrarse un curso de las ocho de la noche no
 * es un fallo: es que ese curso no se dicta por la mañana. Para que no aparezca
 * hay que usar una regla dura, y el panel lo dice con esas palabras.
 */

import { CalendarClock, Clock3, Coffee, Layers, Lock, Plus, SlidersHorizontal, Sunrise, Trash2 } from 'lucide-react';

import { HORA_MAXIMA, HORA_MINIMA, NOMBRE_DIA_CORTO, formatearHora } from '../dominio/tiempo';
import type { Dia } from '../dominio/tipos';
import type { Restricciones, VentanaBloqueada } from '../dominio/restricciones';
import type { CuposDeRelleno, Preferencias } from '../optimizador/tipos';
import { FRANJA_MANANA, FRANJA_TARDE } from '../optimizador/costo';
import { Aviso, CampoHora, CampoNumero, CampoNumeroOpcional, Interruptor, Segmentado, Tarjeta } from './controles';

const TODOS_LOS_DIAS: Dia[] = [0, 1, 2, 3, 4, 5];

/** Descanso que se propone al activarlo por primera vez: la hora del almuerzo. */
const DESCANSO_POR_DEFECTO = { minutos: 60, inicio: 12 * 60, fin: 15 * 60 };

interface Props {
  cantidadDePrincipales: number;
  onCantidadDePrincipales: (nueva: number) => void;
  relleno: CuposDeRelleno;
  onRelleno: (nuevo: CuposDeRelleno) => void;
  preferencias: Preferencias;
  onPreferencias: (nuevas: Preferencias) => void;
  restricciones: Restricciones;
  onRestricciones: (nuevas: Restricciones) => void;
  cursosObligatorios: number;
  cursosOpcionales: number;
  cursosDeRelleno: number;
  calculando: boolean;
  onCalcular: () => void;
}

export function PanelDeOptimizador({
  cantidadDePrincipales,
  onCantidadDePrincipales,
  relleno,
  onRelleno,
  preferencias,
  onPreferencias,
  restricciones,
  onRestricciones,
  cursosObligatorios,
  cursosOpcionales,
  cursosDeRelleno,
  calculando,
  onCalcular,
}: Props) {
  const candidatosPrincipales = cursosObligatorios + cursosOpcionales;
  const faltanCandidatos = candidatosPrincipales < cantidadDePrincipales;
  const sobranObligatorios = cursosObligatorios > cantidadDePrincipales;

  const cambiarRestriccion = <C extends keyof Restricciones>(clave: C, valor: Restricciones[C]): void => {
    onRestricciones({ ...restricciones, [clave]: valor });
  };

  const anadirVentana = (): void => {
    const nueva: VentanaBloqueada = {
      id: `ventana-${Date.now()}`,
      dias: [0, 1, 2, 3, 4],
      inicio: 13 * 60,
      fin: 14 * 60,
      etiqueta: '',
    };
    cambiarRestriccion('ventanasBloqueadas', [...restricciones.ventanasBloqueadas, nueva]);
  };

  const cambiarVentana = (id: string, cambios: Partial<VentanaBloqueada>): void => {
    cambiarRestriccion(
      'ventanasBloqueadas',
      restricciones.ventanasBloqueadas.map((ventana) => (ventana.id === id ? { ...ventana, ...cambios } : ventana)),
    );
  };

  const quitarVentana = (id: string): void => {
    cambiarRestriccion(
      'ventanasBloqueadas',
      restricciones.ventanasBloqueadas.filter((ventana) => ventana.id !== id),
    );
  };

  return (
    <div className="panel-optimizador">
      <Tarjeta
        titulo="Cuántos cursos quieres"
        descripcion="Los principales son tus obligatorios más los opcionales que el motor elija. El relleno se cuenta aparte."
        icono={<Layers size={15} aria-hidden />}
      >
        <div className="fila-campos">
          <CampoNumero
            etiqueta="Cursos principales"
            valor={cantidadDePrincipales}
            onCambio={onCantidadDePrincipales}
            minimo={1}
            maximo={10}
            ayuda={`Tienes ${cursosObligatorios} obligatorios y ${cursosOpcionales} opcionales`}
          />
          <CampoNumero
            etiqueta="Cursos de relleno"
            valor={relleno.cantidad}
            onCambio={(cantidad) => onRelleno({ ...relleno, cantidad })}
            minimo={0}
            maximo={5}
            ayuda={`Marcaste ${cursosDeRelleno} como relleno`}
          />
          <div className="campo">
            <span className="campo-etiqueta">Modo del relleno</span>
            <Segmentado
              valor={relleno.modo}
              etiquetaAccesible="Modo del relleno"
              opciones={[
                { valor: 'exacto', texto: 'Exactamente', descripcion: 'Todos los horarios llevarán esa cantidad de relleno.' },
                { valor: 'hasta', texto: 'Hasta', descripcion: 'Se aceptan horarios con menos relleno, incluso con ninguno.' },
              ]}
              onCambio={(modo) => onRelleno({ ...relleno, modo })}
            />
          </div>
        </div>

        {sobranObligatorios && (
          <Aviso tono="alerta">
            Marcaste {cursosObligatorios} cursos como obligatorios pero pediste un horario de {cantidadDePrincipales}. Sube
            la cantidad o baja alguno a opcional.
          </Aviso>
        )}
        {!sobranObligatorios && faltanCandidatos && (
          <Aviso tono="atencion">
            Pediste {cantidadDePrincipales} cursos principales pero solo tienes {candidatosPrincipales} candidatos. Añade
            más cursos a tu lista o baja la cantidad.
          </Aviso>
        )}
      </Tarjeta>

      <Tarjeta
        titulo="Qué prefieres"
        descripcion="Esto ordena los resultados, no los filtra. Un curso que solo se dicta de noche seguirá apareciendo aunque prefieras la mañana; simplemente quedará más abajo."
        icono={<SlidersHorizontal size={15} aria-hidden />}
      >
        <div className="eje">
          <div className="eje-titulo">
            <Sunrise size={14} aria-hidden />
            <span>Franja del día</span>
          </div>
          <Segmentado
            valor={preferencias.franja}
            etiquetaAccesible="Franja del día preferida"
            opciones={[
              {
                valor: 'manana',
                texto: `Mañana · ${formatearHora(FRANJA_MANANA.inicio)}–${formatearHora(FRANJA_MANANA.fin)}`,
              },
              {
                valor: 'tarde',
                texto: `Tarde · ${formatearHora(FRANJA_TARDE.inicio)}–${formatearHora(FRANJA_TARDE.fin)}`,
              },
              { valor: 'indiferente', texto: 'Me da igual' },
            ]}
            onCambio={(franja) => onPreferencias({ ...preferencias, franja })}
          />
          {preferencias.franja !== 'indiferente' && (
            <p className="eje-nota">
              La franja se recorta a tus límites duros. Ahora mismo cuenta como{' '}
              {preferencias.franja === 'manana' ? 'mañana' : 'tarde'} el tramo{' '}
              <strong>
                {formatearHora(
                  Math.max(
                    preferencias.franja === 'manana' ? FRANJA_MANANA.inicio : FRANJA_TARDE.inicio,
                    restricciones.horaMinima,
                  ),
                )}
                –
                {formatearHora(
                  Math.min(
                    preferencias.franja === 'manana' ? FRANJA_MANANA.fin : FRANJA_TARDE.fin,
                    restricciones.horaMaxima,
                  ),
                )}
              </strong>
              .
            </p>
          )}
        </div>

        <div className="eje">
          <div className="eje-titulo">
            <Clock3 size={14} aria-hidden />
            <span>Tiempo entre clases</span>
          </div>
          <Segmentado
            valor={preferencias.huecos}
            etiquetaAccesible="Preferencia de huecos entre clases"
            opciones={[
              { valor: 'compacto', texto: 'Compacto', descripcion: 'Clases lo más seguidas posible.' },
              { valor: 'holgado', texto: 'Holgado', descripcion: 'Con espacio para comer, estudiar o moverte.' },
              { valor: 'indiferente', texto: 'Me da igual' },
            ]}
            onCambio={(huecos) => onPreferencias({ ...preferencias, huecos })}
          />
          <p className="eje-nota">
            {preferencias.huecos === 'compacto' && 'Se penaliza cada hora de espera entre clases.'}
            {preferencias.huecos === 'holgado' &&
              'Se busca alrededor de hora y media de aire por día. Pasado ese punto, más espera ya no suma.'}
            {preferencias.huecos === 'indiferente' &&
              'Las horas muertas pesan poco, pero no cero: entre dos horarios parecidos gana el que te haga esperar menos.'}
          </p>
        </div>
      </Tarjeta>

      <Tarjeta
        titulo="Reglas duras"
        descripcion="Aquí sí se elimina. Lo que no cumpla estas condiciones no aparecerá en ningún resultado."
        icono={<Lock size={15} aria-hidden />}
      >
        <div className="fila-campos">
          <CampoHora
            etiqueta="Nada empieza antes de"
            valor={restricciones.horaMinima}
            onCambio={(hora) => cambiarRestriccion('horaMinima', Math.min(hora, restricciones.horaMaxima - 60))}
            desde={HORA_MINIMA}
            hasta={HORA_MAXIMA - 60}
          />
          <CampoHora
            etiqueta="Nada termina después de"
            valor={restricciones.horaMaxima}
            onCambio={(hora) => cambiarRestriccion('horaMaxima', Math.max(hora, restricciones.horaMinima + 60))}
            desde={HORA_MINIMA + 60}
            hasta={HORA_MAXIMA}
          />
          <CampoNumeroOpcional
            etiqueta="Máximo de días en campus"
            valor={restricciones.maximoDiasEnCampus}
            onCambio={(valor) => cambiarRestriccion('maximoDiasEnCampus', valor)}
            minimo={1}
            maximo={6}
            unidad="días"
          />
        </div>

        <Interruptor
          etiqueta="Sin clases el sábado"
          activo={restricciones.sinSabado}
          onCambio={(activo) => cambiarRestriccion('sinSabado', activo)}
          ayuda="Descarta cualquier sección con sesión sabatina."
        />

        <div className="fila-campos">
          <CampoNumeroOpcional
            etiqueta="Máx. horas muertas en un día"
            valor={restricciones.maximoMinutosMuertosPorDia === null ? null : restricciones.maximoMinutosMuertosPorDia / 60}
            onCambio={(horas) => cambiarRestriccion('maximoMinutosMuertosPorDia', horas === null ? null : horas * 60)}
            minimo={0}
            maximo={12}
            paso={0.5}
            unidad="h"
          />
          <CampoNumeroOpcional
            etiqueta="Máx. horas muertas en la semana"
            valor={
              restricciones.maximoMinutosMuertosPorSemana === null ? null : restricciones.maximoMinutosMuertosPorSemana / 60
            }
            onCambio={(horas) => cambiarRestriccion('maximoMinutosMuertosPorSemana', horas === null ? null : horas * 60)}
            minimo={0}
            maximo={40}
            paso={0.5}
            unidad="h"
          />
        </div>
      </Tarjeta>

      <Tarjeta
        titulo="Descanso flexible"
        descripcion="Un rato libre que debe existir todos los días con clase, sin fijar la hora exacta. Es lo que quieres para almorzar: da igual comer a las 12 o a la 1, lo que importa es tener el hueco."
        icono={<Coffee size={15} aria-hidden />}
      >
        <Interruptor
          etiqueta="Reservar un rato libre cada día"
          activo={restricciones.descanso !== null}
          onCambio={(activo) => cambiarRestriccion('descanso', activo ? DESCANSO_POR_DEFECTO : null)}
        />

        {restricciones.descanso && (
          <div className="fila-campos">
            <CampoNumero
              etiqueta="Minutos seguidos"
              valor={restricciones.descanso.minutos}
              onCambio={(minutos) =>
                restricciones.descanso && cambiarRestriccion('descanso', { ...restricciones.descanso, minutos })
              }
              minimo={15}
              maximo={240}
              unidad="min"
            />
            <CampoHora
              etiqueta="En algún momento desde"
              valor={restricciones.descanso.inicio}
              onCambio={(inicio) =>
                restricciones.descanso && cambiarRestriccion('descanso', { ...restricciones.descanso, inicio })
              }
              desde={HORA_MINIMA}
              hasta={HORA_MAXIMA - 30}
            />
            <CampoHora
              etiqueta="hasta"
              valor={restricciones.descanso.fin}
              onCambio={(fin) => restricciones.descanso && cambiarRestriccion('descanso', { ...restricciones.descanso, fin })}
              desde={HORA_MINIMA + 30}
              hasta={HORA_MAXIMA}
            />
          </div>
        )}
      </Tarjeta>

      <Tarjeta
        titulo="Franjas bloqueadas"
        descripcion="Horas concretas que deben quedar completamente libres, por ejemplo porque trabajas o entrenas. A diferencia del descanso flexible, aquí la hora sí es fija."
        icono={<CalendarClock size={15} aria-hidden />}
        acciones={
          <button type="button" className="boton boton--discreto" onClick={anadirVentana}>
            <Plus size={14} aria-hidden />
            Añadir franja
          </button>
        }
      >
        {restricciones.ventanasBloqueadas.length === 0 ? (
          <p className="texto-tenue">No bloqueaste ninguna franja. Todo el horario está disponible.</p>
        ) : (
          <ul className="lista-ventanas">
            {restricciones.ventanasBloqueadas.map((ventana) => (
              <li key={ventana.id} className="ventana">
                <div className="ventana-dias" role="group" aria-label="Días en los que aplica la franja">
                  {TODOS_LOS_DIAS.map((dia) => {
                    const activo = ventana.dias.includes(dia);
                    return (
                      <button
                        key={dia}
                        type="button"
                        className={activo ? 'dia-chip dia-chip--activo' : 'dia-chip'}
                        aria-pressed={activo}
                        onClick={() =>
                          cambiarVentana(ventana.id, {
                            dias: activo ? ventana.dias.filter((otro) => otro !== dia) : [...ventana.dias, dia],
                          })
                        }
                      >
                        {NOMBRE_DIA_CORTO[dia]}
                      </button>
                    );
                  })}
                </div>

                <div className="ventana-horas">
                  <CampoHora
                    etiqueta="Desde"
                    valor={ventana.inicio}
                    onCambio={(inicio) => cambiarVentana(ventana.id, { inicio: Math.min(inicio, ventana.fin - 30) })}
                    desde={HORA_MINIMA}
                    hasta={HORA_MAXIMA - 30}
                  />
                  <CampoHora
                    etiqueta="Hasta"
                    valor={ventana.fin}
                    onCambio={(fin) => cambiarVentana(ventana.id, { fin: Math.max(fin, ventana.inicio + 30) })}
                    desde={HORA_MINIMA + 30}
                    hasta={HORA_MAXIMA}
                  />
                  <label className="campo">
                    <span className="campo-etiqueta">Motivo</span>
                    <span className="campo-control">
                      <input
                        type="text"
                        value={ventana.etiqueta}
                        maxLength={30}
                        placeholder="trabajo, gimnasio…"
                        onChange={(evento) => cambiarVentana(ventana.id, { etiqueta: evento.target.value })}
                      />
                    </span>
                  </label>
                  <button
                    type="button"
                    className="boton-icono"
                    onClick={() => quitarVentana(ventana.id)}
                    aria-label="Quitar esta franja bloqueada"
                  >
                    <Trash2 size={15} aria-hidden />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Tarjeta>

      <button
        type="button"
        className="boton boton--principal boton--grande"
        onClick={onCalcular}
        disabled={calculando || sobranObligatorios || faltanCandidatos || candidatosPrincipales === 0}
      >
        {calculando ? 'Calculando…' : 'Buscar los mejores horarios'}
      </button>
    </div>
  );
}
