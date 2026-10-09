import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../platform/database/database.module';
import { SchoolIdentityQueries } from './application/ports/identity-queries';
import { MysqlSchoolIdentityQueries } from './infrastructure/adapters/identity-queries';

@Module({
  imports: [DatabaseModule],
  providers: [{ provide: SchoolIdentityQueries, useClass: MysqlSchoolIdentityQueries }],
  exports: [SchoolIdentityQueries],
})
export class EscuelaModule {}
