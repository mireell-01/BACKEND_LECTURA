import { Injectable, OnApplicationShutdown, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createPool, Pool } from 'mysql2/promise';
import { Environment } from '../../config/environment';

@Injectable()
export class DatabaseService implements OnModuleInit, OnApplicationShutdown {
  readonly pool: Pool;

  constructor(config: ConfigService<Environment, true>) {
    this.pool = createPool({
      host: config.get('DB_HOST', { infer: true }),
      port: config.get('DB_PORT', { infer: true }),
      database: config.get('DB_NAME', { infer: true }),
      user: config.get('DB_USER', { infer: true }),
      password: config.get('DB_PASSWORD', { infer: true }),
      timezone: 'Z',
      charset: 'utf8mb4',
      connectionLimit: 10,
      multipleStatements: false,
      enableKeepAlive: true,
    });
    this.pool.on('connection', (connection) => {
      connection.query("SET time_zone = '+00:00'");
    });
  }

  async onModuleInit(): Promise<void> {
    await this.pool.query('SELECT 1');
    // Falla de forma explícita si no se aplicó la migración, en lugar de fallar al iniciar sesión.
    await this.pool.query(
      'SELECT ultima_actividad_en, contexto, mfa_verificada, codigo_aula FROM iam_refresh_token LIMIT 0',
    );
  }

  async onApplicationShutdown(): Promise<void> {
    await this.pool.end();
  }
}
