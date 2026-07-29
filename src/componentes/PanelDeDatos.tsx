/**
 * Origen de los datos y carga de otro ciclo.
 *
 * La aplicación viene con un catálogo incluido, pero un catálogo caduca: el
 * ciclo que viene tendrá otros horarios. Por eso cualquiera puede sustituirlo
 * con el .xlsx que descarga del portal, sin tocar el código ni esperar a que
 * alguien publique una versión nueva.
 *
 * El archivo se lee entero en el navegador. No hay servidor al que subirlo, así
 * que ni el archivo ni nada de lo que contiene sale del equipo.
 */

import { useCallback, useRef, useState } from 'react';
import { Database, FileSpreadsheet, RotateCcw, ShieldCheck, Upload } from 'lucide-react';

import type { Catalogo } from '../dominio/tipos';
import { Aviso, Tarjeta } from './controles';

interface Props {
  catalogo: Catalogo | null;
  error: string | null;
  leyendoArchivo: boolean;
  onCargarArchivo: (archivo: File) => void;
  onVolverAlIncluido: () => void;
}

export function PanelDeDatos({ catalogo, error, leyendoArchivo, onCargarArchivo, onVolverAlIncluido }: Props) {
  const entradaRef = useRef<HTMLInputElement>(null);
  const [arrastrando, setArrastrando] = useState(false);

  const usaArchivoPropio = catalogo?.origen === 'Archivo cargado por ti';

  const recibirArchivo = useCallback(
    (archivos: FileList | null) => {
      const archivo = archivos?.[0];
      if (archivo) onCargarArchivo(archivo);
    },
    [onCargarArchivo],
  );

  const totalDeSecciones =
    catalogo?.cursos.reduce((total, curso) => total + curso.secciones.length, 0) ?? 0;

  return (
    <div className="panel-datos">
      <Tarjeta
        titulo="Datos en uso"
        descripcion="De aquí salen todos los horarios que ves en el simulador."
        icono={<Database size={15} aria-hidden />}
        acciones={
          usaArchivoPropio && (
            <button type="button" className="boton boton--discreto" onClick={onVolverAlIncluido}>
              <RotateCcw size={14} aria-hidden />
              Volver al catálogo incluido
            </button>
          )
        }
      >
        {catalogo ? (
          <dl className="datos-resumen">
            <div>
              <dt>Periodo</dt>
              <dd>{catalogo.periodo}</dd>
            </div>
            <div>
              <dt>Origen</dt>
              <dd>{catalogo.origen}</dd>
            </div>
            <div>
              <dt>Cursos</dt>
              <dd>{catalogo.cursos.length}</dd>
            </div>
            <div>
              <dt>Secciones</dt>
              <dd>{totalDeSecciones}</dd>
            </div>
          </dl>
        ) : (
          <p className="texto-tenue">Cargando el catálogo…</p>
        )}
      </Tarjeta>

      <Tarjeta
        titulo="Usar el horario de otro ciclo"
        descripcion="Descarga del portal académico el reporte de consulta de horarios en formato Excel y suéltalo aquí. El simulador entiende ese archivo tal cual, sin que tengas que editarlo."
        icono={<FileSpreadsheet size={15} aria-hidden />}
      >
        <div
          className={`zona-carga${arrastrando ? ' zona-carga--activa' : ''}`}
          onDragOver={(evento) => {
            evento.preventDefault();
            setArrastrando(true);
          }}
          onDragLeave={() => setArrastrando(false)}
          onDrop={(evento) => {
            evento.preventDefault();
            setArrastrando(false);
            recibirArchivo(evento.dataTransfer.files);
          }}
        >
          <Upload size={22} aria-hidden />
          <p>
            <strong>Arrastra aquí tu archivo .xlsx</strong>
            <br />o
          </p>
          <button type="button" className="boton" onClick={() => entradaRef.current?.click()} disabled={leyendoArchivo}>
            {leyendoArchivo ? 'Leyendo…' : 'Elegir archivo'}
          </button>
          <input
            ref={entradaRef}
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="solo-lectores"
            onChange={(evento) => {
              recibirArchivo(evento.target.files);
              // Se limpia el valor para que volver a elegir el mismo archivo
              // dispare el evento de cambio otra vez.
              evento.target.value = '';
            }}
          />
        </div>

        {error && <Aviso tono="alerta">{error}</Aviso>}

        <div className="nota-privacidad">
          <ShieldCheck size={15} aria-hidden />
          <div>
            <strong>Tu archivo no se sube a ningún sitio.</strong>
            <p>
              El simulador no tiene servidor: todo el procesamiento ocurre dentro de tu navegador. Además, al leer el
              archivo se ignora por completo la columna de correos de los docentes, así que ese dato ni siquiera llega
              a cargarse en memoria.
            </p>
          </div>
        </div>
      </Tarjeta>
    </div>
  );
}
