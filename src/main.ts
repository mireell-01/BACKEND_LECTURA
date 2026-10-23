import 'reflect-metadata';
import { Logger, ValidationPipe } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import { ProblemFilter } from './platform/http/problem.filter';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { Environment } from './config/environment';
import express from 'express';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { bodyParser: false });
  app.use(express.json({ limit: '400kb', strict: true }));
  app.use(express.urlencoded({ extended: false, limit: '20kb' }));
  const config = app.get(ConfigService<Environment, true>);
  const host = config.get('HOST', { infer: true });
  const port = config.get('PORT', { infer: true });
  const prefix = config.get('API_PREFIX', { infer: true });

  app.setGlobalPrefix(prefix);
  app.use(cookieParser());
  app.useGlobalPipes(
    new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }),
  );
  app.useGlobalFilters(new ProblemFilter());
  app.use(
    (
      _request: unknown,
      response: { setHeader(name: string, value: string): void },
      next: () => void,
    ) => {
      response.setHeader('Cache-Control', 'no-store');
      next();
    },
  );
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
