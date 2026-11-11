import {
  BadRequestException,
  Controller,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { DatabaseService } from '../../../platform/database/database.service';
import { Actor } from '../../iam/domain/entities/identity';
import { CurrentActor, IamAuthGuard } from '../../iam/public-api';
import { SKILL_NAMES, SKILLS, Skill } from '../../progreso/domain/mastery';

type AgeRange = 'R1' | 'R2' | 'R3';
const RANGES: AgeRange[] = ['R1', 'R2', 'R3'];
const REQUIRED: Record<AgeRange, number> = { R1: 2, R2: 3, R3: 3 };

interface CandidateRow extends RowDataPacket {
  itemId: string;
  titulo: string;
  rangoEdad: AgeRange;
  habilidad: Skill;
  enunciado: string;
  instrucciones: string;
  clave: unknown;
  bancoId: string | null;
  activo: number | boolean | null;
}

interface OptionRow extends RowDataPacket {
  itemId: string;
  opcionId: string;
  texto: string;
}

function requireReviewer(actor: Actor): void {
  if (
    actor.tipo !== 'ADULTO' ||
    !actor.mfaVerificada ||
    !actor.roles.some((role) => role === 'REVISOR' || role === 'ADMIN_PLATAFORMA')
  ) {
    throw new ForbiddenException('Se requiere una cuenta revisora con MFA verificado.');
  }
}

function isRange(value: string | undefined): value is AgeRange {
  return RANGES.includes(value as AgeRange);
}

function parseKey(value: unknown): { multiple?: boolean; correctas?: unknown } | null {
  try {
    const parsed = typeof value === 'string' ? JSON.parse(value) : value;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as { multiple?: boolean; correctas?: unknown })
      : null;
  } catch {
    return null;
  }
}

function validSingleAnswer(keyValue: unknown, optionIds: string[]): boolean {
  const key = parseKey(keyValue);
  return (
    key?.multiple === false &&
    Array.isArray(key.correctas) &&
    key.correctas.length === 1 &&
    typeof key.correctas[0] === 'string' &&
    optionIds.includes(key.correctas[0])
  );
}

@Controller('diagnosticos/admin/banco')
@UseGuards(IamAuthGuard)
export class BancoDiagnosticoController {
  constructor(private readonly db: DatabaseService) {}

  @Get('estado')
  async estado(@CurrentActor() actor: Actor) {
    requireReviewer(actor);
    const [rows] = await this.db.pool.query<RowDataPacket[]>(
      `SELECT b.rango_edad AS rangoEdad,b.habilidad,COUNT(DISTINCT b.id) AS cantidad
       FROM diagnostico_banco_item b
       JOIN contenido_item i ON i.id=b.item_contenido_id AND i.habilidad=b.habilidad
       JOIN contenido_actividad a ON a.id=i.actividad_id AND a.version_id=i.version_id
       JOIN contenido_version_lectura v ON v.id=i.version_id AND v.estado='PUBLICADO'
       WHERE b.activo=TRUE AND v.rango_edad=b.rango_edad AND i.modalidad='SELECCION'
         AND a.tipo<>'DEFIENDE_RESPUESTA'
         AND EXISTS(SELECT 1 FROM contenido_clave_item k WHERE k.item_id=i.id)
         AND (SELECT COUNT(*) FROM contenido_opcion_item o WHERE o.item_id=i.id)>=2
       GROUP BY b.rango_edad,b.habilidad`,
    );
    const counts = new Map<string, number>(
      rows.map((row) => [`${row.rangoEdad}:${row.habilidad}`, Number(row.cantidad)]),
    );
    return {
      rangos: RANGES.map((rangoEdad) => ({
        rangoEdad,
        itemsPorHabilidad: REQUIRED[rangoEdad],
        habilidades: SKILLS.map((habilidad) => {
          const activos = counts.get(`${rangoEdad}:${habilidad}`) ?? 0;
          return {
            codigo: habilidad,
            nombre: SKILL_NAMES[habilidad],
            activos,
            necesarios: REQUIRED[rangoEdad],
            completo: activos >= REQUIRED[rangoEdad],
          };
        }),
      })),
    };
  }

  @Get('candidatos')
  async candidatos(@CurrentActor() actor: Actor, @Query('rango') rango?: string) {
    requireReviewer(actor);
    if (!isRange(rango)) throw new BadRequestException('El rango debe ser R1, R2 o R3.');

    const [rows] = await this.db.pool.query<CandidateRow[]>(
      `SELECT i.id AS itemId,v.titulo,v.rango_edad AS rangoEdad,i.habilidad,i.enunciado,
         a.instrucciones,k.clave,b.id AS bancoId,b.activo
       FROM contenido_item i
       JOIN contenido_actividad a ON a.id=i.actividad_id AND a.version_id=i.version_id
       JOIN contenido_version_lectura v ON v.id=i.version_id
       JOIN contenido_clave_item k ON k.item_id=i.id
       LEFT JOIN diagnostico_banco_item b
         ON b.item_contenido_id=i.id AND b.rango_edad=v.rango_edad
       WHERE v.estado='PUBLICADO' AND v.rango_edad=? AND v.autor_id<>?
         AND i.modalidad='SELECCION' AND a.tipo<>'DEFIENDE_RESPUESTA'
         AND (SELECT COUNT(*) FROM contenido_opcion_item o WHERE o.item_id=i.id)>=2
       ORDER BY v.titulo,i.orden LIMIT 100`,
      [rango, actor.id],
    );
    if (!rows.length) return { candidatos: [] };

    const placeholders = rows.map(() => '?').join(',');
    const [optionRows] = await this.db.pool.query<OptionRow[]>(
      `SELECT item_id AS itemId,id AS opcionId,texto FROM contenido_opcion_item
       WHERE item_id IN (${placeholders}) ORDER BY item_id,orden`,
      rows.map((row) => row.itemId),
    );
    const optionsByItem = new Map<string, OptionRow[]>();
    for (const option of optionRows) {
      const options = optionsByItem.get(option.itemId) ?? [];
      options.push(option);
      optionsByItem.set(option.itemId, options);
    }

    return {
      candidatos: rows
        .filter((row) =>
          validSingleAnswer(
            row.clave,
            (optionsByItem.get(row.itemId) ?? []).map((option) => option.opcionId),
          ),
        )
        .map((row) => ({
          itemId: row.itemId,
          titulo: row.titulo,
          rangoEdad: row.rangoEdad,
          habilidad: row.habilidad,
          enunciado: row.enunciado,
          instrucciones: row.instrucciones,
          opciones: (optionsByItem.get(row.itemId) ?? []).map((option) => ({
            id: option.opcionId,
            texto: option.texto,
          })),
          enBanco: row.bancoId !== null,
          activo: Boolean(row.activo),
        })),
    };
  }

  @Post('items/:itemId/activar')
  async activar(
    @CurrentActor() actor: Actor,
    @Param('itemId', new ParseUUIDPipe()) itemId: string,
  ) {
    requireReviewer(actor);
    const c = await this.db.pool.getConnection();
    try {
      await c.beginTransaction();
      const [rows] = await c.query<CandidateRow[]>(
        `SELECT i.id AS itemId,v.titulo,v.rango_edad AS rangoEdad,i.habilidad,i.enunciado,
           a.instrucciones,k.clave,b.id AS bancoId,b.activo
         FROM contenido_item i
         JOIN contenido_actividad a ON a.id=i.actividad_id AND a.version_id=i.version_id
         JOIN contenido_version_lectura v ON v.id=i.version_id
         JOIN contenido_clave_item k ON k.item_id=i.id
         LEFT JOIN diagnostico_banco_item b
           ON b.item_contenido_id=i.id AND b.rango_edad=v.rango_edad
         WHERE i.id=? AND v.estado='PUBLICADO' AND v.autor_id<>?
           AND i.modalidad='SELECCION' AND a.tipo<>'DEFIENDE_RESPUESTA'
           AND (SELECT COUNT(*) FROM contenido_opcion_item o WHERE o.item_id=i.id)>=2
         LIMIT 1 FOR UPDATE`,
        [itemId, actor.id],
      );
      const item = rows[0];
      if (!item) throw new NotFoundException('Pregunta publicada no disponible para revisión.');

      const [optionRows] = await c.query<OptionRow[]>(
        'SELECT item_id AS itemId,id AS opcionId,texto FROM contenido_opcion_item WHERE item_id=? ORDER BY orden',
        [itemId],
      );
      const optionIds = optionRows.map((option) => option.opcionId);
      if (!validSingleAnswer(item.clave, optionIds)) {
        throw new BadRequestException('La pregunta no tiene una clave de respuesta válida.');
      }

      await c.execute(
        `INSERT INTO diagnostico_banco_item(id,item_contenido_id,rango_edad,habilidad,activo)
         VALUES (?,?,?,?,TRUE)
         ON DUPLICATE KEY UPDATE habilidad=VALUES(habilidad),activo=TRUE`,
        [randomUUID(), item.itemId, item.rangoEdad, item.habilidad],
      );
      await c.commit();
      return {
        itemId: item.itemId,
        rangoEdad: item.rangoEdad,
        habilidad: item.habilidad,
        activo: true,
      };
    } catch (error) {
      await c.rollback();
      throw error;
    } finally {
      c.release();
    }
  }

  @Post('items/:itemId/desactivar')
  async desactivar(
    @CurrentActor() actor: Actor,
    @Param('itemId', new ParseUUIDPipe()) itemId: string,
  ) {
    requireReviewer(actor);
    const [result] = await this.db.pool.execute<ResultSetHeader>(
      `UPDATE diagnostico_banco_item b
       JOIN contenido_item i ON i.id=b.item_contenido_id
       JOIN contenido_version_lectura v ON v.id=i.version_id
       SET b.activo=FALSE
       WHERE i.id=? AND v.estado='PUBLICADO' AND v.autor_id<>?`,
      [itemId, actor.id],
    );
    if (result.affectedRows === 0) {
      const [existing] = await this.db.pool.query<RowDataPacket[]>(
        `SELECT b.id FROM diagnostico_banco_item b
         JOIN contenido_item i ON i.id=b.item_contenido_id
         JOIN contenido_version_lectura v ON v.id=i.version_id
         WHERE i.id=? AND v.estado='PUBLICADO' AND v.autor_id<>? LIMIT 1`,
        [itemId, actor.id],
      );
      if (!existing[0]) throw new NotFoundException('Pregunta diagnóstica no encontrada.');
    }
    return { itemId, activo: false };
  }
}
