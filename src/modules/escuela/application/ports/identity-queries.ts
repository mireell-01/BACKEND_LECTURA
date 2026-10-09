// Fachada de consulta para IAM; la gestión de aulas se implementará en el módulo Escuela.
export abstract class SchoolIdentityQueries {
  abstract canAccessStudent(code: string, studentId: string): Promise<boolean>;
  abstract teacherCanManage(teacherId: string, studentId: string): Promise<boolean>;
  abstract teacherInInstitution(teacherId: string, institutionId: string): Promise<boolean>;
}
