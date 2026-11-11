import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../platform/database/database.module';
import { SchoolIdentityQueries } from './application/ports/identity-queries';
import { MysqlSchoolIdentityQueries } from './infrastructure/adapters/identity-queries';

/** Consultas mínimas de identidad sin depender de los controladores de gestión escolar. */
@Module({
  imports: [DatabaseModule],
  providers: [{ provide: SchoolIdentityQueries, useClass: MysqlSchoolIdentityQueries }],
  exports: [SchoolIdentityQueries],
})
export class EscuelaIdentityModule {}
