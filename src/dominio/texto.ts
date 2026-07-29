/**
 * Normalización de texto para comparar y buscar.
 *
 * Nadie escribe «Interacción» con tilde cuando está buscando algo, ni respeta
 * las mayúsculas de «TEORÍA». Si la comparación fuera literal, buscar
 * "interaccion" no encontraría nada y el buscador parecería roto.
 *
 * La misma función sirve para dos trabajos que en el fondo son el mismo: leer
 * los encabezados del Excel sin que una tilde de más rompa la lectura, y filtrar
 * el catálogo mientras alguien escribe.
 */

/**
 * Deja el texto en minúsculas, sin tildes y sin espacios sobrantes.
 *
 * El truco está en `normalize('NFD')`: descompone cada letra acentuada en la
 * letra base más un carácter de tilde suelto. Una vez separados, basta con
 * borrar el rango de tildes para que «Sección» y «SECCION» acaben siendo
 * exactamente la misma cadena.
 *
 * La ñ también pierde su virgulilla y se queda en n. Como la misma función se
 * aplica a los dos lados de la comparación, el efecto es que «diseño» y «diseno»
 * encuentran lo mismo, que es justo lo que uno quiere de un buscador.
 */
export function normalizarTexto(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

/**
 * ¿El texto contiene lo buscado, ignorando tildes y mayúsculas?
 *
 * Se busca cada palabra por separado y todas tienen que aparecer, pero no en
 * orden ni seguidas. Así "estructuras algoritmos" encuentra «Algoritmos y
 * Estructuras de Datos», que es justo lo que uno espera cuando recuerda un curso
 * a medias.
 */
export function coincideBusqueda(textoNormalizado: string, busqueda: string): boolean {
  const palabras = normalizarTexto(busqueda).split(' ').filter(Boolean);
  if (palabras.length === 0) return true;

  return palabras.every((palabra) => textoNormalizado.includes(palabra));
}
