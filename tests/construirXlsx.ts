/**
 * Genera un .xlsx de verdad a partir de una tabla de textos.
 *
 * Los tests del lector necesitan archivos reales, y meter un binario de ejemplo
 * en el repositorio tiene dos problemas: no se puede revisar en un diff y el
 * único archivo real disponible lleva datos personales. Construirlo aquí resuelve
 * ambos y además documenta, de paso, cómo está hecho un .xlsx por dentro.
 *
 * Se genera con la misma estructura que exporta el portal: los textos van en la
 * tabla compartida y las celdas los referencian por número.
 */

import { zipSync, strToU8 } from 'fflate';

function escaparXml(texto: string): string {
  return texto.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** 0 → "A", 26 → "AA". */
function letraDeColumna(indice: number): string {
  let letra = '';
  let restante = indice;

  do {
    letra = String.fromCharCode(65 + (restante % 26)) + letra;
    restante = Math.floor(restante / 26) - 1;
  } while (restante >= 0);

  return letra;
}

export interface OpcionesDeXlsx {
  /** Escribe los textos dentro de cada celda en vez de usar la tabla compartida. */
  usarTextosEnLinea?: boolean;
}

export function construirXlsx(filas: readonly (readonly string[])[], opciones: OpcionesDeXlsx = {}): Uint8Array {
  const textosCompartidos: string[] = [];
  const posicionDeTexto = new Map<string, number>();

  const registrarTexto = (texto: string): number => {
    const yaRegistrado = posicionDeTexto.get(texto);
    if (yaRegistrado !== undefined) return yaRegistrado;

    const posicion = textosCompartidos.length;
    textosCompartidos.push(texto);
    posicionDeTexto.set(texto, posicion);
    return posicion;
  };

  const filasXml = filas
    .map((fila, indiceDeFila) => {
      const celdas = fila
        .map((valor, indiceDeColumna) => {
          if (valor === '') return '';
          const referencia = `${letraDeColumna(indiceDeColumna)}${indiceDeFila + 1}`;

          if (opciones.usarTextosEnLinea) {
            return `<c r="${referencia}" t="inlineStr"><is><t>${escaparXml(valor)}</t></is></c>`;
          }
          return `<c r="${referencia}" t="s"><v>${registrarTexto(valor)}</v></c>`;
        })
        .join('');

      return `<row r="${indiceDeFila + 1}">${celdas}</row>`;
    })
    .join('');

  const hoja =
    '<?xml version="1.0" encoding="UTF-8"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    `<sheetData>${filasXml}</sheetData></worksheet>`;

  const tablaDeTextos =
    '<?xml version="1.0" encoding="UTF-8"?>' +
    `<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${textosCompartidos.length}">` +
    textosCompartidos.map((texto) => `<si><t>${escaparXml(texto)}</t></si>`).join('') +
    '</sst>';

  const libro =
    '<?xml version="1.0" encoding="UTF-8"?>' +
    '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    '<sheets><sheet name="Horarios" sheetId="1" r:id="rId1"/></sheets></workbook>';

  const relaciones =
    '<?xml version="1.0" encoding="UTF-8"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" ' +
    'Target="worksheets/sheet1.xml"/></Relationships>';

  return zipSync({
    'xl/workbook.xml': strToU8(libro),
    'xl/_rels/workbook.xml.rels': strToU8(relaciones),
    'xl/sharedStrings.xml': strToU8(tablaDeTextos),
    'xl/worksheets/sheet1.xml': strToU8(hoja),
  });
}

/** Encabezados y filas con la forma exacta que exporta el portal académico. */
export const ENCABEZADOS_DEL_PORTAL = [
  'Código Curso',
  'Curso',
  'Sección',
  'Sesión Grupo',
  'Modalidad',
  'Horario',
  'Frecuencia',
  'Ubicación',
  'Vacantes',
  'Matriculados',
  'Docente',
  'Correo',
];
