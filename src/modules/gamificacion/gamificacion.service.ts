import { STUDENT_ITEM_SQL } from '../contenido/student-item-sql';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { DatabaseService } from '../../platform/database/database.service';
import { Actor } from '../iam/domain/entities/identity';
import {
  AnswerContent,
  AnswerKey,
  evaluateAnswer,
  ReadingInputError,
} from '../lectura/domain/reading-rules';
import {
  advanceStreak,
  readerLevel,
  StreakState,
  visibleStreak,
} from './domain/gamification-policy';

@Injectable()
export class GamificacionService {
  constructor(private readonly db: DatabaseService) {}

  private student(actor: Actor) {
    if (actor.tipo !== 'ESTUDIANTE')
      throw new ForbiddenException('Se requiere una sesión de estudiante.');
  }

  async award(
    c: PoolConnection,
    studentId: string,
    eventId: string,
    motive: string,
  ): Promise<number> {
    const [values] = await c.query<RowDataPacket[]>(
      'SELECT valor FROM gamificacion_parametro WHERE codigo=?',
      [motive],
    );
    const configuredPoints = Math.max(0, Math.floor(Number(values[0]?.valor ?? 0)));
    if (!configuredPoints) return 0;
    await c.query('SELECT id FROM iam_perfil_estudiante WHERE id=? FOR UPDATE', [studentId]);
    const [daily] = await c.query<RowDataPacket[]>(
      `SELECT DATE(DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 5 HOUR)) AS fecha,
       COALESCE((SELECT SUM(puntos) FROM gamificacion_asiento_puntos
         WHERE estudiante_id=? AND fecha_lima=DATE(DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 5 HOUR))),0) AS acumulado,
       COALESCE((SELECT valor FROM gamificacion_parametro WHERE codigo='TOPE_DIARIO'),300) AS tope`,
      [studentId],
    );
    const points = Math.min(
      configuredPoints,
      Math.max(0, Math.floor(Number(daily[0]!.tope) - Number(daily[0]!.acumulado))),
    );
    if (!points) return 0;
    const [result] = await c.query(
      `INSERT IGNORE INTO gamificacion_asiento_puntos
       (estudiante_id,puntos,motivo,evento_origen,fecha_lima)
       VALUES (?,?,?, ?,DATE(DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 5 HOUR)))`,
      [studentId, points, motive, eventId],
    );
    return Number((result as { affectedRows?: number }).affectedRows ?? 0) === 1 ? points : 0;
  }

  async answer(
    c: PoolConnection,
    studentId: string,
    answerId: string,
    correct: boolean | null,
    hints: number,
  ) {
    if (correct !== true) return;
    await this.award(c, studentId, answerId, hints > 0 ? 'CORRECTO_TRAS_PISTA' : 'ITEM_CORRECTO');
  }

  async skillLevelUp(c: PoolConnection, studentId: string, answerId: string) {
    await this.award(c, studentId, answerId, 'SUBIDA_CNEB');
  }

  async readingCompleted(c: PoolConnection, studentId: string, sessionId: string) {
    await this.award(c, studentId, sessionId, 'LECTURA_COMPLETADA');
    await this.updateStreak(c, studentId, sessionId);
  }

  private async today(c: PoolConnection) {
    const [rows] = await c.query<RowDataPacket[]>(
      `SELECT DATE_FORMAT(DATE(DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 5 HOUR)),'%Y-%m-%d') AS hoy`,
    );
    return String(rows[0]!.hoy);
  }

  private async updateStreak(c: PoolConnection, studentId: string, eventId: string) {
    await c.query('INSERT IGNORE INTO gamificacion_racha(estudiante_id) VALUES (?)', [studentId]);
    const [rows] = await c.query<RowDataPacket[]>(
      `SELECT dias_actuales AS days,mejor_racha AS best,
       DATE_FORMAT(ultima_fecha_lima,'%Y-%m-%d') AS lastDate,
       DATE_FORMAT(comodin_semana_lima,'%Y-%m-%d') AS jokerWeek
       FROM gamificacion_racha WHERE estudiante_id=? FOR UPDATE`,
      [studentId],
    );
    const row = rows[0]!;
    const next = advanceStreak(
      {
        days: Number(row.days),
        best: Number(row.best),
        lastDate: row.lastDate ? String(row.lastDate) : null,
        jokerWeek: row.jokerWeek ? String(row.jokerWeek) : null,
      } satisfies StreakState,
      await this.today(c),
    );
    if (!next.changed) return;
    await c.query(
      `UPDATE gamificacion_racha SET dias_actuales=?,mejor_racha=?,ultima_fecha_lima=?,comodin_semana_lima=?
       WHERE estudiante_id=?`,
      [next.days, next.best, next.lastDate, next.jokerWeek, studentId],
    );
    if ([3, 7, 30].includes(next.days))
      await this.award(c, studentId, eventId, `RACHA_${next.days}`);
  }

  private async challengeDate(c: PoolConnection) {
    return this.today(c);
  }

  // Las fixtures de integración se etiquetan como técnicas o como no aptas para estudiantes.
  // Se prefiere la edad del estudiante; si no hay preguntas de su edad, se usa otra para no dejarlo sin reto.
  private async dailyChallengeCandidate(
    c: PoolConnection,
    range: string,
    preferredSkill: string,
    studentId: string,
  ) {
    const [items] = await c.query<RowDataPacket[]>(
      `SELECT i.id,i.habilidad FROM contenido_item i
       JOIN contenido_actividad a ON a.id=i.actividad_id AND a.version_id=i.version_id
       JOIN contenido_version_lectura v ON v.id=i.version_id
       WHERE v.estado='PUBLICADO' AND i.modalidad='SELECCION'
       AND a.tipo<>'DEFIENDE_RESPUESTA'
       AND EXISTS(SELECT 1 FROM contenido_clave_item k WHERE k.item_id=i.id)
       AND (SELECT COUNT(*) FROM contenido_opcion_item o WHERE o.item_id=i.id)>=2
       AND EXISTS(SELECT 1 FROM contenido_oracion o WHERE o.version_id=v.id)
       AND ${STUDENT_ITEM_SQL}
       ORDER BY (v.rango_edad=?) DESC,EXISTS(SELECT 1 FROM gamificacion_reto_diario old
         WHERE old.estudiante_id=? AND old.item_id=i.id),
         (i.habilidad=?) DESC,RAND() LIMIT 1`,
      [range, studentId, preferredSkill],
    );
    return items[0];
  }

  private async isDailyChallengeItemEligible(
    c: PoolConnection,
    itemId: string,
    range: string,
    skill: string,
  ) {
    const [items] = await c.query<RowDataPacket[]>(
      `SELECT i.id FROM contenido_item i
       JOIN contenido_actividad a ON a.id=i.actividad_id AND a.version_id=i.version_id
       JOIN contenido_version_lectura v ON v.id=i.version_id
       WHERE i.id=? AND v.estado='PUBLICADO' AND v.rango_edad=? AND i.habilidad=?
       AND i.modalidad='SELECCION' AND a.tipo<>'DEFIENDE_RESPUESTA'
       AND EXISTS(SELECT 1 FROM contenido_clave_item k WHERE k.item_id=i.id)
       AND (SELECT COUNT(*) FROM contenido_opcion_item o WHERE o.item_id=i.id)>=2
       AND EXISTS(SELECT 1 FROM contenido_oracion o WHERE o.version_id=v.id)
       AND ${STUDENT_ITEM_SQL}
       LIMIT 1`,
      [itemId, range, skill],
    );
    return items.length > 0;
  }

  async dailyChallenge(actor: Actor) {
    this.student(actor);
    const c = await this.db.pool.getConnection();
    try {
      await c.beginTransaction();
      const date = await this.challengeDate(c);
      await c.query('SELECT id FROM iam_perfil_estudiante WHERE id=? FOR UPDATE', [actor.id]);
      await c.query(
        `UPDATE gamificacion_reto_diario SET estado='VENCIDO'
         WHERE estudiante_id=? AND fecha_lima<? AND estado='PENDIENTE'`,
        [actor.id, date],
      );
      let [rows] = await c.query<RowDataPacket[]>(
        'SELECT id,item_id,habilidad,estado FROM gamificacion_reto_diario WHERE estudiante_id=? AND fecha_lima=? FOR UPDATE',
        [actor.id, date],
      );
      const [profiles] = await c.query<RowDataPacket[]>(
        `SELECT COALESCE(edad_registro,YEAR(CURDATE())-anio_nacimiento-(MONTH(CURDATE())<mes_nacimiento)) AS edad
         FROM iam_perfil_estudiante WHERE id=? AND estado='ACTIVO'`,
        [actor.id],
      );
      if (!profiles[0]) throw new ForbiddenException('Perfil no disponible.');
      const age = Number(profiles[0].edad ?? 8);
      const range = age <= 7 ? 'R1' : age <= 9 ? 'R2' : 'R3';
      if (!rows[0]) {
        const [weakest] = await c.query<RowDataPacket[]>(
          `SELECT h.codigo FROM contenido_habilidad h
           LEFT JOIN progreso_maestria_habilidad p ON p.habilidad=h.codigo AND p.estudiante_id=?
           WHERE h.codigo IN ('LIT','INF','VOC','CRI','ARG')
           ORDER BY COALESCE(p.valor,0),FIELD(h.codigo,'LIT','INF','VOC','CRI','ARG') LIMIT 1`,
          [actor.id],
        );
        const skill = String(weakest[0]?.codigo ?? 'LIT');
        const item = await this.dailyChallengeCandidate(c, range, skill, actor.id);
        if (!item)
          throw new ServiceUnavailableException(
            'Todavía no hay una actividad publicada para tu reto del día.',
          );
        await c.query(
          `INSERT IGNORE INTO gamificacion_reto_diario(id,estudiante_id,fecha_lima,item_id,habilidad)
           VALUES (?,?,?,?,?)`,
          [randomUUID(), actor.id, date, item.id, item.habilidad],
        );
        [rows] = await c.query<RowDataPacket[]>(
          'SELECT id,item_id,habilidad,estado FROM gamificacion_reto_diario WHERE estudiante_id=? AND fecha_lima=? FOR UPDATE',
          [actor.id, date],
        );
      } else if (
        rows[0]!.estado === 'PENDIENTE' &&
        !(await this.isDailyChallengeItemEligible(
          c,
          String(rows[0]!.item_id),
          range,
          String(rows[0]!.habilidad),
        ))
      ) {
        const challenge = rows[0]!;
        const replacement = await this.dailyChallengeCandidate(
          c,
          range,
          String(challenge.habilidad),
          actor.id,
        );
        if (!replacement)
          throw new ServiceUnavailableException(
            'Todavía no hay una actividad publicada para tu reto del día.',
          );
        await c.query(
          `UPDATE gamificacion_reto_diario SET item_id=?,habilidad=?
           WHERE id=? AND estado='PENDIENTE'`,
          [replacement.id, replacement.habilidad, challenge.id],
        );
        [rows] = await c.query<RowDataPacket[]>(
          'SELECT id,item_id,habilidad,estado FROM gamificacion_reto_diario WHERE estudiante_id=? AND fecha_lima=? FOR UPDATE',
          [actor.id, date],
        );
      }
      const challenge = rows[0]!;
      const [items] = await c.query<RowDataPacket[]>(
        `SELECT i.id,i.version_id AS versionId,i.habilidad,i.modalidad,i.enunciado,
         a.tipo,a.momento,a.instrucciones,a.oracion_anclaje_id AS anclajeId,
         v.titulo,v.rango_edad AS rangoEdad,
         (SELECT clave FROM contenido_clave_item k WHERE k.item_id=i.id) AS clave
         FROM contenido_item i JOIN contenido_actividad a ON a.id=i.actividad_id AND a.version_id=i.version_id
         JOIN contenido_version_lectura v ON v.id=i.version_id
         WHERE i.id=? AND (v.estado='PUBLICADO' OR ?<>'PENDIENTE')`,
        [challenge.item_id, String(challenge.estado)],
      );
      if (!items[0])
        throw new ServiceUnavailableException('La actividad del reto ya no está disponible.');
      const item = items[0]!;
      const [options] = await c.query<RowDataPacket[]>(
        'SELECT id,texto FROM contenido_opcion_item WHERE item_id=? ORDER BY orden',
        [item.id],
      );
      const [sentences] = await c.query<RowDataPacket[]>(
        `SELECT o.id,o.texto,o.orden FROM contenido_oracion o
         WHERE o.version_id=? AND (?<>'DURANTE' OR o.orden<=(SELECT orden FROM contenido_oracion WHERE id=?))
         ORDER BY o.orden LIMIT 80`,
        [item.versionId, item.momento, item.anclajeId],
      );
      const key =
        typeof item.clave === 'string'
          ? (JSON.parse(item.clave) as AnswerKey)
          : (item.clave as AnswerKey);
      await c.commit();
      return {
        id: String(challenge.id),
        fecha: date,
        estado: String(challenge.estado),
        habilidad: String(challenge.habilidad),
        titulo: String(item.titulo),
        contexto: sentences.map((sentence) => ({
          id: String(sentence.id),
          texto: String(sentence.texto),
        })),
        actividad: {
          itemId: String(item.id),
          enunciado: String(item.enunciado),
          instrucciones: String(item.instrucciones),
          multiple: key.multiple === true,
          opciones: options.map((option) => ({
            id: String(option.id),
            texto: String(option.texto),
          })),
        },
      };
    } catch (error) {
      await c.rollback();
      throw error;
    } finally {
      c.release();
    }
  }

  async answerDailyChallenge(actor: Actor, itemId: string, content: AnswerContent) {
    this.student(actor);
    const c = await this.db.pool.getConnection();
    try {
      await c.beginTransaction();
      const date = await this.challengeDate(c);
      const [rows] = await c.query<RowDataPacket[]>(
        `SELECT id,item_id,habilidad,estado FROM gamificacion_reto_diario
         WHERE estudiante_id=? AND fecha_lima=? FOR UPDATE`,
        [actor.id, date],
      );
      const challenge = rows[0];
      if (!challenge || String(challenge.item_id) !== itemId)
        throw new BadRequestException('Abre tu reto del día antes de responder.');
      if (challenge.estado === 'COMPLETADO') {
        await c.commit();
        return { correcta: true, completado: true, yaCompletado: true, puntosOtorgados: 0 };
      }
      const [items] = await c.query<RowDataPacket[]>(
        `SELECT i.id,i.version_id AS versionId,i.modalidad,i.habilidad,i.enunciado,
         a.tipo,a.momento,a.oracion_anclaje_id AS anclajeId,v.rango_edad AS rangoEdad,
         (SELECT clave FROM contenido_clave_item k WHERE k.item_id=i.id) AS clave
         FROM contenido_item i JOIN contenido_actividad a ON a.id=i.actividad_id AND a.version_id=i.version_id
         JOIN contenido_version_lectura v ON v.id=i.version_id AND v.estado='PUBLICADO'
         WHERE i.id=?`,
        [itemId],
      );
      if (!items[0]) throw new BadRequestException('Esta actividad ya no está disponible.');
      const item = items[0]!;
      const [options] = await c.query<RowDataPacket[]>(
        'SELECT id FROM contenido_opcion_item WHERE item_id=? ORDER BY orden',
        [itemId],
      );
      const [sentences] = await c.query<RowDataPacket[]>(
        `SELECT id FROM contenido_oracion WHERE version_id=? AND (?<>'DURANTE' OR orden<=(SELECT orden FROM contenido_oracion WHERE id=?))`,
        [item.versionId, item.momento, item.anclajeId],
      );
      const [evidence] = await c.query<RowDataPacket[]>(
        'SELECT oracion_id FROM contenido_clave_evidencia WHERE item_id=?',
        [itemId],
      );
      const rawKey = item.clave;
      const key =
        typeof rawKey === 'string' ? (JSON.parse(rawKey) as AnswerKey) : (rawKey as AnswerKey);
      let evaluated: { content: AnswerContent; correct: boolean | null };
      try {
        evaluated = evaluateAnswer(
          String(item.modalidad),
          content,
          key,
          options.map((option) => String(option.id)),
          sentences.map((sentence) => String(sentence.id)),
          evidence.map((sentence) => String(sentence.oracion_id)),
          false,
          String(item.rangoEdad),
        );
      } catch (error) {
        if (error instanceof ReadingInputError) throw new BadRequestException(error.message);
        throw error;
      }
      if (evaluated.correct !== true) {
        await c.commit();
        return {
          correcta: false,
          completado: false,
          retroalimentacion: 'Vuelve al texto y busca una pista antes de intentar otra vez.',
        };
      }
      await c.query(
        `UPDATE gamificacion_reto_diario SET estado='COMPLETADO',completado_en=UTC_TIMESTAMP(6)
         WHERE id=? AND estado='PENDIENTE'`,
        [challenge.id],
      );
      const pointsAwarded = await this.award(c, actor.id, String(challenge.id), 'RETO_DIARIO');
      await this.updateStreak(c, actor.id, String(challenge.id));
      await c.commit();
      return {
        correcta: true,
        completado: true,
        yaCompletado: false,
        puntosOtorgados: pointsAwarded,
      };
    } catch (error) {
      await c.rollback();
      throw error;
    } finally {
      c.release();
    }
  }

  /**
   * Liga semanal del aula: solo compañeros del mismo aula activa, con alias y avatar, ordenados por los
   * puntos ganados desde el lunes (hora de Lima). No se exponen identificadores de otros estudiantes.
   */
  async league(actor: Actor) {
    this.student(actor);
    const [rooms] = await this.db.pool.query<RowDataPacket[]>(
      `SELECT a.id,a.nombre FROM escuela_matricula m JOIN escuela_aula a ON a.id=m.aula_id
       WHERE m.estudiante_id=? AND m.estado='ACTIVA' AND a.estado='ACTIVA' ORDER BY m.creado_en DESC LIMIT 1`,
      [actor.id],
    );
    if (!rooms[0]) return { enAula: false, aula: null, participantes: [] };
    const [rows] = await this.db.pool.query<RowDataPacket[]>(
      `SELECT p.id,p.alias,p.avatar_codigo AS avatar,
       COALESCE((SELECT SUM(g.puntos) FROM gamificacion_asiento_puntos g WHERE g.estudiante_id=p.id
         AND g.fecha_lima>=DATE_SUB(DATE(DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 5 HOUR)),
           INTERVAL WEEKDAY(DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 5 HOUR)) DAY)),0) AS puntos
       FROM escuela_matricula m JOIN iam_perfil_estudiante p ON p.id=m.estudiante_id
       WHERE m.aula_id=? AND m.estado='ACTIVA' AND p.estado='ACTIVO'
       ORDER BY puntos DESC,p.alias LIMIT 45`,
      [rooms[0].id],
    );
    let posicion = 0;
    let anterior: number | null = null;
    const participantes = rows.map((row, index) => {
      const puntos = Number(row.puntos);
      // Mismos puntos, mismo puesto.
      if (anterior === null || puntos !== anterior) posicion = index + 1;
      anterior = puntos;
      return {
        posicion,
        alias: String(row.alias),
        avatarCodigo: String(row.avatar ?? 'BUHO'),
        puntos,
        soyYo: row.id === actor.id,
      };
    });
    return { enAula: true, aula: String(rooms[0].nombre), participantes };
  }

  async passport(actor: Actor) {
    this.student(actor);
    const c = await this.db.pool.getConnection();
    try {
      await c.beginTransaction();
      const [totals] = await c.query<RowDataPacket[]>(
        `SELECT COALESCE((SELECT SUM(puntos) FROM gamificacion_asiento_puntos WHERE estudiante_id=?),0) AS puntos,
         (SELECT COUNT(DISTINCT v.lectura_id) FROM lectura_sesion_lectura s
          JOIN contenido_version_lectura v ON v.id=s.version_lectura_id
          WHERE s.estudiante_id=? AND s.estado='FINALIZADA') AS lecturas`,
        [actor.id, actor.id],
      );
      const points = Number(totals[0]!.puntos);
      const [streaks] = await c.query<RowDataPacket[]>(
        `SELECT dias_actuales AS days,mejor_racha AS best,
         DATE_FORMAT(ultima_fecha_lima,'%Y-%m-%d') AS lastDate,
         DATE_FORMAT(comodin_semana_lima,'%Y-%m-%d') AS jokerWeek
         FROM gamificacion_racha WHERE estudiante_id=?`,
        [actor.id],
      );
      const streak = streaks[0];
      const today = await this.today(c);
      const streakState = streak
        ? {
            days: Number(streak.days),
            best: Number(streak.best),
            lastDate: streak.lastDate ? String(streak.lastDate) : null,
            jokerWeek: streak.jokerWeek ? String(streak.jokerWeek) : null,
          }
        : { days: 0, best: 0, lastDate: null, jokerWeek: null };
      const streakDays = visibleStreak(streakState, today);
      const [badges] = await c.query<RowDataPacket[]>(
        `SELECT i.codigo,i.nombre,i.descripcion,DATE_FORMAT(o.creado_en,'%Y-%m-%dT%H:%i:%sZ') AS otorgadaEn
         FROM gamificacion_insignia_otorgada o JOIN gamificacion_insignia i ON i.id=o.insignia_id
         WHERE o.estudiante_id=? ORDER BY o.creado_en DESC,i.nombre LIMIT 100`,
        [actor.id],
      );
      const [worlds] = await c.query<RowDataPacket[]>(
        `SELECT m.id,m.codigo,m.nombre,m.orden,p.estado
         FROM aventura_mundo m LEFT JOIN aventura_progreso_mundo p
          ON p.mundo_id=m.id AND p.estudiante_id=? ORDER BY m.orden`,
        [actor.id],
      );
      await c.commit();
      const level = readerLevel(points);
      return {
        puntos: points,
        nivelLector: level,
        puntosSiguienteNivel: (100 * (level + 1) * (level + 2)) / 2,
        lecturasCompletadas: Number(totals[0]!.lecturas),
        racha: { diasActuales: streakDays, mejorRacha: Number(streak?.best ?? 0) },
        insignias: badges,
        mundosCompletados: worlds
          .filter((world) => world.estado === 'COMPLETADO')
          .map((world) => ({
            id: world.id,
            codigo: world.codigo,
            nombre: world.nombre,
            orden: world.orden,
          })),
      };
    } catch (error) {
      await c.rollback();
      throw error;
    } finally {
      c.release();
    }
  }
}
