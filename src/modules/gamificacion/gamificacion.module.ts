import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../platform/database/database.module';
import { IamModule } from '../iam/iam.module';
import { GamificacionController } from './interface/gamificacion.controller';
import { GamificacionService } from './gamificacion.service';

@Module({
  imports: [DatabaseModule, IamModule],
  controllers: [GamificacionController],
  providers: [GamificacionService],
  exports: [GamificacionService],
})
export class GamificacionModule {}
