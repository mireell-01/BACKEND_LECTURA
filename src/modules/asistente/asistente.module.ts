import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../platform/database/database.module';
import { IamModule } from '../iam/iam.module';
import { AsistenteService } from './asistente.service';
import {
  AsistenteActivacionController,
  AsistenteLecturaController,
} from './interface/asistente.controller';

@Module({
  imports: [DatabaseModule, IamModule],
  controllers: [AsistenteLecturaController, AsistenteActivacionController],
  providers: [AsistenteService],
})
export class AsistenteModule {}
