export { IamAuthGuard, CurrentActor } from './interface/http/guards/iam-auth.guard';
export type { Actor } from './domain/entities/identity';
export { IdentitySecurity } from './application/ports/iam.ports';
export { validateBirth, validatePin } from './domain/services/identity-policy';
