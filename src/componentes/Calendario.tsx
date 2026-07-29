/**
 * La rejilla semanal donde se dibuja el horario.
 *
 * El calendario es de posicionamiento absoluto sobre una rejilla de horas: cada
 * bloque se coloca calculando cuántos píxeles hay desde el inicio del día. Es
 * más código que usar una tabla, pero es la única forma de representar bien dos
 * clases que se solapan parcialmente, que es justo lo que hay que poder ver.
 */

import { AlertTriangle, Lock } from 'lucide-react';

import { HORA_MAXIMA, HORA_MINIMA, INICIAL_DIA, NOMBRE_DIA, NOMBRE_DIA_CORTO, formatearHora, formatearDuracion } from '../dominio/tiempo';
import type { Hueco } from '../dominio/metricas';
import type { Choque } from '../dominio/colisiones';
import type { Dia, SesionPlanificada } from '../dominio/tipos';
import type { VentanaBloqueada } from '../dominio/restricciones';
import type { MarcaDeDiferencia } from '../dominio/comparacion';

const DIAS_VISIBLES: Dia[] = [0, 1, 2, 3, 4, 5];

/**
 * Altura mínima, en píxeles, para que un hueco muestre cuánto dura.
 * Por debajo de esto la etiqueta no cabe entre las dos clases que lo delimitan.
 */
const ALTO_MINIMO_PARA_ETIQUETA = 30;

/** Qué significa cada marca del diff, para el texto emergente del bloque. */
const EXPLICACION_DE_MARCA: Record<MarcaDeDiferencia, string> = {
  igual: 'Igual en los dos planes.',
  cambia: 'Cambia de sección respecto al otro plan.',
  solo: 'Solo está en este plan.',
};

/** Sesión con lo que hace falta para pintarla: su tono y si está en conflicto. */
export interface BloqueDibujable {
  clave: string;
  sesion: SesionPlanificada;
  tono: number;
  enConflicto: boolean;
  /**
   * Solo al comparar dos horarios. Cuando está presente manda sobre el tono del
   * curso, porque en esa vista lo que interesa no es distinguir un curso de otro
   * sino ver de un golpe qué se movió y qué se quedó igual.
   */
  marca?: MarcaDeDiferencia;
}

interface Props {
  bloques: BloqueDibujable[];
  /** Sesiones que se muestran en trazo discontinuo, como vista previa. */
  vistaPrevia?: BloqueDibujable[];
  huecos?: Hueco[];
  ventanasBloqueadas?: VentanaBloqueada[];
  choques?: Choque[];
  /** Alto de una hora en píxeles. Controla el zoom del calendario. */
  altoDeHora?: number;
  /** Reduce márgenes y tipografía para que quepan dos calendarios a lo ancho. */
  compacto?: boolean;
}

export function Calendario({
  bloques,
  vistaPrevia = [],
  huecos = [],
  ventanasBloqueadas = [],
  choques = [],
  altoDeHora = 48,
  compacto = false,
}: Props) {
  const cantidadDeHoras = (HORA_MAXIMA - HORA_MINIMA) / 60;
  const horas = Array.from({ length: cantidadDeHoras }, (_, indice) => HORA_MINIMA + indice * 60);

  /** Distancia en píxeles desde el borde superior hasta un minuto dado. */
  const posicionDe = (minuto: number): number => ((minuto - HORA_MINIMA) / 60) * altoDeHora;

  const diasOcupados = new Set(bloques.map((bloque) => bloque.sesion.dia));

  return (
    <div className={compacto ? 'calendario calendario--compacto' : 'calendario'}>
      <div className="calendario-cabecera">
        <div className="calendario-esquina" />
        {DIAS_VISIBLES.map((dia) => {
          const ocupado = diasOcupados.has(dia);

          return (
            <div key={dia} className={`calendario-dia${ocupado ? '' : ' calendario-dia--libre'}`}>
              <span className="calendario-dia-nombre">{NOMBRE_DIA_CORTO[dia]}</span>
              {/*
                La etiqueta se escribe siempre y se oculta cuando el día tiene
                clase, en vez de no dibujarla. Así la cabecera mide lo mismo
                tenga o no días libres, que es lo que permite poner dos
                calendarios al lado y que sus rejillas arranquen a la misma
                altura. Si midieran distinto, comparar posiciones de un vistazo
                dejaría de funcionar.
              */}
              <span
                className={`calendario-dia-etiqueta${ocupado ? ' calendario-dia-etiqueta--oculta' : ''}`}
                aria-hidden={ocupado || undefined}
              >
                libre
              </span>
            </div>
          );
        })}
      </div>

      <div className="calendario-cuerpo" style={{ height: cantidadDeHoras * altoDeHora }}>
        <div className="calendario-horas">
          {horas.map((hora) => (
            <div key={hora} className="calendario-hora" style={{ height: altoDeHora }}>
              <span>{formatearHora(hora)}</span>
            </div>
          ))}
        </div>

        {DIAS_VISIBLES.map((dia) => (
          <div key={dia} className="calendario-columna">
            {horas.map((hora) => (
              <div key={hora} className="calendario-celda" style={{ height: altoDeHora }} />
            ))}

            {ventanasBloqueadas
              .filter((ventana) => ventana.dias.includes(dia))
              .map((ventana) => (
                <div
                  key={ventana.id}
                  className="calendario-ventana"
                  style={{ top: posicionDe(ventana.inicio), height: posicionDe(ventana.fin) - posicionDe(ventana.inicio) }}
                  title={`Franja bloqueada: ${ventana.etiqueta || 'sin nombre'}`}
                >
                  <Lock size={11} aria-hidden />
                  <span>{ventana.etiqueta || 'bloqueado'}</span>
                </div>
              ))}

            {huecos
              .filter((hueco) => hueco.dia === dia)
              .map((hueco) => {
                const alto = posicionDe(hueco.fin) - posicionDe(hueco.inicio);

                // En un hueco corto la etiqueta no cabe y acabaría montándose
                // sobre las clases de arriba y de abajo. No se pierde nada al
                // omitirla: el hueco se ve igual, es el espacio vacío entre dos
                // bloques, y el total de horas muertas está en las métricas.
                if (alto < ALTO_MINIMO_PARA_ETIQUETA) return null;

                return (
                  <div
                    key={`${hueco.dia}-${hueco.inicio}`}
                    className="calendario-hueco"
                    style={{ top: posicionDe(hueco.inicio), height: alto }}
                  >
                    <span>{formatearDuracion(hueco.fin - hueco.inicio)} muertas</span>
                  </div>
                );
              })}

            {vistaPrevia
              .filter((bloque) => bloque.sesion.dia === dia)
              .map((bloque) => (
                <div
                  key={`previa-${bloque.clave}`}
                  className={`calendario-bloque calendario-bloque--previa${bloque.enConflicto ? ' calendario-bloque--choca' : ''}`}
                  style={{
                    top: posicionDe(bloque.sesion.inicio),
                    height: posicionDe(bloque.sesion.fin) - posicionDe(bloque.sesion.inicio),
                    ['--tono' as string]: bloque.tono,
                  }}
                >
                  <span className="calendario-bloque-codigo">{bloque.sesion.codigoCurso}</span>
                  <span className="calendario-bloque-horas">
                    {bloque.enConflicto ? 'choca aquí' : `${formatearHora(bloque.sesion.inicio)}–${formatearHora(bloque.sesion.fin)}`}
                  </span>
                </div>
              ))}

            {bloques
              .filter((bloque) => bloque.sesion.dia === dia)
              .map((bloque) => (
                <BloqueDeClase
                  key={bloque.clave}
                  bloque={bloque}
                  arriba={posicionDe(bloque.sesion.inicio)}
                  alto={posicionDe(bloque.sesion.fin) - posicionDe(bloque.sesion.inicio)}
                />
              ))}
          </div>
        ))}
      </div>

      {choques.length > 0 && (
        <ul className="calendario-choques">
          {choques.map((choque) => (
            <li key={`${choque.primera.codigoCurso}-${choque.segunda.codigoCurso}-${choque.primera.dia}-${choque.primera.inicio}`}>
              <AlertTriangle size={13} aria-hidden />
              <strong>{choque.primera.codigoCurso}</strong> se cruza con <strong>{choque.segunda.codigoCurso}</strong> el{' '}
              {NOMBRE_DIA[choque.primera.dia].toLowerCase()} a las{' '}
              {formatearHora(Math.max(choque.primera.inicio, choque.segunda.inicio))}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function BloqueDeClase({ bloque, arriba, alto }: { bloque: BloqueDibujable; arriba: number; alto: number }) {
  const { sesion } = bloque;

  // Con poco alto no cabe todo. En vez de recortar el texto con puntos
  // suspensivos, se van quitando líneas de menos a más importantes.
  const cabeLaHora = alto >= 34;
  const cabeElAula = alto >= 52;
  const cabeElNombre = alto >= 76;

  const descripcion = [
    `${sesion.codigoCurso} · ${sesion.nombreCurso}`,
    `${sesion.nombreGrupo} (sección ${sesion.seccion})`,
    `${NOMBRE_DIA[sesion.dia]} de ${formatearHora(sesion.inicio)} a ${formatearHora(sesion.fin)}`,
    sesion.modalidad === 'virtual' ? 'Clase virtual' : `Aula ${sesion.aula}`,
    sesion.docentes.join(' / '),
    bloque.marca ? `\n${EXPLICACION_DE_MARCA[bloque.marca]}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const clases = [
    'calendario-bloque',
    bloque.enConflicto ? 'calendario-bloque--choca' : '',
    bloque.marca ? `calendario-bloque--${bloque.marca}` : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={clases} style={{ top: arriba, height: alto, ['--tono' as string]: bloque.tono }} title={descripcion}>
      <span className="calendario-bloque-codigo">
        {sesion.codigoCurso}
        <em>
          {sesion.tipo === 'laboratorio' ? 'L' : 'T'}
          {sesion.seccion}
        </em>
      </span>
      {cabeLaHora && (
        <span className="calendario-bloque-horas">
          {formatearHora(sesion.inicio)}–{formatearHora(sesion.fin)}
        </span>
      )}
      {cabeElAula && (
        <span className="calendario-bloque-aula">
          {sesion.modalidad === 'virtual' ? 'Virtual' : sesion.aula}
          {sesion.frecuencia !== 'general' && ` · semana ${sesion.frecuencia}`}
        </span>
      )}
      {cabeElNombre && <span className="calendario-bloque-nombre">{sesion.nombreCurso}</span>}
      {bloque.enConflicto && (
        <span className="calendario-bloque-alerta">
          <AlertTriangle size={11} aria-hidden /> choque
        </span>
      )}
    </div>
  );
}

/** Versión diminuta del calendario, para comparar horarios de un vistazo. */
export function CalendarioMiniatura({ bloques, ancho = 150 }: { bloques: BloqueDibujable[]; ancho?: number }) {
  const anchoDeDia = ancho / DIAS_VISIBLES.length;
  const cantidadDeHoras = (HORA_MAXIMA - HORA_MINIMA) / 60;
  const altoDeHora = 4.5;
  const alto = cantidadDeHoras * altoDeHora;

  return (
    <svg className="miniatura" width={ancho} height={alto} viewBox={`0 0 ${ancho} ${alto}`} role="img" aria-label="Vista reducida del horario">
      {DIAS_VISIBLES.map((dia) => (
        <line key={dia} x1={dia * anchoDeDia} y1={0} x2={dia * anchoDeDia} y2={alto} className="miniatura-guia" />
      ))}
      {Array.from({ length: cantidadDeHoras + 1 }, (_, indice) => (
        <line key={indice} x1={0} y1={indice * altoDeHora} x2={ancho} y2={indice * altoDeHora} className="miniatura-guia" />
      ))}
      {bloques.map((bloque) => (
        <rect
          key={bloque.clave}
          x={bloque.sesion.dia * anchoDeDia + 0.75}
          y={((bloque.sesion.inicio - HORA_MINIMA) / 60) * altoDeHora}
          width={anchoDeDia - 1.5}
          height={((bloque.sesion.fin - bloque.sesion.inicio) / 60) * altoDeHora}
          rx={1}
          className="miniatura-bloque"
          style={{ ['--tono' as string]: bloque.tono }}
        />
      ))}
    </svg>
  );
}

/** Leyenda de las iniciales de los días, usada bajo las miniaturas. */
export function TirasDeDias({ diasOcupados }: { diasOcupados: readonly Dia[] }) {
  return (
    <div className="tira-dias" aria-label="Días con clase">
      {DIAS_VISIBLES.map((dia) => (
        <span key={dia} className={diasOcupados.includes(dia) ? 'tira-dias-activo' : ''}>
          {INICIAL_DIA[dia]}
        </span>
      ))}
    </div>
  );
}
