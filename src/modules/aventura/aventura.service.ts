import { ConflictException, ForbiddenException, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { DatabaseService } from '../../platform/database/database.service';
import { Actor } from '../iam/domain/entities/identity';
import { initialWorld, worldRequirementsMet } from './domain/adventure-policy';

interface WorldRow extends RowDataPacket {
  id: string;
  codigo: string;
  nombre: string;
  orden: number;
  umbral: number;
  minimoMisiones: number;
}

@Injectable()
export class AventuraService {
  constructor(private readonly db: DatabaseService) {}

  private async awardCompletedWorldBadge(
    c: PoolConnection,
    studentId: string,
    worldCode: string,
  ): Promise<void> {
    await c.query(
      `INSERT IGNORE INTO gamificacion_insignia_otorgada(estudiante_id,insignia_id,evento_origen)
       SELECT ?,i.id,? FROM gamificacion_insignia i
       WHERE JSON_UNQUOTE(JSON_EXTRACT(i.regla,'$.tipo'))='MUNDO_COMPLETADO'
         AND JSON_UNQUOTE(JSON_EXTRACT(i.regla,'$.mundo'))=?`,
      [studentId, randomUUID(), worldCode],
    );
  }

  private student(actor: Actor) {
    if (actor.tipo !== 'ESTUDIANTE')
      throw new ForbiddenException('Se requiere una sesión de estudiante.');
  }

  /** Actualiza misiones y desbloqueos en la misma transacción que la lectura finalizada. */
  async synchronize(c: PoolConnection, studentId: string) {
    const [missions] = await c.query<RowDataPacket[]>(
      `SELECT mi.id,
       COUNT(DISTINCT ml.lectura_id) AS lecturas,
       COUNT(DISTINCT CASE WHEN s.estado='FINALIZADA' THEN ml.lectura_id END) AS completadas,
       COUNT(DISTINCT CASE WHEN s.id IS NOT NULL THEN ml.lectura_id END) AS iniciadas
       FROM aventura_mision mi
       LEFT JOIN aventura_mision_lectura ml ON ml.mision_id=mi.id
       LEFT JOIN contenido_version_lectura v ON v.lectura_id=ml.lectura_id
       LEFT JOIN lectura_sesion_lectura s ON s.version_lectura_id=v.id AND s.estudiante_id=?
       GROUP BY mi.id ORDER BY mi.id`,
      [studentId],
    );
    for (const mission of missions) {
      const total = Number(mission.lecturas);
      const completed = total > 0 && Number(mission.completadas) >= total;
      const state = completed
        ? 'COMPLETADA'
        : Number(mission.iniciadas) > 0
          ? 'EN_CURSO'
          : 'PENDIENTE';
      await c.query(
        `INSERT INTO aventura_progreso_mision(estudiante_id,mision_id,estado,completada_en)
         VALUES (?,?,?,IF(?='COMPLETADA',UTC_TIMESTAMP(6),NULL))
         ON DUPLICATE KEY UPDATE estado=VALUES(estado),
          completada_en=IF(VALUES(estado)='COMPLETADA',COALESCE(completada_en,UTC_TIMESTAMP(6)),NULL)`,
        [studentId, mission.id, state, state],
      );
    }

    const [worlds] = await c.query<WorldRow[]>(
      `SELECT m.id,m.codigo,m.nombre,m.orden,
       COALESCE((SELECT CAST(valor AS UNSIGNED) FROM gamificacion_parametro WHERE codigo='UMBRAL_MUNDO'),65) AS umbral,
       COALESCE((SELECT CAST(valor AS UNSIGNED) FROM gamificacion_parametro WHERE codigo='MIN_MISIONES_MUNDO'),3) AS minimoMisiones
       FROM aventura_mundo m ORDER BY m.orden`,
    );
    const [masteries] = await c.query<RowDataPacket[]>(
      'SELECT habilidad,valor FROM progreso_maestria_habilidad WHERE estudiante_id=?',
      [studentId],
    );
    const mastery = new Map(masteries.map((row) => [String(row.habilidad), Number(row.valor)]));
    const masteryValues = Object.fromEntries(mastery);
    const [existing] = await c.query<RowDataPacket[]>(
      `SELECT MIN(CASE WHEN p.estado='DISPONIBLE' THEN m.orden END) AS disponible,
       MAX(CASE WHEN p.estado='COMPLETADO' THEN m.orden END) AS ultimoCompletado,
       COUNT(p.mundo_id) AS existentes
       FROM aventura_mundo m LEFT JOIN aventura_progreso_mundo p
        ON p.mundo_id=m.id AND p.estudiante_id=?`,
      [studentId],
    );
    let startOrder: number;
    if (Number(existing[0]!.existentes) > 0) {
      startOrder =
        existing[0]!.disponible != null
          ? Number(existing[0]!.disponible)
          : Number(existing[0]!.ultimoCompletado ?? 0) + 1;
    } else {
      const threshold = Number(worlds.find((world) => Number(world.orden) === 1)?.umbral ?? 65);
      startOrder = initialWorld(masteryValues, threshold);
    }
    const [existingStates] = await c.query<RowDataPacket[]>(
      `SELECT m.orden,p.estado FROM aventura_mundo m JOIN aventura_progreso_mundo p
       ON p.mundo_id=m.id WHERE p.estudiante_id=?`,
      [studentId],
    );
    const completedBefore = new Set(
      existingStates.filter((row) => row.estado === 'COMPLETADO').map((row) => Number(row.orden)),
    );
    const diagnosticPlacement = existingStates.length === 0 && startOrder > 1;
    let previousComplete: boolean = false;
    for (const world of worlds) {
      const [focus] = await c.query<RowDataPacket[]>(
        'SELECT habilidad FROM aventura_mundo_habilidad WHERE mundo_id=? ORDER BY habilidad',
        [world.id],
      );
      const [counts] = await c.query<RowDataPacket[]>(
        `SELECT COUNT(*) AS total,SUM(pm.estado='COMPLETADA') AS completadas
         FROM aventura_mision mi LEFT JOIN aventura_progreso_mision pm
          ON pm.mision_id=mi.id AND pm.estudiante_id=? WHERE mi.mundo_id=?`,
        [studentId, world.id],
      );
      const inPath: boolean = Number(world.orden) === startOrder || previousComplete;
      const requirementsMet = worldRequirementsMet(
        focus.map((item) => String(item.habilidad)),
        masteryValues,
        Number(counts[0]!.completadas ?? 0),
        Number(world.umbral),
        Number(world.minimoMisiones),
      );
      const completed: boolean =
        completedBefore.has(Number(world.orden)) ||
        (diagnosticPlacement && Number(world.orden) < startOrder) ||
        (inPath && requirementsMet);
      if (requirementsMet && (inPath || completedBefore.has(Number(world.orden)))) {
        await this.awardCompletedWorldBadge(c, studentId, String(world.codigo));
      }
      const state = completed ? 'COMPLETADO' : inPath ? 'DISPONIBLE' : 'BLOQUEADO';
      await c.query(
        `INSERT INTO aventura_progreso_mundo(estudiante_id,mundo_id,estado,desbloqueado_en,completado_en)
         VALUES (?,?,?,IF(?<>'BLOQUEADO',UTC_TIMESTAMP(6),NULL),IF(?='COMPLETADO',UTC_TIMESTAMP(6),NULL))
         ON DUPLICATE KEY UPDATE estado=VALUES(estado),
          desbloqueado_en=IF(VALUES(estado)<>'BLOQUEADO',COALESCE(desbloqueado_en,UTC_TIMESTAMP(6)),NULL),
          completado_en=IF(VALUES(estado)='COMPLETADO',COALESCE(completado_en,UTC_TIMESTAMP(6)),NULL)`,
        [studentId, world.id, state, state, state],
      );
      previousComplete = completed;
    }
  }

  async mapa(actor: Actor) {
    this.student(actor);
    const c = await this.db.pool.getConnection();
    try {
      await c.beginTransaction();
      const [access] = await c.query<RowDataPacket[]>(
        `SELECT
         EXISTS(SELECT 1 FROM diagnostico_diagnostico WHERE estudiante_id=? AND tipo='INICIAL' AND estado='FINALIZADO') AS diagnosticDone,
         (EXISTS(SELECT 1 FROM progreso_maestria_habilidad WHERE estudiante_id=? AND items_contados>0)
          OR EXISTS(SELECT 1 FROM lectura_sesion_lectura WHERE estudiante_id=? AND estado='FINALIZADA')
          OR EXISTS(SELECT 1 FROM aventura_progreso_mundo WHERE estudiante_id=?)) AS legacyProgress`,
        [actor.id, actor.id, actor.id, actor.id],
      );
      if (Number(access[0]!.diagnosticDone) !== 1 && Number(access[0]!.legacyProgress) !== 1)
        throw new ConflictException('Completa el reto inicial antes de abrir el mapa de aventura.');
      await this.synchronize(c, actor.id);
      const [worlds] = await c.query<RowDataPacket[]>(
        `SELECT m.id,m.codigo,m.nombre,m.orden,p.estado
         FROM aventura_mundo m JOIN aventura_progreso_mundo p
          ON p.mundo_id=m.id AND p.estudiante_id=? ORDER BY m.orden`,
        [actor.id],
      );
      const [missions] = await c.query<RowDataPacket[]>(
        `SELECT mi.id,mi.mundo_id AS mundoId,mi.titulo,mi.orden,p.estado,
         COALESCE(docente.asignadaPorDocente,0) AS asignadaPorDocente,
         COUNT(DISTINCT ml.lectura_id) AS totalLecturas,
         COUNT(DISTINCT CASE WHEN s.estado='FINALIZADA' THEN ml.lectura_id END) AS lecturasCompletadas
         FROM aventura_mision mi LEFT JOIN aventura_progreso_mision p
          ON p.mision_id=mi.id AND p.estudiante_id=?
         LEFT JOIN (
           SELECT a.mision_id,1 AS asignadaPorDocente
           FROM escuela_asignacion a JOIN escuela_asignacion_destinatario d ON d.asignacion_id=a.id
           WHERE d.estudiante_id=? AND d.estado<>'COMPLETADA' AND a.estado='ACTIVA'
             AND a.fecha_limite>=UTC_TIMESTAMP(6)
           GROUP BY a.mision_id
         ) docente ON docente.mision_id=mi.id
         LEFT JOIN aventura_mision_lectura ml ON ml.mision_id=mi.id
         LEFT JOIN contenido_version_lectura v ON v.lectura_id=ml.lectura_id
         LEFT JOIN lectura_sesion_lectura s ON s.version_lectura_id=v.id AND s.estudiante_id=?
         GROUP BY mi.id,mi.mundo_id,mi.titulo,mi.orden,p.estado,docente.asignadaPorDocente
         ORDER BY mi.mundo_id,mi.orden`,
        [actor.id, actor.id, actor.id],
      );
      const result = worlds.map((world) => ({
        id: String(world.id),
        codigo: String(world.codigo),
        nombre: String(world.nombre),
        orden: Number(world.orden),
        estado: String(world.estado),
        misiones: missions
          .filter((mission) => String(mission.mundoId) === String(world.id))
          .map((mission) => ({
            id: String(mission.id),
            titulo: String(mission.titulo),
            orden: Number(mission.orden),
            estado: String(mission.estado ?? 'PENDIENTE'),
            asignadaPorDocente: Number(mission.asignadaPorDocente) === 1,
            totalLecturas: Number(mission.totalLecturas),
            lecturasCompletadas: Number(mission.lecturasCompletadas),
          })),
      }));
      await c.commit();
      return { mundos: result };
    } catch (error) {
      await c.rollback();
      throw error;
    } finally {
      c.release();
    }
  }
}
