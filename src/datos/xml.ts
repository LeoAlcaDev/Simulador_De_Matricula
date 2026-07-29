/**
 * Lectura mínima del XML que hay dentro de un archivo .xlsx.
 *
 * Se podría usar DOMParser, pero entonces este código solo correría en el
 * navegador y los tests tendrían que simular un DOM. Como el XML de una hoja de
 * cálculo generada por un sistema es siempre plano y predecible (etiquetas
 * simples, sin espacios de nombres raros, sin CDATA), un par de expresiones
 * regulares bien acotadas hacen el trabajo y funcionan igual en Node y en el
 * navegador. Eso permite que los tests ejerciten exactamente el mismo código que
 * corre en producción.
 *
 * Este módulo no pretende ser un parser de XML de propósito general y no debería
 * usarse para leer XML de origen desconocido.
 */

const ENTIDADES: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&apos;': "'",
};

/** Convierte las entidades XML del texto a los caracteres que representan. */
export function decodificarEntidades(texto: string): string {
  return texto.replace(/&(?:#(\d+)|#x([0-9a-fA-F]+)|[a-z]+);/g, (coincidencia, decimal, hexadecimal) => {
    if (decimal) return String.fromCodePoint(Number(decimal));
    if (hexadecimal) return String.fromCodePoint(Number.parseInt(hexadecimal, 16));
    return ENTIDADES[coincidencia] ?? coincidencia;
  });
}

/** Valor de un atributo dentro de la cadena de atributos de una etiqueta. */
export function leerAtributo(atributos: string, nombre: string): string | null {
  const encontrado = new RegExp(`(?:^|\\s)${nombre}="([^"]*)"`).exec(atributos);
  return encontrado?.[1] === undefined ? null : decodificarEntidades(encontrado[1]);
}

/**
 * Junta el contenido de todas las etiquetas <t> de un fragmento.
 *
 * Las hojas de cálculo parten un texto con formato mixto en varios <t>: una
 * celda que diga "Semana **A**" puede llegar como <t>Semana </t><t>A</t>. Si se
 * leyera solo el primero, se perdería medio valor.
 */
export function textoDeEtiquetasT(fragmento: string): string {
  let texto = '';
  for (const coincidencia of fragmento.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)) {
    texto += decodificarEntidades(coincidencia[1] ?? '');
  }
  return texto;
}

/** Un elemento encontrado en el barrido: sus atributos crudos y su contenido. */
export interface ElementoXml {
  atributos: string;
  contenido: string;
}

/**
 * Recorre todos los elementos de un nombre dado, incluidos los que vienen
 * cerrados sobre sí mismos (<c r="B2"/>), que en una hoja significan celda vacía.
 */
export function* recorrerElementos(xml: string, nombre: string): Generator<ElementoXml> {
  const patron = new RegExp(`<${nombre}\\b([^>]*?)(?:/>|>([\\s\\S]*?)</${nombre}>)`, 'g');

  for (const coincidencia of xml.matchAll(patron)) {
    yield { atributos: coincidencia[1] ?? '', contenido: coincidencia[2] ?? '' };
  }
}
