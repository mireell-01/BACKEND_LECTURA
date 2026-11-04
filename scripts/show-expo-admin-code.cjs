const fs = require('node:fs');
const path = require('node:path');
const { generateSync } = require('otplib');

const credentialPath = path.resolve(
  __dirname,
  '..',
  '..',
  '.diagnostico',
  'credenciales-admin-expo-20261103.local.json',
);

try {
  const credentials = JSON.parse(fs.readFileSync(credentialPath, 'utf8'));
  const code = generateSync({ secret: credentials.admin.secret });
  if (!/^\d{6}$/.test(code)) throw new Error();
  process.stdout.write(code + '\n');
} catch {
  console.error('No se pudo generar el código. Prepara primero la cuenta administrativa local.');
  process.exitCode = 1;
}
