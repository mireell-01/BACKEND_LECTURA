import {
  ActionToken,
  Adult,
  Consent,
  Device,
  MfaFactor,
  Session,
  Student,
} from '../entities/identity';

export abstract class IamRepository {
  abstract adult(idOrEmail: string, lock?: boolean): Promise<Adult | null>;
  abstract createAdult(adult: Adult): Promise<void>;
  abstract activateAdult(id: string, now: Date): Promise<void>;
  abstract markEmailVerified(id: string, now: Date): Promise<void>;
  abstract changePassword(id: string, hash: string): Promise<void>;
  abstract saveAction(token: ActionToken): Promise<void>;
  abstract action(hash: string): Promise<ActionToken | null>;
  abstract useAction(id: string, now: Date): Promise<void>;
  abstract invalidateActions(
    accountId: string,
    type: ActionToken['tipo'],
    now: Date,
  ): Promise<void>;
  abstract createSession(session: Session): Promise<void>;
  abstract session(value: string, byHash?: boolean): Promise<Session | null>;
  abstract revokeSession(id: string, now: Date, replacement?: string): Promise<void>;
  abstract revokeAdultSessions(id: string, now: Date): Promise<void>;
  abstract revokeStudentSessions(id: string, now: Date): Promise<void>;
  abstract touchSession(id: string, now: Date): Promise<void>;
  abstract consent(id: string | null): Promise<Consent | null>;
  abstract studentByUsername(usuario: string): Promise<Student | null>;
  abstract linkStudentToAdult(studentId: string, adultId: string, consentId: string): Promise<void>;
  abstract createStudentRecoveryToken(value: {
    id: string;
    studentId: string;
    tokenHash: string;
    expiresAt: Date;
  }): Promise<void>;
  abstract invalidateStudentRecoveryTokens(studentId: string, now: Date): Promise<void>;
  abstract studentRecoveryToken(
    tokenHash: string,
  ): Promise<{ id: string; studentId: string; expiresAt: Date; usedAt: Date | null } | null>;
  abstract resetStudentPassword(
    studentId: string,
    passwordHash: string,
    tokenId: string,
    now: Date,
  ): Promise<void>;
  abstract createStudentAccount(student: Student): Promise<void>;
  abstract consentsForAdult(id: string): Promise<Consent[]>;
  abstract createConsent(consent: Consent): Promise<void>;
  abstract revokeConsent(id: string, now: Date): Promise<void>;
  abstract student(id: string): Promise<Student | null>;
  abstract studentsForAdult(id: string): Promise<Student[]>;
  abstract createStudent(student: Student): Promise<void>;
  abstract setPinState(
    id: string,
    attempts: number,
    blocked: Date | null,
    pinHash?: string,
  ): Promise<void>;
  abstract device(value: string, byId?: boolean): Promise<Device | null>;
  abstract createDevice(device: Device): Promise<void>;
  abstract mfa(accountId: string): Promise<MfaFactor | null>;
  abstract saveMfa(factor: MfaFactor): Promise<void>;
  abstract enableMfa(id: string, now: Date): Promise<void>;
  abstract saveRecoveryCode(id: string, factorId: string, hash: string): Promise<void>;
  abstract consumeRecoveryCode(factorId: string, hash: string, now: Date): Promise<boolean>;
  abstract createDataRequest(
    id: string,
    adultId: string,
    studentId: string,
    type: 'EXPORTACION' | 'ELIMINACION',
  ): Promise<void>;
  abstract outbox(
    id: string,
    accountId: string,
    type: string,
    payload: Record<string, unknown>,
  ): Promise<void>;
  abstract audit(
    id: string,
    actorType: string,
    action: string,
    entity: string,
    entityId: string,
  ): Promise<void>;
}
