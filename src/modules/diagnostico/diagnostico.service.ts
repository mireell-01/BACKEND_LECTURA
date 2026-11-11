import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { DatabaseService } from '../../platform/database/database.service';
import { Actor } from '../iam/domain/entities/identity';
import {
  AnswerContent,
  AnswerKey,
  evaluateAnswer,
  ReadingInputError,
} from '../lectura/domain/reading-rules';
import { SKILL_NAMES, SKILLS, Skill } from '../progreso/domain/mastery';
import { AventuraService } from '../aventura/aventura.service';
import { diagnosticFeedback } from './domain/diagnostic-feedback';
import { STUDENT_ITEM_SQL } from '../contenido/student-item-sql';

type AgeRange = 'R1' | 'R2' | 'R3';
const ITEMS_PER_SKILL: Record<AgeRange, number> = { R1: 2, R2: 3, R3: 3 };

interface DiagnosticRow extends RowDataPacket {
  id: string;
  estado: string;
  rangoEdad: AgeRange;
  posicion: number;
}

function parsed<T>(value: unknown): T {
  return (typeof value === 'string' ? JSON.parse(value) : value) as T;
}

function levelFor(value: number): string {
  return value < 40 ? 'C' : value < 65 ? 'B' : value < 85 ? 'A' : 'AD';
}

function levelLabel(value: number): string {
  return value < 40
    ? 'En inicio'
    : value < 65
      ? 'En proceso'
      : value < 85
        ? 'Logrado'
        : 'Destacado';
}

@Injectable()
export class DiagnosticoService {
  constructor(
    private readonly db: DatabaseService,
    private readonly adventure: AventuraService,
  ) {}

  private student(actor: Actor): void {
    if (actor.tipo !== 'ESTUDIANTE')
      throw new ForbiddenException('Se requiere una sesión de estudiante.');
  }

  private async transaction<T>(run: (c: PoolConnection) => Promise<T>): Promise<T> {
    const c = await this.db.pool.getConnection();
    try {
      await c.beginTransaction();
      const result = await run(c);
      await c.commit();
      return result;
    } catch (error) {
      await c.rollback();
      throw error;
    } finally {
      c.release();
    }
  }

  private async studentRange(c: PoolConnection, studentId: string): Promise<AgeRange> {
    const [rows] = await c.query<RowDataPacket[]>(
      `SELECT COALESCE(edad_registro,YEAR(CURDATE())-anio_nacimiento-(MONTH(CURDATE())<mes_nacimiento)) AS edad
       FROM iam_perfil_estudiante WHERE id=? AND estado='ACTIVO' FOR UPDATE`,
      [studentId],
    );
    if (!rows[0]) throw new ForbiddenException('Perfil no disponible.');
    const age = Number(rows[0].edad ?? 8);
    if (age < 6 || age > 12)
      throw new BadRequestException('El diagnóstico está preparado para edades de 6 a 12 años.');
    return age <= 7 ? 'R1' : age <= 9 ? 'R2' : 'R3';
  }

  private async owned(c: PoolConnection, studentId: string, id: string, lock = false) {
    const [rows] = await c.query<DiagnosticRow[]>(
      `SELECT id,estado,rango_edad AS rangoEdad,posicion_actual AS posicion
       FROM diagnostico_diagnostico WHERE id=? AND estudiante_id=? ${lock ? 'FOR UPDATE' : ''}`,
      [id, studentId],
    );
    if (!rows[0]) throw new NotFoundException('Diagnóstico no encontrado.');
    return rows[0];
  }

  private async summary(c: PoolConnection, diagnostic: DiagnosticRow) {
    const [rows] = await c.query<RowDataPacket[]>(
      `SELECT COUNT(*) AS total,
       (SELECT COUNT(*) FROM diagnostico_respuesta r WHERE r.diagnostico_id=?) AS respondidos
       FROM diagnostico_item_asignado WHERE diagnostico_id=?`,
      [diagnostic.id, diagnostic.id],
    );
    const total = Number(rows[0]!.total);
    const completed = Number(rows[0]!.respondidos);
    return {
      id: String(diagnostic.id),
      estado: String(diagnostic.estado),
      rangoEdad: diagnostic.rangoEdad,
      total,
      respondidos: completed,
      finalizado: diagnostic.estado === 'FINALIZADO',
    };
  }

  /** RF-034/036: devuelve el diagnóstico activo o crea uno balanceado con banco validado. */
  async iniciar(actor: Actor) {
    this.student(actor);
    return this.transaction(async (c) => {
      const range = await this.studentRange(c, actor.id);
      const [existing] = await c.query<DiagnosticRow[]>(
        `SELECT id,estado,rango_edad AS rangoEdad,posicion_actual AS posicion
         FROM diagnostico_diagnostico WHERE estudiante_id=? AND tipo='INICIAL'
         ORDER BY creado_en DESC,id LIMIT 1 FOR UPDATE`,
        [actor.id],
      );
      if (existing[0]) return this.summary(c, existing[0]);

      const perSkill = ITEMS_PER_SKILL[range];
      const [bank] = await c.query<RowDataPacket[]>(
        `SELECT b.id AS bancoId,b.habilidad,i.id AS itemId
         FROM diagnostico_banco_item b
         JOIN contenido_item i ON i.id=b.item_contenido_id AND i.habilidad=b.habilidad
         JOIN contenido_actividad a ON a.id=i.actividad_id AND a.version_id=i.version_id
         JOIN contenido_version_lectura v ON v.id=i.version_id AND v.estado='PUBLICADO'
         WHERE b.rango_edad=? AND b.activo=TRUE AND v.rango_edad=b.rango_edad
           AND i.modalidad='SELECCION' AND a.tipo<>'DEFIENDE_RESPUESTA'
           AND EXISTS(SELECT 1 FROM contenido_clave_item k WHERE k.item_id=i.id)
           AND (SELECT COUNT(*) FROM contenido_opcion_item o WHERE o.item_id=i.id)>=2
           AND EXISTS(SELECT 1 FROM contenido_oracion o WHERE o.version_id=v.id)
           AND ${STUDENT_ITEM_SQL}
         ORDER BY RAND()`,
        [range],
      );
      const chosen = new Map<Skill, RowDataPacket[]>();
      for (const skill of SKILLS) {
        const matches = bank.filter((item) => item.habilidad === skill);
        if (matches.length < perSkill)
          throw new ServiceUnavailableException(
            'Aún no hay suficientes preguntas diagnósticas validadas para tu edad y las cinco habilidades.',
          );
        chosen.set(skill, matches.slice(0, perSkill));
      }
      const diagnosticId = randomUUID();
      await c.query(
        `INSERT INTO diagnostico_diagnostico(id,estudiante_id,tipo,rango_edad,estado,posicion_actual)
         VALUES (?,?,'INICIAL',?,'EN_CURSO',0)`,
        [diagnosticId, actor.id, range],
      );
      const assignments = SKILLS.flatMap((skill) => chosen.get(skill) ?? []);
      for (const [index, item] of assignments.entries())
        await c.query(
          'INSERT INTO diagnostico_item_asignado(diagnostico_id,banco_item_id,orden) VALUES (?,?,?)',
          [diagnosticId, item.bancoId, index + 1],
        );
      const diagnostic = {
        id: diagnosticId,
        estado: 'EN_CURSO',
        rangoEdad: range,
        posicion: 0,
      } as DiagnosticRow;
      return this.summary(c, diagnostic);
    });
  }

  /** RF-034/036: reabrir conserva respuestas y retorna únicamente el ítem pendiente. */
  async siguiente(actor: Actor, id: string) {
    this.student(actor);
    return this.transaction(async (c) => {
      const diagnostic = await this.owned(c, actor.id, id, true);
      const summary = await this.summary(c, diagnostic);
      if (diagnostic.estado === 'FINALIZADO') return { ...summary, item: null };
      if (diagnostic.estado === 'PAUSADO') {
        await c.query("UPDATE diagnostico_diagnostico SET estado='EN_CURSO' WHERE id=?", [id]);
        diagnostic.estado = 'EN_CURSO';
        summary.estado = 'EN_CURSO';
      }
      const [assigned] = await c.query<RowDataPacket[]>(
        `SELECT da.orden,b.id AS bancoId,b.habilidad,i.id AS itemId,i.version_id AS versionId,
         i.enunciado,a.instrucciones,v.titulo
         FROM diagnostico_item_asignado da
         JOIN diagnostico_banco_item b ON b.id=da.banco_item_id
         JOIN contenido_item i ON i.id=b.item_contenido_id
         JOIN contenido_actividad a ON a.id=i.actividad_id AND a.version_id=i.version_id
         JOIN contenido_version_lectura v ON v.id=i.version_id
         WHERE da.diagnostico_id=? AND da.orden=? AND v.estado='PUBLICADO' AND ${STUDENT_ITEM_SQL} LIMIT 1`,
        [id, Number(diagnostic.posicion) + 1],
      );
      if (!assigned[0]) {
        if (summary.respondidos < summary.total)
          throw new ServiceUnavailableException(
            'Esta pregunta está en revisión. Tu progreso está guardado; inténtalo de nuevo más tarde.',
          );
        return { ...summary, item: null };
      }
      const item = assigned[0]!;
      const [options] = await c.query<RowDataPacket[]>(
        'SELECT id,texto FROM contenido_opcion_item WHERE item_id=? ORDER BY orden',
        [item.itemId],
      );
      const [sentences] = await c.query<RowDataPacket[]>(
        'SELECT parrafo,texto FROM contenido_oracion WHERE version_id=? ORDER BY orden LIMIT 200',
        [item.versionId],
      );
      const [keys] = await c.query<RowDataPacket[]>(
        'SELECT clave FROM contenido_clave_item WHERE item_id=?',
        [item.itemId],
      );
      const key = keys[0] ? parsed<AnswerKey>(keys[0].clave) : {};
      return {
        ...summary,
        item: {
          itemId: String(item.bancoId),
          habilidad: String(item.habilidad),
          numero: Number(item.orden),
          titulo: String(item.titulo),
          contexto: sentences.map((sentence) => ({
            parrafo: Number(sentence.parrafo),
            texto: String(sentence.texto),
          })),
          instrucciones: String(item.instrucciones),
          enunciado: String(item.enunciado),
          opciones: options.map((option) => ({
            id: String(option.id),
            texto: String(option.texto),
          })),
          multiple: key.multiple === true,
        },
      };
    });
  }

  /** Una respuesta diagnóstica se corrige en servidor y queda asociada a una clave idempotente. */
  async responder(
    actor: Actor,
    id: string,
    itemId: string,
    content: AnswerContent,
    idempotencyKey: string,
  ) {
    this.student(actor);
    return this.transaction(async (c) => {
      const diagnostic = await this.owned(c, actor.id, id, true);
      const canonicalContent = {
        opcionIds: Array.isArray(content.opcionIds)
          ? [...content.opcionIds].sort()
          : content.opcionIds,
      };
      const serialized = JSON.stringify(canonicalContent);
      const [duplicates] = await c.query<RowDataPacket[]>(
        `SELECT r.diagnostico_id AS diagnosticId,r.banco_item_id AS bankItemId,r.contenido,
           r.es_correcta AS correct,i.explicacion_modelada AS explanation
         FROM diagnostico_respuesta r
         JOIN diagnostico_banco_item b ON b.id=r.banco_item_id
         JOIN contenido_item i ON i.id=b.item_contenido_id
         WHERE r.idempotency_key=?`,
        [idempotencyKey],
      );
      if (duplicates[0]) {
        const row = duplicates[0]!;
        if (
          String(row.diagnosticId) !== id ||
          String(row.bankItemId) !== itemId ||
          JSON.stringify(parsed<AnswerContent>(row.contenido)) !== serialized
        )
          throw new ConflictException('Identificador de respuesta ya utilizado.');
        const correct = Number(row.correct) === 1;
        return {
          correcta: correct,
          retroalimentacion: diagnosticFeedback(correct, String(row.explanation ?? '')),
          repetida: true,
        };
      }
      if (diagnostic.estado !== 'EN_CURSO')
        throw new ConflictException('Reanuda el diagnóstico antes de responder.');
      const [current] = await c.query<RowDataPacket[]>(
        `SELECT da.orden,b.id AS bancoId,b.habilidad,i.id AS itemId,i.version_id AS versionId,
         i.modalidad,i.enunciado,i.explicacion_modelada AS explanation,v.rango_edad AS rangoEdad,
         (SELECT clave FROM contenido_clave_item k WHERE k.item_id=i.id) AS clave
         FROM diagnostico_item_asignado da
         JOIN diagnostico_banco_item b ON b.id=da.banco_item_id
         JOIN contenido_item i ON i.id=b.item_contenido_id
         JOIN contenido_version_lectura v ON v.id=i.version_id AND v.estado='PUBLICADO'
         JOIN contenido_actividad a ON a.id=i.actividad_id
         WHERE da.diagnostico_id=? AND da.banco_item_id=? AND da.orden=? AND ${STUDENT_ITEM_SQL} LIMIT 1`,
        [id, itemId, Number(diagnostic.posicion) + 1],
      );
      if (!current[0]) throw new ConflictException('Responde el ítem que aparece en pantalla.');
      const item = current[0]!;
      const [alreadyAnswered] = await c.query<RowDataPacket[]>(
        'SELECT id FROM diagnostico_respuesta WHERE diagnostico_id=? AND banco_item_id=?',
        [id, itemId],
      );
      if (alreadyAnswered[0]) throw new ConflictException('Esta pregunta ya fue respondida.');
      const [options] = await c.query<RowDataPacket[]>(
        'SELECT id FROM contenido_opcion_item WHERE item_id=? ORDER BY orden',
        [item.itemId],
      );
      const key = parsed<AnswerKey>(item.clave);
      let evaluation: ReturnType<typeof evaluateAnswer>;
      try {
        evaluation = evaluateAnswer(
          String(item.modalidad),
          content,
          key,
          options.map((option) => String(option.id)),
          [],
          [],
          false,
          String(item.rangoEdad),
        );
      } catch (error) {
        if (error instanceof ReadingInputError) throw new BadRequestException(error.message);
        throw error;
      }
      const correct = evaluation.correct === true;
      await c.query(
        `INSERT INTO diagnostico_respuesta(id,diagnostico_id,banco_item_id,contenido,es_correcta,puntaje,idempotency_key)
         VALUES (?,?,?,?,?,?,?)`,
        [
          randomUUID(),
          id,
          itemId,
          JSON.stringify(evaluation.content),
          correct,
          correct ? 1 : 0,
          idempotencyKey,
        ],
      );
      await c.query(
        'UPDATE diagnostico_diagnostico SET posicion_actual=posicion_actual+1 WHERE id=?',
        [id],
      );
      const updated = { ...diagnostic, posicion: Number(diagnostic.posicion) + 1 };
      return {
        correcta: correct,
        retroalimentacion: diagnosticFeedback(correct, String(item.explanation ?? '')),
        ...(await this.summary(c, updated)),
      };
    });
  }

  async pausar(actor: Actor, id: string) {
    this.student(actor);
    return this.transaction(async (c) => {
      const diagnostic = await this.owned(c, actor.id, id, true);
      if (diagnostic.estado === 'FINALIZADO') return this.summary(c, diagnostic);
      if (diagnostic.estado === 'EN_CURSO') {
        await c.query("UPDATE diagnostico_diagnostico SET estado='PAUSADO' WHERE id=?", [id]);
        diagnostic.estado = 'PAUSADO';
      }
      return this.summary(c, diagnostic);
    });
  }

  /** RF-035: convierte resultados iniciales a escala 0–100 y actualiza el inicio del mapa. */
  async finalizar(actor: Actor, id: string) {
    this.student(actor);
    return this.transaction(async (c) => {
      const diagnostic = await this.owned(c, actor.id, id, true);
      if (diagnostic.estado === 'FINALIZADO') return this.result(c, diagnostic, actor.id);
      if (diagnostic.estado !== 'EN_CURSO')
        throw new ConflictException('Reanuda el diagnóstico antes de finalizarlo.');
      const summary = await this.summary(c, diagnostic);
      if (summary.total === 0 || summary.respondidos !== summary.total)
        throw new ConflictException('Responde todas las preguntas antes de finalizar.');
      await c.query(
        "UPDATE diagnostico_diagnostico SET estado='FINALIZADO',finalizado_en=UTC_TIMESTAMP(6) WHERE id=?",
        [id],
      );
      const result = await this.result(c, { ...diagnostic, estado: 'FINALIZADO' }, actor.id, true);
      await this.adventure.synchronize(c, actor.id);
      return result;
    });
  }

  private async result(
    c: PoolConnection,
    diagnostic: DiagnosticRow,
    studentId: string,
    initialize = false,
  ) {
    const [rows] = await c.query<RowDataPacket[]>(
      `SELECT b.habilidad,COUNT(*) AS total,COALESCE(SUM(r.puntaje),0) AS puntaje
       FROM diagnostico_item_asignado da
       JOIN diagnostico_banco_item b ON b.id=da.banco_item_id
       LEFT JOIN diagnostico_respuesta r ON r.diagnostico_id=da.diagnostico_id AND r.banco_item_id=da.banco_item_id
       WHERE da.diagnostico_id=? GROUP BY b.habilidad`,
      [diagnostic.id],
    );
    const skills = [];
    for (const skill of SKILLS) {
      const row = rows.find((item) => item.habilidad === skill);
      const total = Number(row?.total ?? 0);
      const score = total ? Math.round((Number(row?.puntaje ?? 0) / total) * 100) : 0;
      let currentValue: number;
      if (initialize) {
        const [previousRows] = await c.query<RowDataPacket[]>(
          'SELECT valor,items_contados AS itemsContados FROM progreso_maestria_habilidad WHERE estudiante_id=? AND habilidad=? FOR UPDATE',
          [studentId, skill],
        );
        const previousValue = Number(previousRows[0]?.valor ?? 0);
        const previousCount = Number(previousRows[0]?.itemsContados ?? 0);
        const merged = previousCount
          ? Math.round(
              ((previousValue * previousCount + score * total) / (previousCount + total)) * 100,
            ) / 100
          : score;
        currentValue = merged;
        await c.query(
          `INSERT INTO progreso_maestria_habilidad(estudiante_id,habilidad,valor,items_contados,version)
           VALUES (?,?,?,?,2) ON DUPLICATE KEY UPDATE valor=VALUES(valor),
           items_contados=items_contados+VALUES(items_contados),version=version+1,actualizado_en=UTC_TIMESTAMP(6)`,
          [studentId, skill, merged, total],
        );
        await c.query(
          `INSERT INTO progreso_historial_maestria(id,estudiante_id,habilidad,valor_anterior,valor_nuevo,evento_origen)
           VALUES (?,?,?,?,?,?)`,
          [randomUUID(), studentId, skill, previousValue, merged, randomUUID()],
        );
      } else {
        const [values] = await c.query<RowDataPacket[]>(
          'SELECT valor FROM progreso_maestria_habilidad WHERE estudiante_id=? AND habilidad=?',
          [studentId, skill],
        );
        currentValue = Number(values[0]?.valor ?? score);
      }
      skills.push({
        codigo: skill,
        nombre: SKILL_NAMES[skill],
        items: total,
        correctas: Number(row?.puntaje ?? 0),
        valor: currentValue,
        puntajeDiagnostico: score,
        nivel: levelFor(currentValue),
        etiqueta: levelLabel(currentValue),
      });
    }
    const summary = await this.summary(c, diagnostic);
    return { ...summary, habilidades: skills };
  }
}
