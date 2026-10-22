import { Actor, Session } from '../../domain/entities/identity';
import { IamError } from '../../domain/errors/iam-error';
import { IamRepository } from '../../domain/repositories/iam.repository';
import { normalizeEmail } from '../../domain/services/identity-policy';
import { IamUnitOfWork, IdentitySecurity, SchoolIdentityContext } from '../ports/iam.ports';

const unauthorized = () =>
  new IamError('CREDENCIALES_INVALIDAS', 'Credenciales o sesión inválidas', 401);
export class SessionUseCases {
  constructor(
    private readonly uow: IamUnitOfWork,
    private readonly security: IdentitySecurity,
    private readonly school: SchoolIdentityContext,
  ) {}

  async issue(
    repository: IamRepository,
    id: string,
    kind: Actor['tipo'],
    context: Session['contexto'],
    mfa: boolean,
    deviceId: string | null = null,
    classroomCode: string | null = null,
  ) {
    const now = this.security.now();
    const refreshToken = this.security.opaque();
    const session: Session = {
      id: this.security.id(),
      cuentaId: kind === 'ADULTO' ? id : null,
      estudianteId: kind === 'ESTUDIANTE' ? id : null,
      dispositivoId: deviceId,
      codigoAula: classroomCode,
      tokenHash: this.security.digest(refreshToken),
      venceEn: new Date(now.getTime() + 30 * 86400000),
      revocadoEn: null,
      ultimaActividadEn: now,
      contexto: context,
      mfaVerificada: mfa,
    };
    await repository.createSession(session);
    const roles =
      kind === 'ADULTO' ? ((await repository.adult(id))?.roles ?? []) : ['ESTUDIANTE' as const];
    const actor: Actor = { id, tipo: kind, roles, sessionId: session.id, mfaVerificada: mfa };
    return {
      accessToken: await this.security.sign(actor),
      refreshToken,
      expiresIn: 900,
      actor,
      session,
    };
  }

  async login(input: {
    email: string;
    password: string;
    codigoMfa?: string;
    codigoRecuperacion?: string;
  }) {
    const email = normalizeEmail(input.email);
    return this.uow.run(async (repository) => {
      const adult = await repository.adult(email, true);
      if (!adult || !(await this.security.verify(adult.passwordHash, input.password)))
        throw unauthorized();
      if (adult.estado === 'PENDIENTE_VERIFICACION')
        throw new IamError('CORREO_NO_VERIFICADO', 'Verifique su correo antes de ingresar', 403);
      if (adult.estado !== 'ACTIVA') throw unauthorized();
      const factor = await repository.mfa(adult.id);
      let verified = false;
      if (factor?.habilitadoEn) {
        verified = input.codigoMfa
          ? this.security.verifyTotp(this.security.decrypt(factor.secretoCifrado), input.codigoMfa)
          : false;
        if (!verified && input.codigoRecuperacion)
          verified = await repository.consumeRecoveryCode(
            factor.id,
            this.security.digest(input.codigoRecuperacion),
            this.security.now(),
          );
        if (!verified) throw new IamError('MFA_REQUERIDO', 'Se requiere un código MFA válido', 401);
      }
      if (
        adult.roles.some((role) => ['EDITOR', 'REVISOR', 'ADMIN_PLATAFORMA'].includes(role)) &&
        !verified
      )
        throw new IamError('MFA_REQUERIDO', 'El backoffice requiere MFA configurado', 403);
      const result = await this.issue(repository, adult.id, 'ADULTO', 'ADULTO', verified);
      await repository.audit(adult.id, 'ADULTO', 'LOGIN', 'iam_refresh_token', result.session.id);
      return result;
    });
  }

  private async validateSession(
    repository: IamRepository,
    session: Session | null,
  ): Promise<Actor> {
    const now = this.security.now();
    if (!session || session.revocadoEn || session.venceEn <= now) throw unauthorized();
    const inactivity = session.contexto === 'AULA' ? 10 * 60000 : 30 * 60000;
    if (now.getTime() - session.ultimaActividadEn.getTime() >= inactivity) throw unauthorized();
    if (session.cuentaId) {
      const adult = await repository.adult(session.cuentaId);
      if (!adult || adult.estado !== 'ACTIVA') throw unauthorized();
      if (
        adult.roles.some((role) => ['EDITOR', 'REVISOR', 'ADMIN_PLATAFORMA'].includes(role)) &&
        !session.mfaVerificada
      )
        throw unauthorized();
      const factor = await repository.mfa(adult.id);
      if (factor?.habilitadoEn && !session.mfaVerificada) throw unauthorized();
      return {
        id: adult.id,
        tipo: 'ADULTO',
        roles: adult.roles,
        sessionId: session.id,
        mfaVerificada: Boolean(session.mfaVerificada),
      };
    }
    const student = session.estudianteId ? await repository.student(session.estudianteId) : null;
    if (!student || student.estado !== 'ACTIVO') throw unauthorized();
    if (session.contexto === 'ESTUDIANTE') {
      if (!student.usuario || !student.passwordHash) throw unauthorized();
    } else {
      const consent = await repository.consent(student.consentimientoId);
      if (!consent || consent.revocadoEn) throw unauthorized();
    }
    if (
      session.contexto === 'AULA' &&
      (!session.codigoAula || !(await this.school.canAccessStudent(session.codigoAula, student.id)))
    )
      throw unauthorized();
    if (session.contexto === 'FAMILIA') {
      const device = session.dispositivoId
        ? await repository.device(session.dispositivoId, true)
        : null;
      if (!device || device.revocadoEn || device.venceEn <= now) throw unauthorized();
      const owner = await repository.adult(device.cuentaId);
      if (
        !owner ||
        owner.estado !== 'ACTIVA' ||
        !(await repository.studentsForAdult(device.cuentaId)).some(
          (value) => value.id === student.id,
        )
      )
        throw unauthorized();
    }
    return {
      id: student.id,
      tipo: 'ESTUDIANTE',
      roles: ['ESTUDIANTE'],
      sessionId: session.id,
      mfaVerificada: false,
    };
  }

  async authorize(token: string): Promise<Actor> {
    let claims: Awaited<ReturnType<IdentitySecurity['decode']>>;
    try {
      claims = await this.security.decode(token);
    } catch {
      throw unauthorized();
    }
    return this.uow.run(async (repository) => {
      const session = await repository.session(claims.sid);
      const actor = await this.validateSession(repository, session);
      if (actor.id !== claims.sub || actor.tipo !== claims.tipo) throw unauthorized();
      await repository.touchSession(actor.sessionId, this.security.now());
      return actor;
    });
  }

  async refresh(token: string) {
    return this.uow.run(async (repository) => {
      const previous = await repository.session(this.security.digest(token), true);
      const actor = await this.validateSession(repository, previous);
      if (!previous) throw unauthorized();
      const result = await this.issue(
        repository,
        actor.id,
        actor.tipo,
        previous.contexto,
        actor.mfaVerificada,
        previous.dispositivoId,
        previous.codigoAula,
      );
      await repository.revokeSession(previous.id, this.security.now(), result.session.id);
      return result;
    });
  }

  async logout(actor: Actor): Promise<void> {
    await this.uow.run(async (repository) => {
      await repository.revokeSession(actor.sessionId, this.security.now());
      await repository.audit(actor.id, actor.tipo, 'LOGOUT', 'iam_refresh_token', actor.sessionId);
    });
  }
}
