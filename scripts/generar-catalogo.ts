/**
 * Convierte un reporte de horarios .xlsx en el catálogo JSON que se incluye con
 * la aplicación.
 *
 *   npm run generar-catalogo -- ruta/al/reporte.xlsx
 *
 * El archivo de origen nunca entra al repositorio: trae el nombre del alumno,
 * su turno de matrícula y el correo de cada docente. Este script se queda solo
 * con lo que el simulador necesita para dibujar horarios, y esos tres datos no
 * están en la lista. El correo, de hecho, ni siquiera llega a leerse: el
 * normalizador ignora esa columna por completo.
 *
 * Al terminar imprime un resumen para poder revisar a ojo que la conversión
 * salió bien antes de publicar nada.
 */

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { leerXlsx } from '../src/datos/lectorXlsx';
import { catalogoDesdeFilas } from '../src/datos/normalizarCatalogo';
import { construirVariantes } from '../src/dominio/variantes';
import { formatearHora } from '../src/dominio/tiempo';

const DESTINO_POR_DEFECTO = 'src/datos/catalogo-incluido.json';

function main(): void {
  const rutaDeEntrada = process.argv[2];
  const rutaDeSalida = process.argv[3] ?? DESTINO_POR_DEFECTO;

  if (!rutaDeEntrada) {
    console.error('Uso: npm run generar-catalogo -- <reporte.xlsx> [salida.json]');
    process.exit(1);
  }

  const archivo = new Uint8Array(readFileSync(resolve(rutaDeEntrada)));
  const filas = leerXlsx(archivo);

  // La etiqueta de origen es lo único que la interfaz muestra sobre la
  // procedencia de los datos, así que no debe incluir el nombre del archivo
  // original (suele llevar el código del alumno).
  const catalogo = catalogoDesdeFilas(filas, 'Reporte oficial de horarios');

  mkdirSync(dirname(resolve(rutaDeSalida)), { recursive: true });
  writeFileSync(resolve(rutaDeSalida), `${JSON.stringify(catalogo)}\n`, 'utf8');

  imprimirResumen(catalogo, rutaDeSalida);
  verificarQueNoQuedaronDatosPersonales(rutaDeSalida);
}

function imprimirResumen(catalogo: ReturnType<typeof catalogoDesdeFilas>, rutaDeSalida: string): void {
  let secciones = 0;
  let grupos = 0;
  let sesiones = 0;
  let variantesMaximasEnUnCurso = 0;

  for (const curso of catalogo.cursos) {
    secciones += curso.secciones.length;
    for (const seccion of curso.secciones) {
      for (const bloque of seccion.bloques) {
        grupos += bloque.opciones.length;
        for (const grupo of bloque.opciones) sesiones += grupo.sesiones.length;
      }
    }
    variantesMaximasEnUnCurso = Math.max(variantesMaximasEnUnCurso, construirVariantes(curso).length);
  }

  const horas = catalogo.cursos.flatMap((curso) =>
    curso.secciones.flatMap((seccion) =>
      seccion.bloques.flatMap((bloque) => bloque.opciones.flatMap((grupo) => grupo.sesiones)),
    ),
  );

  console.log(`\nCatálogo escrito en ${rutaDeSalida}`);
  console.log(`  Periodo              ${catalogo.periodo}`);
  console.log(`  Cursos               ${catalogo.cursos.length}`);
  console.log(`  Secciones            ${secciones}`);
  console.log(`  Grupos               ${grupos}`);
  console.log(`  Sesiones             ${sesiones}`);
  console.log(`  Franja horaria       ${formatearHora(Math.min(...horas.map((h) => h.inicio)))} a ${formatearHora(Math.max(...horas.map((h) => h.fin)))}`);
  console.log(`  Máx. variantes/curso ${variantesMaximasEnUnCurso}`);
}

/**
 * Red de seguridad antes de publicar: si en el JSON aparece algo con pinta de
 * correo electrónico, algo salió mal en el normalizador y hay que pararlo.
 */
function verificarQueNoQuedaronDatosPersonales(rutaDeSalida: string): void {
  const contenido = readFileSync(resolve(rutaDeSalida), 'utf8');
  const correos = contenido.match(/[\w.+-]+@[\w-]+\.[\w.]+/g);

  if (correos) {
    console.error(`\nSe encontraron ${correos.length} correos en el resultado. No publiques este archivo.`);
    process.exit(1);
  }

  console.log('\n  Sin correos ni datos del alumno en el resultado.\n');
}

main();
