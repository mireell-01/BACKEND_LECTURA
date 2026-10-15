import { Actor } from '../../domain/entities/identity';
import { IamRepository } from '../../domain/repositories/iam.repository';

export abstract class IamUnitOfWork {
  abstract run<T>(work: (repository: IamRepository) => Promise<T>): Promise<T>;
}
export abstract class IdentitySecurity {
  abstract id(): string;
  abstract now(): Date;
  abstract hash(value: string): Promise<string>;
  abstract compromisedPassword(value: string): boolean;
  abstract verify(hash: string, value: string): Promise<boolean>;
  abstract opaque(): string;
  abstract digest(value: string): string;
  abstract sign(actor: Actor): Promise<string>;
  abstract decode(token: string): Promise<{ sub: string; sid: string; tipo: Actor['tipo'] }>;
  abstract newMfaSecret(): string;
  abstract encrypt(secret: string): Uint8Array;
  abstract decrypt(secret: Uint8Array): string;
  abstract verifyTotp(secret: string, code: string): boolean;
  abstract mfaUri(secret: string, email: string): string;
}
// Lectura de contexto escolar mediante un puerto; no hay SQL en los casos de uso.
export abstract class SchoolIdentityContext {
  abstract classroom(code: string): Promise<{ nombre: string; estudianteIds: string[] } | null>;
  abstract canAccessStudent(code: string, studentId: string): Promise<boolean>;
  abstract teacherCanManage(teacherId: string, studentId: string): Promise<boolean>;
  abstract teacherInInstitution(teacherId: string, institutionId: string): Promise<boolean>;
}
