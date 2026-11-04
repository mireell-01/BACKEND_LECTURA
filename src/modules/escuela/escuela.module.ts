import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../platform/database/database.module';
import { IamModule } from '../iam/iam.module';
import { ProgresoModule } from '../progreso/public-api';
import { EscuelaIdentityModule } from './identity.module';
import { SchoolService } from './school.service';
import { SchoolController } from './interface/school.controller';

@Module({
  imports: [DatabaseModule, IamModule, ProgresoModule, EscuelaIdentityModule],
  providers: [SchoolService],
  controllers: [SchoolController],
  exports: [EscuelaIdentityModule],
})
export class EscuelaModule {}
