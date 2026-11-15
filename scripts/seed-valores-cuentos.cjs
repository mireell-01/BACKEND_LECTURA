// Carga el mensaje formativo (valor, moraleja y pregunta) de cada cuento en la base aislada.
// No modifica versiones publicadas: se guarda por lectura. Con --verify solo comprueba.
const assert = require('node:assert/strict');
const { connect } = require('./interactive-test-config.cjs');
const { valores } = require('./fixtures/valores-cuentos.cjs');

const PREFIJO = '[DEMO TÉCNICO MISIONES] ';

async function lecturaDe(c, titulo) {
  const [rows] = await c.query(
    "SELECT DISTINCT lectura_id FROM contenido_version_lectura WHERE estado='PUBLICADO' AND (titulo=? OR titulo=?)",
    [titulo, PREFIJO + titulo],
  );
  assert.equal(rows.length, 1, 'No hay una única lectura publicada para: ' + titulo);
  return rows[0].lectura_id;
}

async function main() {
  assert.equal(new Set(valores.map((v) => v.titulo)).size, valores.length, 'Títulos repetidos');
  for (const v of valores) {
    assert.ok(v.moraleja.length >= 20 && v.moraleja.length <= 400, 'Moraleja: ' + v.titulo);
    assert.ok(v.pregunta.endsWith('?'), 'La pregunta debe terminar en «?»: ' + v.titulo);
  }
  const c = await connect(); // Valida base, puerto y datadir aislados; nunca bd_lectura.
  try {
    if (process.argv.includes('--verify')) {
      for (const v of valores) {
        const id = await lecturaDe(c, v.titulo);
        const [[fila]] = await c.query(
          'SELECT valor,moraleja FROM contenido_valor_lectura WHERE lectura_id=?',
          [id],
        );
        assert.ok(
          fila && fila.valor === v.valor && fila.moraleja === v.moraleja,
          'Falta el mensaje de: ' + v.titulo,
        );
      }
      return console.log(
        `PASS: ${valores.length} cuentos con valor, moraleja y pregunta para la vida.`,
      );
    }
    await c.beginTransaction();
    for (const v of valores) {
      const id = await lecturaDe(c, v.titulo);
      await c.query(
        `INSERT INTO contenido_valor_lectura(lectura_id,valor,emoji,moraleja,pregunta) VALUES (?,?,?,?,?)
         ON DUPLICATE KEY UPDATE valor=VALUES(valor),emoji=VALUES(emoji),moraleja=VALUES(moraleja),pregunta=VALUES(pregunta)`,
        [id, v.valor, v.emoji, v.moraleja, v.pregunta],
      );
    }
    await c.commit();
    console.log(`PASS: ${valores.length} mensajes formativos guardados.`);
  } catch (error) {
    await c.rollback().catch(() => {});
    throw error;
  } finally {
    await c.end();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
