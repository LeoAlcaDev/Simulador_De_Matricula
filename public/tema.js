// Aplica el tema guardado antes de que la aplicación monte, para que no haya un
// fogonazo blanco al abrir la página en modo oscuro.
//
// Vive en un archivo aparte y no dentro de un <script> en el HTML para que la
// política de seguridad del sitio pueda prohibir por completo los scripts en
// línea, que es la defensa más efectiva contra la inyección de código.
(function aplicarTemaGuardado() {
  try {
    var guardado = localStorage.getItem('simulador:tema');
    var preferido = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'oscuro' : 'claro';
    document.documentElement.dataset.tema = guardado || preferido;
  } catch (error) {
    document.documentElement.dataset.tema = 'claro';
  }
})();
