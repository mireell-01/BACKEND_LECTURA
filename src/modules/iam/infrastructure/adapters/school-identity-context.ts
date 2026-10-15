import { Injectable } from '@nestjs/common';
import { SchoolIdentityContext } from '../../application/ports/iam.ports';
import { SchoolIdentityQueries } from '../../../escuela/public-api';

@Injectable()
export class MysqlSchoolIdentityContext extends SchoolIdentityContext {
  constructor(private readonly queries: SchoolIdentityQueries) {
    super();
  }
  canAccessStudent(code: string, studentId: string): Promise<boolean> {
    return this.queries.canAccessStudent(code, studentId);
  }
  classroom(code: string) {
    return this.queries.classroom(code);
  }
  teacherCanManage(teacherId: string, studentId: string): Promise<boolean> {
    return this.queries.teacherCanManage(teacherId, studentId);
  }
  teacherInInstitution(teacherId: string, institutionId: string): Promise<boolean> {
    return this.queries.teacherInInstitution(teacherId, institutionId);
  }
}
