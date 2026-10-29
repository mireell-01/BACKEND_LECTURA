import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { randomUUID as uuid } from 'node:crypto';
import { RowDataPacket } from 'mysql2/promise';
import { DatabaseService } from '../../platform/database/database.service';
import { Actor } from '../iam/domain/entities/identity';
import { CurrentActor, IamAuthGuard } from '../iam/interface/http/guards/iam-auth.guard';
import { hintsRevealAnswer } from './domain/reading-rules';

interface Definition {
  momento: string;
  modalidad: string;
  habilidad: string;
  enunciado: string;
  instrucciones: string;
  explicacion: string;
  anclajeOrden?: number;
  parrafoPista?: number;
  opciones?: string[];
  correctas?: number[];
  ordenCorrecto?: number[];
  evidencias?: number[];
  pistas?: string[];
  defender?: boolean;
  justificaciones?: string[];
  justificacionCorrecta?: number;
}
function check(ok: unknown, message: string): asserts ok {
  if (!ok) throw new BadRequestException(message);
}
function validText(value: unknown, max = 1000) {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= max;
}
function indexes(value: unknown, count: number): value is number[] {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.every((x) => Number.isInteger(x) && x >= 0 && x < count) &&
    new Set(value).size === value.length
  );
}
@Controller('biblioteca/admin/:versionId/actividades')
@UseGuards(IamAuthGuard)
export class ReadingAuthoringController {
  constructor(private readonly db: DatabaseService) {}
  private editor(actor: Actor) {
    if (
      actor.tipo !== 'ADULTO' ||
      !actor.mfaVerificada ||
      !actor.roles.some((x) => ['EDITOR', 'ADMIN_PLATAFORMA'].includes(x))
    )
      throw new ForbiddenException('Se requiere editor con MFA.');
  }
  @Get()
  async layout(@CurrentActor() actor: Actor, @Param('versionId', ParseUUIDPipe) versionId: string) {
    this.editor(actor);
    const [v] = await this.db.pool.query<RowDataPacket[]>(
      "SELECT id FROM contenido_version_lectura WHERE id=? AND autor_id=? AND estado='BORRADOR'",
      [versionId, actor.id],
    );
    if (!v.length) throw new NotFoundException('Borrador no encontrado.');
    const [oraciones] = await this.db.pool.query<RowDataPacket[]>(
      'SELECT orden,parrafo,texto FROM contenido_oracion WHERE version_id=? ORDER BY orden',
      [versionId],
    );
    const [actividades] = await this.db.pool.query<RowDataPacket[]>(
      'SELECT i.enunciado,a.momento FROM contenido_item i JOIN contenido_actividad a ON a.id=i.actividad_id WHERE i.version_id=? ORDER BY a.orden,i.orden',
      [versionId],
    );
    return { oraciones, actividades };
  }
  @Post()
  async add(
    @CurrentActor() actor: Actor,
    @Param('versionId', ParseUUIDPipe) versionId: string,
    @Body() b: Definition,
  ) {
    this.editor(actor);
    check(b && ['ANTES', 'DURANTE', 'DESPUES'].includes(b.momento), 'Momento inválido.');
    check(
      ['SELECCION', 'ESCRITURA', 'ORDENAMIENTO', 'EVIDENCIA'].includes(b.modalidad),
      'Modalidad inválida.',
    );
    check(['LIT', 'INF', 'VOC', 'CRI', 'ARG'].includes(b.habilidad), 'Habilidad inválida.');
    check(
      validText(b.enunciado) && validText(b.instrucciones) && validText(b.explicacion, 2000),
      'Completa pregunta, instrucciones y explicación.',
    );
    if (b.defender !== undefined)
      check(typeof b.defender === 'boolean', 'Defender debe ser un valor booleano.');
    const objective = b.modalidad !== 'ESCRITURA';
    if (objective)
      check(
        Array.isArray(b.pistas) && b.pistas.length === 3 && b.pistas.every((x) => validText(x)),
        'Se requieren tres pistas progresivas.',
      );
    const optionMode = ['SELECCION', 'ORDENAMIENTO'].includes(b.modalidad);
    if (optionMode)
      check(
        Array.isArray(b.opciones) &&
          b.opciones.length >= 2 &&
          b.opciones.length <= 10 &&
          b.opciones.every((x) => validText(x)),
        'Agrega entre 2 y 10 opciones.',
      );
    if (b.modalidad === 'SELECCION')
      check(indexes(b.correctas, b.opciones!.length), 'Selecciona las opciones correctas.');
    if (b.modalidad === 'SELECCION')
      check(
        !hintsRevealAnswer(
          b.pistas!,
          b.correctas!.map((i) => b.opciones![i]!),
        ),
        'Una pista contiene una respuesta literal. Orienta al texto sin revelarla.',
      );
    if (b.modalidad === 'ORDENAMIENTO')
      check(
        indexes(b.ordenCorrecto, b.opciones!.length) &&
          b.ordenCorrecto.length === b.opciones!.length,
        'Define el orden de todas las opciones.',
      );
    if (b.modalidad === 'EVIDENCIA')
      check(
        Array.isArray(b.evidencias) &&
          b.evidencias.length > 0 &&
          b.evidencias.length <= 400 &&
          b.evidencias.every((x) => Number.isInteger(x) && x > 0) &&
          new Set(b.evidencias).size === b.evidencias.length,
        'Selecciona las oraciones de evidencia.',
      );
    check(
      b.momento !== 'ANTES' || b.modalidad !== 'EVIDENCIA',
      'La evidencia requiere que el estudiante haya visto el texto.',
    );
    const c = await this.db.pool.getConnection();
    try {
      await c.beginTransaction();
      const [versions] = await c.query<RowDataPacket[]>(
        "SELECT * FROM contenido_version_lectura WHERE id=? AND autor_id=? AND estado='BORRADOR' FOR UPDATE",
        [versionId, actor.id],
      );
      const v = versions[0];
      if (!v) throw new NotFoundException('Borrador no encontrado o ya enviado a revisión.');
      const [sentences] = await c.query<RowDataPacket[]>(
        'SELECT id,orden,parrafo FROM contenido_oracion WHERE version_id=?',
        [versionId],
      );
      const anchor = sentences.find((x) => Number(x.orden) === b.anclajeOrden);
      check(
        b.momento !== 'DURANTE' || anchor,
        'Selecciona un anclaje del texto para la pregunta intercalada.',
      );
      const hintParagraph =
        b.parrafoPista ?? (b.momento === 'DURANTE' ? Number(anchor?.parrafo) : undefined);
      if (objective && b.momento !== 'ANTES')
        check(
          Number.isInteger(hintParagraph) &&
            sentences.some(
              (s) =>
                Number(s.parrafo) === hintParagraph &&
                (b.momento !== 'DURANTE' || Number(s.orden) <= Number(anchor!.orden)),
            ),
          'Selecciona un párrafo de apoyo que ya sea visible para el estudiante.',
        );
      const evidence = (b.modalidad === 'EVIDENCIA' ? b.evidencias! : []).map((order) =>
        sentences.find((x) => Number(x.orden) === order),
      );
      check(
        evidence.every((x) => x),
        'La evidencia debe pertenecer al mismo cuento.',
      );
      if (b.momento === 'DURANTE')
        check(
          evidence.every((x) => Number(x!.orden) <= Number(anchor!.orden)),
          'La evidencia debe estar en el fragmento ya leído.',
        );
      if (b.defender && v.rango_edad === 'R1')
        check(
          Array.isArray(b.justificaciones) &&
            b.justificaciones.length >= 2 &&
            b.justificaciones.length <= 5 &&
            b.justificaciones.every((x) => validText(x, 500)) &&
            indexes([b.justificacionCorrecta], b.justificaciones.length),
          'En 6–7 años agrega justificaciones y selecciona la mejor.',
        );
      if (objective && b.defender && v.rango_edad === 'R1')
        check(
          !hintsRevealAnswer(b.pistas!, [b.justificaciones![b.justificacionCorrecta!]!]),
          'La pista no debe revelar la justificación correcta.',
        );
      const [count] = await c.query<RowDataPacket[]>(
        'SELECT COUNT(*) n FROM contenido_item WHERE version_id=?',
        [versionId],
      );
      check(Number(count[0]!.n) < 50, 'Una lectura admite hasta 50 preguntas.');
      const [order] = await c.query<RowDataPacket[]>(
        'SELECT COALESCE(MAX(orden),0)+1 n FROM contenido_actividad WHERE version_id=? AND momento=?',
        [versionId, b.momento],
      );
      const activity = uuid(),
        item = uuid();
      await c.query(
        'INSERT INTO contenido_actividad(id,version_id,momento,tipo,orden,oracion_anclaje_id,instrucciones) VALUES (?,?,?,?,?,?,?)',
        [
          activity,
          versionId,
          b.momento,
          b.defender ? 'DEFIENDE_RESPUESTA' : b.modalidad,
          order[0]!.n,
          b.momento === 'DURANTE' ? anchor!.id : null,
          b.instrucciones.trim(),
        ],
      );
      await c.query(
        'INSERT INTO contenido_item(id,actividad_id,version_id,habilidad,modalidad,dificultad,enunciado,explicacion_modelada,orden) VALUES (?,?,?,?,?,?,?,?,1)',
        [
          item,
          activity,
          versionId,
          b.habilidad,
          b.modalidad,
          v.dificultad,
          b.enunciado.trim(),
          b.explicacion.trim(),
        ],
      );
      const optionIds: string[] = [];
      for (const [i, text] of (optionMode ? b.opciones! : []).entries()) {
        const id = uuid();
        optionIds.push(id);
        await c.query(
          'INSERT INTO contenido_opcion_item(id,item_id,orden,texto) VALUES (?,?,?,?)',
          [id, item, i + 1, text.trim()],
        );
      }
      const key: Record<string, unknown> = {
        multiple: b.modalidad === 'SELECCION' && b.correctas!.length > 1,
      };
      if (objective && b.momento !== 'ANTES') key.parrafoPista = hintParagraph;
      if (b.modalidad === 'SELECCION') key.correctas = b.correctas!.map((i) => optionIds[i]);
      if (b.modalidad === 'ORDENAMIENTO') key.orden = b.ordenCorrecto!.map((i) => optionIds[i]);
      if (b.defender && v.rango_edad === 'R1') {
        const why = b.justificaciones!.map((texto) => ({ id: uuid(), texto }));
        key.justificaciones = why;
        key.justificacionCorrecta = why[b.justificacionCorrecta!]!.id;
      }
      if (optionMode || key.parrafoPista !== undefined || (b.defender && v.rango_edad === 'R1'))
        await c.query('INSERT INTO contenido_clave_item(item_id,clave) VALUES (?,?)', [
          item,
          JSON.stringify(key),
        ]);
      for (const sentence of evidence)
        await c.query(
          'INSERT INTO contenido_clave_evidencia(item_id,oracion_id,version_id) VALUES (?,?,?)',
          [item, sentence!.id, versionId],
        );
      if (objective)
        for (const [i, text] of b.pistas!.entries())
          await c.query('INSERT INTO contenido_pista(id,item_id,nivel,texto) VALUES (?,?,?,?)', [
            uuid(),
            item,
            i + 1,
            text.trim(),
          ]);
      await c.query(
        'INSERT IGNORE INTO contenido_version_habilidad(version_id,habilidad) VALUES (?,?)',
        [versionId, b.habilidad],
      );
      await c.commit();
      return { itemId: item, actividadId: activity, guardada: true };
    } catch (e) {
      await c.rollback();
      throw e;
    } finally {
      c.release();
    }
  }
}
