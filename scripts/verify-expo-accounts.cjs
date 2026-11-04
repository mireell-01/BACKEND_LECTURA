const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const database = 'bd_lectura_mod3_test_20261024';
const base = 'http://127.0.0.1:3000/api/v1';
const credentialPath = path.resolve(
  __dirname,
  '..',
  '..',
  '.diagnostico',
  'credenciales-demo-20261103.local.md',
);

function readCredentials() {
  const content = fs.readFileSync(credentialPath, 'utf8');
  const accounts = {};
  for (const line of content.split(/\r?\n/)) {
    const match = line.match(/^\| (Estudiante|Familiar|Docente) \| ([^|]+) \| ([^|]+) \|$/);
    if (!match) continue;
    const key = { Estudiante: 'student', Familiar: 'family', Docente: 'teacher' }[match[1]];
    accounts[key] = { login: match[2].trim(), password: match[3].trim() };
  }
  for (const role of ['student', 'family', 'teacher'])
    assert.ok(
      accounts[role]?.login && accounts[role]?.password,
      'Faltan credenciales locales de ' + role,
    );
  return accounts;
}

async function request(method, route, body, token, expected = 200) {
  const response = await fetch(base + '/' + route, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const text = await response.text();
  const value = text ? JSON.parse(text) : null;
  assert.equal(
    response.status,
    expected,
    method + ' ' + route + ' devolvió HTTP ' + response.status,
  );
  return value;
}

async function main() {
  const health = await request('GET', 'health/reading-test-target', undefined, undefined);
  assert.equal(health.database, database);
  const accounts = readCredentials();
  const student = await request('POST', 'auth/estudiante/acceso', {
    usuario: accounts.student.login,
    password: accounts.student.password,
  });
  const family = await request('POST', 'auth/login', {
    email: accounts.family.login,
    password: accounts.family.password,
  });
  const teacher = await request('POST', 'auth/login', {
    email: accounts.teacher.login,
    password: accounts.teacher.password,
  });
  assert.equal(student.usuario.tipo, 'ESTUDIANTE');
  assert.ok(family.usuario.roles.includes('FAMILIAR'));
  assert.ok(teacher.usuario.roles.includes('DOCENTE'));

  const familyProgress = await request(
    'GET',
    'yo/familia/perfiles-progreso',
    undefined,
    family.accessToken,
  );
  assert.ok(JSON.stringify(familyProgress).includes('Lector de exposición'));
  const teacherContext = await request('GET', 'aulas/contexto', undefined, teacher.accessToken);
  assert.ok(
    teacherContext.instituciones.some(
      (item) => item.nombre === 'Institución ficticia de exposición',
    ),
  );
  assert.equal(teacherContext.consentimientos.length, 0);

  await request('POST', 'auth/logout', {}, student.accessToken, 204);
  await request('POST', 'auth/logout', {}, family.accessToken, 204);
  await request('POST', 'auth/logout', {}, teacher.accessToken, 204);
  console.log(
    'PASS: salud aislada, acceso infantil, acceso familiar, progreso vinculado, acceso docente y contexto institucional.',
  );
}

main().catch((error) => {
  console.error('FAIL validación de cuentas sintéticas: ' + error.message);
  process.exitCode = 1;
});
