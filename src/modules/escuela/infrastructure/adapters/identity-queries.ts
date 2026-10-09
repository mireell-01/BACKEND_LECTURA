import { Injectable } from '@nestjs/common';
import { RowDataPacket } from 'mysql2/promise';
import { SchoolIdentityQueries } from '../../application/ports/identity-queries';
import { DatabaseService } from '../../../../platform/database/database.service';

@Injectable()
export class MysqlSchoolIdentityQueries extends SchoolIdentityQueries {
  constructor(private readonly database: DatabaseService) {
    super();
  }
  private async exists(sql: string, params: string[]): Promise<boolean> {
    const [rows] = await this.database.pool.execute<RowDataPacket[]>(sql, params);
    return rows.length > 0;
  }
  canAccessStudent(code: string, studentId: string): Promise<boolean> {
    return this.exists(
      "SELECT 1 FROM escuela_aula a JOIN escuela_matricula m ON m.aula_id=a.id WHERE a.codigo=? AND a.estado='ACTIVA' AND m.estudiante_id=? AND m.estado='ACTIVA'",
      [code, studentId],
    );
  }
  teacherCanManage(teacherId: string, studentId: string): Promise<boolean> {
    return this.exists(
      "SELECT 1 FROM escuela_aula a JOIN escuela_matricula m ON m.aula_id=a.id WHERE a.docente_id=? AND a.estado='ACTIVA' AND m.estudiante_id=? AND m.estado='ACTIVA'",
      [teacherId, studentId],
    );
  }
  teacherInInstitution(teacherId: string, institutionId: string): Promise<boolean> {
    return this.exists(
      "SELECT 1 FROM escuela_institucion_docente d JOIN escuela_institucion i ON i.id=d.institucion_id WHERE d.docente_id=? AND d.institucion_id=? AND i.estado='ACTIVA'",
      [teacherId, institutionId],
    );
  }
}
