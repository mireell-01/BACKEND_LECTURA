import { ForbiddenException, Injectable } from '@nestjs/common';
import { RowDataPacket } from 'mysql2/promise';
import { DatabaseService } from '../../platform/database/database.service';
import { Actor } from '../iam/domain/entities/identity';
import { MysqlProgress } from './infrastructure/mysql-progress';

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
      const perfiles = [];
      for (const student of students) {
        const id = String(student.id);
        await this.progress.synchronize(c, id);
        const profile = await this.progress.profile(c, id);
        perfiles.push({
          id,
          alias: String(student.alias),
          avatarCodigo: String(student.avatarCodigo),
          ...profile,
        });
      }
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
