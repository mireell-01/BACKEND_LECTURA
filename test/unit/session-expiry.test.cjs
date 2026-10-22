const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  SessionUseCases,
} = require('../../dist/modules/iam/application/use-cases/session.use-cases');

for (const [context, minutes] of [
  ['AULA', 10],
  ['ADULTO', 30],
  ['FAMILIA', 30],
  ['ESTUDIANTE', 30],
]) {
  test(`La sesión ${context} rechaza acceso y renovación al alcanzar ${minutes} minutos`, async () => {
    const now = new Date('2026-10-16T12:00:00Z');
    let touched = false;
    const repository = {
      session: async () => ({
        id: 'session',
        contexto: context,
        revocadoEn: null,
        venceEn: new Date(now.getTime() + 86400000),
        ultimaActividadEn: new Date(now.getTime() - minutes * 60000),
        cuentaId: 'adult',
      }),
      adult: async () => ({ id: 'adult', estado: 'ACTIVA', roles: ['FAMILIAR'] }),
      mfa: async () => null,
      touchSession: async () => {
        touched = true;
      },
      createSession: async () => {
        throw new Error('No debe emitir otra sesión');
      },
    };
    const security = {
      now: () => now,
      decode: async () => ({ sid: 'session', sub: 'adult', tipo: 'ADULTO' }),
      digest: () => 'digest',
      opaque: () => 'opaque',
      id: () => 'new-session',
    };
    const sessions = new SessionUseCases({ run: (work) => work(repository) }, security, {});
    const expired = (error) => error.code === 'CREDENCIALES_INVALIDAS' && error.status === 401;
    await assert.rejects(sessions.authorize('access'), expired);
    await assert.rejects(sessions.refresh('refresh'), expired);
    assert.equal(touched, false);
  });
}
