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
      input.edad < 1 ||
      input.edad > 120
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
}
