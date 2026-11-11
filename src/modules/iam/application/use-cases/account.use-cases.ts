import { IamUnitOfWork, IdentitySecurity } from '../ports/iam.ports';
import { IamError } from '../../domain/errors/iam-error';
import { normalizeEmail, validatePassword } from '../../domain/services/identity-policy';
import { Actor, Adult } from '../../domain/entities/identity';

export function publicAdult(adult: Adult) {
  return {
    id: adult.id,
    nombre: adult.nombre,
    email: adult.email,
    estado: adult.estado,
    roles: adult.roles,
  };
}

export class AccountUseCases {
  constructor(
    private readonly uow: IamUnitOfWork,
    private readonly security: IdentitySecurity,
    private readonly requireEmailVerification = true,
  ) {}

  async register(input: {
    nombre: string;
    email: string;
    password: string;
    rol: 'DOCENTE' | 'FAMILIAR';
  }) {
    const email = normalizeEmail(input.email);
    validatePassword(input.password);
    if (this.security.compromisedPassword(input.password))
      throw new IamError(
        'PASSWORD_DEBIL',
        'Seleccione una contraseña que no aparezca en la lista de contraseñas comunes',
        400,
      );
    const passwordHash = await this.security.hash(input.password);
    return this.uow.run(async (repository) => {
      if (await repository.adult(email, true))
        throw new IamError('EMAIL_EXISTENTE', 'El correo ya está registrado', 409);
      const adult: Adult = {
        id: this.security.id(),
        nombre: input.nombre.trim(),
        email,
        passwordHash,
        estado: this.requireEmailVerification ? 'PENDIENTE_VERIFICACION' : 'ACTIVA',
        roles: [input.rol],
      };
      await repository.createAdult(adult);
      // Sin verificación por correo (entorno sin SMTP), la cuenta se registra como verificada al
      // crearse; así un administrador puede vincular a una docente nueva con su institución.
      if (!this.requireEmailVerification)
        await repository.markEmailVerified(adult.id, this.security.now());
      if (this.requireEmailVerification) {
        const token = this.security.opaque();
        await repository.saveAction({
          id: this.security.id(),
          cuentaId: adult.id,
          tipo: 'VERIFICAR_EMAIL',
          tokenHash: this.security.digest(token),
          venceEn: new Date(this.security.now().getTime() + 86400000),
          usadoEn: null,
        });
        await repository.outbox(this.security.id(), adult.id, 'IAM_VERIFICAR_EMAIL', {
          email,
          token,
          venceEn: '24h',
        });
      }
      await repository.audit(
        adult.id,
        'ADULTO',
        'CUENTA_REGISTRADA',
        'iam_cuenta_adulta',
        adult.id,
      );
      return publicAdult(adult);
    });
  }

  async verifyEmail(token: string): Promise<void> {
    await this.uow.run(async (repository) => {
      const action = await repository.action(this.security.digest(token));
      const now = this.security.now();
      if (!action || action.tipo !== 'VERIFICAR_EMAIL' || action.usadoEn || action.venceEn <= now)
        throw new IamError('TOKEN_INVALIDO', 'Enlace inválido o vencido', 400);
      const adult = await repository.adult(action.cuentaId, true);
      if (!adult || adult.estado !== 'PENDIENTE_VERIFICACION')
        throw new IamError('TOKEN_INVALIDO', 'Enlace inválido o vencido', 400);
      await repository.useAction(action.id, now);
      await repository.activateAdult(adult.id, now);
      await repository.audit(
        adult.id,
        'ADULTO',
        'CORREO_VERIFICADO',
        'iam_cuenta_adulta',
        adult.id,
      );
    });
  }

  async recover(emailInput: string): Promise<void> {
    const email = normalizeEmail(emailInput);
    await this.uow.run(async (repository) => {
      const adult = await repository.adult(email, true);
      if (!adult || adult.estado !== 'ACTIVA') return;
      const now = this.security.now();
      await repository.invalidateActions(adult.id, 'RESTABLECER_PASSWORD', now);
      const token = this.security.opaque();
      await repository.saveAction({
        id: this.security.id(),
        cuentaId: adult.id,
        tipo: 'RESTABLECER_PASSWORD',
        tokenHash: this.security.digest(token),
        venceEn: new Date(now.getTime() + 1800000),
        usadoEn: null,
      });
      await repository.outbox(this.security.id(), adult.id, 'IAM_RECUPERAR_PASSWORD', {
        email,
        token,
        venceEn: '30m',
      });
    });
  }

  async resendVerification(emailInput: string): Promise<void> {
    const email = normalizeEmail(emailInput);
    await this.uow.run(async (repository) => {
      const adult = await repository.adult(email, true);
      if (!adult || adult.estado !== 'PENDIENTE_VERIFICACION') return;
      const now = this.security.now();
      await repository.invalidateActions(adult.id, 'VERIFICAR_EMAIL', now);
      const token = this.security.opaque();
      await repository.saveAction({
        id: this.security.id(),
        cuentaId: adult.id,
        tipo: 'VERIFICAR_EMAIL',
        tokenHash: this.security.digest(token),
        venceEn: new Date(now.getTime() + 86400000),
        usadoEn: null,
      });
      await repository.outbox(this.security.id(), adult.id, 'IAM_VERIFICAR_EMAIL', {
        email,
        token,
        venceEn: '24h',
      });
    });
  }

  async resetPassword(token: string, password: string): Promise<void> {
    validatePassword(password);
    if (this.security.compromisedPassword(password))
      throw new IamError(
        'PASSWORD_DEBIL',
        'Seleccione una contraseña que no aparezca en la lista de contraseñas comunes',
        400,
      );
    const hash = await this.security.hash(password);
    await this.uow.run(async (repository) => {
      const now = this.security.now();
      const action = await repository.action(this.security.digest(token));
      if (
        !action ||
        action.tipo !== 'RESTABLECER_PASSWORD' ||
        action.usadoEn ||
        action.venceEn <= now
      )
        throw new IamError('TOKEN_INVALIDO', 'Enlace inválido o vencido', 400);
      const adult = await repository.adult(action.cuentaId, true);
      if (!adult || adult.estado !== 'ACTIVA')
        throw new IamError('TOKEN_INVALIDO', 'Enlace inválido o vencido', 400);
      await repository.changePassword(action.cuentaId, hash);
      await repository.invalidateActions(action.cuentaId, 'RESTABLECER_PASSWORD', now);
      await repository.revokeAdultSessions(action.cuentaId, now);
      await repository.audit(
        action.cuentaId,
        'ADULTO',
        'PASSWORD_RESTABLECIDO',
        'iam_cuenta_adulta',
        action.cuentaId,
      );
    });
  }

  async me(actor: Actor) {
    return this.uow.run(async (repository) => {
      if (actor.tipo === 'ADULTO') {
        const adult = await repository.adult(actor.id);
        if (!adult) throw new IamError('SESION_INVALIDA', 'Sesión inválida', 401);
        return {
          ...publicAdult(adult),
          tipo: actor.tipo,
          experiencia: adult.roles.includes('DOCENTE')
            ? 'ESCUELA'
            : adult.roles.includes('FAMILIAR')
              ? 'FAMILIA'
              : 'BACKOFFICE',
        };
      }
      const student = await repository.student(actor.id);
      if (!student) throw new IamError('SESION_INVALIDA', 'Sesión inválida', 401);
      return {
        id: student.id,
        alias: student.alias,
        avatarCodigo: student.avatarCodigo,
        roles: ['ESTUDIANTE'],
        tipo: actor.tipo,
        experiencia: 'AVENTURA',
      };
    });
  }
}
