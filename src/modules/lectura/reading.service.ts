import { STUDENT_ITEM_SQL } from '../contenido/student-item-sql';
import { chooseAdaptiveItems, MAX_ITEMS_PER_SESSION } from './domain/adaptive-items';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { DatabaseService } from '../../platform/database/database.service';
import { Actor } from '../iam/domain/entities/identity';
import {
  AnswerKey,
  ReadingInputError,
  childText,
  evaluateAnswer,
  responseClosed,
  score,
} from './domain/reading-rules';
import { ReadingAnswerDto, StartReadingDto } from './interface/http/reading.dto';
import { MysqlProgress, Skill } from '../progreso/public-api';
import { AventuraService } from '../aventura/public-api';
import { GamificacionService } from '../gamificacion/public-api';

function json<T>(value: string | T): T {
  return typeof value === 'string' ? (JSON.parse(value) as T) : value;
}
function correct(value: unknown): boolean | null {
  return value === null ? null : Boolean(value);
}

@Injectable()
export class ReadingService {
  constructor(
    private readonly db: DatabaseService,
    private readonly progress: MysqlProgress,
    private readonly aventura: AventuraService,
    private readonly gamificacion: GamificacionService,
  ) {}
  private student(actor: Actor) {
    if (actor.tipo !== 'ESTUDIANTE')
      throw new ForbiddenException('Se requiere una sesión de estudiante.');
  }
  private async tx<T>(fn: (c: PoolConnection) => Promise<T>): Promise<T> {
    const c = await this.db.pool.getConnection();
    try {
      await c.beginTransaction();
      const result = await fn(c);
      await c.commit();
      return result;
    } catch (e) {
      await c.rollback();
      if (e instanceof ReadingInputError) throw new BadRequestException(e.message);
      throw e;
    } finally {
      c.release();
    }
  }
  private async owned(c: PoolConnection, actor: Actor, id: string) {
    this.student(actor);
    const [rows] = await c.query<RowDataPacket[]>(
      'SELECT * FROM lectura_sesion_lectura WHERE id=? AND estudiante_id=? FOR UPDATE',
      [id, actor.id],
    );
    if (!rows[0]) throw new NotFoundException('Lectura no encontrada.');
    const s = rows[0];
    if (
      ['INICIADA', 'EN_CURSO'].includes(s.estado as string) &&
      Date.now() - new Date(s.ultima_actividad_en as string).getTime() >= 7 * 86400000
    ) {
      await c.query("UPDATE lectura_sesion_lectura SET estado='ABANDONADA' WHERE id=?", [id]);
      s.estado = 'ABANDONADA';
    }
    return s;
  }
  private open(s: RowDataPacket) {
    if (!['INICIADA', 'EN_CURSO'].includes(s.estado as string))
      throw new ConflictException('Esta lectura ya está cerrada.');
  }
  /** Preguntas de la sesión: las elegidas para el nivel del niño o, si no hay elección guardada, todas. */
  private async items(c: PoolConnection, session: RowDataPacket) {
    const sessionId = String(session.id);
    const [items] = await c.query<RowDataPacket[]>(
      `SELECT i.*,a.momento,a.tipo,a.instrucciones,a.oracion_anclaje_id,o.orden AS anclajeOrden
      FROM contenido_item i JOIN contenido_actividad a ON a.id=i.actividad_id
      LEFT JOIN contenido_oracion o ON o.id=a.oracion_anclaje_id WHERE i.version_id=? AND ${STUDENT_ITEM_SQL}
      AND (NOT EXISTS (SELECT 1 FROM lectura_sesion_item x WHERE x.sesion_id=?)
        OR EXISTS (SELECT 1 FROM lectura_sesion_item x WHERE x.sesion_id=? AND x.item_id=i.id))
      ORDER BY FIELD(a.momento,'ANTES','DURANTE','DESPUES'),COALESCE(o.orden,0),a.orden,i.orden`,
      [session.version_lectura_id as string, sessionId, sessionId],
    );
    return items;
  }

  /** Al empezar: en cuentos largos guarda hasta 8 preguntas, priorizando las habilidades más bajas del niño. */
  private async chooseItems(c: PoolConnection, session: RowDataPacket) {
    const all = await this.items(c, session);
    if (all.length <= MAX_ITEMS_PER_SESSION) return;
    const [rows] = await c.query<RowDataPacket[]>(
      'SELECT habilidad,valor FROM progreso_maestria_habilidad WHERE estudiante_id=?',
      [session.estudiante_id as string],
    );
    const mastery = Object.fromEntries(rows.map((r) => [String(r.habilidad), Number(r.valor)]));
    const ids = chooseAdaptiveItems(
      all.map((i) => ({
        id: String(i.id),
        habilidad: String(i.habilidad),
        momento: String(i.momento),
        modalidad: String(i.modalidad),
      })),
      mastery,
    );
    for (const itemId of ids)
      await c.query('INSERT INTO lectura_sesion_item(sesion_id,item_id) VALUES (?,?)', [
        String(session.id),
        itemId,
      ]);
  }
  private async responses(c: PoolConnection, sessionId: string) {
    const [rows] = await c.query<RowDataPacket[]>(
      `SELECT r.*,(SELECT COUNT(*) FROM lectura_intento_respuesta i WHERE i.respuesta_id=r.id) AS intentos
      FROM lectura_respuesta r WHERE r.sesion_id=?`,
      [sessionId],
    );
    return rows;
  }
  private pending(items: RowDataPacket[], responses: RowDataPacket[]) {
    return items.find((i) => {
      const r = responses.find((r) => r.item_id === i.id);
      return !r || !responseClosed(correct(r.es_correcta), Number(r.intentos));
    });
  }
  private async touch(c: PoolConnection, s: RowDataPacket) {
    const next = this.pending(await this.items(c, s), await this.responses(c, s.id as string));
    await c.query(
      'UPDATE lectura_sesion_lectura SET item_actual_id=?,ultima_actividad_en=UTC_TIMESTAMP(6),version=version+1 WHERE id=?',
      [next?.id ?? null, s.id],
    );
  }
  /** RF-038/046: inicio y reanudación serializados por estudiante. */
  async start(actor: Actor, input: StartReadingDto) {
    this.student(actor);
    return this.tx(async (c) => {
      const [profiles] = await c.query<RowDataPacket[]>(
        "SELECT id FROM iam_perfil_estudiante WHERE id=? AND estado='ACTIVO' FOR UPDATE",
        [actor.id],
      );
      if (!profiles.length) throw new ForbiddenException();
      const [versions] = await c.query<RowDataPacket[]>(
        `SELECT published.id,published.lectura_id FROM contenido_version_lectura requested
         JOIN contenido_version_lectura published ON published.lectura_id=requested.lectura_id AND published.estado='PUBLICADO'
         WHERE requested.id=? AND (requested.estado='PUBLICADO' OR ?=TRUE)`,
        [input.versionId, input.repetir === true],
      );
      const versionId = String(versions[0]?.id ?? input.versionId);
      const [same] = await c.query<RowDataPacket[]>(
        'SELECT * FROM lectura_sesion_lectura WHERE idempotency_key=?',
        [input.idempotencyKey],
      );
      if (same[0]) {
        if (same[0].estudiante_id !== actor.id || same[0].version_lectura_id !== versionId)
          throw new ConflictException('Identificador de solicitud ya utilizado.');
        return this.snapshot(c, await this.owned(c, actor, same[0].id as string));
      }
      const [access] = await c.query<RowDataPacket[]>(
        `SELECT
         EXISTS(SELECT 1 FROM diagnostico_diagnostico WHERE estudiante_id=? AND tipo='INICIAL' AND estado='FINALIZADO') AS diagnosticDone,
         (EXISTS(SELECT 1 FROM progreso_maestria_habilidad WHERE estudiante_id=? AND items_contados>0)
          OR EXISTS(SELECT 1 FROM lectura_sesion_lectura WHERE estudiante_id=?)
          OR EXISTS(SELECT 1 FROM aventura_progreso_mundo WHERE estudiante_id=?)) AS legacyProgress`,
        [actor.id, actor.id, actor.id, actor.id],
      );
      if (Number(access[0]!.diagnosticDone) !== 1 && Number(access[0]!.legacyProgress) !== 1)
        throw new ConflictException('Completa el reto inicial antes de abrir tu primer cuento.');
      if (!versions.length) throw new NotFoundException('Cuento no publicado.');
      const [existing] = await c.query<RowDataPacket[]>(
        `SELECT s.id FROM lectura_sesion_lectura s
         JOIN contenido_version_lectura v ON v.id=s.version_lectura_id
         WHERE s.estudiante_id=? AND v.lectura_id=?
         ORDER BY (s.version_lectura_id=? AND s.estado IN ('INICIADA','EN_CURSO')) DESC,
           (s.estado='FINALIZADA') DESC,s.iniciada_en DESC,s.id LIMIT 1`,
        [actor.id, versions[0]!.lectura_id, versionId],
      );
      if (existing[0]) {
        const s = await this.owned(c, actor, existing[0].id as string);
        if (
          (s.version_lectura_id === versionId &&
            ['INICIADA', 'EN_CURSO'].includes(s.estado as string)) ||
          (!input.repetir && s.estado === 'FINALIZADA')
        )
          return this.snapshot(c, s);
      }
      const id = randomUUID();
      await c.query(
        'INSERT INTO lectura_sesion_lectura(id,estudiante_id,version_lectura_id,idempotency_key,es_repeticion) VALUES (?,?,?,?,?)',
        [id, actor.id, versionId, input.idempotencyKey, existing.length > 0],
      );
      const s = await this.owned(c, actor, id);
      await this.chooseItems(c, s);
      await this.touch(c, s);
      return this.snapshot(c, s);
    });
  }
  async get(actor: Actor, id: string) {
    return this.tx(async (c) => this.snapshot(c, await this.owned(c, actor, id)));
  }
  async prediction(actor: Actor, id: string, text: string) {
    return this.tx(async (c) => {
      const prediction = childText(text);
      const s = await this.owned(c, actor, id);
      this.open(s);
      if (s.prediccion && s.prediccion !== prediction)
        throw new ConflictException('La predicción inicial ya está guardada.');
      await c.query("UPDATE lectura_sesion_lectura SET prediccion=?,estado='EN_CURSO' WHERE id=?", [
        prediction,
        id,
      ]);
      s.prediccion = prediction;
      s.estado = 'EN_CURSO';
      await this.touch(c, s);
      return this.snapshot(c, s);
    });
  }
  private async feedback(c: PoolConnection, item: RowDataPacket, attempt: RowDataPacket) {
    const value = correct(attempt.es_correcta),
      n = Number(attempt.numero),
      hints = Number(attempt.pistas_usadas);
    let message =
      value === null
        ? 'Tu idea quedó guardada para revisión. Las opiniones se valoran con sus razones.'
        : value
          ? '¡Bien! Encontraste una respuesta que se apoya en la lectura.'
          : 'Vuelve al texto y prueba de nuevo.';
    if (value === false && n <= 3) {
      const [p] = await c.query<RowDataPacket[]>(
        'SELECT texto FROM contenido_pista WHERE item_id=? AND nivel=?',
        [item.id, n],
      );
      message =
        (p[0]?.texto as string) ||
        'Relee con calma la parte de la historia relacionada con la pregunta.';
    }
    if (value === false && n >= 4) message = item.explicacion_modelada as string;
    const support: { parrafo: number; texto: string }[] = [];
    let reference: string | null = null;
    if (value === false && item.momento !== 'ANTES') {
      const [keys] = await c.query<RowDataPacket[]>(
        'SELECT clave FROM contenido_clave_item WHERE item_id=?',
        [item.id],
      );
      const key = keys[0] ? json<AnswerKey>(keys[0].clave as string) : {};
      const [text] = await c.query<RowDataPacket[]>(
        "SELECT parrafo,texto FROM contenido_oracion WHERE version_id=? AND (? <> 'DURANTE' OR orden<=?) ORDER BY orden",
        [item.version_id, item.momento, item.anclajeOrden ?? 0],
      );
      const paragraph =
        key.parrafoPista ?? (item.momento === 'DURANTE' ? Number(text.at(-1)?.parrafo) : undefined);
      const visible = text.filter(
        (s) => paragraph === undefined || Number(s.parrafo) === paragraph,
      );
      reference =
        paragraph === undefined
          ? 'Vuelve al texto que ya leíste.'
          : `Vuelve al párrafo ${paragraph} del cuento.`;
      // P2/P3 resaltan el párrafo completo visible, nunca marcan la oración correcta.
      if (n >= 2)
        for (const sentence of visible) {
          const previous = support.find((p) => p.parrafo === Number(sentence.parrafo));
          if (previous) previous.texto += ' ' + String(sentence.texto);
          else support.push({ parrafo: Number(sentence.parrafo), texto: String(sentence.texto) });
        }
    }
    return {
      itemId: item.id,
      correcta: value,
      cerrada: responseClosed(value, n),
      intentos: n,
      pistasUsadas: hints,
      retroalimentacion: message,
      explicacionModelada: value === false && n >= 4,
      referenciaTexto: reference,
      parrafosApoyo: support,
    };
  }
  /** RF-040..046: transacción, control de orden, corrección privada e idempotencia. */
  async answer(actor: Actor, id: string, input: ReadingAnswerDto) {
    this.student(actor);
    return this.tx(async (c) => {
      await this.progress.synchronize(c, actor.id);
      const s = await this.owned(c, actor, id);
      const items = await this.items(c, s),
        item = items.find((i) => i.id === input.itemId);
      if (!item) throw new NotFoundException('Actividad no encontrada en este cuento.');
      const [options] = await c.query<RowDataPacket[]>(
        'SELECT id FROM contenido_opcion_item WHERE item_id=?',
        [item.id],
      );
      const [sentences] = await c.query<RowDataPacket[]>(
        "SELECT id FROM contenido_oracion WHERE version_id=? AND (? <> 'DURANTE' OR orden<=?)",
        [s.version_lectura_id, item.momento, item.anclajeOrden ?? 0],
      );
      const [evidence] = await c.query<RowDataPacket[]>(
        'SELECT oracion_id FROM contenido_clave_evidencia WHERE item_id=?',
        [item.id],
      );
      const [keys] = await c.query<RowDataPacket[]>(
        'SELECT clave FROM contenido_clave_item WHERE item_id=?',
        [item.id],
      );
      const [versions] = await c.query<RowDataPacket[]>(
        'SELECT rango_edad FROM contenido_version_lectura WHERE id=?',
        [s.version_lectura_id],
      );
      const key = keys[0] ? json<AnswerKey>(keys[0].clave as string) : {};
      const evaluated = evaluateAnswer(
        item.modalidad as string,
        input.contenido,
        key,
        options.map((x) => x.id as string),
        sentences.map((x) => x.id as string),
        evidence.map((x) => x.oracion_id as string),
        item.tipo === 'DEFIENDE_RESPUESTA',
        versions[0]!.rango_edad as string,
      );
      const serialized = JSON.stringify(evaluated.content);
      const [duplicates] = await c.query<RowDataPacket[]>(
        `SELECT i.*,r.sesion_id,r.item_id FROM lectura_intento_respuesta i JOIN lectura_respuesta r ON r.id=i.respuesta_id WHERE i.idempotency_key=?`,
        [input.idempotencyKey],
      );
      if (duplicates[0]) {
        const d = duplicates[0];
        if (
          d.sesion_id !== id ||
          d.item_id !== item.id ||
          JSON.stringify(json(d.contenido as string)) !== serialized
        )
          throw new ConflictException('Identificador de envío ya utilizado.');
        return { sesion: await this.snapshot(c, s), resultado: await this.feedback(c, item, d) };
      }
      this.open(s);
      if (!s.prediccion) throw new ConflictException('Primero guarda tu predicción.');
      const responses = await this.responses(c, id);
      if (this.pending(items, responses)?.id !== item.id)
        throw new ConflictException('Responde la actividad actual antes de avanzar.');
      const previous = responses.find((r) => r.item_id === item.id),
        n = Number(previous?.intentos ?? 0) + 1;
      const oldHints = Number(previous?.pistas_usadas ?? 0),
        hints = evaluated.correct === false ? Math.min(n, 3) : oldHints;
      const answerId = (previous?.id as string | undefined) ?? randomUUID();
      const state = evaluated.correct === null ? 'PENDIENTE_REVISION' : 'ENVIADA';
      if (!previous)
        await c.query(
          `INSERT INTO lectura_respuesta(id,sesion_id,item_id,habilidad,modalidad,contenido,es_correcta,pistas_usadas,puntaje_item,estado,idempotency_key) VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
          [
            answerId,
            id,
            item.id,
            item.habilidad,
            item.modalidad,
            serialized,
            evaluated.correct,
            hints,
            score(evaluated.correct, oldHints),
            state,
            input.idempotencyKey,
          ],
        );
      else
        await c.query(
          'UPDATE lectura_respuesta SET contenido=?,es_correcta=?,pistas_usadas=?,puntaje_item=?,estado=?,respondida_en=UTC_TIMESTAMP(6) WHERE id=?',
          [
            serialized,
            evaluated.correct,
            hints,
            score(evaluated.correct, oldHints),
            state,
            answerId,
          ],
        );
      await c.query(
        'INSERT INTO lectura_intento_respuesta(id,respuesta_id,numero,contenido,es_correcta,pistas_usadas,idempotency_key) VALUES (?,?,?,?,?,?,?)',
        [randomUUID(), answerId, n, serialized, evaluated.correct, hints, input.idempotencyKey],
      );
      if (evaluated.correct === false && n <= 3) {
        const [p] = await c.query<RowDataPacket[]>(
          'SELECT id FROM contenido_pista WHERE item_id=? AND nivel=?',
          [item.id, n],
        );
        if (p[0])
          await c.query(
            'INSERT INTO lectura_uso_pista(id,respuesta_id,pista_id,nivel) VALUES (?,?,?,?)',
            [randomUUID(), answerId, p[0].id, n],
          );
      }
      // La selección actual se reemplaza; todos los intentos anteriores conservan su JSON.
      if (item.modalidad === 'EVIDENCIA')
        await c.query('DELETE FROM lectura_evidencia_seleccionada WHERE respuesta_id=?', [
          answerId,
        ]);
      for (const sentenceId of evaluated.content.oracionIds ?? [])
        await c.query(
          'INSERT IGNORE INTO lectura_evidencia_seleccionada(respuesta_id,oracion_id) VALUES (?,?)',
          [answerId, sentenceId],
        );
      if (item.tipo === 'DEFIENDE_RESPUESTA')
        await c.query(
          `INSERT INTO lectura_justificacion(id,respuesta_id,modalidad,texto,opcion_id) VALUES (?,?,?,?,?) ON DUPLICATE KEY UPDATE texto=VALUES(texto),opcion_id=VALUES(opcion_id)`,
          [
            randomUUID(),
            answerId,
            versions[0]!.rango_edad === 'R1' ? 'SELECCION' : 'ESCRITURA',
            evaluated.content.justificacion ?? null,
            evaluated.content.justificacionOpcionId ?? null,
          ],
        );
      const itemScore = score(evaluated.correct, oldHints);
      if (itemScore !== null && responseClosed(evaluated.correct, n)) {
        const [before] = await c.query<RowDataPacket[]>(
          `SELECT nivel_cneb FROM progreso_maestria_habilidad WHERE estudiante_id=? AND habilidad=?`,
          [actor.id, item.habilidad],
        );
        await this.progress.record(
          c,
          actor.id,
          answerId,
          item.habilidad as Skill,
          itemScore,
          Number(item.dificultad),
        );
        await this.gamificacion.answer(c, actor.id, answerId, evaluated.correct, hints);
        const [after] = await c.query<RowDataPacket[]>(
          `SELECT nivel_cneb FROM progreso_maestria_habilidad WHERE estudiante_id=? AND habilidad=?`,
          [actor.id, item.habilidad],
        );
        const oldLevel = before[0]?.nivel_cneb == null ? null : String(before[0].nivel_cneb);
        const newLevel = after[0]?.nivel_cneb == null ? null : String(after[0].nivel_cneb);
        if (newLevel && newLevel !== oldLevel)
          await this.gamificacion.skillLevelUp(c, actor.id, answerId);
      }
      await this.touch(c, s);
      return {
        sesion: await this.snapshot(c, s),
        resultado: await this.feedback(c, item, {
          es_correcta: evaluated.correct,
          numero: n,
          pistas_usadas: hints,
        } as RowDataPacket),
      };
    });
  }
  async hint(actor: Actor, id: string, itemId: string) {
    return this.tx(async (c) => {
      const s = await this.owned(c, actor, id);
      const [attempts] = await c.query<RowDataPacket[]>(
        `SELECT i.* FROM lectura_intento_respuesta i JOIN lectura_respuesta r ON r.id=i.respuesta_id WHERE r.sesion_id=? AND r.item_id=? ORDER BY i.numero DESC LIMIT 1`,
        [id, itemId],
      );
      const item = (await this.items(c, s)).find((x) => x.id === itemId);
      if (!item || !attempts[0] || correct(attempts[0].es_correcta) !== false)
        throw new ConflictException('Intenta responder para recibir una pista.');
      return this.feedback(c, item, attempts[0]);
    });
  }
  async finish(actor: Actor, id: string, text: string) {
    return this.tx(async (c) => {
      const reflection = childText(text);
      const s = await this.owned(c, actor, id);
      if (s.estado === 'FINALIZADA' && s.reflexion === reflection) return this.snapshot(c, s);
      this.open(s);
      if (!s.prediccion || this.pending(await this.items(c, s), await this.responses(c, id)))
        throw new ConflictException('Completa las actividades antes de terminar.');
      await c.query(
        "UPDATE lectura_sesion_lectura SET reflexion=?,estado='FINALIZADA',finalizada_en=UTC_TIMESTAMP(6),ultima_actividad_en=UTC_TIMESTAMP(6),item_actual_id=NULL WHERE id=?",
        [reflection, id],
      );
      await c.query(
        `UPDATE escuela_asignacion_destinatario d
         JOIN escuela_asignacion a ON a.id=d.asignacion_id
         SET d.estado='COMPLETADA',d.completada_en=UTC_TIMESTAMP(6)
         WHERE d.estudiante_id=? AND d.estado<>'COMPLETADA' AND a.version_lectura_id=?
         AND a.estado='ACTIVA' AND a.fecha_limite>=UTC_TIMESTAMP(6)`,
        [s.estudiante_id, s.version_lectura_id],
      );
      await this.gamificacion.readingCompleted(c, actor.id, id);
      await this.aventura.synchronize(c, actor.id);
      s.reflexion = reflection;
      s.estado = 'FINALIZADA';
      return this.snapshot(c, s);
    });
  }
  private async snapshot(c: PoolConnection, s: RowDataPacket) {
    const [versions] = await c.query<RowDataPacket[]>(
      'SELECT titulo,rango_edad FROM contenido_version_lectura WHERE id=?',
      [s.version_lectura_id],
    );
    const items = await this.items(c, s);
    const visibleIds = new Set(items.map((item) => item.id));
    const responses = (await this.responses(c, s.id as string)).filter((response) =>
      visibleIds.has(response.item_id),
    );
    const next = this.pending(items, responses);
    const [sentences] = await c.query<RowDataPacket[]>(
      'SELECT id,orden,parrafo,texto FROM contenido_oracion WHERE version_id=? ORDER BY orden',
      [s.version_lectura_id],
    );
    // Antes de la predicción se muestra la portada, sin anticipar el desenlace.
    const [images] = await c.query<RowDataPacket[]>(
      `SELECT uri AS url,texto_alternativo AS textoAlternativo,uso FROM contenido_recurso WHERE version_id=? AND tipo='IMAGEN' AND (? OR uso='PORTADA') ORDER BY FIELD(uso,'PORTADA','ILUSTRACION'),id`,
      [s.version_lectura_id, Boolean(s.prediccion)],
    );
    let current: Record<string, unknown> | null = null;
    let last: Record<string, unknown> | null = null;
    if (next && s.prediccion && s.estado !== 'ABANDONADA') {
      const [options] = await c.query<RowDataPacket[]>(
        'SELECT id,texto FROM contenido_opcion_item WHERE item_id=? ORDER BY orden',
        [next.id],
      );
      const [keys] = await c.query<RowDataPacket[]>(
        'SELECT clave FROM contenido_clave_item WHERE item_id=?',
        [next.id],
      );
      const key = keys[0] ? json<AnswerKey>(keys[0].clave as string) : {};
      current = {
        id: next.id,
        momento: next.momento,
        tipo: next.tipo,
        modalidad: next.modalidad,
        habilidad: next.habilidad,
        enunciado: next.enunciado,
        instrucciones: next.instrucciones,
        anclajeId: next.oracion_anclaje_id,
        opciones: options,
        multiple: key.multiple === true,
        requiereJustificacion: next.tipo === 'DEFIENDE_RESPUESTA',
        justificaciones: (key.justificaciones ?? []).map((x) => ({ id: x.id, texto: x.texto })),
      };
      const r = responses.find((x) => x.item_id === next.id);
      if (r) {
        const [attempts] = await c.query<RowDataPacket[]>(
          'SELECT * FROM lectura_intento_respuesta WHERE respuesta_id=? ORDER BY numero DESC LIMIT 1',
          [r.id],
        );
        if (attempts[0]) last = await this.feedback(c, next, attempts[0]);
      }
    }
    // Mensaje formativo del cuento: el valor se muestra siempre; la moraleja y la pregunta, al terminar.
    const [values] = await c.query<RowDataPacket[]>(
      `SELECT vl.valor,vl.emoji,vl.moraleja,vl.pregunta FROM contenido_valor_lectura vl
       JOIN contenido_version_lectura v ON v.lectura_id=vl.lectura_id WHERE v.id=?`,
      [s.version_lectura_id],
    );
    const finished = s.estado === 'FINALIZADA';
    const valor = values[0]
      ? {
          nombre: String(values[0].valor),
          emoji: String(values[0].emoji),
          moraleja: finished ? String(values[0].moraleja) : null,
          pregunta: finished ? String(values[0].pregunta) : null,
        }
      : null;
    const visible =
      !s.prediccion || next?.momento === 'ANTES'
        ? []
        : next?.momento === 'DURANTE'
          ? sentences.filter((x) => Number(x.orden) <= Number(next.anclajeOrden))
          : sentences;
    return {
      id: s.id,
      versionId: s.version_lectura_id,
      titulo: versions[0]!.titulo,
      rangoEdad: versions[0]!.rango_edad,
      estado: s.estado,
      prediccion: s.prediccion,
      reflexion: s.reflexion,
      oraciones: visible,
      imagenes: images,
      valor,
      actividadActual: current,
      ultimoResultado: last,
      avance: {
        respondidas: responses.filter((r) =>
          responseClosed(correct(r.es_correcta), Number(r.intentos)),
        ).length,
        total: items.length,
      },
      resumen: {
        correctas: responses.filter((r) => Boolean(r.es_correcta)).length,
        pendientesRevision: responses.filter((r) => r.estado === 'PENDIENTE_REVISION').length,
        pistasUsadas: responses.reduce((n, r) => n + Number(r.pistas_usadas), 0),
      },
    };
  }
}
