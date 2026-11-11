const test = require('node:test');
const assert = require('node:assert/strict');
const {
  isPlatformAdministrator,
  normalizeInstitutionInput,
} = require('../../dist/modules/administracion/domain/administration-policy');

const actor = (overrides = {}) => ({
  tipo: 'ADULTO',
  mfaVerificada: true,
  roles: ['ADMIN_PLATAFORMA'],
  ...overrides,
});

test('administración exige adulto, rol de plataforma y MFA verificado', () => {
  assert.equal(isPlatformAdministrator(actor()), true);
  assert.equal(isPlatformAdministrator(actor({ mfaVerificada: false })), false);
  assert.equal(isPlatformAdministrator(actor({ tipo: 'ESTUDIANTE' })), false);
  assert.equal(isPlatformAdministrator(actor({ roles: ['DOCENTE'] })), false);
});

test('normaliza el nombre y el código modular de la institución', () => {
  assert.deepEqual(
    normalizeInstitutionInput({ nombre: '  Escuela Demo  ', codigoModular: ' ab-123 ' }),
    { nombre: 'Escuela Demo', codigoModular: 'AB-123' },
  );
  assert.deepEqual(normalizeInstitutionInput({ nombre: 'Escuela Demo' }), {
    nombre: 'Escuela Demo',
    codigoModular: null,
  });
});

test('rechaza nombres vacíos/controlados y códigos fuera del formato', () => {
  for (const input of [
    null,
    {},
    { nombre: 'ab' },
    { nombre: 'Escuela\nInyectada' },
    { nombre: 'Escuela Demo', codigoModular: 'código con espacios' },
    { nombre: 'Escuela Demo', codigoModular: 123 },
  ])
    assert.equal(normalizeInstitutionInput(input), null);
});
