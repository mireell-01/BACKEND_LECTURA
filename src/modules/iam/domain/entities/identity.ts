export type Role = 'DOCENTE' | 'FAMILIAR' | 'EDITOR' | 'REVISOR' | 'ADMIN_PLATAFORMA';
export interface Adult {
  id: string;
  nombre: string;
  email: string;
  passwordHash: string;
  estado: 'PENDIENTE_VERIFICACION' | 'ACTIVA' | 'BLOQUEADA' | 'ELIMINADA';
  roles: Role[];
}
export interface Consent {
  id: string;
  otorganteId: string;
  tipo: 'PARENTAL' | 'INSTITUCIONAL';
  institucionId: string | null;
  versionPolitica: string;
  medio: string;
  evidenciaUri: string;
  revocadoEn: Date | null;
}
export interface Student {
  id: string;
  alias: string;
  anioNacimiento: number | null;
  mesNacimiento: number | null;
  avatarCodigo: string;
  pinHash: string | null;
  responsablePrincipalId: string | null;
  consentimientoId: string | null;
  usuario?: string | null;
  passwordHash?: string | null;
  edadRegistro?: number | null;
  intentosPin: number;
  bloqueadoHasta: Date | null;
  estado: 'ACTIVO' | 'SUSPENDIDO' | 'PENDIENTE_ELIMINACION';
}
export interface Session {
  id: string;
  cuentaId: string | null;
  estudianteId: string | null;
  dispositivoId: string | null;
  codigoAula: string | null;
  tokenHash: string;
  venceEn: Date;
  revocadoEn: Date | null;
  ultimaActividadEn: Date;
  contexto: 'ADULTO' | 'FAMILIA' | 'AULA' | 'ESTUDIANTE';
  mfaVerificada: boolean;
}
export interface ActionToken {
  id: string;
  cuentaId: string;
  tipo: 'VERIFICAR_EMAIL' | 'RESTABLECER_PASSWORD';
  tokenHash: string;
  venceEn: Date;
  usadoEn: Date | null;
}
export interface Device {
  id: string;
  cuentaId: string;
  tokenHash: string;
  venceEn: Date;
  revocadoEn: Date | null;
}
export interface MfaFactor {
  id: string;
  cuentaId: string;
  secretoCifrado: BufferLike;
  habilitadoEn: Date | null;
}
// Representación neutral; el dominio no importa el runtime de Node ni criptografía.
export type BufferLike = Uint8Array;
export interface Actor {
  id: string;
  tipo: 'ADULTO' | 'ESTUDIANTE';
  roles: (Role | 'ESTUDIANTE')[];
  sessionId: string;
  mfaVerificada: boolean;
}
