import { Actor, Consent, Student } from '../../domain/entities/identity';
import { IamError } from '../../domain/errors/iam-error';
import { IamRepository } from '../../domain/repositories/iam.repository';
import { validateBirth, validatePin } from '../../domain/services/identity-policy';
import { IamUnitOfWork, IdentitySecurity, SchoolIdentityContext } from '../ports/iam.ports';
import { SessionUseCases } from './session.use-cases';

export function publicStudent(student: Student) {
  return {
    id: student.id,
    alias: student.alias,
    anioNacimiento: student.anioNacimiento,
    mesNacimiento: student.mesNacimiento,
    avatarCodigo: student.avatarCodigo,
    estado: student.estado,
  };
}

export class FamilyUseCases {
  constructor(
    private readonly uow: IamUnitOfWork,
    private readonly security: IdentitySecurity,
    private readonly school: SchoolIdentityContext,
    private readonly sessions: SessionUseCases,
  ) {}

  private adult(actor: Actor): void {
    if (
      actor.tipo !== 'ADULTO' ||
      !actor.roles.some((role) => role === 'FAMILIAR' || role === 'DOCENTE')
    )
      throw new IamError('ACCESO_DENEGADO', 'Esta operación requiere un familiar o docente', 403);
  }
  private async canManage(
    repository: IamRepository,
    actor: Actor,
    student: Student,
    teacherAuthorized = false,
  ): Promise<void> {
    this.adult(actor);
    const linked = (await repository.studentsForAdult(actor.id)).some(
      (value) => value.id === student.id,
    );
    if (!linked && !teacherAuthorized) {
      throw new IamError('ACCESO_DENEGADO', 'No tiene acceso al estudiante', 403);
    }
  }

  async createConsent(
    actor: Actor,
    input: {
      tipo: Consent['tipo'];
      institucionId?: string;
      versionPolitica: string;
      medio: string;
      evidenciaUri: string;
    },
  ) {
    this.adult(actor);
    if (input.tipo === 'INSTITUCIONAL') {
      if (
        !actor.roles.includes('DOCENTE') ||
        !input.institucionId ||
        !(await this.school.teacherInInstitution(actor.id, input.institucionId))
      )
        throw new IamError('ACCESO_DENEGADO', 'El docente debe pertenecer a la institución', 403);
    } else if (input.institucionId || !actor.roles.includes('FAMILIAR')) {
      throw new IamError(
        'CONSENTIMIENTO_INVALIDO',
        'El consentimiento parental requiere rol familiar y no incluye institución',
        400,
      );
    }
    return this.uow.run(async (repository) => {
      const consent: Consent = {
        id: this.security.id(),
        otorganteId: actor.id,
        tipo: input.tipo,
        institucionId: input.institucionId ?? null,
        versionPolitica: input.versionPolitica,
        medio: input.medio,
        evidenciaUri: input.evidenciaUri,
        revocadoEn: null,
      };
      await repository.createConsent(consent);
      await repository.audit(
        actor.id,
        'ADULTO',
        'CONSENTIMIENTO_OTORGADO',
        'iam_consentimiento',
        consent.id,
      );
      return { id: consent.id, tipo: consent.tipo, versionPolitica: consent.versionPolitica };
    });
  }

  async linkStudentAccount(
    actor: Actor,
    input: { usuario: string; versionPolitica: string },
  ): Promise<{ id: string; consentimientoId: string }> {
    this.adult(actor);
    if (!actor.roles.includes('FAMILIAR'))
      throw new IamError('ACCESO_DENEGADO', 'Se requiere una cuenta familiar', 403);
    const usuario = input.usuario.trim().toLowerCase();
    if (!/^[a-z0-9_]{3,30}$/.test(usuario) || !/^[A-Za-z0-9._-]{1,40}$/.test(input.versionPolitica))
      throw new IamError(
        'DATOS_INVALIDOS',
        'Revise el nombre de usuario y la versión del consentimiento',
        400,
      );
    return this.uow.run(async (repository) => {
      const adult = await repository.adult(actor.id, true);
      if (!adult || adult.estado !== 'ACTIVA' || !adult.roles.includes('FAMILIAR'))
        throw new IamError('ACCESO_DENEGADO', 'Verifique el correo de la cuenta familiar', 403);
      const student = await repository.studentByUsername(usuario);
      if (
        !student ||
        student.estado !== 'ACTIVO' ||
        student.edadRegistro === null ||
        student.edadRegistro === undefined ||
        student.edadRegistro < 6 ||
        student.edadRegistro > 12
      )
        throw new IamError('NO_ENCONTRADO', 'No se puede vincular esa cuenta', 404);
      if (student.responsablePrincipalId || student.consentimientoId)
        throw new IamError('CUENTA_VINCULADA', 'La cuenta ya tiene un adulto responsable', 409);
      const consent: Consent = {
        id: this.security.id(),
        otorganteId: actor.id,
        tipo: 'PARENTAL',
        institucionId: null,
        versionPolitica: input.versionPolitica,
        medio: 'APP_ANDROID',
        evidenciaUri: `app://lectoaventura/consentimiento/${this.security.id()}`,
        revocadoEn: null,
      };
      await repository.createConsent(consent);
      await repository.linkStudentToAdult(student.id, actor.id, consent.id);
      await repository.audit(
        actor.id,
        'ADULTO',
        'ESTUDIANTE_VINCULADO_CON_CONSENTIMIENTO',
        'iam_perfil_estudiante',
        student.id,
      );
      return { id: student.id, consentimientoId: consent.id };
    });
  }

  async revokeConsent(actor: Actor, id: string): Promise<void> {
    this.adult(actor);
    await this.uow.run(async (repository) => {
      const consent = await repository.consent(id);
      if (!consent || consent.otorganteId !== actor.id)
        throw new IamError('ACCESO_DENEGADO', 'No tiene acceso al consentimiento', 403);
      await repository.revokeConsent(id, this.security.now());
      for (const student of await repository.studentsForAdult(actor.id)) {
        if (student.consentimientoId === id)
          await repository.revokeStudentSessions(student.id, this.security.now());
      }
      await repository.audit(
        actor.id,
        'ADULTO',
        'CONSENTIMIENTO_REVOCADO',
        'iam_consentimiento',
        id,
      );
    });
  }

  async listConsents(actor: Actor) {
    this.adult(actor);
    return this.uow.run(async (repository) =>
      (await repository.consentsForAdult(actor.id)).map((consent) => ({
        id: consent.id,
        tipo: consent.tipo,
        versionPolitica: consent.versionPolitica,
        revocado: consent.revocadoEn !== null,
      })),
    );
  }

  async createStudent(
    actor: Actor,
    input: {
      alias: string;
      anioNacimiento: number;
      mesNacimiento: number;
      avatarCodigo: string;
      pin: string;
      consentimientoId: string;
    },
  ) {
    this.adult(actor);
    validateBirth(input.anioNacimiento, input.mesNacimiento, this.security.now());
    validatePin(input.pin, input.anioNacimiento);
    const pinHash = await this.security.hash(input.pin);
    const preliminary = await this.uow.run((repository) =>
      repository.consent(input.consentimientoId),
    );
    const schoolAuthorized =
      preliminary?.tipo === 'INSTITUCIONAL' &&
      preliminary.institucionId &&
      actor.roles.includes('DOCENTE')
        ? await this.school.teacherInInstitution(actor.id, preliminary.institucionId)
        : false;
    return this.uow.run(async (repository) => {
      // Bloqueo del responsable serializa la comprobación del límite de perfiles.
      await repository.adult(actor.id, true);
      const consent = await repository.consent(input.consentimientoId);
      if (!consent || consent.revocadoEn || consent.otorganteId !== actor.id)
        throw new IamError(
          'CONSENTIMIENTO_INVALIDO',
          'Se requiere consentimiento propio vigente',
          400,
        );
      if (consent.tipo === 'PARENTAL') {
        if (!actor.roles.includes('FAMILIAR'))
          throw new IamError('ACCESO_DENEGADO', 'Se requiere rol familiar', 403);
        if ((await repository.studentsForAdult(actor.id)).length >= 6)
          throw new IamError('LIMITE_PERFILES', 'El familiar admite hasta seis perfiles', 409);
      } else if (
        !actor.roles.includes('DOCENTE') ||
        !consent.institucionId ||
        !schoolAuthorized ||
        consent.institucionId !== preliminary?.institucionId
      ) {
        throw new IamError(
          'ACCESO_DENEGADO',
          'Se requiere vínculo docente vigente con la institución',
          403,
        );
      }
      const student: Student = {
        id: this.security.id(),
        alias: input.alias.trim(),
        anioNacimiento: input.anioNacimiento,
        mesNacimiento: input.mesNacimiento,
        avatarCodigo: input.avatarCodigo,
        pinHash,
        responsablePrincipalId: actor.id,
        consentimientoId: consent.id,
        intentosPin: 0,
        bloqueadoHasta: null,
        estado: 'ACTIVO',
      };
      await repository.createStudent(student);
      await repository.audit(
        actor.id,
        'ADULTO',
        'ESTUDIANTE_CREADO',
        'iam_perfil_estudiante',
        student.id,
      );
      return publicStudent(student);
    });
  }

  async listStudents(actor: Actor) {
    this.adult(actor);
    return this.uow.run(async (repository) =>
      (await repository.studentsForAdult(actor.id)).map(publicStudent),
    );
  }

  async resetPin(actor: Actor, id: string, pin: string): Promise<void> {
    this.adult(actor);
    const teacherAuthorized =
      actor.roles.includes('DOCENTE') && (await this.school.teacherCanManage(actor.id, id));
    await this.uow.run(async (repository) => {
      const student = await repository.student(id);
      if (!student) throw new IamError('NO_ENCONTRADO', 'Perfil no encontrado', 404);
      await this.canManage(repository, actor, student, teacherAuthorized);
      validatePin(pin, student.anioNacimiento);
      await repository.setPinState(id, 0, null, await this.security.hash(pin));
      await repository.revokeStudentSessions(id, this.security.now());
      await repository.audit(actor.id, 'ADULTO', 'PIN_RESTABLECIDO', 'iam_perfil_estudiante', id);
    });
  }

  async createDevice(actor: Actor) {
    this.adult(actor);
    if (!actor.roles.includes('FAMILIAR'))
      throw new IamError('ACCESO_DENEGADO', 'Se requiere rol familiar', 403);
    return this.uow.run(async (repository) => {
      const token = this.security.opaque();
      const device = {
        id: this.security.id(),
        cuentaId: actor.id,
        tokenHash: this.security.digest(token),
        venceEn: new Date(this.security.now().getTime() + 30 * 86400000),
        revocadoEn: null,
      };
      await repository.createDevice(device);
      return { id: device.id, dispositivoToken: token, venceEn: device.venceEn };
    });
  }

  async classroom(code: string) {
    const classroom = await this.school.classroom(code);
    if (!classroom) throw new IamError('AULA_NO_DISPONIBLE', 'Revisa el código de tu aula', 404);
    return this.uow.run(async (repository) => {
      const perfiles: { id: string; alias: string; avatarCodigo: string }[] = [];
      for (const id of classroom.estudianteIds) {
        const student = await repository.student(id);
        if (!student || student.estado !== 'ACTIVO') continue;
        const consent = await repository.consent(student.consentimientoId);
        if (!consent || consent.revocadoEn) continue;
        perfiles.push({ id: student.id, alias: student.alias, avatarCodigo: student.avatarCodigo });
      }
      perfiles.sort((a, b) => a.alias.localeCompare(b.alias, 'es') || a.id.localeCompare(b.id));
      return { nombre: classroom.nombre, perfiles };
    });
  }

  async familyContext(token: string) {
    return this.uow.run(async (repository) => {
      const device = await repository.device(this.security.digest(token));
      if (!device || device.revocadoEn || device.venceEn <= this.security.now())
        throw new IamError(
          'CONTEXTO_INVALIDO',
          'Vuelva a vincular el dispositivo desde la cuenta familiar',
          401,
        );
      const adult = await repository.adult(device.cuentaId);
      if (!adult || adult.estado !== 'ACTIVA' || !adult.roles.includes('FAMILIAR'))
        throw new IamError(
          'CONTEXTO_INVALIDO',
          'Vuelva a vincular el dispositivo desde la cuenta familiar',
          401,
        );
      const perfiles: { id: string; alias: string; avatarCodigo: string }[] = [];
      for (const student of await repository.studentsForAdult(adult.id)) {
        const consent = await repository.consent(student.consentimientoId);
        if (student.estado === 'ACTIVO' && consent && !consent.revocadoEn)
          perfiles.push({
            id: student.id,
            alias: student.alias,
            avatarCodigo: student.avatarCodigo,
          });
      }
      return { nombre: 'Lectura en casa', perfiles };
    });
  }

  async studentLogin(input: {
    estudianteId: string;
    pin: string;
    dispositivoToken?: string;
    codigoAula?: string;
  }) {
    if (Boolean(input.dispositivoToken) === Boolean(input.codigoAula))
      throw new IamError(
        'CONTEXTO_INVALIDO',
        'Indique exactamente un dispositivo familiar o código de aula',
        400,
      );
    const schoolAuthorized = input.codigoAula
      ? await this.school.canAccessStudent(input.codigoAula, input.estudianteId)
      : false;
    const result = await this.uow.run(async (repository) => {
      let deviceId: string | null = null;
      if (input.dispositivoToken) {
        const device = await repository.device(this.security.digest(input.dispositivoToken));
        if (
          !device ||
          device.revocadoEn ||
          device.venceEn <= this.security.now() ||
          !(await repository.studentsForAdult(device.cuentaId)).some(
            (student) => student.id === input.estudianteId,
          )
        )
          return new IamError('CREDENCIALES_INVALIDAS', 'Contexto o credenciales inválidas', 401);
        const owner = await repository.adult(device.cuentaId);
        if (!owner || owner.estado !== 'ACTIVA')
          return new IamError('CREDENCIALES_INVALIDAS', 'Contexto o credenciales inválidas', 401);
        deviceId = device.id;
      } else if (!input.codigoAula || !schoolAuthorized)
        return new IamError('CREDENCIALES_INVALIDAS', 'Contexto o credenciales inválidas', 401);
      const student = await repository.student(input.estudianteId);
      if (!student || student.estado !== 'ACTIVO')
        return new IamError('CREDENCIALES_INVALIDAS', 'Contexto o credenciales inválidas', 401);
      const consent = await repository.consent(student.consentimientoId);
      if (!consent || consent.revocadoEn)
        return new IamError('CREDENCIALES_INVALIDAS', 'Contexto o credenciales inválidas', 401);
      const now = this.security.now();
      if (student.bloqueadoHasta && student.bloqueadoHasta > now)
        return new IamError('PIN_BLOQUEADO', 'Perfil bloqueado temporalmente', 423);
      if (!student.pinHash || !(await this.security.verify(student.pinHash, input.pin))) {
        const attempts = student.bloqueadoHasta ? 1 : student.intentosPin + 1;
        await repository.setPinState(
          student.id,
          attempts,
          attempts >= 5 ? new Date(now.getTime() + 15 * 60000) : null,
        );
        if (attempts >= 5)
          await repository.audit(
            student.id,
            'ESTUDIANTE',
            'PIN_BLOQUEADO',
            'iam_perfil_estudiante',
            student.id,
          );
        return new IamError('CREDENCIALES_INVALIDAS', 'Contexto o credenciales inválidas', 401);
      }
      await repository.setPinState(student.id, 0, null);
      return this.sessions.issue(
        repository,
        student.id,
        'ESTUDIANTE',
        input.codigoAula ? 'AULA' : 'FAMILIA',
        false,
        deviceId,
        input.codigoAula ?? null,
      );
    });
    // Los fallos de PIN se confirman antes de devolver el error HTTP.
    if (result instanceof IamError) throw result;
    return result;
  }

  async requestData(actor: Actor, studentId: string, type: 'EXPORTACION' | 'ELIMINACION') {
    this.adult(actor);
    return this.uow.run(async (repository) => {
      const student = await repository.student(studentId);
      if (!student) throw new IamError('NO_ENCONTRADO', 'Perfil no encontrado', 404);
      await this.canManage(repository, actor, student);
      const id = this.security.id();
      await repository.createDataRequest(id, actor.id, studentId, type);
      if (type === 'ELIMINACION')
        await repository.revokeStudentSessions(studentId, this.security.now());
      await repository.outbox(this.security.id(), studentId, 'IAM_SOLICITUD_DATOS', {
        solicitudId: id,
        tipo: type,
        solicitanteId: actor.id,
      });
      await repository.audit(actor.id, 'ADULTO', `SOLICITUD_${type}`, 'iam_solicitud_datos', id);
      return { id, tipo: type, estado: 'PENDIENTE' };
    });
  }
}
