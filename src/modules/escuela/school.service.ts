import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomInt, randomUUID } from 'node:crypto';
import { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { DatabaseService } from '../../platform/database/database.service';
import { Actor, IdentitySecurity, validateBirth, validatePin } from '../iam/public-api';
import { MysqlProgress, Skill } from '../progreso/public-api';
import { classCode, CLASS_CODE_ALPHABET, rubricScore, RUBRIC } from './domain/school-policy';
import {
  AssignReadingDto,
  CreateClassDto,
  ReviewAnswerDto,
  SchoolStudentDto,
} from './interface/school.dto';

@Injectable()
export class SchoolService {
  constructor(
    private readonly db: DatabaseService,
    private readonly security: IdentitySecurity,
    private readonly progress: MysqlProgress,
  ) {}
  private teacher(actor: Actor) {
    if (actor.tipo !== 'ADULTO' || !actor.roles.includes('DOCENTE'))
      throw new ForbiddenException('Se requiere una cuenta docente.');
  }
  private async tx<T>(fn: (c: PoolConnection) => Promise<T>): Promise<T> {
    const c = await this.db.pool.getConnection();
    try {
      await c.beginTransaction();
      const result = await fn(c);
      await c.commit();
      return result;
    } catch (error) {
      await c.rollback();
      throw error;
    } finally {
      c.release();
    }
  }
  private async classroom(c: PoolConnection, actor: Actor, id: string, writable = false) {
    this.teacher(actor);
    const [rows] = await c.query<RowDataPacket[]>(
      `SELECT a.*,i.nombre AS institucion FROM escuela_aula a JOIN escuela_institucion i ON i.id=a.institucion_id
       JOIN escuela_institucion_docente d ON d.institucion_id=a.institucion_id AND d.docente_id=a.docente_id
       WHERE a.id=? AND a.docente_id=? AND i.estado='ACTIVA' FOR UPDATE`,
      [id, actor.id],
    );
    if (!rows.length) throw new NotFoundException('Aula no encontrada.');
    if (writable && rows[0]!.estado !== 'ACTIVA')
      throw new ConflictException('El aula está archivada y es de solo lectura.');
    return rows[0]!;
  }
  private async audit(c: PoolConnection, actor: Actor, action: string, entity: string, id: string) {
    await c.query(
      "INSERT INTO admin_auditoria(actor_id,actor_tipo,accion,entidad,entidad_id) VALUES (?,'ADULTO',?,?,?)",
      [actor.id, action, entity, id],
    );
  }

  async context(actor: Actor) {
    this.teacher(actor);
    const [instituciones] = await this.db.pool.query<RowDataPacket[]>(
      "SELECT i.id,i.nombre FROM escuela_institucion i JOIN escuela_institucion_docente d ON d.institucion_id=i.id WHERE d.docente_id=? AND i.estado='ACTIVA' ORDER BY i.nombre",
      [actor.id],
    );
    const [consentimientos] = await this.db.pool.query<RowDataPacket[]>(
      `SELECT c.id,c.institucion_id AS institucionId,c.version_politica AS versionPolitica FROM iam_consentimiento c
       JOIN escuela_institucion_docente d ON d.institucion_id=c.institucion_id AND d.docente_id=c.otorgante_id
       WHERE c.otorgante_id=? AND c.tipo='INSTITUCIONAL' AND c.revocado_en IS NULL ORDER BY c.otorgado_en DESC`,
      [actor.id],
    );
    return { instituciones, consentimientos, rubrica: RUBRIC };
  }
  async list(actor: Actor) {
    this.teacher(actor);
    const [aulas] = await this.db.pool.query<RowDataPacket[]>(
      `SELECT a.id,a.nombre,a.grado,a.anio_lectivo AS anioLectivo,a.codigo,a.estado,i.nombre AS institucion,
       (SELECT COUNT(*) FROM escuela_matricula m WHERE m.aula_id=a.id AND m.estado='ACTIVA') AS estudiantes
       FROM escuela_aula a JOIN escuela_institucion i ON i.id=a.institucion_id AND i.estado='ACTIVA'
       JOIN escuela_institucion_docente d ON d.institucion_id=i.id AND d.docente_id=a.docente_id
       WHERE a.docente_id=? ORDER BY a.anio_lectivo DESC,a.nombre LIMIT 100`,
      [actor.id],
    );
    return { aulas };
  }
  async create(actor: Actor, input: CreateClassDto) {
    this.teacher(actor);
    if (!input.nombre.trim()) throw new BadRequestException('Escribe el nombre del aula.');
    return this.tx(async (c) => {
      const [consents] = await c.query<RowDataPacket[]>(
        `SELECT c.id FROM iam_consentimiento c JOIN escuela_institucion i ON i.id=c.institucion_id
         JOIN escuela_institucion_docente d ON d.institucion_id=i.id AND d.docente_id=c.otorgante_id
         WHERE c.id=? AND c.otorgante_id=? AND c.institucion_id=? AND c.tipo='INSTITUCIONAL' AND c.revocado_en IS NULL AND i.estado='ACTIVA' FOR UPDATE`,
        [input.consentimientoId, actor.id, input.institucionId],
      );
      if (!consents.length)
        throw new ForbiddenException(
          'Se requiere autorización institucional vigente y vinculación docente.',
        );
      const [same] = await c.query<RowDataPacket[]>('SELECT * FROM escuela_aula WHERE id=?', [
        input.id,
      ]);
      if (same.length) {
        const old = same[0]!;
        if (
          old.docente_id !== actor.id ||
          old.nombre !== input.nombre.trim() ||
          Number(old.grado) !== input.grado ||
          Number(old.anio_lectivo) !== input.anioLectivo ||
          old.institucion_id !== input.institucionId ||
          old.consentimiento_id !== input.consentimientoId
        )
          throw new ConflictException('La solicitud ya se utilizó.');
        return { id: old.id, codigo: old.codigo };
      }
      for (let attempt = 0; attempt < 8; attempt++) {
        const code = classCode(
          Array.from({ length: 6 }, () => randomInt(CLASS_CODE_ALPHABET.length)),
        );
        const [used] = await c.query<RowDataPacket[]>(
          'SELECT id FROM escuela_aula WHERE codigo=?',
          [code],
        );
        if (used.length) continue;
        try {
          await c.query(
            'INSERT INTO escuela_aula(id,institucion_id,docente_id,consentimiento_id,nombre,grado,anio_lectivo,codigo) VALUES (?,?,?,?,?,?,?,?)',
            [
              input.id,
              input.institucionId,
              actor.id,
              input.consentimientoId,
              input.nombre.trim(),
              input.grado,
              input.anioLectivo,
              code,
            ],
          );
        } catch (error) {
          if ((error as { code?: string }).code === 'ER_DUP_ENTRY') continue;
          throw error;
        }
        await this.audit(c, actor, 'AULA_CREADA', 'escuela_aula', input.id);
        return { id: input.id, codigo: code };
      }
      throw new ConflictException('No pudimos crear el código. Vuelve a intentarlo.');
    });
  }
  async enroll(actor: Actor, classId: string, input: SchoolStudentDto) {
    this.teacher(actor);
    validateBirth(input.anioNacimiento, input.mesNacimiento, this.security.now());
    validatePin(input.pin, input.anioNacimiento);
    const alias = input.alias.trim();
    if (!alias) throw new BadRequestException('Escribe un alias.');
    const hash = await this.security.hash(input.pin);
    return this.tx(async (c) => {
      const room = await this.classroom(c, actor, classId, true);
      const [consents] = await c.query<RowDataPacket[]>(
        'SELECT id FROM iam_consentimiento WHERE id=? AND otorgante_id=? AND revocado_en IS NULL FOR UPDATE',
        [room.consentimiento_id, actor.id],
      );
      if (!consents.length)
        throw new ForbiddenException('La autorización institucional ya no está vigente.');
      const [same] = await c.query<RowDataPacket[]>(
        'SELECT p.*,m.aula_id FROM iam_perfil_estudiante p LEFT JOIN escuela_matricula m ON m.estudiante_id=p.id WHERE p.id=?',
        [input.id],
      );
      if (same.length) {
        const old = same[0]!;
        if (
          old.aula_id !== classId ||
          old.alias !== alias ||
          Number(old.anio_nacimiento) !== input.anioNacimiento ||
          Number(old.mes_nacimiento) !== input.mesNacimiento ||
          old.avatar_codigo !== input.avatarCodigo ||
          !(await this.security.verify(String(old.pin_hash), input.pin))
        )
          throw new ConflictException('La solicitud ya se utilizó.');
        return { id: input.id, alias, codigoAula: room.codigo };
      }
      const [[count]] = await c.query<RowDataPacket[]>(
        "SELECT COUNT(*) AS n FROM escuela_matricula WHERE aula_id=? AND estado='ACTIVA'",
        [classId],
      );
      if (Number(count!.n) >= 45)
        throw new ConflictException('El aula admite hasta 45 estudiantes.');
      await c.query(
        `INSERT INTO iam_perfil_estudiante(id,alias,anio_nacimiento,mes_nacimiento,avatar_codigo,pin_hash,responsable_principal_id,consentimiento_id)
         VALUES (?,?,?,?,?,?,?,?)`,
        [
          input.id,
          alias,
          input.anioNacimiento,
          input.mesNacimiento,
          input.avatarCodigo,
          hash,
          actor.id,
          room.consentimiento_id,
        ],
      );
      await c.query(
        'INSERT INTO escuela_matricula(id,aula_id,estudiante_id,anio_lectivo) VALUES (?,?,?,?)',
        [randomUUID(), classId, input.id, room.anio_lectivo],
      );
      await this.audit(c, actor, 'ESTUDIANTE_MATRICULADO', 'iam_perfil_estudiante', input.id);
      return { id: input.id, alias, codigoAula: room.codigo };
    });
  }
  async detail(actor: Actor, classId: string) {
    return this.tx(async (c) => {
      const room = await this.classroom(c, actor, classId);
      const [students] = await c.query<RowDataPacket[]>(
        `SELECT p.id,p.alias,p.avatar_codigo AS avatarCodigo,p.estado FROM escuela_matricula m
         JOIN iam_perfil_estudiante p ON p.id=m.estudiante_id WHERE m.aula_id=? AND m.estado='ACTIVA' ORDER BY p.id`,
        [classId],
      );
      const estudiantes = [];
      for (const student of students) {
        if (student.estado === 'ACTIVO') await this.progress.synchronize(c, String(student.id));
        estudiantes.push({ ...student, ...(await this.progress.profile(c, String(student.id))) });
      }
      const [asignaciones] = await c.query<RowDataPacket[]>(
        `SELECT a.id,a.titulo,a.fecha_limite AS fechaLimite,a.estado,COUNT(d.estudiante_id) AS destinatarios,
         SUM(d.estado='COMPLETADA') AS completadas FROM escuela_asignacion a
         LEFT JOIN escuela_asignacion_destinatario d ON d.asignacion_id=a.id WHERE a.aula_id=? GROUP BY a.id ORDER BY a.creado_en DESC LIMIT 50`,
        [classId],
      );
      const [pending] = await c.query<RowDataPacket[]>(
        `SELECT COUNT(*) AS n FROM lectura_respuesta r JOIN lectura_sesion_lectura s ON s.id=r.sesion_id
         JOIN escuela_matricula m ON m.estudiante_id=s.estudiante_id WHERE m.aula_id=? AND r.estado='PENDIENTE_REVISION'`,
        [classId],
      );
      return {
        aula: {
          id: room.id,
          nombre: room.nombre,
          grado: room.grado,
          anioLectivo: room.anio_lectivo,
          codigo: room.codigo,
          estado: room.estado,
          institucion: room.institucion,
        },
        estudiantes,
        asignaciones,
        rubrica: RUBRIC,
        pendientesRevision: Number(pending[0]!.n),
      };
    });
  }
  async pending(actor: Actor, classId: string) {
    return this.tx(async (c) => {
      await this.classroom(c, actor, classId);
      const [rows] = await c.query<RowDataPacket[]>(
        `SELECT r.id,r.habilidad,r.contenido,r.pistas_usadas AS pistasUsadas,r.respondida_en AS respondidaEn,
         p.alias,p.id AS estudianteId,i.enunciado,v.titulo,s.version_lectura_id AS versionId
         FROM lectura_respuesta r JOIN lectura_sesion_lectura s ON s.id=r.sesion_id JOIN contenido_item i ON i.id=r.item_id
         JOIN contenido_version_lectura v ON v.id=s.version_lectura_id JOIN iam_perfil_estudiante p ON p.id=s.estudiante_id
         JOIN escuela_matricula m ON m.estudiante_id=p.id WHERE m.aula_id=? AND r.estado='PENDIENTE_REVISION'
         ORDER BY r.respondida_en,r.id LIMIT 100`,
        [classId],
      );
      return {
        respuestas: rows.map((row) => ({
          ...row,
          contenido:
            typeof row.contenido === 'string'
              ? (JSON.parse(row.contenido) as unknown)
              : row.contenido,
        })),
        rubrica: RUBRIC,
      };
    });
  }
  async review(actor: Actor, answerId: string, input: ReviewAnswerDto) {
    this.teacher(actor);
    return this.tx(async (c) => {
      const [allowed] = await c.query<RowDataPacket[]>(
        `SELECT s.estudiante_id,a.id AS aulaId FROM lectura_respuesta r JOIN lectura_sesion_lectura s ON s.id=r.sesion_id
         JOIN escuela_matricula m ON m.estudiante_id=s.estudiante_id JOIN escuela_aula a ON a.id=m.aula_id
         WHERE r.id=? AND a.docente_id=? AND a.estado='ACTIVA' AND m.estado='ACTIVA' LIMIT 1`,
        [answerId, actor.id],
      );
      if (!allowed.length)
        throw new NotFoundException('Respuesta no encontrada en tus aulas activas.');
      await this.classroom(c, actor, String(allowed[0]!.aulaId), true);
      const studentId = String(allowed[0]!.estudiante_id);
      await this.progress.synchronize(c, studentId);
      const [[answer]] = await c.query<RowDataPacket[]>(
        'SELECT r.*,i.dificultad FROM lectura_respuesta r JOIN contenido_item i ON i.id=r.item_id WHERE r.id=? FOR UPDATE',
        [answerId],
      );
      const feedback = input.retroalimentacion?.trim() || '';
      const [old] = await c.query<RowDataPacket[]>(
        'SELECT * FROM lectura_valoracion_rubrica WHERE respuesta_id=?',
        [answerId],
      );
      if (old.length) {
        if (
          old[0]!.docente_id !== actor.id ||
          Number(old[0]!.nivel) !== input.nivel ||
          (old[0]!.retroalimentacion ?? '') !== feedback
        )
          throw new ConflictException('La respuesta ya fue valorada.');
        return {
          id: old[0]!.id,
          nivel: input.nivel,
          puntaje: Number(old[0]!.puntaje),
          retroalimentacion: feedback,
        };
      }
      if (!answer || answer.estado !== 'PENDIENTE_REVISION' || answer.es_correcta !== null)
        throw new ConflictException('Esta respuesta no está pendiente de revisión.');
      const value = rubricScore(input.nivel),
        id = randomUUID();
      await c.query(
        'INSERT INTO lectura_valoracion_rubrica(id,respuesta_id,docente_id,nivel,retroalimentacion,puntaje) VALUES (?,?,?,?,?,?)',
        [id, answerId, actor.id, input.nivel, feedback, value],
      );
      await c.query("UPDATE lectura_respuesta SET estado='VALORADA',puntaje_item=? WHERE id=?", [
        value,
        answerId,
      ]);
      await this.progress.record(
        c,
        studentId,
        answerId,
        answer.habilidad as Skill,
        value,
        Number(answer.dificultad),
      );
      await this.audit(c, actor, 'RESPUESTA_VALORADA', 'lectura_respuesta', answerId);
      return { id, nivel: input.nivel, puntaje: value, retroalimentacion: feedback };
    });
  }
  async assign(actor: Actor, classId: string, input: AssignReadingDto) {
    this.teacher(actor);
    if (Boolean(input.versionId) === Boolean(input.misionId))
      throw new BadRequestException('Elige una lectura o una misión.');
    const deadline = new Date(input.fechaLimite);
    if (!Number.isFinite(deadline.getTime()) || deadline <= this.security.now())
      throw new BadRequestException('La fecha límite debe ser futura.');
    return this.tx(async (c) => {
      await this.classroom(c, actor, classId, true);
      const [members] = await c.query<RowDataPacket[]>(
        "SELECT estudiante_id FROM escuela_matricula WHERE aula_id=? AND estado='ACTIVA'",
        [classId],
      );
      if (input.estudianteIds.some((id) => !members.some((m) => m.estudiante_id === id)))
        throw new BadRequestException('Selecciona estudiantes de esta aula.');
      const [content] = input.versionId
        ? await c.query<RowDataPacket[]>(
            "SELECT id FROM contenido_version_lectura WHERE id=? AND estado='PUBLICADO'",
            [input.versionId],
          )
        : await c.query<RowDataPacket[]>('SELECT id FROM aventura_mision WHERE id=?', [
            input.misionId,
          ]);
      if (!content.length) throw new NotFoundException('Contenido no disponible.');
      const [old] = await c.query<RowDataPacket[]>('SELECT * FROM escuela_asignacion WHERE id=?', [
        input.id,
      ]);
      if (old.length) {
        const a = old[0]!;
        const [targets] = await c.query<RowDataPacket[]>(
          'SELECT estudiante_id FROM escuela_asignacion_destinatario WHERE asignacion_id=?',
          [input.id],
        );
        if (
          a.aula_id !== classId ||
          a.docente_id !== actor.id ||
          a.titulo !== input.titulo.trim() ||
          a.version_lectura_id !== (input.versionId ?? null) ||
          a.mision_id !== (input.misionId ?? null) ||
          new Date(a.fecha_limite as string).getTime() !== deadline.getTime() ||
          JSON.stringify(targets.map((x) => String(x.estudiante_id)).sort()) !==
            JSON.stringify([...input.estudianteIds].sort())
        )
          throw new ConflictException('La solicitud ya se utilizó.');
        return { id: input.id };
      }
      await c.query(
        `INSERT INTO escuela_asignacion(id,aula_id,docente_id,version_lectura_id,mision_id,titulo,fecha_limite,estado) VALUES (?,?,?,?,?,?,?,'ACTIVA')`,
        [
          input.id,
          classId,
          actor.id,
          input.versionId ?? null,
          input.misionId ?? null,
          input.titulo.trim(),
          deadline,
        ],
      );
      for (const studentId of [...input.estudianteIds].sort())
        await c.query(
          'INSERT INTO escuela_asignacion_destinatario(asignacion_id,estudiante_id) VALUES (?,?)',
          [input.id, studentId],
        );
      await this.audit(c, actor, 'LECTURA_ASIGNADA', 'escuela_asignacion', input.id);
      return { id: input.id };
    });
  }
}
