import { Controller, Get } from '@nestjs/common';
import { DatabaseService } from '../../platform/database/database.service';
import { RowDataPacket } from 'mysql2/promise';

interface ContentRow extends RowDataPacket {
  mundoId: string;
  mundoCodigo: string;
  mundoNombre: string;
  mundoOrden: number;
  misionId: string;
  misionTitulo: string;
  misionOrden: number;
  lecturaId: string;
  versionId: string;
  titulo: string;
  rangoEdad: string;
  dificultad: number;
  tipoTexto: string;
  tematica: string;
  ordenLectura: number;
}
interface SentenceRow extends RowDataPacket {
  versionId: string;
  oracionId: string;
  texto: string;
  parrafo: number;
  ordenOracion: number;
}
interface PublicReading {
  id: string;
  versionId: string;
  titulo: string;
  rangoEdad: string;
  dificultad: number;
  tipoTexto: string;
  tematica: string;
  parrafos: string[];
}
interface PublicMission {
  id: string;
  titulo: string;
  orden: number;
  lecturas: PublicReading[];
}
interface PublicWorld {
  id: string;
  codigo: string;
  nombre: string;
  orden: number;
  misiones: Map<string, PublicMission>;
}

@Controller('contenido')
export class ContenidoController {
  constructor(private readonly database: DatabaseService) {}

  @Get('aventura')
  async aventura() {
    const [worldRows] = await this.database.pool.query<RowDataPacket[]>(
      'SELECT id,codigo,nombre,orden FROM aventura_mundo ORDER BY orden',
    );
    const worlds = new Map<string, PublicWorld>(
      worldRows.map((world) => [
        world.id as string,
        {
          id: world.id as string,
          codigo: world.codigo as string,
          nombre: world.nombre as string,
          orden: world.orden as number,
          misiones: new Map<string, PublicMission>(),
        },
      ]),
    );
    const [rows] = await this.database.pool.query<ContentRow[]>(
      `SELECT m.id AS mundoId,m.codigo AS mundoCodigo,m.nombre AS mundoNombre,m.orden AS mundoOrden,
        mi.id AS misionId,mi.titulo AS misionTitulo,mi.orden AS misionOrden,
        v.lectura_id AS lecturaId,v.id AS versionId,v.titulo,v.rango_edad AS rangoEdad,
        v.dificultad,v.tipo_texto AS tipoTexto,v.tematica,ml.orden AS ordenLectura
       FROM aventura_mundo m
       JOIN aventura_mision mi ON mi.mundo_id=m.id
       JOIN aventura_mision_lectura ml ON ml.mision_id=mi.id
       JOIN contenido_lectura l ON l.id=ml.lectura_id
       JOIN contenido_version_lectura v ON v.lectura_id=l.id AND v.estado='PUBLICADO'
       ORDER BY m.orden,mi.orden,ml.orden,v.titulo LIMIT 500`,
    );
    if (!worlds.size) return { mundos: [] };
    if (!rows.length)
      return { mundos: [...worlds.values()].map((world) => ({ ...world, misiones: [] })) };
    const versions = [...new Set(rows.map((row) => row.versionId))];
    const placeholders = versions.map(() => '?').join(',');
    const [sentences] = await this.database.pool.query<SentenceRow[]>(
      `SELECT o.version_id AS versionId,o.id AS oracionId,o.texto,o.parrafo,o.orden AS ordenOracion
       FROM contenido_oracion o JOIN contenido_version_lectura v ON v.id=o.version_id AND v.estado='PUBLICADO'
       WHERE o.version_id IN (${placeholders}) ORDER BY o.version_id,o.parrafo,o.orden`,
      versions,
    );
    const textByVersion = new Map<string, Map<number, string[]>>();
    for (const sentence of sentences) {
      const paragraphs = textByVersion.get(sentence.versionId) ?? new Map<number, string[]>();
      const items = paragraphs.get(sentence.parrafo) ?? [];
      items.push(sentence.texto);
      paragraphs.set(sentence.parrafo, items);
      textByVersion.set(sentence.versionId, paragraphs);
    }
    for (const row of rows) {
      const world = worlds.get(row.mundoId);
      if (!world) continue;
      let mission = world.misiones.get(row.misionId);
      if (!mission) {
        mission = {
          id: row.misionId,
          titulo: row.misionTitulo,
          orden: row.misionOrden,
          lecturas: [],
        };
        world.misiones.set(row.misionId, mission);
      }
      if (!mission.lecturas.some((reading) => reading.versionId === row.versionId)) {
        const paragraphs = textByVersion.get(row.versionId);
        mission.lecturas.push({
          id: row.lecturaId,
          versionId: row.versionId,
          titulo: row.titulo,
          rangoEdad: row.rangoEdad,
          dificultad: row.dificultad,
          tipoTexto: row.tipoTexto,
          tematica: row.tematica,
          parrafos: paragraphs ? [...paragraphs.values()].map((items) => items.join(' ')) : [],
        });
      }
      worlds.set(row.mundoId, world);
    }
    return {
      mundos: [...worlds.values()].map((world) => ({
        ...world,
        misiones: [...world.misiones.values()],
      })),
    };
  }
}
