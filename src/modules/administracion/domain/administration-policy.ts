export interface PlatformActor {
  tipo: string;
  mfaVerificada: boolean;
  roles: readonly string[];
}

export interface InstitutionInput {
  nombre: string;
  codigoModular: string | null;
}

export function isPlatformAdministrator(actor: PlatformActor): boolean {
  return (
    actor.tipo === 'ADULTO' &&
    actor.mfaVerificada === true &&
    actor.roles.includes('ADMIN_PLATAFORMA')
  );
}

export function normalizeInstitutionInput(
  input: { nombre?: unknown; codigoModular?: unknown } | null | undefined,
): InstitutionInput | null {
  if (!input || typeof input.nombre !== 'string') return null;
  const nombre = input.nombre.trim();
  if (
    nombre.length < 3 ||
    nombre.length > 160 ||
    Array.from(nombre).some(
      (character) => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127,
    )
  )
    return null;

  if (
    input.codigoModular !== undefined &&
    input.codigoModular !== null &&
    typeof input.codigoModular !== 'string'
  )
    return null;
  const trimmedCode = typeof input.codigoModular === 'string' ? input.codigoModular.trim() : '';
  const codigoModular = trimmedCode ? trimmedCode.toUpperCase() : null;
  if (codigoModular && (codigoModular.length > 20 || !/^[A-Z0-9-]+$/.test(codigoModular)))
    return null;

  return { nombre, codigoModular };
}
