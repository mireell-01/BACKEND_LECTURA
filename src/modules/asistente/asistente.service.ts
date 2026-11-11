import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { DatabaseService } from '../../platform/database/database.service';
import { Actor } from '../iam/domain/entities/identity';
import { isPlatformAdministrator } from '../administracion/domain/administration-policy';
import {
  AgeRange,
  AssistantInputError,
  CLOSING_MESSAGE,
  MAX_EXCHANGES,
  MediationContext,
  Modality,
  RETENTION_DAYS,
  SHORTCUT_TEXT,
  feedbackDraft,
  Shortcut,
  Skill,
  intentOf,
  mediate,
  moderateInput,
  reviewOutput,
} from './domain/assistant-rules';

const FLAG = 'ASISTENTE_IA';
const CLOSED_MODALITIES = ['SELECCION', 'ORDENAMIENTO', 'EVIDENCIA'];

function json<T>(value: string | T): T {
  return typeof value === 'string' ? (JSON.parse(value) as T) : value;
}
interface AnswerKey {
  correctas?: string[];
  orden?: string[];
  multiple?: boolean;
  justificaciones?: { id: string; texto: string }[];
  justificacionCorrecta?: string;
}

@Injectable()
export class AsistenteService {
  constructor(private readonly db: DatabaseService) {}

  private async tx<T>(fn: (c: PoolConnection) => Promise<T>): Promise<T> {
    const c = await this.db.pool.getConnection();
    try {
      await c.beginTransaction();
      const result = await fn(c);
      await c.commit();
      return result;
    } catch (e) {
      await c.rollback();
      if (e instanceof AssistantInputError) throw new BadRequestException(e.message);
      throw e;
    } finally {
      c.release();
    }
  }
  private async enabled(c: PoolConnection): Promise<boolean> {
    const [rows] = await c.query<RowDataPacket[]>(
      'SELECT habilitado FROM admin_feature_flag WHERE codigo=?',
      [FLAG],
    );
    return Boolean(rows[0]?.habilitado);
  }
  /** RF-072: disponible solo si la plataforma lo habilitó y un adulto responsable lo activó. */
  private async available(c: PoolConnection, studentId: string): Promise<boolean> {
    if (!(await this.enabled(c))) return false;
    const [rows] = await c.query<RowDataPacket[]>(
      'SELECT activo FROM asistente_activacion WHERE estudiante_id=?',
      [studentId],
    );
    return Boolean(rows[0]?.activo);
  }
  private async session(c: PoolConnection, actor: Actor, id: string, lock = false) {
    if (actor.tipo !== 'ESTUDIANTE')
      throw new ForbiddenException('Se requiere una sesión de estudiante.');
    const [rows] = await c.query<RowDataPacket[]>(
      `SELECT s.*,v.titulo,v.rango_edad FROM lectura_sesion_lectura s
       JOIN contenido_version_lectura v ON v.id=s.version_lectura_id
       WHERE s.id=? AND s.estudiante_id=?${lock ? ' FOR UPDATE' : ''}`,
      [id, actor.id],
    );
    if (!rows[0]) throw new NotFoundException('Lectura no encontrada.');
    return rows[0];
  }
  private async conversation(c: PoolConnection, sessionId: string) {
    const [rows] = await c.query<RowDataPacket[]>(
      'SELECT * FROM asistente_conversacion WHERE sesion_lectura_id=? AND vence_en>UTC_TIMESTAMP(6)',
      [sessionId],
    );
    return rows[0];
  }
  private async turns(c: PoolConnection, conversationId: string | undefined) {
    if (!conversationId) return [];
    const [rows] = await c.query<RowDataPacket[]>(
      'SELECT numero,emisor,contenido_filtrado FROM asistente_turno WHERE conversacion_id=? ORDER BY numero',
      [conversationId],
    );
    return rows;
  }
  /** La pregunta en pantalla y sus claves; las claves solo alimentan el filtro de salida. */
  private async context(c: PoolConnection, s: RowDataPacket) {
    const range = String(s.rango_edad) as AgeRange;
    const base = { title: String(s.titulo), range };
    if (!s.prediccion)
      return { context: { ...base, phase: 'PREDICCION', question: null }, keys: [] };
    if (!s.item_actual_id)
      return { context: { ...base, phase: 'CIERRE', question: null }, keys: [] };
    const [items] = await c.query<RowDataPacket[]>(
      `SELECT i.id,i.enunciado,i.habilidad,i.modalidad,i.explicacion_modelada,a.momento
       FROM contenido_item i JOIN contenido_actividad a ON a.id=i.actividad_id WHERE i.id=?`,
      [s.item_actual_id],
    );
    const item = items[0];
    if (!item) return { context: { ...base, phase: 'LECTURA', question: null }, keys: [] };
    const [keyRows] = await c.query<RowDataPacket[]>(
      'SELECT clave FROM contenido_clave_item WHERE item_id=?',
      [item.id],
    );
    const key = keyRows[0] ? json<AnswerKey>(keyRows[0].clave as string) : {};
    const [options] = await c.query<RowDataPacket[]>(
      'SELECT id,texto FROM contenido_opcion_item WHERE item_id=?',
      [item.id],
    );
    const [evidence] = await c.query<RowDataPacket[]>(
      `SELECT o.texto FROM contenido_clave_evidencia e JOIN contenido_oracion o ON o.id=e.oracion_id
       WHERE e.item_id=?`,
      [item.id],
    );
    const text = (id: string) => options.find((o) => o.id === id)?.texto as string | undefined;
    const keys = [
      ...(key.correctas ?? []).map(text),
      (key.orden ?? []).map(text).join(' '),
      ...evidence.map((e) => e.texto as string),
      key.justificaciones?.find((j) => j.id === key.justificacionCorrecta)?.texto,
      item.explicacion_modelada as string | null,
    ].filter((k): k is string => typeof k === 'string' && k.trim().length > 0);
    const context: MediationContext = {
      ...base,
      phase: 'LECTURA',
      question: {
        statement: String(item.enunciado),
        skill: item.habilidad as Skill,
        modality: item.modalidad as Modality,
        closed: CLOSED_MODALITIES.includes(item.modalidad as string),
        multiple: key.multiple === true,
        duringReading: item.momento === 'DURANTE',
      },
    };
    return { context, keys };
  }

  async state(actor: Actor, sessionId: string) {
    return this.tx(async (c) => {
      const s = await this.session(c, actor, sessionId);
      const conv = await this.conversation(c, sessionId);
      const turns = await this.turns(c, conv?.id as string | undefined);
      const used = turns.filter((t) => t.emisor === 'ESTUDIANTE').length;
      return {
        disponible:
          ['INICIADA', 'EN_CURSO'].includes(s.estado as string) &&
          (await this.available(c, actor.id)),
        intercambios: used,
        restantes: Math.max(0, MAX_EXCHANGES - used),
        turnos: turns.map((t) => ({ emisor: t.emisor, texto: t.contenido_filtrado })),
      };
    });
  }

  /** RF-072 a RF-074: un intercambio moderado, guiado y filtrado; el undécimo recibe un cierre. */
  async turn(actor: Actor, sessionId: string, input: { mensaje?: string; atajo?: Shortcut }) {
    if (!input.atajo && !input.mensaje?.trim())
      throw new BadRequestException('Escribe tu pregunta o elige una ayuda.');
    return this.tx(async (c) => {
      // El bloqueo de la sesión serializa los mensajes simultáneos del mismo niño.
      const s = await this.session(c, actor, sessionId, true);
      if (!['INICIADA', 'EN_CURSO'].includes(s.estado as string))
        throw new ConflictException('Esta lectura ya está cerrada.');
      if (!(await this.available(c, actor.id)))
        throw new ForbiddenException('El asistente de lectura no está activado para ti.');
      await c.query(
        `DELETE t FROM asistente_turno t JOIN asistente_conversacion v ON v.id=t.conversacion_id
         WHERE v.vence_en<=UTC_TIMESTAMP(6)`,
      );
      await c.query('DELETE FROM asistente_conversacion WHERE vence_en<=UTC_TIMESTAMP(6)');
      let conversationId = (await this.conversation(c, sessionId))?.id as string | undefined;
      if (!conversationId) {
        conversationId = randomUUID();
        await c.query(
          `INSERT INTO asistente_conversacion(id,estudiante_id,sesion_lectura_id,limite_turnos,vence_en)
           VALUES (?,?,?,?,DATE_ADD(UTC_TIMESTAMP(6),INTERVAL ? DAY))`,
          [conversationId, actor.id, sessionId, MAX_EXCHANGES, RETENTION_DAYS],
        );
      }
      const turns = await this.turns(c, conversationId);
      const used = turns.filter((t) => t.emisor === 'ESTUDIANTE').length;
      if (used >= MAX_EXCHANGES)
        return { texto: CLOSING_MESSAGE, restantes: 0, filtrado: false, cerrada: true };
      const moderated = input.atajo
        ? { text: SHORTCUT_TEXT[input.atajo], flag: null }
        : moderateInput(input.mensaje);
      const { context, keys } = await this.context(c, s);
      const proposal = mediate(
        context as MediationContext,
        intentOf({ text: moderated.text, shortcut: input.atajo }),
        moderated.flag,
        used + 1,
      );
      const output = reviewOutput(proposal, keys, context.question?.statement);
      const number = turns.length;
      await c.query(
        `INSERT INTO asistente_turno(id,conversacion_id,numero,emisor,contenido_filtrado,bloqueado,motivo_bloqueo)
         VALUES (?,?,?,'ESTUDIANTE',?,?,?),(?,?,?,'ASISTENTE',?,?,?)`,
        [
          randomUUID(),
          conversationId,
          number + 1,
          moderated.text,
          moderated.flag !== null,
          moderated.flag,
          randomUUID(),
          conversationId,
          number + 2,
          output.text,
          output.blocked,
          output.reason,
        ],
      );
      const restantes = MAX_EXCHANGES - used - 1;
      return { texto: output.text, restantes, filtrado: output.blocked, cerrada: restantes === 0 };
    });
  }

  private family(actor: Actor) {
    if (actor.tipo !== 'ADULTO' || !actor.roles.includes('FAMILIAR'))
      throw new ForbiddenException('Se requiere una sesión familiar.');
  }
  private async familyStudents(c: PoolConnection, actor: Actor, studentId?: string) {
    const [rows] = await c.query<RowDataPacket[]>(
      `SELECT p.id,p.alias,p.avatar_codigo AS avatarCodigo,COALESCE(a.activo,FALSE) AS activo
       FROM iam_perfil_estudiante p
       JOIN iam_consentimiento co ON co.id=p.consentimiento_id
         AND co.tipo='PARENTAL' AND co.revocado_en IS NULL
       LEFT JOIN asistente_activacion a ON a.estudiante_id=p.id
       WHERE p.estado='ACTIVO' AND (? IS NULL OR p.id=?)
         AND (p.responsable_principal_id=? OR EXISTS (
           SELECT 1 FROM iam_vinculo_responsable vr WHERE vr.estudiante_id=p.id AND vr.cuenta_id=?))
         AND EXISTS (
           SELECT 1 FROM iam_cuenta_adulta ca
           JOIN iam_cuenta_rol cr ON cr.cuenta_id=ca.id AND cr.rol_codigo='FAMILIAR'
           WHERE ca.id=? AND ca.estado='ACTIVA')
       ORDER BY p.alias,p.id`,
      [studentId ?? null, studentId ?? null, actor.id, actor.id, actor.id],
    );
    return rows.map((r) => ({
      id: String(r.id),
      alias: String(r.alias),
      avatarCodigo: String(r.avatarCodigo),
      activo: Boolean(r.activo),
    }));
  }
  private async save(
    c: PoolConnection,
    actor: Actor,
    ids: string[],
    active: boolean,
    role: 'FAMILIAR' | 'DOCENTE',
  ) {
    for (const id of ids) {
      await c.query(
        `INSERT INTO asistente_activacion(estudiante_id,activo,cambiado_por,rol) VALUES (?,?,?,?)
         ON DUPLICATE KEY UPDATE activo=VALUES(activo),cambiado_por=VALUES(cambiado_por),
         rol=VALUES(rol),actualizado_en=UTC_TIMESTAMP(6)`,
        [id, active, actor.id, role],
      );
      await c.query(
        "INSERT INTO admin_auditoria(actor_id,actor_tipo,accion,entidad,entidad_id) VALUES (?,'ADULTO',?,'iam_perfil_estudiante',?)",
        [actor.id, active ? 'ASISTENTE_ACTIVADO' : 'ASISTENTE_DESACTIVADO', id],
      );
    }
  }

  async familyList(actor: Actor) {
    this.family(actor);
    return this.tx(async (c) => ({
      plataformaHabilitada: await this.enabled(c),
      estudiantes: await this.familyStudents(c, actor),
    }));
  }
  async familySet(actor: Actor, studentId: string, active: boolean) {
    this.family(actor);
    return this.tx(async (c) => {
      // RN-17: un estudiante ajeno responde igual que uno inexistente.
      if (!(await this.familyStudents(c, actor, studentId)).length)
        throw new NotFoundException('Estudiante no encontrado.');
      await this.save(c, actor, [studentId], active, 'FAMILIAR');
      return { estudianteId: studentId, activo: active };
    });
  }

  private async classroom(c: PoolConnection, actor: Actor, id: string) {
    if (actor.tipo !== 'ADULTO' || !actor.roles.includes('DOCENTE'))
      throw new ForbiddenException('Se requiere una cuenta docente.');
    const [rows] = await c.query<RowDataPacket[]>(
      `SELECT a.id,a.estado FROM escuela_aula a JOIN escuela_institucion i ON i.id=a.institucion_id
       JOIN escuela_institucion_docente d ON d.institucion_id=a.institucion_id AND d.docente_id=a.docente_id
       WHERE a.id=? AND a.docente_id=? AND i.estado='ACTIVA'`,
      [id, actor.id],
    );
    if (!rows[0]) throw new NotFoundException('Aula no encontrada.');
    return rows[0];
  }
  private async classStudents(c: PoolConnection, classId: string) {
    const [rows] = await c.query<RowDataPacket[]>(
      `SELECT p.id,p.alias,p.avatar_codigo AS avatarCodigo,COALESCE(a.activo,FALSE) AS activo
       FROM escuela_matricula m JOIN iam_perfil_estudiante p ON p.id=m.estudiante_id AND p.estado='ACTIVO'
       LEFT JOIN asistente_activacion a ON a.estudiante_id=p.id
       WHERE m.aula_id=? AND m.estado='ACTIVA' ORDER BY p.alias,p.id`,
      [classId],
    );
    return rows.map((r) => ({
      id: String(r.id),
      alias: String(r.alias),
      avatarCodigo: String(r.avatarCodigo),
      activo: Boolean(r.activo),
    }));
  }
  async classList(actor: Actor, classId: string) {
    return this.tx(async (c) => {
      await this.classroom(c, actor, classId);
      return {
        aulaId: classId,
        plataformaHabilitada: await this.enabled(c),
        estudiantes: await this.classStudents(c, classId),
      };
    });
  }
  /** Para algunos estudiantes del aula o, si no se indican, para todos. */
  async classSet(actor: Actor, classId: string, active: boolean, studentIds?: string[]) {
    return this.tx(async (c) => {
      const room = await this.classroom(c, actor, classId);
      if (room.estado !== 'ACTIVA')
        throw new ConflictException('El aula está archivada y es de solo lectura.');
      const members = (await this.classStudents(c, classId)).map((s) => s.id);
      const ids = studentIds ?? members;
      if (ids.some((id) => !members.includes(id)))
        throw new BadRequestException('Selecciona estudiantes de esta aula.');
      await this.save(c, actor, ids, active, 'DOCENTE');
      return {
        aulaId: classId,
        plataformaHabilitada: await this.enabled(c),
        estudiantes: await this.classStudents(c, classId),
      };
    });
  }

  /** RF-075: borrador para la docente sobre una respuesta abierta de su aula; no se guarda. */
  async draft(actor: Actor, answerId: string) {
    if (actor.tipo !== 'ADULTO' || !actor.roles.includes('DOCENTE'))
      throw new ForbiddenException('Se requiere una cuenta docente.');
    return this.tx(async (c) => {
      const [rows] = await c.query<RowDataPacket[]>(
        `SELECT r.contenido,r.habilidad,v.rango_edad,v.id AS versionId FROM lectura_respuesta r
         JOIN lectura_sesion_lectura s ON s.id=r.sesion_id
         JOIN contenido_version_lectura v ON v.id=s.version_lectura_id
         JOIN escuela_matricula m ON m.estudiante_id=s.estudiante_id AND m.estado='ACTIVA'
         JOIN escuela_aula a ON a.id=m.aula_id AND a.docente_id=?
         WHERE r.id=? LIMIT 1`,
        [actor.id, answerId],
      );
      const row = rows[0];
      if (!row) throw new NotFoundException('Respuesta no encontrada en tus aulas.');
      const content = json<{ texto?: string; justificacion?: string }>(row.contenido as string);
      const answer = [content.texto, content.justificacion].filter(Boolean).join(' ');
      if (!answer.trim())
        throw new ConflictException('Esta respuesta no tiene texto para comentar.');
      const [sentences] = await c.query<RowDataPacket[]>(
        'SELECT texto FROM contenido_oracion WHERE version_id=? ORDER BY orden',
        [row.versionId],
      );
      return {
        respuestaId: answerId,
        ...feedbackDraft({
          answer,
          range: row.rango_edad as AgeRange,
          skill: row.habilidad as Skill,
          text: sentences.map((s) => String(s.texto)),
        }),
      };
    });
  }

  private admin(actor: Actor) {
    if (!isPlatformAdministrator(actor))
      throw new ForbiddenException('Se requiere una cuenta de administración con MFA verificado.');
  }
  async platformGet(actor: Actor) {
    this.admin(actor);
    return this.tx(async (c) => ({ habilitado: await this.enabled(c) }));
  }
  async platformSet(actor: Actor, enabled: boolean) {
    this.admin(actor);
    return this.tx(async (c) => {
      await c.query('UPDATE admin_feature_flag SET habilitado=? WHERE codigo=?', [enabled, FLAG]);
      await c.query(
        "INSERT INTO admin_auditoria(actor_id,actor_tipo,accion,entidad,entidad_id) VALUES (?,'ADULTO',?,'admin_feature_flag',?)",
        [actor.id, enabled ? 'FLAG_HABILITADO' : 'FLAG_DESHABILITADO', FLAG],
      );
      return { habilitado: await this.enabled(c) };
    });
  }
}
