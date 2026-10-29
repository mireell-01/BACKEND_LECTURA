import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../platform/database/database.module';
import { IamModule } from '../iam/iam.module';
import { LecturaController } from './lectura.controller';
import { ReadingService } from './reading.service';
import { ReadingAuthoringController } from './reading-authoring.controller';

@Module({
  imports: [DatabaseModule, IamModule],
  controllers: [LecturaController, ReadingAuthoringController],
  providers: [ReadingService],
})
export class LecturaModule {}
