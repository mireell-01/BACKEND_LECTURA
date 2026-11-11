import { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { randomUUID } from 'node:crypto';
import {
  ActionToken,
  Adult,
  Consent,
  Device,
  MfaFactor,
  Role,
  Session,
  Student,
} from '../../../domain/entities/identity';
import { IamRepository } from '../../../domain/repositories/iam.repository';

export class MysqlIamRepository extends IamRepository {
  constructor(private readonly connection: PoolConnection) {
    super();
  }

  private async rows<T>(
    sql: string,
    params: (string | number | boolean | Date | Buffer | null)[] = [],
  ): Promise<T[]> {
    const [rows] = await this.connection.execute<RowDataPacket[]>(sql, params);
    return rows as unknown as T[];
  }
  private async execute(
    sql: string,
    params: (string | number | boolean | Date | Buffer | null)[] = [],
  ): Promise<ResultSetHeader> {
    const [result] = await this.connection.execute<ResultSetHeader>(sql, params);
    return result;
  }
  async adult(value: string, lock = false): Promise<Adult | null> {
    const [account] = await this.rows<Omit<Adult, 'roles'>>(
      `SELECT id, nombre, email, password_hash AS passwordHash, estado FROM iam_cuenta_adulta WHERE id = ? OR email = ? ${lock ? 'FOR UPDATE' : ''}`,
      [value, value],
    );
    if (!account) return null;
    const roles = await this.rows<{ role: Role }>(
      'SELECT rol_codigo AS role FROM iam_cuenta_rol WHERE cuenta_id = ?',
      [account.id],
    );
    return { ...account, roles: roles.map((row) => row.role) };
  }
  async createAdult(adult: Adult): Promise<void> {
    await this.execute(
      'INSERT INTO iam_cuenta_adulta (id,nombre,email,password_hash,estado) VALUES (?,?,?,?,?)',
      [adult.id, adult.nombre, adult.email, adult.passwordHash, adult.estado],
    );
    for (const role of adult.roles)
      await this.execute('INSERT INTO iam_cuenta_rol (cuenta_id,rol_codigo) VALUES (?,?)', [
        adult.id,
        role,
      ]);
  }
  async activateAdult(id: string, now: Date): Promise<void> {
    await this.execute(
      "UPDATE iam_cuenta_adulta SET estado='ACTIVA', email_verificado_en=? WHERE id=? AND estado='PENDIENTE_VERIFICACION'",
      [now, id],
    );
  }
  async markEmailVerified(id: string, now: Date): Promise<void> {
    await this.execute(
      'UPDATE iam_cuenta_adulta SET email_verificado_en=? WHERE id=? AND email_verificado_en IS NULL',
      [now, id],
    );
  }
  async changePassword(id: string, hash: string): Promise<void> {
    await this.execute('UPDATE iam_cuenta_adulta SET password_hash=? WHERE id=?', [hash, id]);
  }
  async saveAction(token: ActionToken): Promise<void> {
    await this.execute(
      'INSERT INTO iam_token_accion (id,cuenta_id,tipo,token_hash,vence_en) VALUES (?,?,?,?,?)',
      [token.id, token.cuentaId, token.tipo, token.tokenHash, token.venceEn],
    );
  }
  async action(hash: string): Promise<ActionToken | null> {
    const [token] = await this.rows<ActionToken>(
      'SELECT id,cuenta_id AS cuentaId,tipo,token_hash AS tokenHash,vence_en AS venceEn,usado_en AS usadoEn FROM iam_token_accion WHERE token_hash=? FOR UPDATE',
      [hash],
    );
    return token ?? null;
  }
  async useAction(id: string, now: Date): Promise<void> {
    await this.execute('UPDATE iam_token_accion SET usado_en=? WHERE id=?', [now, id]);
  }
  async invalidateActions(id: string, type: ActionToken['tipo'], now: Date): Promise<void> {
    await this.execute(
      'UPDATE iam_token_accion SET usado_en=? WHERE cuenta_id=? AND tipo=? AND usado_en IS NULL',
      [now, id, type],
    );
  }
  async createSession(s: Session): Promise<void> {
    await this.execute(
      'INSERT INTO iam_refresh_token (id,cuenta_id,estudiante_id,dispositivo_id,token_hash,vence_en,ultima_actividad_en,contexto,mfa_verificada,codigo_aula) VALUES (?,?,?,?,?,?,?,?,?,?)',
      [
        s.id,
        s.cuentaId,
        s.estudianteId,
        s.dispositivoId,
        s.tokenHash,
        s.venceEn,
        s.ultimaActividadEn,
        s.contexto,
        s.mfaVerificada,
        s.codigoAula,
      ],
    );
  }
  async session(value: string, byHash = false): Promise<Session | null> {
    const [session] = await this.rows<Session>(
      `SELECT id,cuenta_id AS cuentaId,estudiante_id AS estudianteId,dispositivo_id AS dispositivoId,codigo_aula AS codigoAula,token_hash AS tokenHash,vence_en AS venceEn,revocado_en AS revocadoEn,ultima_actividad_en AS ultimaActividadEn,contexto,mfa_verificada AS mfaVerificada FROM iam_refresh_token WHERE ${byHash ? 'token_hash' : 'id'}=? FOR UPDATE`,
      [value],
    );
    return session ?? null;
  }
  async revokeSession(id: string, now: Date, replacement?: string): Promise<void> {
    await this.execute(
      'UPDATE iam_refresh_token SET revocado_en=?, reemplazado_por_id=? WHERE id=?',
      [now, replacement ?? null, id],
    );
  }
  async revokeAdultSessions(id: string, now: Date): Promise<void> {
    await this.execute(
      'UPDATE iam_refresh_token SET revocado_en=? WHERE cuenta_id=? AND revocado_en IS NULL',
      [now, id],
    );
  }
  async revokeStudentSessions(id: string, now: Date): Promise<void> {
    await this.execute(
      'UPDATE iam_refresh_token SET revocado_en=? WHERE estudiante_id=? AND revocado_en IS NULL',
      [now, id],
    );
  }
  async touchSession(id: string, now: Date): Promise<void> {
    await this.execute('UPDATE iam_refresh_token SET ultima_actividad_en=? WHERE id=?', [now, id]);
  }
  async consent(id: string | null): Promise<Consent | null> {
    const [consent] = await this.rows<Consent>(
      'SELECT id,otorgante_id AS otorganteId,tipo,institucion_id AS institucionId,version_politica AS versionPolitica,medio,evidencia_uri AS evidenciaUri,revocado_en AS revocadoEn FROM iam_consentimiento WHERE id=? FOR UPDATE',
      [id],
    );
    return consent ?? null;
  }
  async createConsent(c: Consent): Promise<void> {
    await this.execute(
      'INSERT INTO iam_consentimiento (id,otorgante_id,tipo,institucion_id,version_politica,medio,evidencia_uri) VALUES (?,?,?,?,?,?,?)',
      [c.id, c.otorganteId, c.tipo, c.institucionId, c.versionPolitica, c.medio, c.evidenciaUri],
    );
  }
  async consentsForAdult(id: string): Promise<Consent[]> {
    return this.rows<Consent>(
      'SELECT id,otorgante_id AS otorganteId,tipo,institucion_id AS institucionId,version_politica AS versionPolitica,medio,evidencia_uri AS evidenciaUri,revocado_en AS revocadoEn FROM iam_consentimiento WHERE otorgante_id=? ORDER BY id DESC',
      [id],
    );
  }
  async revokeConsent(id: string, now: Date): Promise<void> {
    await this.execute(
      'UPDATE iam_consentimiento SET revocado_en=? WHERE id=? AND revocado_en IS NULL',
      [now, id],
    );
  }
  async student(id: string): Promise<Student | null> {
    const [student] = await this.rows<Student>(
      'SELECT id,alias,usuario,password_hash AS passwordHash,edad_registro AS edadRegistro,anio_nacimiento AS anioNacimiento,mes_nacimiento AS mesNacimiento,avatar_codigo AS avatarCodigo,pin_hash AS pinHash,responsable_principal_id AS responsablePrincipalId,consentimiento_id AS consentimientoId,intentos_pin AS intentosPin,bloqueado_hasta AS bloqueadoHasta,estado FROM iam_perfil_estudiante WHERE id=? FOR UPDATE',
      [id],
    );
    return student ?? null;
  }
  async studentsForAdult(id: string): Promise<Student[]> {
    const ids = await this.rows<{ id: string }>(
      'SELECT p.id FROM iam_perfil_estudiante p WHERE p.responsable_principal_id=? OR EXISTS (SELECT 1 FROM iam_vinculo_responsable v WHERE v.estudiante_id=p.id AND v.cuenta_id=?)',
      [id, id],
    );
    const results: Student[] = [];
    for (const row of ids) {
      const student = await this.student(row.id);
      if (student) results.push(student);
    }
    return results;
  }
  async studentByUsername(usuario: string): Promise<Student | null> {
    const [row] = await this.rows<{ id: string }>(
      'SELECT id FROM iam_perfil_estudiante WHERE usuario=?',
      [usuario],
    );
    return row ? this.student(row.id) : null;
  }
  async linkStudentToAdult(studentId: string, adultId: string, consentId: string): Promise<void> {
    const result = await this.execute(
      "UPDATE iam_perfil_estudiante SET responsable_principal_id=?,consentimiento_id=? WHERE id=? AND responsable_principal_id IS NULL AND consentimiento_id IS NULL AND usuario IS NOT NULL AND edad_registro BETWEEN 6 AND 12 AND estado='ACTIVO'",
      [adultId, consentId, studentId],
    );
    if (result.affectedRows !== 1) throw new Error('STUDENT_LINK_NOT_AVAILABLE');
    await this.execute(
      'INSERT INTO iam_vinculo_responsable (id,estudiante_id,cuenta_id,parentesco) VALUES (?,?,?,?)',
      [randomUUID(), studentId, adultId, 'RESPONSABLE'],
    );
  }
  async createStudentRecoveryToken(value: {
    id: string;
    studentId: string;
    tokenHash: string;
    expiresAt: Date;
  }): Promise<void> {
    await this.execute(
      'INSERT INTO iam_token_recuperacion_estudiante (id,estudiante_id,token_hash,vence_en) VALUES (?,?,?,?)',
      [value.id, value.studentId, value.tokenHash, value.expiresAt],
    );
  }
  async invalidateStudentRecoveryTokens(studentId: string, now: Date): Promise<void> {
    await this.execute(
      'UPDATE iam_token_recuperacion_estudiante SET usado_en=? WHERE estudiante_id=? AND usado_en IS NULL',
      [now, studentId],
    );
  }
  async studentRecoveryToken(
    tokenHash: string,
  ): Promise<{ id: string; studentId: string; expiresAt: Date; usedAt: Date | null } | null> {
    const [value] = await this.rows<{
      id: string;
      studentId: string;
      expiresAt: Date;
      usedAt: Date | null;
    }>(
      'SELECT id,estudiante_id AS studentId,vence_en AS expiresAt,usado_en AS usedAt FROM iam_token_recuperacion_estudiante WHERE token_hash=? FOR UPDATE',
      [tokenHash],
    );
    return value ?? null;
  }
  async resetStudentPassword(
    studentId: string,
    passwordHash: string,
    tokenId: string,
    now: Date,
  ): Promise<void> {
    await this.execute(
      "UPDATE iam_perfil_estudiante SET password_hash=? WHERE id=? AND estado='ACTIVO'",
      [passwordHash, studentId],
    );
    await this.execute(
      'UPDATE iam_token_recuperacion_estudiante SET usado_en=? WHERE id=? AND estudiante_id=? AND usado_en IS NULL',
      [now, tokenId, studentId],
    );
    await this.execute(
      'UPDATE iam_token_recuperacion_estudiante SET usado_en=? WHERE estudiante_id=? AND usado_en IS NULL',
      [now, studentId],
    );
    await this.revokeStudentSessions(studentId, now);
  }
  async createStudentAccount(s: Student): Promise<void> {
    await this.execute(
      'INSERT INTO iam_perfil_estudiante (id,alias,avatar_codigo,usuario,password_hash,edad_registro) VALUES (?,?,?,?,?,?)',
      [
        s.id,
        s.alias,
        s.avatarCodigo,
        s.usuario ?? null,
        s.passwordHash ?? null,
        s.edadRegistro ?? null,
      ],
    );
  }
  async createStudent(s: Student): Promise<void> {
    await this.execute(
      'INSERT INTO iam_perfil_estudiante (id,alias,anio_nacimiento,mes_nacimiento,avatar_codigo,pin_hash,responsable_principal_id,consentimiento_id) VALUES (?,?,?,?,?,?,?,?)',
      [
        s.id,
        s.alias,
        s.anioNacimiento,
        s.mesNacimiento,
        s.avatarCodigo,
        s.pinHash,
        s.responsablePrincipalId,
        s.consentimientoId,
      ],
    );
  }
  async setPinState(
    id: string,
    attempts: number,
    blocked: Date | null,
    hash?: string,
  ): Promise<void> {
    await this.execute(
      `UPDATE iam_perfil_estudiante SET intentos_pin=?,bloqueado_hasta=?${hash ? ',pin_hash=?' : ''} WHERE id=?`,
      hash ? [attempts, blocked, hash, id] : [attempts, blocked, id],
    );
  }
  async device(value: string, byId = false): Promise<Device | null> {
    const [device] = await this.rows<Device>(
      `SELECT id,cuenta_id AS cuentaId,token_hash AS tokenHash,vence_en AS venceEn,revocado_en AS revocadoEn FROM iam_dispositivo_familiar WHERE ${byId ? 'id' : 'token_hash'}=? FOR UPDATE`,
      [value],
    );
    return device ?? null;
  }
  async createDevice(d: Device): Promise<void> {
    await this.execute(
      'INSERT INTO iam_dispositivo_familiar (id,cuenta_id,token_hash,vence_en) VALUES (?,?,?,?)',
      [d.id, d.cuentaId, d.tokenHash, d.venceEn],
    );
  }
  async mfa(id: string): Promise<MfaFactor | null> {
    const [factor] = await this.rows<MfaFactor>(
      'SELECT id,cuenta_id AS cuentaId,secreto_cifrado AS secretoCifrado,habilitado_en AS habilitadoEn FROM iam_factor_mfa WHERE cuenta_id=? FOR UPDATE',
      [id],
    );
    return factor ?? null;
  }
  async saveMfa(f: MfaFactor): Promise<void> {
    await this.execute(
      'INSERT INTO iam_factor_mfa (id,cuenta_id,secreto_cifrado) VALUES (?,?,?) ON DUPLICATE KEY UPDATE secreto_cifrado=VALUES(secreto_cifrado)',
      [f.id, f.cuentaId, Buffer.from(f.secretoCifrado)],
    );
  }
  async enableMfa(id: string, now: Date): Promise<void> {
    await this.execute('UPDATE iam_factor_mfa SET habilitado_en=? WHERE id=?', [now, id]);
  }
  async saveRecoveryCode(id: string, factorId: string, hash: string): Promise<void> {
    await this.execute(
      'INSERT INTO iam_codigo_recuperacion_mfa (id,factor_id,codigo_hash) VALUES (?,?,?)',
      [id, factorId, hash],
    );
  }
  async consumeRecoveryCode(factorId: string, hash: string, now: Date): Promise<boolean> {
    const result = await this.execute(
      'UPDATE iam_codigo_recuperacion_mfa SET usado_en=? WHERE factor_id=? AND codigo_hash=? AND usado_en IS NULL',
      [now, factorId, hash],
    );
    return result.affectedRows === 1;
  }
  async createDataRequest(
    id: string,
    adultId: string,
    studentId: string,
    type: 'EXPORTACION' | 'ELIMINACION',
  ): Promise<void> {
    await this.execute(
      'INSERT INTO iam_solicitud_datos (id,solicitante_id,estudiante_id,tipo) VALUES (?,?,?,?)',
      [id, adultId, studentId, type],
    );
    if (type === 'ELIMINACION')
      await this.execute(
        "UPDATE iam_perfil_estudiante SET estado='PENDIENTE_ELIMINACION' WHERE id=?",
        [studentId],
      );
  }
  async outbox(
    id: string,
    aggregateId: string,
    type: string,
    payload: Record<string, unknown>,
  ): Promise<void> {
    await this.execute(
      'INSERT INTO admin_outbox_evento (id,agregado_id,agregado_tipo,evento_tipo,payload) VALUES (?,?,?,?,?)',
      [id, aggregateId, 'IAM', type, JSON.stringify(payload)],
    );
  }
  async audit(
    id: string,
    actorType: string,
    action: string,
    entity: string,
    entityId: string,
  ): Promise<void> {
    await this.execute(
      'INSERT INTO admin_auditoria (actor_id,actor_tipo,accion,entidad,entidad_id) VALUES (?,?,?,?,?)',
      [id, actorType, action, entity, entityId],
    );
  }
}
