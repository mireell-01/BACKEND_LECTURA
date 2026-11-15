import {
  BadRequestException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
  ServiceUnavailableException,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { Response } from 'express';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { DatabaseService } from '../../platform/database/database.service';
import { Actor } from '../iam/domain/entities/identity';
import { CurrentActor, IamAuthGuard } from '../iam/interface/http/guards/iam-auth.guard';
import { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { segmentStory } from './domain/story-segmentation';

const storage = resolve(process.cwd(), 'storage', 'library');
const range = (age: number) => (age <= 7 ? 'R1' : age <= 9 ? 'R2' : 'R3');
const uuid = () => randomUUID();
const isEditor = (actor: Actor) =>
  actor.tipo === 'ADULTO' &&
  actor.mfaVerificada &&
  actor.roles.some((r) => ['EDITOR', 'ADMIN_PLATAFORMA'].includes(r));
const isReviewer = (actor: Actor) =>
  actor.tipo === 'ADULTO' &&
  actor.mfaVerificada &&
  actor.roles.some((r) => ['REVISOR', 'ADMIN_PLATAFORMA'].includes(r));

@Controller('biblioteca')
export class BibliotecaController {
  constructor(private readonly db: DatabaseService) {}
  private metadataCapability?: Promise<boolean>;
  private valuesCapability?: Promise<boolean>;

  private supportsCatalogMigration(): Promise<boolean> {
    this.metadataCapability ??= this.db.pool
      .query<RowDataPacket[]>(
        `SELECT COUNT(*) AS total FROM information_schema.columns WHERE table_schema=DATABASE() AND
       ((table_name='contenido_version_lectura' AND column_name='autor_credito') OR (table_name='contenido_recurso' AND column_name='uso'))`,
      )
      .then(([rows]) => Number(rows[0]?.total) === 2);
    return this.metadataCapability;
  }

  /** Si existe la tabla de valores (migración 011), el catálogo muestra el valor de cada cuento. */
  private supportsValues(): Promise<boolean> {
    this.valuesCapability ??= this.db.pool
      .query<RowDataPacket[]>(
        `SELECT COUNT(*) AS total FROM information_schema.tables
         WHERE table_schema=DATABASE() AND table_name='contenido_valor_lectura'`,
      )
      .then(([rows]) => Number(rows[0]?.total) === 1);
    return this.valuesCapability;
  }

  @Get()
  async list(
    @Query('edad') edad?: string,
    @Query('dificultad') dificultad?: string,
    @Query('tema') tema?: string,
    @Query('tipo') tipo?: string,
    @Query('habilidad') habilidad?: string,
    @Query('cursor') cursor?: string,
  ) {
    const age = edad === undefined ? undefined : Number(edad);
    const difficulty = dificultad === undefined ? undefined : Number(dificultad);
    if (age !== undefined && (!Number.isInteger(age) || age < 6 || age > 12))
      throw new BadRequestException('edad debe estar entre 6 y 12');
    if (
      difficulty !== undefined &&
      (!Number.isInteger(difficulty) || difficulty < 1 || difficulty > 5)
    )
      throw new BadRequestException('dificultad debe estar entre 1 y 5');
    if (cursor !== undefined && !/^[0-9a-f-]{36}$/i.test(cursor))
      throw new BadRequestException('cursor inválido');
    const where = ["v.estado='PUBLICADO'"];
    const params: unknown[] = [];
    if (age !== undefined) {
      where.push('v.rango_edad=?');
      params.push(range(age));
    }
    if (difficulty !== undefined) {
      where.push('v.dificultad=?');
      params.push(difficulty);
    }
    if (tema) {
      where.push('v.tematica LIKE ?');
      params.push(`%${tema.slice(0, 80)}%`);
    }
    if (tipo) {
      where.push('v.tipo_texto=?');
      params.push(tipo.slice(0, 30));
    }
    if (habilidad) {
      where.push(
        'EXISTS (SELECT 1 FROM contenido_version_habilidad h WHERE h.version_id=v.id AND h.habilidad=?)',
      );
      params.push(habilidad.slice(0, 3));
    }
    if (cursor) {
      where.push('v.id>?');
      params.push(cursor);
    }
    const hasMetadata = await this.supportsCatalogMigration();
    const authorColumn = hasMetadata ? 'v.autor_credito' : "'Equipo LectoAventura'";
    const coverFilter = hasMetadata ? " AND r.uso='PORTADA'" : '';
    const values = (await this.supportsValues())
      ? `(SELECT vl.valor FROM contenido_valor_lectura vl WHERE vl.lectura_id=v.lectura_id) AS valor,
       (SELECT vl.emoji FROM contenido_valor_lectura vl WHERE vl.lectura_id=v.lectura_id) AS valorEmoji,`
      : 'NULL AS valor,NULL AS valorEmoji,';
    const [rows] = await this.db.pool.query<RowDataPacket[]>(
      `SELECT v.id AS versionId,v.lectura_id AS id,v.titulo,${authorColumn} AS autor,v.rango_edad AS rangoEdad,v.dificultad,v.tematica,v.tipo_texto AS tipoTexto,${values}
       (SELECT r.uri FROM contenido_recurso r WHERE r.version_id=v.id AND r.tipo='IMAGEN'${coverFilter} ORDER BY r.id LIMIT 1) AS portada
       FROM contenido_version_lectura v WHERE ${where.join(' AND ')} ORDER BY v.id LIMIT 101`,
      params,
    );
    const cuentos = rows.slice(0, 100);
    return {
      cuentos,
      siguienteCursor: rows.length > 100 ? (cuentos[cuentos.length - 1]?.versionId ?? null) : null,
    };
  }

  @Get('admin')
  async admin(@Res() response: Response) {
    response
      .type('html')
      .send(await readFile(resolve(process.cwd(), 'assets', 'biblioteca-admin.html'), 'utf8'));
  }

  @Get('admin/misiones')
  @UseGuards(IamAuthGuard)
  async missions(@CurrentActor() actor: Actor) {
    requireRole(isEditor(actor));
    const [rows] = await this.db.pool.query<RowDataPacket[]>(
      'SELECT mi.id,mi.titulo,m.nombre AS mundo FROM aventura_mision mi JOIN aventura_mundo m ON m.id=mi.mundo_id ORDER BY m.orden,mi.orden LIMIT 200',
    );
    return { misiones: rows };
  }

  @Get('admin/catalogo-misiones')
  @UseGuards(IamAuthGuard)
  async missionCatalog(@CurrentActor() actor: Actor) {
    requireRole(isEditor(actor));
    const [worlds] = await this.db.pool.query<RowDataPacket[]>(
      `SELECT m.id,m.codigo,m.nombre,m.orden,COUNT(mi.id) AS totalMisiones,
       COALESCE((SELECT CAST(valor AS UNSIGNED) FROM gamificacion_parametro
         WHERE codigo='MIN_MISIONES_MUNDO'),3) AS minimoMisiones
       FROM aventura_mundo m LEFT JOIN aventura_mision mi ON mi.mundo_id=m.id
       GROUP BY m.id,m.codigo,m.nombre,m.orden ORDER BY m.orden`,
    );
    const [missions] = await this.db.pool.query<RowDataPacket[]>(
      `SELECT mi.id,mi.mundo_id AS mundoId,m.nombre AS mundo,mi.titulo,mi.orden,
       COUNT(DISTINCT ml.lectura_id) AS totalLecturas,
       GROUP_CONCAT(DISTINCT v.titulo ORDER BY v.titulo SEPARATOR ' · ') AS lecturas
       FROM aventura_mision mi JOIN aventura_mundo m ON m.id=mi.mundo_id
       LEFT JOIN aventura_mision_lectura ml ON ml.mision_id=mi.id
       LEFT JOIN contenido_lectura l ON l.id=ml.lectura_id
       LEFT JOIN contenido_version_lectura v ON v.lectura_id=l.id AND v.estado='PUBLICADO'
       GROUP BY mi.id,mi.mundo_id,m.nombre,mi.titulo,mi.orden ORDER BY mi.mundo_id,mi.orden`,
    );
    const [readings] = await this.db.pool.query<RowDataPacket[]>(
      `SELECT l.id AS lecturaId,v.titulo,v.rango_edad AS rangoEdad,
       COUNT(DISTINCT i.id) AS preguntas,
       GROUP_CONCAT(DISTINCT i.habilidad ORDER BY i.habilidad) AS habilidades
       FROM contenido_lectura l
       JOIN contenido_version_lectura v ON v.lectura_id=l.id AND v.estado='PUBLICADO'
       JOIN contenido_item i ON i.version_id=v.id
       WHERE v.numero=(SELECT MAX(v2.numero) FROM contenido_version_lectura v2
         WHERE v2.lectura_id=l.id AND v2.estado='PUBLICADO')
       GROUP BY l.id,v.id,v.titulo,v.rango_edad ORDER BY v.titulo LIMIT 500`,
    );
    return { mundos: worlds, misiones: missions, lecturas: readings };
  }

  @Post('admin/misiones')
  @UseGuards(IamAuthGuard)
  async createMission(@CurrentActor() actor: Actor, @Body() body: CreateMissionInput) {
    requireRole(isEditor(actor));
    if (
      !body ||
      typeof body.titulo !== 'string' ||
      body.titulo.trim().length < 3 ||
      body.titulo.trim().length > 160 ||
      typeof body.mundoId !== 'string' ||
      !/^[0-9a-f-]{36}$/i.test(body.mundoId) ||
      (body.lecturaIds !== undefined &&
        (!Array.isArray(body.lecturaIds) ||
          body.lecturaIds.length > 20 ||
          body.lecturaIds.some((id) => typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id)) ||
          new Set(body.lecturaIds).size !== body.lecturaIds.length))
    )
      throw new BadRequestException(
        'Indica mundo, título y hasta 20 cuentos publicados distintos.',
      );

    const connection = await this.db.pool.getConnection();
    const missionId = uuid();
    try {
      await connection.beginTransaction();
      const [world] = await connection.query<RowDataPacket[]>(
        'SELECT id FROM aventura_mundo WHERE id=? FOR UPDATE',
        [body.mundoId],
      );
      if (!world[0]) throw new NotFoundException('Mundo de aventura no encontrado.');
      const [next] = await connection.query<RowDataPacket[]>(
        'SELECT COALESCE(MAX(orden),0)+1 AS orden FROM aventura_mision WHERE mundo_id=?',
        [body.mundoId],
      );
      await connection.query(
        'INSERT INTO aventura_mision(id,mundo_id,titulo,orden) VALUES (?,?,?,?)',
        [missionId, body.mundoId, body.titulo.trim(), next[0]!.orden],
      );
      for (const [index, readingId] of (body.lecturaIds ?? []).entries()) {
        await this.requireMissionReading(connection, missionId, readingId);
        await connection.query(
          'INSERT INTO aventura_mision_lectura(mision_id,lectura_id,orden) VALUES (?,?,?)',
          [missionId, readingId, index + 1],
        );
      }
      await connection.commit();
      return { id: missionId, mundoId: body.mundoId, titulo: body.titulo.trim() };
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  @Post('admin/misiones/:missionId/lecturas')
  @UseGuards(IamAuthGuard)
  async addMissionReading(
    @CurrentActor() actor: Actor,
    @Param('missionId', new ParseUUIDPipe()) missionId: string,
    @Body() body: { lecturaId?: string },
  ) {
    requireRole(isEditor(actor));
    if (typeof body?.lecturaId !== 'string' || !/^[0-9a-f-]{36}$/i.test(body.lecturaId))
      throw new BadRequestException('Selecciona un cuento publicado.');
    const connection = await this.db.pool.getConnection();
    try {
      await connection.beginTransaction();
      const [mission] = await connection.query<RowDataPacket[]>(
        'SELECT id FROM aventura_mision WHERE id=? FOR UPDATE',
        [missionId],
      );
      if (!mission[0]) throw new NotFoundException('Misión de aventura no encontrada.');
      await this.requireMissionReading(connection, missionId, body.lecturaId);
      const [existing] = await connection.query<RowDataPacket[]>(
        'SELECT orden FROM aventura_mision_lectura WHERE mision_id=? AND lectura_id=? FOR UPDATE',
        [missionId, body.lecturaId],
      );
      if (existing[0]) {
        await connection.commit();
        return { missionId, lecturaId: body.lecturaId, agregado: false };
      }
      const [next] = await connection.query<RowDataPacket[]>(
        'SELECT COALESCE(MAX(orden),0)+1 AS orden FROM aventura_mision_lectura WHERE mision_id=?',
        [missionId],
      );
      await connection.query(
        'INSERT INTO aventura_mision_lectura(mision_id,lectura_id,orden) VALUES (?,?,?)',
        [missionId, body.lecturaId, next[0]!.orden],
      );
      await connection.commit();
      return { missionId, lecturaId: body.lecturaId, agregado: true };
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  @Get(':versionId')
  async detail(@Param('versionId') versionId: string) {
    const hasMetadata = await this.supportsCatalogMigration();
    const authorColumn = hasMetadata ? 'autor_credito' : "'Equipo LectoAventura'";
    const usageColumn = hasMetadata ? 'uso' : "'ILUSTRACION'";
    const [versions] = await this.db.pool.query<RowDataPacket[]>(
      `SELECT id AS versionId,lectura_id AS id,titulo,${authorColumn} AS autor,rango_edad AS rangoEdad,dificultad,tematica,tipo_texto AS tipoTexto
       FROM contenido_version_lectura WHERE id=? AND estado='PUBLICADO'`,
      [versionId],
    );
    if (!versions[0]) throw new NotFoundException('Cuento no encontrado');
    const [sentences] = await this.db.pool.query<RowDataPacket[]>(
      'SELECT parrafo,orden,texto FROM contenido_oracion WHERE version_id=? ORDER BY parrafo,orden',
      [versionId],
    );
    const paragraphMap = new Map<number, string[]>();
    for (const sentence of sentences) {
      const paragraph = Number(sentence.parrafo);
      const content = paragraphMap.get(paragraph) ?? [];
      content.push(sentence.texto as string);
      paragraphMap.set(paragraph, content);
    }
    const [images] = await this.db.pool.query<RowDataPacket[]>(
      `SELECT uri AS url,texto_alternativo AS textoAlternativo,${usageColumn} AS uso FROM contenido_recurso WHERE version_id=? AND tipo='IMAGEN' ORDER BY id`,
      [versionId],
    );
    return {
      ...versions[0],
      parrafos: [...paragraphMap.values()].map((paragraph) => paragraph.join(' ')),
      imagenes: images,
    };
  }

  @Get('imagenes/:file')
  async image(@Param('file') file: string, @Res() response: Response) {
    if (!/^[0-9a-f-]{36}\.webp$/i.test(file)) throw new NotFoundException();
    const uri = `/biblioteca/imagenes/${file}`;
    const [rows] = await this.db.pool.query<RowDataPacket[]>(
      `SELECT r.id FROM contenido_recurso r JOIN contenido_version_lectura v ON v.id=r.version_id WHERE r.uri=? AND r.tipo='IMAGEN' AND v.estado='PUBLICADO' LIMIT 1`,
      [uri],
    );
    if (!rows.length) throw new NotFoundException();
    try {
      response.setHeader('Content-Type', 'image/webp');
      response.setHeader('Cache-Control', 'public, max-age=3600');
      response.send(await readFile(join(storage, file)));
    } catch {
      throw new NotFoundException();
    }
  }

  @Post('admin/borradores')
  @UseGuards(IamAuthGuard)
  async draft(@CurrentActor() actor: Actor, @Body() body: DraftInput) {
    requireRole(isEditor(actor));
    await this.requireCatalogMigration();
    if (
      !body ||
      typeof body.titulo !== 'string' ||
      body.titulo.trim().length < 3 ||
      body.titulo.length > 160 ||
      typeof body.autor !== 'string' ||
      body.autor.trim().length < 2 ||
      body.autor.length > 160 ||
      !['R1', 'R2', 'R3'].includes(body.rangoEdad) ||
      !Number.isInteger(body.dificultad) ||
      body.dificultad < 1 ||
      body.dificultad > 5 ||
      typeof body.tematica !== 'string' ||
      body.tematica.length > 80 ||
      !Array.isArray(body.parrafos) ||
      !body.parrafos.length ||
      body.parrafos.length > 100 ||
      body.parrafos.some((p) => typeof p !== 'string' || !p.trim() || p.length > 5000) ||
      typeof body.licencia !== 'string' ||
      !body.licencia.trim() ||
      body.licencia.length > 255
    )
      throw new BadRequestException(
        'Revisa título, autor, edad, dificultad, temática, licencia y párrafos.',
      );
    let sentences: ReturnType<typeof segmentStory>;
    try {
      sentences = segmentStory(body.parrafos);
    } catch {
      throw new BadRequestException('El cuento debe tener entre 1 y 400 oraciones.');
    }
    const type = body.tipoTexto || 'CUENTO';
    const [adult] = await this.db.pool.query<RowDataPacket[]>(
      "SELECT id FROM iam_cuenta_adulta WHERE id=? AND estado='ACTIVA'",
      [actor.id],
    );
    if (!adult.length) throw new UnauthorizedException();
    const [types] = await this.db.pool.query<RowDataPacket[]>(
      'SELECT codigo FROM contenido_tipo_texto WHERE codigo=?',
      [type],
    );
    if (!types.length) throw new BadRequestException('Tipo de texto inválido.');
    const skill = body.habilidad || 'LIT';
    const [skills] = await this.db.pool.query<RowDataPacket[]>(
      'SELECT codigo FROM contenido_habilidad WHERE codigo=?',
      [skill],
    );
    if (!skills.length) throw new BadRequestException('Habilidad objetivo inválida.');
    if (body.misionId) {
      if (!/^[0-9a-f-]{36}$/i.test(body.misionId))
        throw new BadRequestException('Misión inválida.');
      const [missions] = await this.db.pool.query<RowDataPacket[]>(
        'SELECT id FROM aventura_mision WHERE id=?',
        [body.misionId],
      );
      if (!missions.length) throw new BadRequestException('La misión seleccionada ya no existe.');
    }
    const connection = await this.db.pool.getConnection();
    const readingId = uuid(),
      versionId = uuid();
    try {
      await connection.beginTransaction();
      await connection.query('INSERT INTO contenido_lectura (id,autor_id) VALUES (?,?)', [
        readingId,
        actor.id,
      ]);
      await connection.query(
        `INSERT INTO contenido_version_lectura (id,lectura_id,numero,autor_id,titulo,autor_credito,rango_edad,dificultad,tematica,tipo_texto,licencia,estado)
        VALUES (?,?,1,?,?,?,?,?,?,?,?,'BORRADOR')`,
        [
          versionId,
          readingId,
          actor.id,
          body.titulo.trim(),
          body.autor.trim(),
          body.rangoEdad,
          body.dificultad,
          body.tematica.trim(),
          type,
          body.licencia.trim(),
        ],
      );
      await connection.query(
        'INSERT INTO contenido_version_habilidad (version_id,habilidad) VALUES (?,?)',
        [versionId, skill],
      );
      for (const sentence of sentences)
        await connection.query(
          'INSERT INTO contenido_oracion (id,version_id,orden,parrafo,texto) VALUES (?,?,?,?,?)',
          [uuid(), versionId, sentence.orden, sentence.parrafo, sentence.texto],
        );
      await connection.query(
        `INSERT INTO contenido_actividad (id,version_id,momento,tipo,orden,instrucciones) VALUES (?,?, 'DESPUES','PREDICCION',1,'Conversen sobre qué aprendió el personaje.')`,
        [uuid(), versionId],
      );
      if (body.misionId) {
        const [next] = await connection.query<RowDataPacket[]>(
          'SELECT COALESCE(MAX(orden),0)+1 AS orden FROM aventura_mision_lectura WHERE mision_id=?',
          [body.misionId],
        );
        await connection.query(
          'INSERT INTO aventura_mision_lectura (mision_id,lectura_id,orden) VALUES (?,?,?)',
          [body.misionId, readingId, next[0]!.orden],
        );
      }
      if (body.imagen) await this.saveImage(connection, versionId, body.imagen, 'PORTADA');
      await connection.commit();
      return { id: readingId, versionId, estado: 'BORRADOR' };
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  @Post('admin/:versionId/revision')
  @UseGuards(IamAuthGuard)
  async submit(@CurrentActor() actor: Actor, @Param('versionId') id: string) {
    requireRole(isEditor(actor));
    await this.requireCatalogMigration();
    const [result] = await this.db.pool.execute(
      "UPDATE contenido_version_lectura SET estado='EN_REVISION' WHERE id=? AND autor_id=? AND estado='BORRADOR'",
      [id, actor.id],
    );
    if (!(result as { affectedRows: number }).affectedRows)
      throw new BadRequestException('No existe el borrador o no te pertenece.');
    return { versionId: id, estado: 'EN_REVISION' };
  }

  @Post('admin/:versionId/publicar')
  @UseGuards(IamAuthGuard)
  async publish(@CurrentActor() actor: Actor, @Param('versionId') id: string) {
    requireRole(isReviewer(actor));
    await this.requireCatalogMigration();
    const [result] = await this.db.pool.execute(
      "UPDATE contenido_version_lectura SET estado='PUBLICADO',revisor_id=? WHERE id=? AND estado='EN_REVISION' AND autor_id<>?",
      [actor.id, id, actor.id],
    );
    if (!(result as { affectedRows: number }).affectedRows)
      throw new BadRequestException(
        'Publicación rechazada: se requiere revisión independiente y cumplir reglas editoriales.',
      );
    return { versionId: id, estado: 'PUBLICADO' };
  }

  @Post('admin/:versionId/ilustraciones')
  @UseGuards(IamAuthGuard)
  async illustration(
    @CurrentActor() actor: Actor,
    @Param('versionId') id: string,
    @Body() body: ImageInput,
  ) {
    requireRole(isEditor(actor));
    await this.requireCatalogMigration();
    const [versions] = await this.db.pool.query<RowDataPacket[]>(
      "SELECT id FROM contenido_version_lectura WHERE id=? AND autor_id=? AND estado='BORRADOR'",
      [id, actor.id],
    );
    if (!versions.length) throw new NotFoundException('Borrador no encontrado.');
    const connection = await this.db.pool.getConnection();
    try {
      await connection.beginTransaction();
      const uri = await this.saveImage(connection, id, body, 'ILUSTRACION');
      await connection.commit();
      return { url: uri };
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  private async saveImage(
    connection: import('mysql2/promise').PoolConnection,
    versionId: string,
    image: ImageInput,
    uso: 'PORTADA' | 'ILUSTRACION',
  ) {
    if (
      !image ||
      typeof image.base64 !== 'string' ||
      typeof image.textoAlternativo !== 'string' ||
      !image.textoAlternativo.trim() ||
      image.textoAlternativo.length > 500 ||
      image.base64.length > 280000
    )
      throw new BadRequestException('Imagen inválida o texto alternativo faltante.');
    const bytes = Buffer.from(image.base64.replace(/^data:image\/webp;base64,/i, ''), 'base64');
    if (
      !bytes.length ||
      bytes.length > 200000 ||
      !bytes.subarray(0, 4).equals(Buffer.from('RIFF')) ||
      bytes.subarray(8, 12).toString() !== 'WEBP'
    )
      throw new BadRequestException('Usa una imagen WebP de hasta 200 KB.');
    await mkdir(storage, { recursive: true });
    const file = `${uuid()}.webp`;
    await writeFile(join(storage, file), bytes, { flag: 'wx' });
    const uri = `/biblioteca/imagenes/${file}`;
    await connection.query(
      `INSERT INTO contenido_recurso (id,version_id,tipo,uso,uri,texto_alternativo,bytes,mime) VALUES (?,?,'IMAGEN',?,?,?,?,'image/webp')`,
      [uuid(), versionId, uso, uri, image.textoAlternativo.trim(), bytes.length],
    );
    return uri;
  }

  private async requireCatalogMigration(): Promise<void> {
    if (!(await this.supportsCatalogMigration()))
      throw new ServiceUnavailableException(
        'El esquema de Biblioteca aún no está habilitado en esta base de datos.',
      );
  }

  private async requireMissionReading(
    connection: PoolConnection,
    missionId: string,
    readingId: string,
  ): Promise<void> {
    const [rows] = await connection.query<RowDataPacket[]>(
      `SELECT l.id FROM aventura_mision mi
       JOIN aventura_mundo_habilidad mh ON mh.mundo_id=mi.mundo_id
       JOIN contenido_lectura l ON l.id=?
       JOIN contenido_version_lectura v ON v.lectura_id=l.id AND v.estado='PUBLICADO'
       JOIN contenido_item i ON i.version_id=v.id AND i.habilidad=mh.habilidad
       WHERE mi.id=? AND v.numero=(SELECT MAX(v2.numero) FROM contenido_version_lectura v2
         WHERE v2.lectura_id=l.id AND v2.estado='PUBLICADO')
       LIMIT 1`,
      [readingId, missionId],
    );
    if (!rows[0])
      throw new BadRequestException(
        'El cuento debe estar publicado, tener actividades y evaluar una habilidad de ese mundo.',
      );
  }
}

interface ImageInput {
  base64: string;
  textoAlternativo: string;
}
interface DraftInput {
  titulo: string;
  autor: string;
  rangoEdad: 'R1' | 'R2' | 'R3';
  dificultad: number;
  tematica: string;
  tipoTexto?: string;
  licencia: string;
  habilidad?: string;
  misionId?: string;
  parrafos: string[];
  imagen?: ImageInput;
}

interface CreateMissionInput {
  mundoId: string;
  titulo: string;
  lecturaIds?: string[];
}
function requireRole(ok: boolean): void {
  if (!ok) throw new UnauthorizedException('Se requiere cuenta editorial con MFA.');
}
