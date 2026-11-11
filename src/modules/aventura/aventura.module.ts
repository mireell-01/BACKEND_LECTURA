import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../platform/database/database.module';
import { IamModule } from '../iam/iam.module';
import { AventuraController } from './interface/aventura.controller';
import { AventuraService } from './aventura.service';

@Module({
  imports: [DatabaseModule, IamModule],
  controllers: [AventuraController],
  providers: [AventuraService],
  exports: [AventuraService],
})
export class AventuraModule {}
