import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { Environment } from './config/environment';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  const config = app.get(ConfigService<Environment, true>);
  const host = config.get('HOST', { infer: true });
  const port = config.get('PORT', { infer: true });
  const prefix = config.get('API_PREFIX', { infer: true });

  app.setGlobalPrefix(prefix);
  app.enableShutdownHooks();
  await app.listen(port, host);
  Logger.log(`Backend disponible en http://${host}:${port}/${prefix}`, 'Bootstrap');
}

void bootstrap().catch((error: unknown) => {
  Logger.error(
    error instanceof Error ? error.message : 'No se pudo iniciar el backend',
    'Bootstrap',
  );
  process.exitCode = 1;
});
