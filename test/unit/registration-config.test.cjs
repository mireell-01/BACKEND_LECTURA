const { test } = require('node:test');
const assert = require('node:assert/strict');
const { validateEnvironment } = require('../../dist/config/environment');

const secrets = { JWT_SECRET: 'a'.repeat(64), MFA_ENCRYPTION_KEY: 'b'.repeat(64) };
test('La verificación es obligatoria por defecto y configurable solo fuera de producción', () => {
  assert.equal(validateEnvironment(secrets).IAM_REQUIRE_EMAIL_VERIFICATION, true);
  assert.equal(
    validateEnvironment({ ...secrets, IAM_REQUIRE_EMAIL_VERIFICATION: 'false' })
      .IAM_REQUIRE_EMAIL_VERIFICATION,
    false,
  );
  assert.throws(() => validateEnvironment({ ...secrets, IAM_REQUIRE_EMAIL_VERIFICATION: 'no' }));
  assert.throws(() =>
    validateEnvironment({
      ...secrets,
      NODE_ENV: 'production',
      IAM_REQUIRE_EMAIL_VERIFICATION: 'false',
    }),
  );
});
