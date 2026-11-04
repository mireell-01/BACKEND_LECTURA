import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../platform/database/database.module';
import { IamModule } from '../iam/iam.module';
import { AdministracionController } from './administracion.controller';

@Module({
  imports: [DatabaseModule, IamModule],
  controllers: [AdministracionController],
})
export class AdministracionModule {}
