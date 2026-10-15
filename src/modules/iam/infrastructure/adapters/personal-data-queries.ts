import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { RowDataPacket } from 'mysql2/promise';
import { DatabaseService } from '../../../../platform/database/database.service';
import { Environment } from '../../../../config/environment';
import { PersonalDataQueries, DataRequestSummary } from '../../application/ports/personal-data';
import { IamError } from '../../domain/errors/iam-error';

@Injectable()
export class MysqlPersonalDataQueries extends PersonalDataQueries {
  constructor(
    private readonly database: DatabaseService,
    private readonly config: ConfigService<Environment, true>,
  ) {
    super();
  }
  private signature(id: string, format: string, expires: string) {
    return createHmac('sha256', this.config.get('JWT_SECRET', { infer: true }))
      .update(`lectura-export-v1:${id}:${format}:${expires}`)
      .digest('hex');
  }
  async list(accountId: string): Promise<DataRequestSummary[]> {
    const [rows] = await this.database.pool.execute<RowDataPacket[]>(
      'SELECT s.id,s.tipo,s.estado,s.creado_en AS creadoEn,e.vence_en AS venceEn FROM iam_solicitud_datos s LEFT JOIN iam_exportacion e ON e.solicitud_id=s.id AND e.vence_en>UTC_TIMESTAMP(6) WHERE s.solicitante_id=? ORDER BY s.creado_en DESC LIMIT 100',
      [accountId],
    );
    return rows.map((row) => {
      const id = String(row.id);
      const venceEn = row.venceEn as Date | null;
      const expires = venceEn ? String(Math.floor(venceEn.getTime() / 1000)) : '';
      const link = (format: string) =>
        `datos-personales/${id}/${format}?vence=${expires}&firma=${this.signature(id, format, expires)}`;
      return {
        id,
        tipo: String(row.tipo),
        estado: String(row.estado),
        creadoEn: row.creadoEn as Date,
        descargas: venceEn ? { json: link('json'), pdf: link('pdf'), venceEn } : null,
      };
    });
  }
  async download(
    id: string,
    format: string,
    expires: string,
    signature: string,
  ): Promise<Uint8Array> {
    const denied = () => new IamError('ENLACE_INVALIDO', 'El enlace no es válido o venció', 404);
    if (
      typeof expires !== 'string' ||
      typeof signature !== 'string' ||
      !['json', 'pdf'].includes(format) ||
      !/^\d{10}$/.test(expires) ||
      !/^[a-f0-9]{64}$/.test(signature)
    )
      throw denied();
    if (
      Number(expires) * 1000 <= Date.now() ||
      !timingSafeEqual(
        Buffer.from(signature, 'hex'),
        Buffer.from(this.signature(id, format, expires), 'hex'),
      )
    )
      throw denied();
    const [rows] = await this.database.pool.execute<RowDataPacket[]>(
      `SELECT ${format === 'json' ? 'json_datos' : 'pdf_datos'} AS datos FROM iam_exportacion WHERE solicitud_id=? AND vence_en>UTC_TIMESTAMP(6) AND FLOOR(UNIX_TIMESTAMP(vence_en))=?`,
      [id, Number(expires)],
    );
    if (!rows[0]) throw denied();
    return rows[0].datos as Buffer;
  }
}
