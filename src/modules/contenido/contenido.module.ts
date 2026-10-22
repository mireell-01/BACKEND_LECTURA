import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../platform/database/database.module';
import { ContenidoController } from './contenido.controller';

@Module({ imports: [DatabaseModule], controllers: [ContenidoController] })
export class ContenidoModule {}
