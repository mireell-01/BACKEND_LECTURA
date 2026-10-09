import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { validateEnvironment } from './config/environment';
import { HealthModule } from './platform/health/health.module';
import { IamModule } from './modules/iam/iam.module';
import { EscuelaModule } from './modules/escuela/escuela.module';
import { ContenidoModule } from './modules/contenido/contenido.module';
import { AventuraModule } from './modules/aventura/aventura.module';
import { DiagnosticoModule } from './modules/diagnostico/diagnostico.module';
import { LecturaModule } from './modules/lectura/lectura.module';
import { ProgresoModule } from './modules/progreso/progreso.module';
import { GamificacionModule } from './modules/gamificacion/gamificacion.module';
import { AsistenteModule } from './modules/asistente/asistente.module';
import { AdministracionModule } from './modules/administracion/administracion.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, cache: true, validate: validateEnvironment }),
    ThrottlerModule.forRoot([{ ttl: 60000, limit: 60 }]),
    HealthModule,
    IamModule,
    EscuelaModule,
    ContenidoModule,
    AventuraModule,
    DiagnosticoModule,
    LecturaModule,
    ProgresoModule,
    GamificacionModule,
    AsistenteModule,
    AdministracionModule,
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
