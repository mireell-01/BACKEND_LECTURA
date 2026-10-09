const { readFileSync, writeFileSync, existsSync } = require('node:fs');
const { randomBytes } = require('node:crypto');
let content = readFileSync(existsSync('.env') ? '.env' : '.env.example', 'utf8');
for (const key of ['JWT_SECRET', 'MFA_ENCRYPTION_KEY']) {
  const pattern = new RegExp(`^${key}=(.*)$`, 'm');
  const current = content.match(pattern)?.[1]?.trim();
  if (current) continue;
  const entry = `${key}=${randomBytes(32).toString('hex')}`;
  content = pattern.test(content)
    ? content.replace(pattern, entry)
    : `${content.trimEnd()}\n${entry}\n`;
}
writeFileSync('.env', content);
console.log('Secretos locales preparados en .env; los valores existentes se conservan.');
