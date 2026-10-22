const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Script } = require('node:vm');
const { messageFor } = require('../../scripts/iam-mail-worker.cjs');
const { accountLinkPage } = require('../../dist/modules/iam/interface/http/account-link-page');
test('Correo usa fragmento, un solo destinatario y no admite URL insegura', () => {
  const event = {
    id: 'evento',
    evento_tipo: 'IAM_VERIFICAR_EMAIL',
    payload: { email: 'familia@example.invalid', token: 'a'.repeat(64) },
  };
  const message = messageFor(
    event,
    'https://lectura.example/api/v1',
    'Lectura <noreply@example.invalid>',
  );
  assert.equal(message.to.address, 'familia@example.invalid');
  assert.ok(message.text.includes('/auth/enlace#verificar/' + 'a'.repeat(64)));
  assert.equal(message.disableFileAccess, true);
  assert.throws(() => messageFor(event, 'http://publico.example/api/v1', 'x'));
  assert.throws(() =>
    messageFor(
      { ...event, payload: { email: 'x\r\nBcc:y', token: 'a'.repeat(64) } },
      'https://example.com',
      'x',
    ),
  );
});
test('Correo de recuperación del estudiante genera un enlace de un solo uso para el adulto', () => {
  const token = 'b'.repeat(64);
  const message = messageFor(
    {
      id: 'estudiante',
      evento_tipo: 'IAM_RECUPERAR_PASSWORD_ESTUDIANTE',
      payload: { email: 'responsable@example.test', token },
    },
    'http://127.0.0.1:3001/api/v1',
    'LectoAventura <no-reply@lectoaventura.local>',
  );
  assert.equal(message.to.address, 'responsable@example.test');
  assert.ok(message.text.includes(`/auth/enlace#restablecer-estudiante/${token}`));
  assert.ok(message.subject.includes('Ayuda'));
});
test('Enlace de cuenta tiene JavaScript válido y no consume el token al abrir', () => {
  const page = accountLinkPage('nonce-prueba');
  const script = page.match(/<script[^>]*>([\s\S]*?)<\/script>/)[1];
  assert.doesNotThrow(() => new Script(script));
  assert.ok(script.indexOf("form.addEventListener('submit'") < script.indexOf('await fetch'));
  assert.ok(script.includes('history.replaceState'));
  assert.ok(script.includes('estudiante/restablecer'));
  assert.ok(script.includes('studentReset?8:10'));
});
