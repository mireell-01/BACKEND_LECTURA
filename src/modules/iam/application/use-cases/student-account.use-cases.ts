import { IamUnitOfWork, IdentitySecurity } from '../ports/iam.ports';
import { SessionUseCases } from './session.use-cases';
import { IamError } from '../../domain/errors/iam-error';

export class StudentAccountUseCases {
  constructor(
    private readonly uow: IamUnitOfWork,
    private readonly security: IdentitySecurity,
    private readonly sessions: SessionUseCases,
  ) {}

  async register(input: { usuario: string; password: string; edad: number }) {
    const usuario = input.usuario.trim().toLowerCase();
    if (
      !/^[a-z0-9_]{3,30}$/.test(usuario) ||
      input.password.length < 8 ||
      input.password.length > 128 ||
      !Number.isInteger(input.edad) ||
      input.edad < 6 ||
      input.edad > 12
    )
      throw new IamError('DATOS_INVALIDOS', 'Revise usuario, contraseña y edad', 400);
    const hash = await this.security.hash(input.password);
    try {
      return await this.uow.run(async (repository) => {
        if (await repository.studentByUsername(usuario))
          throw new IamError('USUARIO_OCUPADO', 'Ese usuario ya está registrado', 409);
        const id = this.security.id();
        await repository.createStudentAccount({
          id,
          alias: usuario,
          usuario,
          passwordHash: hash,
          edadRegistro: input.edad,
          anioNacimiento: null,
          mesNacimiento: null,
          avatarCodigo: 'BUHO',
          pinHash: null,
          responsablePrincipalId: null,
          consentimientoId: null,
          intentosPin: 0,
          bloqueadoHasta: null,
          estado: 'ACTIVO',
        });
        return { mensaje: 'Cuenta creada. Ya puedes iniciar sesión.' };
      });
    } catch (error) {
      if ((error as { code?: string }).code === 'ER_DUP_ENTRY')
        throw new IamError('USUARIO_OCUPADO', 'Ese usuario ya está registrado', 409);
      throw error;
    }
  }

  async login(input: { usuario: string; password: string }) {
    const result = await this.uow.run(async (repository) => {
      const student = await repository.studentByUsername(input.usuario.trim().toLowerCase());
      const now = this.security.now();
      if (
        !student?.passwordHash ||
        student.estado !== 'ACTIVO' ||
        (student.bloqueadoHasta && student.bloqueadoHasta > now)
      )
        return null;
      if (!(await this.security.verify(student.passwordHash, input.password))) {
        const attempts = (student.bloqueadoHasta ? 0 : student.intentosPin) + 1;
        await repository.setPinState(
          student.id,
          attempts,
          attempts >= 5 ? new Date(now.getTime() + 15 * 60000) : null,
        );
        return null;
      }
      if (student.responsablePrincipalId || student.consentimientoId) {
        if (!student.responsablePrincipalId || !student.consentimientoId) return null;
        const adult = await repository.adult(student.responsablePrincipalId);
        const consent = await repository.consent(student.consentimientoId);
        if (
          !adult ||
          adult.estado !== 'ACTIVA' ||
          !adult.roles.includes('FAMILIAR') ||
          !consent ||
          consent.revocadoEn ||
          consent.otorganteId !== adult.id
        )
          return null;
      }
      await repository.setPinState(student.id, 0, null);
      return this.sessions.issue(repository, student.id, 'ESTUDIANTE', 'ESTUDIANTE', false);
    });
    if (!result)
      throw new IamError(
        'CREDENCIALES_INVALIDAS',
        'Usuario o contraseña incorrectos, o cuenta temporalmente bloqueada',
        401,
      );
    return result;
  }

  async requestPasswordRecovery(input: { usuario: string }): Promise<void> {
    const usuario = input.usuario.trim().toLowerCase();
    if (!/^[a-z0-9_]{3,30}$/.test(usuario)) return;
    await this.uow.run(async (repository) => {
      const student = await repository.studentByUsername(usuario);
      if (
        !student ||
        student.estado !== 'ACTIVO' ||
        !student.responsablePrincipalId ||
        !student.consentimientoId
      )
        return;
      const adult = await repository.adult(student.responsablePrincipalId);
      const consent = await repository.consent(student.consentimientoId);
      if (
        !adult ||
        adult.estado !== 'ACTIVA' ||
        !adult.roles.includes('FAMILIAR') ||
        !consent ||
        consent.revocadoEn ||
        consent.otorganteId !== adult.id
      )
        return;
      await repository.invalidateStudentRecoveryTokens(student.id, this.security.now());
      const token = this.security.opaque();
      await repository.createStudentRecoveryToken({
        id: this.security.id(),
        studentId: student.id,
        tokenHash: this.security.digest(token),
        expiresAt: new Date(this.security.now().getTime() + 30 * 60000),
      });
      await repository.outbox(this.security.id(), adult.id, 'IAM_RECUPERAR_PASSWORD_ESTUDIANTE', {
        email: adult.email,
        token,
        venceEn: '30m',
      });
    });
  }

  async resetStudentPassword(input: { token: string; password: string }): Promise<void> {
    if (
      !/^[a-f0-9]{64}$/.test(input.token) ||
      input.password.length < 8 ||
      input.password.length > 128
    )
      throw new IamError('DATOS_INVALIDOS', 'Revise el enlace y la contraseña', 400);
    const hash = await this.security.hash(input.password);
    await this.uow.run(async (repository) => {
      const now = this.security.now();
      const action = await repository.studentRecoveryToken(this.security.digest(input.token));
      if (!action || action.usedAt || action.expiresAt <= now)
        throw new IamError('TOKEN_INVALIDO', 'Enlace inválido o vencido', 400);
      const student = await repository.student(action.studentId);
      const consent = student?.consentimientoId
        ? await repository.consent(student.consentimientoId)
        : null;
      if (
        !student ||
        student.estado !== 'ACTIVO' ||
        !consent ||
        consent.revocadoEn ||
        consent.otorganteId !== student.responsablePrincipalId
      )
        throw new IamError('TOKEN_INVALIDO', 'Enlace inválido o vencido', 400);
      await repository.resetStudentPassword(student.id, hash, action.id, now);
      await repository.audit(
        student.id,
        'ESTUDIANTE',
        'PASSWORD_RESTABLECIDO',
        'iam_perfil_estudiante',
        student.id,
      );
    });
  }
}
