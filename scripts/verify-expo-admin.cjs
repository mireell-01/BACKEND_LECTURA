const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { generateSync } = require('otplib');

const database = 'bd_lectura_mod3_test_20261024';
const base = 'http://127.0.0.1:3000/api/v1';
const credentialPath = path.resolve(
  __dirname,
  '..',
  '..',
  '.diagnostico',
  'credenciales-admin-expo-20261103.local.json',
);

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
  assert.equal(response.status, expected, `${method} ${route} HTTP ${response.status}`);
  return value;
}

async function main() {
  const credentials = JSON.parse(fs.readFileSync(credentialPath, 'utf8'));
  const health = await request('GET', 'health/reading-test-target');
  assert.equal(health.database, database);

  const login = await request('POST', 'auth/login', {
    email: credentials.admin.email,
    password: credentials.admin.password,
    codigoMfa: generateSync({ secret: credentials.admin.secret }),
  });
  assert.ok(login.usuario.roles.includes('ADMIN_PLATAFORMA'));

  const institutions = await request(
    'GET',
    'administracion/escuela/instituciones',
    undefined,
    login.accessToken,
  );
  const teachers = await request(
    'GET',
    'administracion/escuela/docentes-disponibles',
    undefined,
    login.accessToken,
  );
  assert.ok(Array.isArray(institutions.instituciones));
  assert.ok(teachers.docentes.some((teacher) => teacher.email === credentials.teacher.email));

  const page = await fetch(base + '/administracion/escuela');
  assert.equal(page.status, 200);
  assert.equal(page.headers.get('cache-control'), 'no-store');
  const html = await page.text();
  assert.ok(html.includes('id="adminEmail"'));
  assert.ok(html.includes('id="mfaCode"'));
  assert.ok(html.includes('id="adminWorkspace" hidden'));
  assert.ok(!html.includes('id="token"'));

  await request('POST', 'auth/logout', {}, login.accessToken, 204);
  console.log(
    'PASS: inicio con MFA, permisos de administración, docente disponible y panel escolar.',
  );
}

main().catch((error) => {
  console.error('FAIL validación del administrador de exposición: ' + error.message);
  process.exitCode = 1;
});
