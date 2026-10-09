import { Actor } from '../../domain/entities/identity';
import { IamError } from '../../domain/errors/iam-error';
import { IamUnitOfWork, IdentitySecurity } from '../ports/iam.ports';

export class MfaUseCases {
  constructor(
    private readonly uow: IamUnitOfWork,
    private readonly security: IdentitySecurity,
  ) {}
  async configure(actor: Actor, password: string) {
    if (actor.tipo !== 'ADULTO')
      throw new IamError('ACCESO_DENEGADO', 'MFA requiere una cuenta adulta', 403);
    return this.uow.run(async (repository) => {
      const adult = await repository.adult(actor.id, true);
      if (!adult || !(await this.security.verify(adult.passwordHash, password)))
        throw new IamError('CREDENCIALES_INVALIDAS', 'Credenciales inválidas', 401);
      const existing = await repository.mfa(actor.id);
      if (existing?.habilitadoEn) throw new IamError('MFA_ACTIVO', 'MFA ya está configurado', 409);
      const secret = this.security.newMfaSecret();
      await repository.saveMfa({
        id: existing?.id ?? this.security.id(),
        cuentaId: actor.id,
        secretoCifrado: this.security.encrypt(secret),
        habilitadoEn: null,
      });
      return { secreto: secret, otpauthUri: this.security.mfaUri(secret, adult.email) };
    });
  }
  async enable(actor: Actor, code: string) {
    if (actor.tipo !== 'ADULTO')
      throw new IamError('ACCESO_DENEGADO', 'MFA requiere una cuenta adulta', 403);
    return this.uow.run(async (repository) => {
      const factor = await repository.mfa(actor.id);
      if (
        !factor ||
        factor.habilitadoEn ||
        !this.security.verifyTotp(this.security.decrypt(factor.secretoCifrado), code)
      )
        throw new IamError('MFA_INVALIDO', 'Configuración o código MFA inválido', 400);
      const now = this.security.now();
      await repository.enableMfa(factor.id, now);
      const codes = Array.from({ length: 8 }, () => this.security.opaque().slice(0, 24));
      for (const recovery of codes)
        await repository.saveRecoveryCode(
          this.security.id(),
          factor.id,
          this.security.digest(recovery),
        );
      await repository.revokeAdultSessions(actor.id, now);
      await repository.audit(actor.id, 'ADULTO', 'MFA_HABILITADO', 'iam_factor_mfa', factor.id);
      return { codigosRecuperacion: codes, mensaje: 'MFA habilitado. Inicie sesión nuevamente.' };
    });
  }
}
