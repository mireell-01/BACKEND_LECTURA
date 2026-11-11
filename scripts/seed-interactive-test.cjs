// El entorno de pruebas comparte los cuentos de exposición: nunca insertar relleno técnico.
require('./seed-demo-reading-content.cjs')
  .main()
  .catch((error) => {
    console.error(error.code || error.message);
    process.exitCode = 1;
  });
