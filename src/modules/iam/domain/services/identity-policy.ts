import { IamError } from '../errors/iam-error';

export function normalizeEmail(email: string): string {
  const value = email.trim().toLowerCase();
  if (value.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
    throw new IamError('EMAIL_INVALIDO', 'Correo electrónico inválido', 400);
  }
  return value;
}

export function validatePassword(password: string): void {
  const denied = new Set([
    'password123',
    '1234567890',
    '12345678901',
    'qwerty12345',
    'contraseña123',
  ]);
  if (password.length < 10 || password.length > 128 || denied.has(password.toLowerCase())) {
    throw new IamError(
      'PASSWORD_DEBIL',
      'La contraseña debe tener entre 10 y 128 caracteres y no ser común',
      400,
    );
  }
}

export function validatePin(pin: string, birthYear: number | null): void {
  if (
    !/^\d{4}$/.test(pin) ||
    /^(\d)\1{3}$/.test(pin) ||
    '01234567890123456789'.includes(pin) ||
    '98765432109876543210'.includes(pin) ||
    pin === String(birthYear)
  ) {
    throw new IamError(
      'PIN_DEBIL',
      'Seleccione un PIN de cuatro dígitos que no sea una secuencia o su año de nacimiento',
      400,
    );
  }
}

export function validateBirth(year: number, month: number, now: Date): void {
  const months = (now.getUTCFullYear() - year) * 12 + now.getUTCMonth() + 1 - month;
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    month < 1 ||
    month > 12 ||
    months < 60 ||
    months > 167
  ) {
    throw new IamError('EDAD_INVALIDA', 'El registro permite edades entre 5 y 13 años', 400);
  }
}
