const { test } = require('node:test');
const assert = require('node:assert/strict');
const { isIsolatedDatabaseName } = require('../../scripts/isolated-database-name.cjs');
test('las migraciones aceptan las bases temporales IAM y educativas, sin habilitar la base principal', () => {
  for (const name of [
    'bd_lectura_iam_test_012345abcdef',
    'bd_lectura_mod3_test_20261024',
    'bd_lectura_mod2_test_20261022',
    'bd_lectura_test_qa',
  ])
    assert.equal(isIsolatedDatabaseName(name), true, name);
  for (const name of [
    undefined,
    '',
    'bd_lectura',
    'mysql',
    'bd_lectura_iam_test_',
    'bd_lectura_iam_test_123; DROP DATABASE bd_lectura',
    ' bd_lectura_test_demo',
    'bd_lectura_test_demo\n',
  ])
    assert.equal(isIsolatedDatabaseName(name), false, String(name));
});
