const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  StudentAccountUseCases,
} = require('../../dist/modules/iam/application/use-cases/student-account.use-cases');
const { FamilyUseCases } = require('../../dist/modules/iam/application/use-cases/family.use-cases');

const now = new Date('2026-10-22T12:00:00Z');
const adult = {
  id: 'adult-1',
  email: 'responsable@example.test',
  estado: 'ACTIVA',
  roles: ['FAMILIAR'],
};
const student = {
  id: 'student-1',
  usuario: 'lectora',
  edadRegistro: 8,
  estado: 'ACTIVO',
  responsablePrincipalId: adult.id,
  consentimientoId: 'consent-1',
};
const consent = { id: 'consent-1', otorganteId: adult.id, revocadoEn: null };

function security() {
  return {
    id: () => 'id-1',
    now: () => now,
    hash: async (value) => `hash:${value}`,
    opaque: () => 'a'.repeat(64),
    digest: (value) => `digest:${value}`,
  };
}

test('solicita recuperación sin revelar usuario y encola correo solo para cuenta vinculada', async () => {
  const outbox = [];
  const tokens = [];
  let invalidated;
  const repository = {
    studentByUsername: async () => student,
    adult: async () => adult,
    consent: async () => consent,
    invalidateStudentRecoveryTokens: async (...args) => {
      invalidated = args;
    },
    createStudentRecoveryToken: async (value) => tokens.push(value),
    outbox: async (...args) => outbox.push(args),
  };
  const useCases = new StudentAccountUseCases({ run: (work) => work(repository) }, security(), {});
  await useCases.requestPasswordRecovery({ usuario: 'LECTORA' });
  assert.equal(tokens.length, 1);
  assert.equal(tokens[0].studentId, student.id);
  assert.equal(tokens[0].expiresAt.getTime() - now.getTime(), 30 * 60000);
  assert.deepEqual(invalidated, [student.id, now]);
  assert.equal(outbox.length, 1);
  assert.equal(outbox[0][2], 'IAM_RECUPERAR_PASSWORD_ESTUDIANTE');
  assert.equal(outbox[0][3].email, adult.email);
  assert.equal(outbox[0][3].token, 'a'.repeat(64));
});

test('rechaza token vencido sin cambiar contraseña ni sesiones', async () => {
  let changed = false;
  const repository = {
    studentRecoveryToken: async () => ({
      id: 'token-1',
      studentId: student.id,
      expiresAt: new Date(now.getTime() - 1),
      usedAt: null,
    }),
    student: async () => student,
    consent: async () => consent,
    resetStudentPassword: async () => {
      changed = true;
    },
  };
  const useCases = new StudentAccountUseCases({ run: (work) => work(repository) }, security(), {});
  await assert.rejects(
    useCases.resetStudentPassword({ token: 'a'.repeat(64), password: 'nueva-clave' }),
    (error) => error.code === 'TOKEN_INVALIDO',
  );
  assert.equal(changed, false);
});

test('cambiar contraseña registra auditoría y revoca sesiones a través del repositorio', async () => {
  let changed;
  const repository = {
    studentRecoveryToken: async () => ({
      id: 'token-1',
      studentId: student.id,
      expiresAt: new Date(now.getTime() + 1000),
      usedAt: null,
    }),
    student: async () => student,
    consent: async () => consent,
    resetStudentPassword: async (...args) => {
      changed = args;
    },
    audit: async (...args) => {
      changed.push(args);
    },
  };
  const useCases = new StudentAccountUseCases({ run: (work) => work(repository) }, security(), {});
  await useCases.resetStudentPassword({ token: 'a'.repeat(64), password: 'nueva-clave' });
  assert.equal(changed[0], student.id);
  assert.equal(changed[1], 'hash:nueva-clave');
  assert.equal(changed[2], 'token-1');
  assert.equal(changed[3], now);
  assert.equal(changed[4][2], 'PASSWORD_RESTABLECIDO');
});

test('el vínculo de adulto crea consentimiento y no reescribe las credenciales del estudiante', async () => {
  let linked;
  const repository = {
    adult: async () => adult,
    studentByUsername: async () => ({
      ...student,
      responsablePrincipalId: null,
      consentimientoId: null,
    }),
    createConsent: async (value) => {
      linked = { consent: value };
    },
    linkStudentToAdult: async (...args) => {
      linked.link = args;
    },
    audit: async () => {},
  };
  const useCases = new FamilyUseCases({ run: (work) => work(repository) }, security(), {}, {});
  const result = await useCases.linkStudentAccount(
    { id: adult.id, tipo: 'ADULTO', roles: ['FAMILIAR'] },
    { usuario: 'LECTORA', versionPolitica: 'menores-v1' },
  );
  assert.equal(result.id, student.id);
  assert.equal(linked.consent.tipo, 'PARENTAL');
  assert.equal(linked.consent.otorganteId, adult.id);
  assert.deepEqual(linked.link.slice(0, 2), [student.id, adult.id]);
});
