import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../platform/database/database.module';
import { IamModule } from '../iam/iam.module';
import { MysqlProgress } from './infrastructure/mysql-progress';
import { ProgresoService } from './progreso.service';
import { ProgresoController } from './interface/progreso.controller';

@Module({
  imports: [DatabaseModule, IamModule],
  providers: [MysqlProgress, ProgresoService],
  controllers: [ProgresoController],
  exports: [MysqlProgress],
})
export class ProgresoModule {}
