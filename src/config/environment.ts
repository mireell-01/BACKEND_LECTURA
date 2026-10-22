export interface Environment {
  NODE_ENV: 'development' | 'test' | 'production';
  HOST: string;
  PORT: number;
  API_PREFIX: string;
  DB_HOST: string;
  DB_PORT: number;
  DB_NAME: string;
  DB_USER: string;
  DB_PASSWORD: string;
  JWT_SECRET: string;
  MFA_ENCRYPTION_KEY: string;
  IAM_REQUIRE_EMAIL_VERIFICATION: boolean;
}

function port(value: unknown, fallback: number, name: string): number {
  const result = Number(value ?? fallback);
  if (!Number.isInteger(result) || result < 1 || result > 65535) {
    throw new Error(`${name} debe ser un puerto entre 1 y 65535`);
  }
  return result;
}

function text(value: unknown, fallback: string, name: string): string {
  const result = String(value ?? fallback).trim();
  if (!result) throw new Error(`${name} no puede estar vacío`);
  return result;
}

export function validateEnvironment(config: Record<string, unknown>): Environment {
  const nodeEnv = String(config.NODE_ENV ?? 'development');
  if (!['development', 'test', 'production'].includes(nodeEnv)) {
    throw new Error('NODE_ENV debe ser development, test o production');
  }
  const emailVerification = String(config.IAM_REQUIRE_EMAIL_VERIFICATION ?? 'true');
  if (!['true', 'false'].includes(emailVerification))
    throw new Error('IAM_REQUIRE_EMAIL_VERIFICATION debe ser true o false');
  if (nodeEnv === 'production' && emailVerification === 'false')
    throw new Error('En production se requiere verificar el correo');
  const prefix = text(config.API_PREFIX, 'api/v1', 'API_PREFIX').replace(/^\/+|\/+$/g, '');
  if (!/^[a-zA-Z0-9/_-]+$/.test(prefix)) throw new Error('API_PREFIX no tiene un formato válido');
  const jwtSecret = String(config.JWT_SECRET ?? '');
  const mfaKey = String(config.MFA_ENCRYPTION_KEY ?? '');
  if (jwtSecret.length < 64 || jwtSecret.includes('replace'))
    throw new Error('JWT_SECRET requiere al menos 64 caracteres. Ejecute npm run secrets:init.');
  if (!/^[a-f0-9]{64}$/.test(mfaKey))
    throw new Error(
      'MFA_ENCRYPTION_KEY requiere 32 bytes hexadecimales. Ejecute npm run secrets:init.',
    );

  return {
    NODE_ENV: nodeEnv as Environment['NODE_ENV'],
    IAM_REQUIRE_EMAIL_VERIFICATION: emailVerification === 'true',
    HOST: text(config.HOST, '127.0.0.1', 'HOST'),
    PORT: port(config.PORT, 3000, 'PORT'),
    API_PREFIX: prefix,
    DB_HOST: text(config.DB_HOST, '127.0.0.1', 'DB_HOST'),
    DB_PORT: port(config.DB_PORT, 3306, 'DB_PORT'),
    DB_NAME: text(config.DB_NAME, 'bd_lectura', 'DB_NAME'),
    DB_USER: text(config.DB_USER, 'root', 'DB_USER'),
    DB_PASSWORD: String(config.DB_PASSWORD ?? ''),
    JWT_SECRET: jwtSecret,
    MFA_ENCRYPTION_KEY: mfaKey,
  };
}
