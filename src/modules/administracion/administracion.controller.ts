import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Response } from 'express';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { DatabaseService } from '../../platform/database/database.service';
import { Actor } from '../iam/public-api';
import { CurrentActor, IamAuthGuard } from '../iam/public-api';
import { isPlatformAdministrator, normalizeInstitutionInput } from './domain/administration-policy';

interface CreateInstitutionInput {
  nombre?: string;
  codigoModular?: string | null;
}

function requirePlatformAdmin(actor: Actor): void {
  if (!isPlatformAdministrator(actor)) {
    throw new ForbiddenException('Se requiere una cuenta de administración con MFA verificado.');
  }
}

function isDuplicate(error: unknown): boolean {
  return (
    typeof error === 'object' && error !== null && 'code' in error && error.code === 'ER_DUP_ENTRY'
  );
}

@Controller('administracion')
export class AdministracionController {
  constructor(private readonly db: DatabaseService) {}

  @Get('escuela')
  async schoolAdminPage(@Res() response: Response) {
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('Referrer-Policy', 'no-referrer');
    response
      .type('html')
      .send(
        await readFile(resolve(process.cwd(), 'assets', 'administracion-escuela.html'), 'utf8'),
      );
  }

  @Get('escuela/instituciones')
  @UseGuards(IamAuthGuard)
  async institutions(@CurrentActor() actor: Actor) {
    requirePlatformAdmin(actor);
    const [rows] = await this.db.pool.query<RowDataPacket[]>(
      `SELECT i.id,i.nombre,i.codigo_modular AS codigoModular,i.estado,
       COUNT(d.docente_id) AS docentes
       FROM escuela_institucion i LEFT JOIN escuela_institucion_docente d
         ON d.institucion_id=i.id
       GROUP BY i.id,i.nombre,i.codigo_modular,i.estado
       ORDER BY i.estado,i.nombre LIMIT 500`,
    );
    return { instituciones: rows };
  }

  @Get('escuela/docentes-disponibles')
  @UseGuards(IamAuthGuard)
  async availableTeachers(@CurrentActor() actor: Actor) {
    requirePlatformAdmin(actor);
    const [rows] = await this.db.pool.query<RowDataPacket[]>(
      `SELECT a.id,a.nombre,a.email
       FROM iam_cuenta_adulta a
       JOIN iam_cuenta_rol r ON r.cuenta_id=a.id AND r.rol_codigo='DOCENTE'
       WHERE a.estado='ACTIVA' AND a.email_verificado_en IS NOT NULL
         AND NOT EXISTS(SELECT 1 FROM escuela_institucion_docente d WHERE d.docente_id=a.id)
       ORDER BY a.nombre,a.email LIMIT 500`,
    );
    return { docentes: rows };
  }

  @Post('escuela/instituciones')
  @UseGuards(IamAuthGuard)
  async createInstitution(@CurrentActor() actor: Actor, @Body() body: CreateInstitutionInput) {
    requirePlatformAdmin(actor);
    const institution = normalizeInstitutionInput(body);
    if (!institution) {
      throw new BadRequestException('Revisa el nombre y el código modular de la institución.');
    }

    const id = randomUUID();
    const connection = await this.db.pool.getConnection();
    try {
      await connection.beginTransaction();
      await connection.query(
        "INSERT INTO escuela_institucion(id,nombre,codigo_modular,estado) VALUES (?,?,?,'ACTIVA')",
        [id, institution.nombre, institution.codigoModular],
      );
      await this.audit(connection, actor, 'CREAR_INSTITUCION', 'ESCUELA_INSTITUCION', id, {
        codigoModular: institution.codigoModular,
      });
      await connection.commit();
      return {
        id,
        nombre: institution.nombre,
        codigoModular: institution.codigoModular,
        estado: 'ACTIVA',
      };
    } catch (error) {
      await connection.rollback();
      if (isDuplicate(error))
        throw new ConflictException('Ya existe una institución con ese código modular.');
      throw error;
    } finally {
      connection.release();
    }
  }

  @Post('escuela/instituciones/:institutionId/docentes/:teacherId')
  @UseGuards(IamAuthGuard)
  async linkTeacher(
    @CurrentActor() actor: Actor,
    @Param('institutionId', new ParseUUIDPipe()) institutionId: string,
    @Param('teacherId', new ParseUUIDPipe()) teacherId: string,
  ) {
    requirePlatformAdmin(actor);
    const connection = await this.db.pool.getConnection();
    try {
      await connection.beginTransaction();
      const [institutions] = await connection.query<RowDataPacket[]>(
        "SELECT id FROM escuela_institucion WHERE id=? AND estado='ACTIVA' FOR UPDATE",
        [institutionId],
      );
      if (!institutions[0])
        throw new BadRequestException('La institución no existe o está inactiva.');
      const [teachers] = await connection.query<RowDataPacket[]>(
        `SELECT a.id FROM iam_cuenta_adulta a
         JOIN iam_cuenta_rol r ON r.cuenta_id=a.id AND r.rol_codigo='DOCENTE'
         WHERE a.id=? AND a.estado='ACTIVA' AND a.email_verificado_en IS NOT NULL FOR UPDATE`,
        [teacherId],
      );
      if (!teachers[0])
        throw new BadRequestException(
          'La cuenta debe estar activa, verificada y tener rol docente.',
        );
      const [result] = await connection.execute(
        'INSERT IGNORE INTO escuela_institucion_docente(institucion_id,docente_id) VALUES (?,?)',
        [institutionId, teacherId],
      );
      const inserted = Number((result as { affectedRows?: number }).affectedRows ?? 0) > 0;
      if (inserted)
        await this.audit(
          connection,
          actor,
          'VINCULAR_DOCENTE',
          'ESCUELA_INSTITUCION',
          institutionId,
          { docenteId: teacherId },
        );
      await connection.commit();
      return {
        institucionId: institutionId,
        docenteId: teacherId,
        vinculado: true,
        nuevo: inserted,
      };
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  private async audit(
    connection: PoolConnection,
    actor: Actor,
    action: string,
    entity: string,
    entityId: string,
    metadata: Record<string, string | null>,
  ) {
    await connection.query(
      `INSERT INTO admin_auditoria(actor_id,actor_tipo,accion,entidad,entidad_id,metadatos)
       VALUES (?, 'ADULTO', ?, ?, ?, ?)`,
      [actor.id, action, entity, entityId, JSON.stringify(metadata)],
    );
  }
}
