import { ForbiddenException, Injectable } from '@nestjs/common';
import { RowDataPacket } from 'mysql2/promise';
import { DatabaseService } from '../../platform/database/database.service';
import { Actor } from '../iam/domain/entities/identity';
import { MysqlProgress } from './infrastructure/mysql-progress';
import type { Skill } from './domain/mastery';

const FAMILY_ADVICE: Record<Skill, string> = {
  LIT: 'Después de leer, busquen juntos una oración que cuente el dato más importante.',
  INF: 'Pregúntale qué cree que siente el personaje y qué detalle del cuento le dio esa idea.',
  VOC: 'Elijan una palabra nueva del cuento, conversen sobre su significado e inventen una frase.',
  CRI: 'Conversen sobre una decisión del personaje y qué otra opción habría podido elegir.',
  ARG: 'Pregúntale si está de acuerdo con una idea del cuento y anímale a explicar por qué.',
};

@Injectable()
export class ProgresoService {
  constructor(
    private readonly db: DatabaseService,
    private readonly progress: MysqlProgress,
  ) {}
  async profile(actor: Actor) {
    if (actor.tipo !== 'ESTUDIANTE')
      throw new ForbiddenException('Se requiere una sesión de estudiante.');
    const c = await this.db.pool.getConnection();
    try {
      await c.beginTransaction();
      await this.progress.synchronize(c, actor.id);
      const profile = await this.progress.profile(c, actor.id);
      const recomendaciones = await this.progress.recommendations(c, actor.id, profile.habilidades);
      await c.commit();
      return { ...profile, recomendaciones };
    } catch (error) {
      await c.rollback();
      throw error;
    } finally {
      c.release();
    }
  }

  /** El estudiante elige su avatar entre los permitidos; no se piden ni guardan fotos. */
  async changeAvatar(actor: Actor, avatarCodigo: string) {
    if (actor.tipo !== 'ESTUDIANTE')
      throw new ForbiddenException('Se requiere una sesión de estudiante.');
    await this.db.pool.query(
      "UPDATE iam_perfil_estudiante SET avatar_codigo=? WHERE id=? AND estado='ACTIVO'",
      [avatarCodigo, actor.id],
    );
    return { avatarCodigo };
  }

  async familyProfiles(actor: Actor) {
    if (actor.tipo !== 'ADULTO' || !actor.roles.includes('FAMILIAR'))
      throw new ForbiddenException('Se requiere una sesión familiar.');
    const c = await this.db.pool.getConnection();
    try {
      await c.beginTransaction();
      const [students] = await c.query<RowDataPacket[]>(
        `SELECT p.id,p.alias,p.avatar_codigo AS avatarCodigo
         FROM iam_perfil_estudiante p
         JOIN iam_consentimiento co ON co.id=p.consentimiento_id
           AND co.tipo='PARENTAL' AND co.revocado_en IS NULL
         WHERE p.estado='ACTIVO'
           AND (p.responsable_principal_id=? OR EXISTS (
             SELECT 1 FROM iam_vinculo_responsable vr
             WHERE vr.estudiante_id=p.id AND vr.cuenta_id=?
           ))
           AND EXISTS (
             SELECT 1 FROM iam_cuenta_adulta ca
             JOIN iam_cuenta_rol cr ON cr.cuenta_id=ca.id AND cr.rol_codigo='FAMILIAR'
             WHERE ca.id=? AND ca.estado='ACTIVA'
           )
         ORDER BY p.alias,p.id`,
        [actor.id, actor.id, actor.id],
      );
      const studentIds = students.map((student) => String(student.id));
      await this.progress.synchronizeMany(c, studentIds);
      const profiles = await this.progress.classroomProfiles(c, studentIds);
      const readingTimes = new Map<string, number>();
      if (studentIds.length) {
        const placeholders = studentIds.map(() => '?').join(',');
        const [rows] = await c.query<RowDataPacket[]>(
          `SELECT estudiante_id AS estudianteId,
           COALESCE(SUM(GREATEST(0,LEAST(3600,TIMESTAMPDIFF(
             SECOND,GREATEST(iniciada_en,DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 7 DAY)),finalizada_en
           )))),0) AS tiempoLectura7DiasSegundos
           FROM lectura_sesion_lectura
           WHERE estudiante_id IN (${placeholders}) AND estado='FINALIZADA'
           AND finalizada_en>=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 7 DAY)
           GROUP BY estudiante_id`,
          studentIds,
        );
        for (const row of rows) {
          readingTimes.set(String(row.estudianteId), Number(row.tiempoLectura7DiasSegundos));
        }
      }
      const perfiles = students.map((student) => {
        const id = String(student.id);
        const profile = profiles.get(id)!;
        const recomendacionesAcompanamiento = profile.habilidades
          .filter((skill) => skill.aReforzar)
          .map((skill) => ({
            codigo: skill.codigo,
            habilidad: skill.nombre,
            consejo: FAMILY_ADVICE[skill.codigo],
          }));
        return {
          id,
          alias: String(student.alias),
          avatarCodigo: String(student.avatarCodigo),
          ...profile,
          resumen: {
            ...profile.resumen,
            tiempoLectura7DiasSegundos: readingTimes.get(id) ?? 0,
          },
          recomendacionesAcompanamiento,
        };
      });
      await c.commit();
      return { perfiles };
    } catch (error) {
      await c.rollback();
      throw error;
    } finally {
      c.release();
    }
  }
}
