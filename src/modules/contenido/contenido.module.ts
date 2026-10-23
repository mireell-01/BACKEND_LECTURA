import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../platform/database/database.module';
import { ContenidoController } from './contenido.controller';
import { BibliotecaController } from './biblioteca.controller';
import { IamModule } from '../iam/iam.module';

@Module({
  imports: [DatabaseModule, IamModule],
  controllers: [ContenidoController, BibliotecaController],
})
export class ContenidoModule {}
