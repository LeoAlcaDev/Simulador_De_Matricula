/**
 * Lector de archivos .xlsx.
 *
 * Un .xlsx no es un formato binario misterioso: es un ZIP con varios XML dentro.
 * Los que interesan son tres:
 *
 *   xl/workbook.xml         la lista de hojas del libro
 *   xl/sharedStrings.xml    todos los textos del archivo, guardados una sola vez
 *   xl/worksheets/sheetN.xml  las celdas, que apuntan a esos textos por número
 *
 * Ese último detalle explica por qué hace falta leer los tres: para ahorrar
 * espacio, una celda con texto no guarda el texto sino su posición en la tabla
 * compartida. La celda dice "el string 412" y hay que ir a buscarlo.
 *
 * Se lee a mano en vez de usar una librería de hojas de cálculo por tres razones:
 * el formato que exporta el portal es siempre el mismo y muy simple, así se
 * evita sumar cientos de kilobytes al bundle, y se reduce la superficie de
 * terceros en un archivo que viene de fuera. La única dependencia es fflate,
 * que solo descomprime el ZIP.
 */

import { unzipSync } from 'fflate';
import { leerAtributo, recorrerElementos, textoDeEtiquetasT } from './xml';

/** Un archivo más grande que esto no es un reporte de horarios. */
const TAMANO_MAXIMO_COMPRIMIDO = 25 * 1024 * 1024;

/**
 * Tope de lo que se descomprime. Un ZIP puede ser diminuto y expandirse a
 * gigabytes; poner un techo evita que un archivo malformado o malicioso tumbe
 * la pestaña del navegador.
 */
const TAMANO_MAXIMO_DESCOMPRIMIDO = 120 * 1024 * 1024;

export class ErrorDeLectura extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = 'ErrorDeLectura';
  }
}

/** "AB12" → 27 (la columna AB es la número 27, contando desde cero). */
export function indiceDeColumna(referencia: string): number {
  let indice = 0;

  for (const caracter of referencia) {
    const codigo = caracter.charCodeAt(0);
    const esLetra = codigo >= 65 && codigo <= 90;
    if (!esLetra) break;
    indice = indice * 26 + (codigo - 64);
  }

  return indice - 1;
}

function descomprimir(archivo: Uint8Array): Record<string, Uint8Array> {
  if (archivo.byteLength > TAMANO_MAXIMO_COMPRIMIDO) {
    throw new ErrorDeLectura('El archivo pesa demasiado para ser un reporte de horarios.');
  }

  let acumulado = 0;

  try {
    return unzipSync(archivo, {
      filter: (entrada) => {
        const nombre = entrada.name;
        const interesa =
          nombre === 'xl/workbook.xml' ||
          nombre === 'xl/_rels/workbook.xml.rels' ||
          nombre === 'xl/sharedStrings.xml' ||
          nombre.startsWith('xl/worksheets/');

        if (!interesa) return false;

        acumulado += entrada.originalSize ?? 0;
        if (acumulado > TAMANO_MAXIMO_DESCOMPRIMIDO) {
          throw new ErrorDeLectura('El contenido del archivo es demasiado grande.');
        }
        return true;
      },
    });
  } catch (error) {
    if (error instanceof ErrorDeLectura) throw error;
    throw new ErrorDeLectura('No se pudo abrir el archivo. ¿Seguro que es un .xlsx sin corromper?');
  }
}

function comoTexto(contenido: Uint8Array | undefined): string {
  if (!contenido) return '';
  return new TextDecoder('utf-8').decode(contenido);
}

/**
 * Los textos del libro, en el orden en que las celdas los referencian.
 * Un mismo <si> puede venir partido en varios <t> cuando lleva formato mixto,
 * por eso se concatenan en lugar de tomar el primero.
 */
function leerTextosCompartidos(xml: string): string[] {
  const textos: string[] = [];
  for (const elemento of recorrerElementos(xml, 'si')) {
    textos.push(textoDeEtiquetasT(elemento.contenido));
  }
  return textos;
}

/**
 * Ruta de la primera hoja del libro.
 *
 * El orden de las hojas vive en workbook.xml, pero ahí no está el nombre del
 * archivo: está un identificador de relación (rId3) que hay que traducir con
 * workbook.xml.rels. Es un rodeo, pero es la forma correcta; asumir que la
 * primera hoja es siempre "sheet1.xml" falla en libros reordenados.
 */
function rutaDeLaPrimeraHoja(workbookXml: string, relacionesXml: string): string | null {
  const primeraHoja = [...recorrerElementos(workbookXml, 'sheet')][0];
  if (!primeraHoja) return null;

  const identificadorDeRelacion = leerAtributo(primeraHoja.atributos, 'r:id');
  if (!identificadorDeRelacion) return null;

  for (const relacion of recorrerElementos(relacionesXml, 'Relationship')) {
    if (leerAtributo(relacion.atributos, 'Id') !== identificadorDeRelacion) continue;

    const destino = leerAtributo(relacion.atributos, 'Target');
    if (!destino) return null;

    // Los destinos vienen relativos a la carpeta xl/, salvo que ya sean absolutos.
    return destino.startsWith('/') ? destino.slice(1) : `xl/${destino.replace(/^\.\//, '')}`;
  }

  return null;
}

function leerCelda(atributos: string, contenido: string, textosCompartidos: string[]): string {
  const tipo = leerAtributo(atributos, 't');

  // Texto guardado en la tabla compartida: la celda solo trae su número.
  if (tipo === 's') {
    const posicion = Number(/<v>([\s\S]*?)<\/v>/.exec(contenido)?.[1] ?? '');
    return textosCompartidos[posicion] ?? '';
  }

  // Texto escrito dentro de la propia celda, o resultado textual de una fórmula.
  if (tipo === 'inlineStr' || tipo === 'str') {
    return textoDeEtiquetasT(contenido) || (/<v>([\s\S]*?)<\/v>/.exec(contenido)?.[1] ?? '');
  }

  // Números, fechas y booleanos: lo que haya en <v>, tal cual.
  return /<v>([\s\S]*?)<\/v>/.exec(contenido)?.[1] ?? '';
}

/**
 * Celdas de la primera hoja como una tabla de textos.
 *
 * Las filas y columnas vacías del archivo se rellenan con cadenas vacías para
 * que la posición de cada dato coincida siempre con su columna real: si la
 * columna F está vacía en una fila, fila[5] existe y es "", no se corre todo un
 * lugar a la izquierda.
 */
export function leerXlsx(archivo: Uint8Array): string[][] {
  const contenidos = descomprimir(archivo);

  const rutaHoja = rutaDeLaPrimeraHoja(
    comoTexto(contenidos['xl/workbook.xml']),
    comoTexto(contenidos['xl/_rels/workbook.xml.rels']),
  );

  const hojaXml = comoTexto(rutaHoja ? contenidos[rutaHoja] : contenidos['xl/worksheets/sheet1.xml']);
  if (!hojaXml) {
    throw new ErrorDeLectura('El archivo no contiene ninguna hoja de cálculo legible.');
  }

  const textosCompartidos = leerTextosCompartidos(comoTexto(contenidos['xl/sharedStrings.xml']));
  const filas: string[][] = [];

  for (const filaXml of recorrerElementos(hojaXml, 'row')) {
    const numeroDeFila = Number(leerAtributo(filaXml.atributos, 'r') ?? filas.length + 1);
    const fila: string[] = [];

    for (const celdaXml of recorrerElementos(filaXml.contenido, 'c')) {
      const referencia = leerAtributo(celdaXml.atributos, 'r');
      const columna = referencia ? indiceDeColumna(referencia) : fila.length;
      if (columna < 0) continue;

      while (fila.length < columna) fila.push('');
      fila[columna] = leerCelda(celdaXml.atributos, celdaXml.contenido, textosCompartidos);
    }

    // Las filas totalmente vacías no aparecen en el XML, así que hay que
    // reponerlas para que el número de fila siga coincidiendo con la posición.
    while (filas.length < numeroDeFila - 1) filas.push([]);
    filas.push(fila);
  }

  return filas;
}
