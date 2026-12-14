/**
 * Salidas del horario: resumen de texto y archivo de calendario.
 *
 * El .ics es el que de verdad sirve: se abre en Google Calendar, Outlook o el
 * calendario del teléfono y deja las clases repetidas semana a semana. Se genera
 * en el navegador, sin enviar nada a ningún sitio.
 */

import { useCallback, useMemo, useState } from 'react';
import { CalendarPlus, ClipboardCheck, Copy } from 'lucide-react';

import { NOMBRE_DIA, formatearHora } from '../dominio/tiempo';
import type { Variante } from '../dominio/tipos';

/**
 * Cuántas semanas dura el ciclo, según el periodo. Los periodos que terminan
 * en "- 0" son el ciclo de verano, que es intensivo y mucho más corto que un
 * semestre regular. Es solo el valor inicial: el alumno puede cambiarlo.
 */
function semanasPorDefecto(periodo: string): number {
  return /-\s*0\s*$/.test(periodo) ? 8 : 16;
}

function conDosCifras(numero: number): string {
  return String(numero).padStart(2, '0');
}

/** Los ; y las , tienen significado propio en el formato iCalendar y hay que escaparlos. */
function escaparParaIcs(texto: string): string {
  return texto.replace(/[\\;,]/g, (caracter) => `\\${caracter}`).replace(/\n/g, '\\n');
}

function fechaParaIcs(fecha: Date): string {
  return (
    `${fecha.getFullYear()}${conDosCifras(fecha.getMonth() + 1)}${conDosCifras(fecha.getDate())}` +
    `T${conDosCifras(fecha.getHours())}${conDosCifras(fecha.getMinutes())}00`
  );
}

function construirIcs(variantes: readonly Variante[], primerLunes: Date, semanas: number): string {
  const lineas = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//simulador-matricula//ES', 'CALSCALE:GREGORIAN'];

  for (const variante of variantes) {
    variante.sesiones.forEach((sesion, indice) => {
      const dia = new Date(primerLunes);
      dia.setDate(primerLunes.getDate() + sesion.dia);

      const inicio = new Date(dia);
      inicio.setHours(Math.floor(sesion.inicio / 60), sesion.inicio % 60, 0, 0);

      const fin = new Date(dia);
      fin.setHours(Math.floor(sesion.fin / 60), sesion.fin % 60, 0, 0);

      const tipo = sesion.tipo === 'laboratorio' ? 'Laboratorio' : 'Teoría';
      const lugar = sesion.modalidad === 'virtual' ? 'Clase virtual' : `Aula ${sesion.aula}`;

      lineas.push(
        'BEGIN:VEVENT',
        `UID:${variante.id.replace(/[^\w|-]/g, '')}-${indice}@simulador-matricula`,
        `DTSTART:${fechaParaIcs(inicio)}`,
        `DTEND:${fechaParaIcs(fin)}`,
        `RRULE:FREQ=WEEKLY;COUNT=${semanas}`,
        `SUMMARY:${escaparParaIcs(`${variante.codigoCurso} · ${tipo}`)}`,
        `LOCATION:${escaparParaIcs(lugar)}`,
        `DESCRIPTION:${escaparParaIcs(`${variante.nombreCurso}\nSección ${variante.seccion} · ${sesion.nombreGrupo}\n${sesion.docentes.join(' / ')}`)}`,
        'END:VEVENT',
      );
    });
  }

  lineas.push('END:VCALENDAR');
  return lineas.join('\r\n');
}

/** El lunes de la semana en la que empiezan las clases, según la fecha elegida. */
function lunesDeLaSemanaDe(fechaIso: string): Date {
  const fecha = new Date(`${fechaIso}T00:00:00`);
  // getDay() devuelve 0 para domingo; se convierte a "0 = lunes" para que
  // coincida con la numeración de días que usa todo el proyecto.
  const diaDeLaSemana = (fecha.getDay() + 6) % 7;
  fecha.setDate(fecha.getDate() - diaDeLaSemana);
  return fecha;
}

export function Exportar({ variantes, periodo }: { variantes: Variante[]; periodo: string }) {
  const [inicioDeClases, setInicioDeClases] = useState(() => new Date().toISOString().slice(0, 10));
  const [semanas, setSemanas] = useState(() => semanasPorDefecto(periodo));
  const [copiado, setCopiado] = useState(false);

  const resumen = useMemo(() => {
    const lineas = [`Horario ${periodo}`, ''];

    for (const variante of variantes) {
      lineas.push(`${variante.codigoCurso}  ${variante.nombreCurso}  ·  Sección ${variante.seccion}`);

      for (const grupo of variante.grupos) {
        lineas.push(`   ${grupo.nombre} · ${grupo.modalidad === 'virtual' ? 'virtual' : 'presencial'} · ${grupo.vacantes} vacantes · ${grupo.docentes.join(' / ')}`);
        for (const sesion of grupo.sesiones) {
          lineas.push(`      ${NOMBRE_DIA[sesion.dia]} ${formatearHora(sesion.inicio)}–${formatearHora(sesion.fin)}  ${sesion.aula}`);
        }
      }
      lineas.push('');
    }

    return lineas.join('\n');
  }, [variantes, periodo]);

  const copiar = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(resumen);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      // Algunos navegadores bloquean el portapapeles sin interacción reciente.
      // El texto sigue disponible desplegando el resumen de abajo.
    }
  }, [resumen]);

  const descargarIcs = useCallback(() => {
    const contenido = construirIcs(variantes, lunesDeLaSemanaDe(inicioDeClases), Math.min(30, Math.max(1, semanas || 1)));
    const enlace = document.createElement('a');
    const url = URL.createObjectURL(new Blob([contenido], { type: 'text/calendar;charset=utf-8' }));

    enlace.href = url;
    enlace.download = 'horario.ics';
    enlace.click();
    URL.revokeObjectURL(url);
  }, [variantes, inicioDeClases, semanas]);

  return (
    <div className="exportar">
      <div className="exportar-acciones">
        <button type="button" className="boton" onClick={copiar}>
          {copiado ? <ClipboardCheck size={14} aria-hidden /> : <Copy size={14} aria-hidden />}
          {copiado ? 'Copiado' : 'Copiar resumen'}
        </button>

        <button type="button" className="boton" onClick={descargarIcs}>
          <CalendarPlus size={14} aria-hidden />
          Descargar para el calendario
        </button>

        <label className="campo campo--horizontal">
          <span className="campo-etiqueta">Primera semana de clases</span>
          <span className="campo-control">
            <input type="date" value={inicioDeClases} onChange={(evento) => setInicioDeClases(evento.target.value)} />
          </span>
        </label>

        <label className="campo campo--horizontal">
          <span className="campo-etiqueta">Semanas</span>
          <span className="campo-control">
            <input
              type="number"
              min={1}
              max={30}
              value={semanas}
              onChange={(evento) => setSemanas(Number(evento.target.value))}
              style={{ width: '4.5em' }}
            />
          </span>
        </label>
      </div>

      <details className="exportar-detalle">
        <summary>Ver el resumen en texto</summary>
        <pre>{resumen}</pre>
      </details>
    </div>
  );
}
