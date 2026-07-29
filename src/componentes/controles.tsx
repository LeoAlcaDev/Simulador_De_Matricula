/**
 * Controles reutilizables.
 *
 * Son las piezas que se repiten por toda la aplicación. Tenerlas en un solo
 * sitio evita que el mismo botón acabe con cinco variantes de estilo según en
 * qué panel esté, y hace que un cambio de accesibilidad se aplique en todas.
 */

import { useId } from 'react';
import type { ReactNode } from 'react';

import { formatearHora, leerHora } from '../dominio/tiempo';

/** Grupo de botones donde solo uno puede estar activo. */
export function Segmentado<T extends string>({
  valor,
  opciones,
  onCambio,
  etiquetaAccesible,
}: {
  valor: T;
  opciones: ReadonlyArray<{ valor: T; texto: string; descripcion?: string }>;
  onCambio: (nuevo: T) => void;
  etiquetaAccesible: string;
}) {
  return (
    <div className="segmentado" role="group" aria-label={etiquetaAccesible}>
      {opciones.map((opcion) => (
        <button
          key={opcion.valor}
          type="button"
          className={opcion.valor === valor ? 'segmentado-activo' : ''}
          aria-pressed={opcion.valor === valor}
          title={opcion.descripcion}
          onClick={() => onCambio(opcion.valor)}
        >
          {opcion.texto}
        </button>
      ))}
    </div>
  );
}

/** Campo numérico con etiqueta, unidad opcional y límites. */
export function CampoNumero({
  etiqueta,
  valor,
  onCambio,
  minimo,
  maximo,
  unidad,
  ayuda,
}: {
  etiqueta: string;
  valor: number;
  onCambio: (nuevo: number) => void;
  minimo: number;
  maximo: number;
  unidad?: string;
  ayuda?: string;
}) {
  const id = useId();

  return (
    <label className="campo" htmlFor={id}>
      <span className="campo-etiqueta">{etiqueta}</span>
      <span className="campo-control">
        <input
          id={id}
          type="number"
          min={minimo}
          max={maximo}
          value={valor}
          onChange={(evento) => {
            const numero = Number(evento.target.value);
            if (Number.isFinite(numero)) onCambio(Math.min(maximo, Math.max(minimo, numero)));
          }}
        />
        {unidad && <span className="campo-unidad">{unidad}</span>}
      </span>
      {ayuda && <span className="campo-ayuda">{ayuda}</span>}
    </label>
  );
}

/**
 * Campo numérico que se puede dejar vacío.
 *
 * Vacío significa "sin tope", que es distinto de cero. Un cero en "máximo de
 * horas muertas" quiere decir "ni un minuto de espera", una exigencia dura;
 * dejarlo en blanco quiere decir "no me importa". Que el control distinga los
 * dos casos evita que alguien active sin querer una restricción severa.
 */
export function CampoNumeroOpcional({
  etiqueta,
  valor,
  onCambio,
  minimo,
  maximo,
  paso = 1,
  unidad,
  textoSiVacio = 'sin tope',
}: {
  etiqueta: string;
  valor: number | null;
  onCambio: (nuevo: number | null) => void;
  minimo: number;
  maximo: number;
  paso?: number;
  unidad?: string;
  textoSiVacio?: string;
}) {
  const id = useId();

  return (
    <label className="campo" htmlFor={id}>
      <span className="campo-etiqueta">{etiqueta}</span>
      <span className="campo-control">
        <input
          id={id}
          type="number"
          min={minimo}
          max={maximo}
          step={paso}
          value={valor ?? ''}
          placeholder={textoSiVacio}
          onChange={(evento) => {
            if (evento.target.value === '') {
              onCambio(null);
              return;
            }
            const numero = Number(evento.target.value);
            if (Number.isFinite(numero)) onCambio(Math.min(maximo, Math.max(minimo, numero)));
          }}
        />
        {unidad && <span className="campo-unidad">{unidad}</span>}
      </span>
      <span className="campo-ayuda">{valor === null ? `Vacío: ${textoSiVacio}` : 'Déjalo vacío para quitar el tope'}</span>
    </label>
  );
}

/** Selector de hora en punto o media hora, en minutos desde medianoche. */
export function CampoHora({
  etiqueta,
  valor,
  onCambio,
  desde,
  hasta,
}: {
  etiqueta: string;
  valor: number;
  onCambio: (nuevo: number) => void;
  desde: number;
  hasta: number;
}) {
  const id = useId();

  return (
    <label className="campo" htmlFor={id}>
      <span className="campo-etiqueta">{etiqueta}</span>
      <span className="campo-control">
        <input
          id={id}
          type="time"
          step={1800}
          value={formatearHora(valor)}
          min={formatearHora(desde)}
          max={formatearHora(hasta)}
          onChange={(evento) => {
            const minutos = leerHora(evento.target.value);
            if (minutos !== null) onCambio(Math.min(hasta, Math.max(desde, minutos)));
          }}
        />
      </span>
    </label>
  );
}

export function Interruptor({
  etiqueta,
  activo,
  onCambio,
  ayuda,
}: {
  etiqueta: string;
  activo: boolean;
  onCambio: (nuevo: boolean) => void;
  ayuda?: string;
}) {
  return (
    <label className="interruptor">
      <input type="checkbox" checked={activo} onChange={(evento) => onCambio(evento.target.checked)} />
      <span>
        {etiqueta}
        {ayuda && <em>{ayuda}</em>}
      </span>
    </label>
  );
}

/** Tarjeta con título, para agrupar controles relacionados. */
export function Tarjeta({
  titulo,
  descripcion,
  icono,
  children,
  acciones,
}: {
  titulo: string;
  descripcion?: string;
  icono?: ReactNode;
  children: ReactNode;
  acciones?: ReactNode;
}) {
  return (
    <section className="tarjeta">
      <header className="tarjeta-cabecera">
        <h3>
          {icono}
          {titulo}
        </h3>
        {acciones}
      </header>
      {descripcion && <p className="tarjeta-descripcion">{descripcion}</p>}
      {children}
    </section>
  );
}

/** Aviso en línea, en tres intensidades. */
export function Aviso({ tono, children }: { tono: 'neutro' | 'atencion' | 'alerta'; children: ReactNode }) {
  return <div className={`aviso aviso--${tono}`}>{children}</div>;
}

/** Estado vacío: qué falta y qué hacer para llenarlo. */
export function Vacio({ icono, titulo, children }: { icono: ReactNode; titulo: string; children?: ReactNode }) {
  return (
    <div className="vacio">
      <div className="vacio-icono">{icono}</div>
      <strong>{titulo}</strong>
      {children && <p>{children}</p>}
    </div>
  );
}
