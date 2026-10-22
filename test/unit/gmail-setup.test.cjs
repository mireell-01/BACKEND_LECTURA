const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const dotenv = require('dotenv');
const source = fs.readFileSync(path.join(__dirname, '../../scripts/configurar-gmail.cjs'), 'utf8');

async function run(authFails = false) {
  let saved, sent, options;
  const logs = [];
  const config = { email: 'prueba@gmail.com', password: 'abcd efgh ijkl mnop' };
  const fakeProcess = {
    stdin: (async function* () {
      yield JSON.stringify(config);
    })(),
  };
  const transport = {
    verify: async () => {
      if (authFails) throw Object.assign(new Error('secret detail'), { code: 'EAUTH' });
    },
    sendMail: async (message) => {
      sent = message;
      return { accepted: [config.email] };
    },
    close: () => {},
  };
  const modules = {
    'node:fs': {
      readFileSync: () => 'JWT_SECRET=keep-me\nDB_PORT=3307\nIAM_MAIL_ENABLED=false\n',
      writeFileSync: (_, contents) => {
        saved = contents;
      },
    },
    'node:path': path,
    dotenv,
    nodemailer: {
      createTransport: (value) => {
        options = value;
        return transport;
      },
    },
  };
  await vm.runInNewContext(source, {
    require: (name) => modules[name],
    __dirname,
    process: fakeProcess,
    console: { info: (text) => logs.push(text), error: (text) => logs.push(text) },
  });
  return { saved, sent, options, logs: logs.join('\n'), exitCode: fakeProcess.exitCode };
}

test('Gmail verifica TLS antes de guardar y envia la prueba solo al remitente', async () => {
  const result = await run();
  const env = dotenv.parse(result.saved);
  assert.equal(env.JWT_SECRET, 'keep-me');
  assert.equal(env.DB_PORT, '3307');
  assert.equal(env.SMTP_PASSWORD, 'abcdefghijklmnop');
  assert.equal(env.SMTP_HOST, 'smtp.gmail.com');
  assert.equal(env.IAM_MAIL_ENABLED, 'true');
  assert.equal(env.PUBLIC_API_URL, 'http://127.0.0.1:3000/api/v1');
  assert.equal(result.options.requireTLS, true);
  assert.equal(result.options.port, 587);
  assert.equal(result.sent.to, result.sent.from);
  assert.ok(!result.logs.includes(env.SMTP_PASSWORD));
});

test('Gmail no guarda ni envia cuando falla autenticacion y oculta detalles privados', async () => {
  const result = await run(true);
  assert.equal(result.saved, undefined);
  assert.equal(result.sent, undefined);
  assert.equal(result.exitCode, 1);
  assert.ok(result.logs.includes('EAUTH'));
  assert.ok(!result.logs.includes('secret detail'));
});
