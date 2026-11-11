import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../platform/database/database.module';
import { AventuraModule } from '../aventura/aventura.module';
import { IamModule } from '../iam/iam.module';
import { DiagnosticoController } from './interface/diagnostico.controller';
import { BancoDiagnosticoController } from './interface/banco-diagnostico.controller';
import { DiagnosticoService } from './diagnostico.service';

@Module({
  imports: [DatabaseModule, IamModule, AventuraModule],
  controllers: [DiagnosticoController, BancoDiagnosticoController],
  providers: [DiagnosticoService],
})
export class DiagnosticoModule {}
