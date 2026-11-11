import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../platform/database/database.module';
import { IamModule } from '../iam/iam.module';
import { LecturaController } from './lectura.controller';
import { ReadingService } from './reading.service';
import { ReadingAuthoringController } from './reading-authoring.controller';
import { ProgresoModule } from '../progreso/public-api';
import { AventuraModule } from '../aventura/public-api';
import { GamificacionModule } from '../gamificacion/public-api';

@Module({
  imports: [DatabaseModule, IamModule, ProgresoModule, AventuraModule, GamificacionModule],
  controllers: [LecturaController, ReadingAuthoringController],
  providers: [ReadingService],
})
export class LecturaModule {}
