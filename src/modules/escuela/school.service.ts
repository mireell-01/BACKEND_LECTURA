import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomInt, randomUUID } from 'node:crypto';
import { PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { DatabaseService } from '../../platform/database/database.service';
import { Actor, IdentitySecurity, validateBirth, validatePin } from '../iam/public-api';
import { MysqlProgress, Skill } from '../progreso/public-api';
import {
  classCode,
  CLASS_CODE_ALPHABET,
  parseCsvRecords,
  rubricScore,
  RUBRIC,
} from './domain/school-policy';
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
  // Archiva un aula propia (por ejemplo, creada por error): queda de solo lectura y se audita.
  async archive(actor: Actor, id: string) {
    return this.tx(async (c) => {
      const room = await this.classroom(c, actor, id, true);
      await c.query("UPDATE escuela_aula SET estado='ARCHIVADA' WHERE id=?", [room.id]);
      await this.audit(c, actor, 'ARCHIVAR_AULA', 'escuela_aula', String(room.id));
      return { id: String(room.id), estado: 'ARCHIVADA' };
    });
  }
  private studentOnly(actor: Actor) {
    if (actor.tipo !== 'ESTUDIANTE')
      throw new ForbiddenException('Se requiere una sesión de estudiante.');
  }

  /** El estudiante ve su aula actual o el estado de su última solicitud para unirse. */
  async myClassroom(actor: Actor) {
    this.studentOnly(actor);
    const [rooms] = await this.db.pool.query<RowDataPacket[]>(
      `SELECT a.nombre FROM escuela_matricula m JOIN escuela_aula a ON a.id=m.aula_id
       WHERE m.estudiante_id=? AND m.estado='ACTIVA' AND a.estado='ACTIVA' ORDER BY m.creado_en DESC LIMIT 1`,
      [actor.id],
    );
    if (rooms[0]) return { estado: 'EN_AULA', aula: String(rooms[0].nombre) };
    const [requests] = await this.db.pool.query<RowDataPacket[]>(
      `SELECT s.estado,a.nombre FROM escuela_solicitud_union s JOIN escuela_aula a ON a.id=s.aula_id
       WHERE s.estudiante_id=? AND a.estado='ACTIVA' AND s.estado<>'ACEPTADA'
       ORDER BY COALESCE(s.resuelto_en,s.creado_en) DESC LIMIT 1`,
      [actor.id],
    );
    if (requests[0])
      return { estado: String(requests[0].estado), aula: String(requests[0].nombre) };
    return { estado: 'SIN_AULA', aula: null };
  }

  /** Inicio del niño: tareas vigentes de su docente y el último mensaje de ánimo sin leer. */
  async myTasks(actor: Actor) {
    this.studentOnly(actor);
    const [rows] = await this.db.pool.query<RowDataPacket[]>(
      `SELECT a.id,a.titulo,a.version_lectura_id AS versionId,a.mision_id AS misionId,a.fecha_limite AS fechaLimite,d.estado
       FROM escuela_asignacion a JOIN escuela_asignacion_destinatario d ON d.asignacion_id=a.id
       JOIN escuela_matricula m ON m.aula_id=a.aula_id AND m.estudiante_id=d.estudiante_id AND m.estado='ACTIVA'
       JOIN escuela_aula au ON au.id=a.aula_id AND au.estado='ACTIVA'
       WHERE d.estudiante_id=? AND a.estado='ACTIVA' AND a.fecha_limite>=UTC_TIMESTAMP(6)
       ORDER BY d.estado='COMPLETADA', a.fecha_limite LIMIT 10`,
      [actor.id],
    );
    const [messages] = await this.db.pool.query<RowDataPacket[]>(
      `SELECT id,texto,creado_en AS creadoEn FROM escuela_mensaje_docente
       WHERE estudiante_id=? AND leido_en IS NULL AND creado_en>=UTC_TIMESTAMP(6)-INTERVAL 14 DAY
       ORDER BY creado_en DESC LIMIT 1`,
      [actor.id],
    );
    return {
      tareas: rows.map((r) => ({
        id: String(r.id),
        titulo: String(r.titulo),
        versionId: r.versionId ? String(r.versionId) : null,
        misionId: r.misionId ? String(r.misionId) : null,
        fechaLimite: new Date(r.fechaLimite as string).toISOString(),
        completada: r.estado === 'COMPLETADA',
      })),
      mensaje: messages[0]
        ? {
            id: String(messages[0].id),
            texto: String(messages[0].texto),
            creadoEn: new Date(messages[0].creadoEn as string).toISOString(),
          }
        : null,
    };
  }

  /** El niño marca el mensaje como leído; solo los suyos. */
  async readMessage(actor: Actor, id: string) {
    this.studentOnly(actor);
    const [result] = await this.db.pool.query<ResultSetHeader>(
      'UPDATE escuela_mensaje_docente SET leido_en=UTC_TIMESTAMP(6) WHERE id=? AND estudiante_id=? AND leido_en IS NULL',
      [id, actor.id],
    );
    return { leido: result.affectedRows === 1 };
  }

  /** Mensaje de ánimo de la docente para un niño activo de su aula. */
  async sendMessage(actor: Actor, classId: string, studentId: string, text: string) {
    this.teacher(actor);
    const hasControl = Array.from(text).some((ch) => {
      const code = ch.codePointAt(0)!;
      return code < 0x20 || (code >= 0x7f && code <= 0x9f);
    });
    if (hasControl)
      throw new BadRequestException('El mensaje no puede tener caracteres de control.');
    return this.tx(async (c) => {
      await this.classroom(c, actor, classId, true);
      const [rows] = await c.query<RowDataPacket[]>(
        `SELECT p.alias FROM escuela_matricula m JOIN iam_perfil_estudiante p ON p.id=m.estudiante_id
         WHERE m.aula_id=? AND m.estudiante_id=? AND m.estado='ACTIVA' AND p.estado='ACTIVO'`,
        [classId, studentId],
      );
      if (!rows.length) throw new NotFoundException('Ese estudiante no está en tu aula.');
      const [[recent]] = await c.query<RowDataPacket[]>(
        `SELECT COUNT(*) AS n FROM escuela_mensaje_docente
         WHERE docente_id=? AND creado_en>=UTC_TIMESTAMP(6)-INTERVAL 1 DAY`,
        [actor.id],
      );
      if (Number(recent!.n) >= 100)
        throw new ConflictException('Llegaste al máximo de mensajes de hoy.');
      const id = randomUUID();
      await c.query(
        'INSERT INTO escuela_mensaje_docente(id,aula_id,docente_id,estudiante_id,texto) VALUES (?,?,?,?,?)',
        [id, classId, actor.id, studentId, text],
      );
      await this.audit(c, actor, 'MENSAJE_DOCENTE_ENVIADO', 'escuela_mensaje_docente', id);
      return { id, alias: String(rows[0]!.alias) };
    });
  }

  /** Con el código que le dio su docente, el estudiante pide unirse; la docente acepta o rechaza. */
  async requestJoin(actor: Actor, code: string) {
    this.studentOnly(actor);
    return this.tx(async (c) => {
      const [rooms] = await c.query<RowDataPacket[]>(
        "SELECT id,nombre FROM escuela_aula WHERE codigo=? AND estado='ACTIVA'",
        [code.trim().toUpperCase()],
      );
      if (!rooms[0])
        throw new NotFoundException(
          'No encontramos un aula con ese código. Revísalo con tu docente.',
        );
      const room = rooms[0];
      const [active] = await c.query<RowDataPacket[]>(
        `SELECT a.id,a.nombre FROM escuela_matricula m JOIN escuela_aula a ON a.id=m.aula_id
         WHERE m.estudiante_id=? AND m.estado='ACTIVA' AND a.estado='ACTIVA'`,
        [actor.id],
      );
      if (active.some((row) => row.id === room.id))
        throw new ConflictException('Ya estás en esta aula.');
      if (active[0])
        throw new ConflictException(`Ya estás en el aula ${String(active[0].nombre)}.`);
      await c.query(
        `INSERT INTO escuela_solicitud_union(id,aula_id,estudiante_id) VALUES (?,?,?)
         ON DUPLICATE KEY UPDATE estado='PENDIENTE',creado_en=CURRENT_TIMESTAMP(6),resuelto_en=NULL,resuelto_por=NULL`,
        [randomUUID(), room.id, actor.id],
      );
      await c.query(
        "INSERT INTO admin_auditoria(actor_id,actor_tipo,accion,entidad,entidad_id) VALUES (?,'ESTUDIANTE','SOLICITUD_UNION_AULA','escuela_aula',?)",
        [actor.id, room.id],
      );
      return { estado: 'PENDIENTE', aula: String(room.nombre) };
    });
  }

  /** Solicitudes pendientes de un aula propia: solo alias, avatar y edad. */
  async joinRequests(actor: Actor, classId: string) {
    this.teacher(actor);
    return this.tx(async (c) => {
      await this.classroom(c, actor, classId);
      const [rows] = await c.query<RowDataPacket[]>(
        `SELECT s.id,p.alias,p.avatar_codigo AS avatarCodigo,
         COALESCE(p.edad_registro,YEAR(CURDATE())-p.anio_nacimiento) AS edad
         FROM escuela_solicitud_union s JOIN iam_perfil_estudiante p ON p.id=s.estudiante_id
         WHERE s.aula_id=? AND s.estado='PENDIENTE' AND p.estado='ACTIVO' ORDER BY s.creado_en LIMIT 60`,
        [classId],
      );
      return {
        solicitudes: rows.map((row) => ({
          id: String(row.id),
          alias: String(row.alias),
          avatarCodigo: String(row.avatarCodigo ?? 'BUHO'),
          edad: row.edad === null ? null : Number(row.edad),
        })),
      };
    });
  }

  /** La docente acepta (matricula con la misma cuenta y su avance) o rechaza una solicitud. */
  async decideJoin(actor: Actor, requestId: string, accept: boolean) {
    this.teacher(actor);
    return this.tx(async (c) => {
      const [rows] = await c.query<RowDataPacket[]>(
        'SELECT * FROM escuela_solicitud_union WHERE id=? FOR UPDATE',
        [requestId],
      );
      const request = rows[0];
      if (!request) throw new NotFoundException('Solicitud no encontrada.');
      const room = await this.classroom(c, actor, String(request.aula_id), true);
      if (request.estado !== 'PENDIENTE') return { estado: String(request.estado) };
      if (accept) {
        const [[count]] = await c.query<RowDataPacket[]>(
          "SELECT COUNT(*) AS n FROM escuela_matricula WHERE aula_id=? AND estado='ACTIVA'",
          [room.id],
        );
        if (Number(count!.n) >= 45)
          throw new ConflictException('El aula admite hasta 45 estudiantes.');
        const [other] = await c.query<RowDataPacket[]>(
          `SELECT a.nombre FROM escuela_matricula m JOIN escuela_aula a ON a.id=m.aula_id
           WHERE m.estudiante_id=? AND m.estado='ACTIVA' AND m.anio_lectivo=? AND m.aula_id<>?`,
          [request.estudiante_id, room.anio_lectivo, room.id],
        );
        if (other[0])
          throw new ConflictException(
            `El estudiante ya está en el aula ${String(other[0].nombre)}.`,
          );
        await c.query(
          `INSERT INTO escuela_matricula(id,aula_id,estudiante_id,anio_lectivo) VALUES (?,?,?,?)
           ON DUPLICATE KEY UPDATE estado='ACTIVA'`,
          [randomUUID(), room.id, request.estudiante_id, room.anio_lectivo],
        );
      }
      await c.query(
        'UPDATE escuela_solicitud_union SET estado=?,resuelto_en=UTC_TIMESTAMP(6),resuelto_por=? WHERE id=?',
        [accept ? 'ACEPTADA' : 'RECHAZADA', actor.id, requestId],
      );
      await this.audit(
        c,
        actor,
        accept ? 'SOLICITUD_UNION_ACEPTADA' : 'SOLICITUD_UNION_RECHAZADA',
        'escuela_aula',
        String(room.id),
      );
      return { estado: accept ? 'ACEPTADA' : 'RECHAZADA' };
    });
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
      // Como en la matrícula con CSV: dos niños con el mismo alias se confundirían al elegir su nombre para entrar.
      const [twins] = await c.query<RowDataPacket[]>(
        `SELECT 1 FROM escuela_matricula m JOIN iam_perfil_estudiante p ON p.id=m.estudiante_id
         WHERE m.aula_id=? AND m.estado='ACTIVA' AND p.estado='ACTIVO' AND LOWER(p.alias)=LOWER(?) LIMIT 1`,
        [classId, alias],
      );
      if (twins.length)
        throw new ConflictException(
          'Ya hay un estudiante con ese alias en el aula. Agrega una inicial, por ejemplo «Luna P.».',
        );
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
  private randomPin(year: number, used: Set<string>) {
    for (let attempt = 0; attempt < 100; attempt++) {
      const pin = String(randomInt(10000)).padStart(4, '0');
      try {
        validatePin(pin, year);
        if (!used.has(pin)) {
          used.add(pin);
          return pin;
        }
      } catch {
        continue;
      }
    }
    throw new Error('No pudimos generar un PIN seguro.');
  }
  /**
   * Tarjetas de acceso con PIN nuevo para los estudiantes elegidos (como en la versión web).
   * Solo para niños que matriculó esta docente y que entran con PIN; las tarjetas anteriores dejan de servir.
   */
  async accessCards(actor: Actor, classId: string, studentIds: string[]) {
    this.teacher(actor);
    return this.tx(async (c) => {
      await this.classroom(c, actor, classId, true);
      const [rows] = await c.query<RowDataPacket[]>(
        `SELECT p.id,p.alias,p.avatar_codigo,p.anio_nacimiento FROM escuela_matricula m
         JOIN iam_perfil_estudiante p ON p.id=m.estudiante_id
         WHERE m.aula_id=? AND m.estado='ACTIVA' AND p.estado='ACTIVO' AND p.usuario IS NULL
         AND p.responsable_principal_id=? AND p.id IN (${studentIds.map(() => '?').join(',')}) FOR UPDATE`,
        [classId, actor.id, ...studentIds],
      );
      if (!rows.length)
        throw new BadRequestException(
          'Elige estudiantes que matriculaste tú; quienes tienen su propia cuenta entran con su usuario.',
        );
      const used = new Set<string>();
      const tarjetas: { id: string; alias: string; avatarCodigo: string; pin: string }[] = [];
      for (const row of rows) {
        const pin = this.randomPin(Number(row.anio_nacimiento), used);
        await c.query(
          'UPDATE iam_perfil_estudiante SET pin_hash=?,intentos_pin=0,bloqueado_hasta=NULL WHERE id=?',
          [await this.security.hash(pin), row.id],
        );
        await this.audit(
          c,
          actor,
          'TARJETA_ACCESO_EMITIDA',
          'iam_perfil_estudiante',
          String(row.id),
        );
        tarjetas.push({
          id: String(row.id),
          alias: String(row.alias),
          avatarCodigo: String(row.avatar_codigo),
          pin,
        });
      }
      return { tarjetas, omitidos: studentIds.length - tarjetas.length };
    });
  }
  async importStudents(actor: Actor, classId: string, csv: string) {
    this.teacher(actor);
    let records: string[][];
    try {
      records = parseCsvRecords(csv);
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'El CSV no es válido.',
      );
    }
    if (records.length < 2)
      throw new BadRequestException('Incluye encabezados y al menos una fila.');
    if (records.length - 1 > 60)
      throw new BadRequestException('El archivo admite hasta 60 filas de estudiantes.');
    const headers = records[0]!.map((value) =>
      value
        .trim()
        .toLocaleLowerCase('es-PE')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, ''),
    );
    const required = ['alias', 'anionacimiento', 'mesnacimiento', 'avatarcodigo'];
    if (
      headers.length !== required.length ||
      new Set(headers).size !== required.length ||
      required.some((header) => !headers.includes(header))
    )
      throw new BadRequestException(
        'Usa las columnas alias, anioNacimiento, mesNacimiento y avatarCodigo.',
      );
    const column = Object.fromEntries(headers.map((header, index) => [header, index]));
    const rejected: { fila: number; alias: string; motivo: string }[] = [];
    const prepared: {
      fila: number;
      id: string;
      alias: string;
      aliasKey: string;
      year: number;
      month: number;
      avatar: string;
      pin: string;
      pinHash: string;
    }[] = [];
    const seenAliases = new Set<string>();
    const usedPins = new Set<string>();
    const validAvatars = new Set(['BUHO', 'ZORRO', 'CONEJO', 'OSO', 'GATO', 'COLIBRI']);
    for (const [index, row] of records.slice(1).entries()) {
      const fila = index + 2;
      const alias = (row[column.alias!] ?? '').trim();
      const reject = (motivo: string) => rejected.push({ fila, alias, motivo });
      if (row.length !== headers.length) {
        reject('La fila tiene una cantidad distinta de columnas.');
        continue;
      }
      const aliasKey = alias.normalize('NFKC').toLocaleLowerCase('es-PE');
      const hasControlCharacter = Array.from(alias).some((character) => {
        const codePoint = character.codePointAt(0)!;
        return codePoint < 0x20 || (codePoint >= 0x7f && codePoint <= 0x9f);
      });
      if (!alias || Array.from(alias).length > 60 || hasControlCharacter) {
        reject('El alias es obligatorio y debe tener hasta 60 caracteres.');
        continue;
      }
      if (seenAliases.has(aliasKey)) {
        reject('El alias está repetido en el archivo.');
        continue;
      }
      const yearText = (row[column.anionacimiento!] ?? '').trim();
      const monthText = (row[column.mesnacimiento!] ?? '').trim();
      if (!/^\d{4}$/.test(yearText) || !/^\d{1,2}$/.test(monthText)) {
        reject('Escribe un año de cuatro cifras y un mes del 1 al 12.');
        continue;
      }
      const year = Number(yearText);
      const month = Number(monthText);
      const avatar = (row[column.avatarcodigo!] ?? '').trim().toUpperCase() || 'BUHO';
      if (!validAvatars.has(avatar)) {
        reject('El avatar no está en el catálogo permitido.');
        continue;
      }
      let pin: string;
      try {
        validateBirth(year, month, this.security.now());
        pin = this.randomPin(year, usedPins);
      } catch (error) {
        reject(error instanceof Error ? error.message : 'La fecha de nacimiento no es válida.');
        continue;
      }
      seenAliases.add(aliasKey);
      prepared.push({
        fila,
        id: randomUUID(),
        alias,
        aliasKey,
        year,
        month,
        avatar,
        pin,
        pinHash: await this.security.hash(pin),
      });
    }

    return this.tx(async (c) => {
      const room = await this.classroom(c, actor, classId, true);
      const [consents] = await c.query<RowDataPacket[]>(
        `SELECT id FROM iam_consentimiento WHERE id=? AND otorgante_id=?
         AND tipo='INSTITUCIONAL' AND revocado_en IS NULL FOR UPDATE`,
        [room.consentimiento_id, actor.id],
      );
      if (!consents.length)
        throw new ForbiddenException('La autorización institucional ya no está vigente.');
      const [[count]] = await c.query<RowDataPacket[]>(
        "SELECT COUNT(*) AS n FROM escuela_matricula WHERE aula_id=? AND estado='ACTIVA'",
        [classId],
      );
      let enrollmentCount = Number(count!.n);
      const aliasesInClass = new Set<string>();
      if (prepared.length) {
        const [existing] = await c.query<RowDataPacket[]>(
          `SELECT LOWER(p.alias) AS alias FROM escuela_matricula m
           JOIN iam_perfil_estudiante p ON p.id=m.estudiante_id
           WHERE m.aula_id=? AND m.estado='ACTIVA' AND p.estado='ACTIVO'
           AND LOWER(p.alias) IN (${prepared.map(() => '?').join(',')}) FOR UPDATE`,
          [classId, ...prepared.map((student) => student.aliasKey)],
        );
        for (const row of existing) aliasesInClass.add(String(row.alias));
      }
      const created: {
        fila: number;
        id: string;
        alias: string;
        avatarCodigo: string;
        pin: string;
      }[] = [];
      for (const student of prepared) {
        if (aliasesInClass.has(student.aliasKey)) {
          rejected.push({
            fila: student.fila,
            alias: student.alias,
            motivo: 'El alias ya existe en el aula.',
          });
          continue;
        }
        if (enrollmentCount >= 45) {
          rejected.push({
            fila: student.fila,
            alias: student.alias,
            motivo: 'El aula admite hasta 45 estudiantes.',
          });
          continue;
        }
        await c.query(
          `INSERT INTO iam_perfil_estudiante(id,alias,anio_nacimiento,mes_nacimiento,avatar_codigo,pin_hash,responsable_principal_id,consentimiento_id)
           VALUES (?,?,?,?,?,?,?,?)`,
          [
            student.id,
            student.alias,
            student.year,
            student.month,
            student.avatar,
            student.pinHash,
            actor.id,
            room.consentimiento_id,
          ],
        );
        await c.query(
          'INSERT INTO escuela_matricula(id,aula_id,estudiante_id,anio_lectivo) VALUES (?,?,?,?)',
          [randomUUID(), classId, student.id, room.anio_lectivo],
        );
        await this.audit(
          c,
          actor,
          'ESTUDIANTE_MATRICULADO_CSV',
          'iam_perfil_estudiante',
          student.id,
        );
        created.push({
          fila: student.fila,
          id: student.id,
          alias: student.alias,
          avatarCodigo: student.avatar,
          pin: student.pin,
        });
        aliasesInClass.add(student.aliasKey);
        enrollmentCount++;
      }
      return {
        resumen: { creados: created.length, rechazados: rejected.length },
        creados: created,
        rechazados: rejected,
      };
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
      const studentIds = students.map((student) => String(student.id));
      await this.progress.synchronizeMany(
        c,
        students
          .filter((student) => student.estado === 'ACTIVO')
          .map((student) => String(student.id)),
      );
      const profiles = await this.progress.classroomProfiles(c, studentIds);
      const lastReading = new Map<string, string>();
      if (studentIds.length) {
        const [reads] = await c.query<RowDataPacket[]>(
          `SELECT estudiante_id AS id,MAX(COALESCE(ultima_actividad_en,iniciada_en)) AS ultima FROM lectura_sesion_lectura
           WHERE estudiante_id IN (${studentIds.map(() => '?').join(',')}) GROUP BY estudiante_id`,
          studentIds,
        );
        for (const r of reads)
          if (r.ultima) lastReading.set(String(r.id), new Date(r.ultima as string).toISOString());
      }
      const estudiantes = students.map((student) => ({
        ...student,
        ...profiles.get(String(student.id))!,
        ultimaLectura: lastReading.get(String(student.id)) ?? null,
      }));
      const [asignaciones] = await c.query<RowDataPacket[]>(
        `SELECT a.id,a.titulo,a.fecha_limite AS fechaLimite,a.estado,COUNT(d.estudiante_id) AS destinatarios,
         SUM(d.estado='COMPLETADA') AS completadas FROM escuela_asignacion a
         LEFT JOIN escuela_asignacion_destinatario d ON d.asignacion_id=a.id WHERE a.aula_id=? GROUP BY a.id ORDER BY a.creado_en DESC LIMIT 50`,
        [classId],
      );
      if (asignaciones.length) {
        const [targets] = await c.query<RowDataPacket[]>(
          `SELECT d.asignacion_id AS asignacion,p.alias,p.avatar_codigo AS avatarCodigo,d.estado
           FROM escuela_asignacion_destinatario d JOIN iam_perfil_estudiante p ON p.id=d.estudiante_id
           WHERE d.asignacion_id IN (${asignaciones.map(() => '?').join(',')}) ORDER BY p.alias`,
          asignaciones.map((a) => String(a.id)),
        );
        for (const a of asignaciones)
          a.alumnos = targets
            .filter((t) => t.asignacion === a.id)
            .map((t) => ({
              alias: String(t.alias),
              avatarCodigo: String(t.avatarCodigo),
              completada: t.estado === 'COMPLETADA',
            }));
      }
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
  async studentHistory(actor: Actor, classId: string, studentId: string) {
    return this.tx(async (c) => {
      await this.classroom(c, actor, classId);
      const [members] = await c.query<RowDataPacket[]>(
        `SELECT p.id,p.alias FROM escuela_matricula m
         JOIN iam_perfil_estudiante p ON p.id=m.estudiante_id
         WHERE m.aula_id=? AND m.estudiante_id=? AND m.estado='ACTIVA' AND p.estado='ACTIVO'`,
        [classId, studentId],
      );
      if (!members.length) throw new NotFoundException('Estudiante no encontrado en esta aula.');
      const [sessions] = await c.query<RowDataPacket[]>(
        `SELECT s.id,s.version_lectura_id AS versionId,v.titulo,s.estado,
         DATE_FORMAT(s.iniciada_en,'%Y-%m-%dT%H:%i:%s') AS iniciadaEn,
         DATE_FORMAT(s.finalizada_en,'%Y-%m-%dT%H:%i:%s') AS finalizadaEn,
         COUNT(r.id) AS cantidadRespuestas,
         SUM(r.es_correcta IS NOT NULL AND r.pistas_usadas=0) AS respuestasSinPista,
         SUM(r.es_correcta=1 AND r.pistas_usadas=0) AS correctasSinPista,
         SUM(r.pistas_usadas) AS pistasUsadas
         FROM lectura_sesion_lectura s
         JOIN contenido_version_lectura v ON v.id=s.version_lectura_id
         LEFT JOIN lectura_respuesta r ON r.sesion_id=s.id
         WHERE s.estudiante_id=?
         GROUP BY s.id,s.version_lectura_id,v.titulo,s.estado,s.iniciada_en,s.finalizada_en
         ORDER BY s.iniciada_en DESC,s.id DESC LIMIT 20`,
        [studentId],
      );
      const sessionIds = sessions.map((session) => String(session.id));
      const answers: RowDataPacket[] = [];
      if (sessionIds.length) {
        const [rows] = await c.query<RowDataPacket[]>(
          `SELECT r.id,r.sesion_id AS sesionId,r.habilidad,i.enunciado,r.es_correcta AS correcta,
           r.pistas_usadas AS pistasUsadas,o.texto AS evidencia
           FROM lectura_respuesta r
           JOIN lectura_sesion_lectura s ON s.id=r.sesion_id
           JOIN contenido_item i ON i.id=r.item_id
           LEFT JOIN lectura_evidencia_seleccionada e ON e.respuesta_id=r.id
           LEFT JOIN contenido_oracion o ON o.id=e.oracion_id AND o.version_id=s.version_lectura_id
           WHERE r.sesion_id IN (${sessionIds.map(() => '?').join(',')})
           ORDER BY s.iniciada_en DESC,r.respondida_en,r.id,o.orden`,
          sessionIds,
        );
        answers.push(...rows);
      }
      const byAnswer = new Map<
        string,
        {
          id: string;
          enunciado: string;
          habilidad: string;
          correcta: boolean | null;
          pistasUsadas: number;
          evidencias: string[];
          sesionId: string;
        }
      >();
      for (const answer of answers) {
        const id = String(answer.id);
        let mapped = byAnswer.get(id);
        if (!mapped) {
          mapped = {
            id,
            sesionId: String(answer.sesionId),
            enunciado: String(answer.enunciado),
            habilidad: String(answer.habilidad),
            correcta: answer.correcta === null ? null : Boolean(answer.correcta),
            pistasUsadas: Number(answer.pistasUsadas),
            evidencias: [],
          };
          byAnswer.set(id, mapped);
        }
        if (answer.evidencia !== null && answer.evidencia !== undefined) {
          const evidence = String(answer.evidencia);
          if (!mapped.evidencias.includes(evidence)) mapped.evidencias.push(evidence);
        }
      }
      return {
        estudiante: { id: String(members[0]!.id), alias: String(members[0]!.alias) },
        sesiones: sessions.map((session) => {
          const respuestasSinPista = Number(session.respuestasSinPista ?? 0);
          const correctas = Number(session.correctasSinPista ?? 0);
          return {
            id: String(session.id),
            versionId: String(session.versionId),
            titulo: String(session.titulo),
            estado: String(session.estado),
            iniciadaEn: String(session.iniciadaEn),
            finalizadaEn: session.finalizadaEn ? String(session.finalizadaEn) : null,
            cantidadRespuestas: Number(session.cantidadRespuestas ?? 0),
            tasaAciertoSinPista: respuestasSinPista
              ? Math.round((correctas / respuestasSinPista) * 1000) / 10
              : null,
            pistasUsadas: Number(session.pistasUsadas ?? 0),
            respuestas: [...byAnswer.values()]
              .filter((answer) => answer.sesionId === String(session.id))
              .map((answer) => ({
                id: answer.id,
                enunciado: answer.enunciado,
                habilidad: answer.habilidad,
                correcta: answer.correcta,
                pistasUsadas: answer.pistasUsadas,
                evidencias: answer.evidencias,
              })),
          };
        }),
      };
    });
  }
  async assignableMissions(actor: Actor, classId: string) {
    return this.tx(async (c) => {
      await this.classroom(c, actor, classId);
      const [missions] = await c.query<RowDataPacket[]>(
        `SELECT mi.id,mi.titulo,m.codigo AS mundo
         FROM aventura_mision mi JOIN aventura_mundo m ON m.id=mi.mundo_id
         WHERE EXISTS (
           SELECT 1 FROM aventura_mision_lectura ml
           JOIN contenido_version_lectura v ON v.lectura_id=ml.lectura_id AND v.estado='PUBLICADO'
           WHERE ml.mision_id=mi.id
         )
         ORDER BY m.orden,mi.orden LIMIT 100`,
      );
      return { misiones: missions };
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
        `SELECT m.estudiante_id FROM escuela_matricula m
         JOIN iam_perfil_estudiante p ON p.id=m.estudiante_id AND p.estado='ACTIVO'
         WHERE m.aula_id=? AND m.estado='ACTIVA'`,
        [classId],
      );
      if (input.estudianteIds.some((id) => !members.some((m) => m.estudiante_id === id)))
        throw new BadRequestException('Selecciona estudiantes de esta aula.');
      const [content] = input.versionId
        ? await c.query<RowDataPacket[]>(
            "SELECT id FROM contenido_version_lectura WHERE id=? AND estado='PUBLICADO'",
            [input.versionId],
          )
        : await c.query<RowDataPacket[]>(
            `SELECT mi.id FROM aventura_mision mi WHERE mi.id=? AND EXISTS (
              SELECT 1 FROM aventura_mision_lectura ml
              JOIN contenido_version_lectura v ON v.lectura_id=ml.lectura_id AND v.estado='PUBLICADO'
              WHERE ml.mision_id=mi.id
            )`,
            [input.misionId],
          );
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
