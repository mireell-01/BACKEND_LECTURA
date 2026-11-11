import { ForbiddenException, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { nextMastery, Skill, SKILLS, skillProfile, practiceDifficulty } from '../domain/mastery';

@Injectable()
export class MysqlProgress {
  /** Bloqueo por estudiante: serializa respuestas de dos celulares e importación histórica. */
  async synchronize(c: PoolConnection, studentId: string): Promise<void> {
    const [students] = await c.query<RowDataPacket[]>(
      "SELECT id FROM iam_perfil_estudiante WHERE id=? AND estado='ACTIVO' FOR UPDATE",
      [studentId],
    );
    if (!students.length) throw new ForbiddenException('Perfil no disponible.');
    const [pending] = await c.query<RowDataPacket[]>(
      `SELECT r.id,r.habilidad,r.puntaje_item,i.dificultad
       FROM lectura_respuesta r JOIN lectura_sesion_lectura s ON s.id=r.sesion_id
       JOIN contenido_item i ON i.id=r.item_id
       LEFT JOIN lectura_valoracion_rubrica vr ON vr.respuesta_id=r.id
       LEFT JOIN progreso_historial_maestria h ON h.evento_origen=r.id
       WHERE s.estudiante_id=? AND h.id IS NULL AND r.puntaje_item IS NOT NULL
       AND (r.estado='VALORADA' OR r.es_correcta=1 OR
         (r.es_correcta=0 AND EXISTS (SELECT 1 FROM lectura_intento_respuesta a WHERE a.respuesta_id=r.id AND a.numero>=4)))
       ORDER BY COALESCE(vr.creado_en,r.respondida_en),r.id`,
      [studentId],
    );
    for (const item of pending) {
      await this.record(
        c,
        studentId,
        String(item.id),
        item.habilidad as Skill,
        Number(item.puntaje_item),
        Number(item.dificultad),
      );
    }
  }

  /** La conexión pertenece a la transacción de lectura o revisión: no se hace commit aquí. */
  async record(
    c: PoolConnection,
    studentId: string,
    answerId: string,
    skill: Skill,
    score: number,
    difficulty: number,
  ): Promise<void> {
    if (!SKILLS.includes(skill)) throw new Error('Habilidad inválida.');
    const [rows] = await c.query<RowDataPacket[]>(
      `SELECT m.valor,(SELECT COUNT(*) FROM progreso_historial_maestria WHERE evento_origen=?) AS registrada
       FROM iam_perfil_estudiante p LEFT JOIN progreso_maestria_habilidad m ON m.estudiante_id=p.id AND m.habilidad=?
       WHERE p.id=? AND p.estado='ACTIVO' FOR UPDATE`,
      [answerId, skill, studentId],
    );
    if (!rows.length) throw new ForbiddenException('Perfil no disponible.');
    if (Number(rows[0]!.registrada) > 0) return;
    const previous = Number(rows[0]!.valor ?? 0);
    const value = nextMastery(previous, score, difficulty);
    await c.query(
      `INSERT INTO progreso_maestria_habilidad(estudiante_id,habilidad,valor,items_contados,version) VALUES (?,?,?,1,2)
       ON DUPLICATE KEY UPDATE valor=VALUES(valor),items_contados=items_contados+1,
       version=version+1,actualizado_en=UTC_TIMESTAMP(6)`,
      [studentId, skill, value],
    );
    await c.query(
      `INSERT INTO progreso_historial_maestria(id,estudiante_id,habilidad,valor_anterior,valor_nuevo,evento_origen)
       VALUES (?,?,?,?,?,?)`,
      [randomUUID(), studentId, skill, previous, value, answerId],
    );
  }

  async profile(c: PoolConnection, studentId: string) {
    const [diagnostics] = await c.query<RowDataPacket[]>(
      `SELECT EXISTS(SELECT 1 FROM diagnostico_diagnostico
       WHERE estudiante_id=? AND tipo='INICIAL' AND estado='FINALIZADO') AS completado`,
      [studentId],
    );
    const diagnosed = Number(diagnostics[0]!.completado) === 1;
    const [rows] = await c.query<RowDataPacket[]>(
      'SELECT habilidad,valor,items_contados FROM progreso_maestria_habilidad WHERE estudiante_id=?',
      [studentId],
    );
    const skills = SKILLS.map((skill) => {
      const row = rows.find((x) => x.habilidad === skill);
      return skillProfile(
        skill,
        Number(row?.valor ?? 0),
        Number(row?.items_contados ?? 0),
        diagnosed,
      );
    });
    const [totals] = await c.query<RowDataPacket[]>(
      `SELECT (SELECT COUNT(DISTINCT v.lectura_id) FROM lectura_sesion_lectura s JOIN contenido_version_lectura v ON v.id=s.version_lectura_id WHERE s.estudiante_id=? AND s.estado='FINALIZADA') AS lecturasCompletadas,
       (SELECT COUNT(*) FROM lectura_respuesta r JOIN lectura_sesion_lectura s ON s.id=r.sesion_id WHERE s.estudiante_id=? AND r.estado='PENDIENTE_REVISION') AS pendientesRevision`,
      [studentId, studentId],
    );
    return {
      habilidades: skills,
      resumen: {
        lecturasCompletadas: Number(totals[0]!.lecturasCompletadas),
        pendientesRevision: Number(totals[0]!.pendientesRevision),
        actividadesValoradas: skills.reduce((total, skill) => total + skill.itemsContados, 0),
      },
    };
  }

  async synchronizeMany(c: PoolConnection, studentIds: string[]): Promise<void> {
    if (!studentIds.length) return;
    const placeholders = studentIds.map(() => '?').join(',');
    const [active] = await c.query<RowDataPacket[]>(
      `SELECT id FROM iam_perfil_estudiante WHERE id IN (${placeholders}) AND estado='ACTIVO' ORDER BY id FOR UPDATE`,
      studentIds,
    );
    if (active.length !== studentIds.length) throw new ForbiddenException('Perfil no disponible.');
    const [pending] = await c.query<RowDataPacket[]>(
      `SELECT s.estudiante_id AS estudianteId,r.id,r.habilidad,r.puntaje_item,i.dificultad
       FROM lectura_respuesta r JOIN lectura_sesion_lectura s ON s.id=r.sesion_id
       JOIN contenido_item i ON i.id=r.item_id
       LEFT JOIN lectura_valoracion_rubrica vr ON vr.respuesta_id=r.id
       LEFT JOIN progreso_historial_maestria h ON h.evento_origen=r.id
       WHERE s.estudiante_id IN (${placeholders}) AND h.id IS NULL AND r.puntaje_item IS NOT NULL
       AND (r.estado='VALORADA' OR r.es_correcta=1 OR
         (r.es_correcta=0 AND EXISTS (
           SELECT 1 FROM lectura_intento_respuesta a WHERE a.respuesta_id=r.id AND a.numero>=4
         )))
       ORDER BY s.estudiante_id,COALESCE(vr.creado_en,r.respondida_en),r.id`,
      studentIds,
    );
    for (const item of pending) {
      await this.record(
        c,
        String(item.estudianteId),
        String(item.id),
        item.habilidad as Skill,
        Number(item.puntaje_item),
        Number(item.dificultad),
      );
    }
  }

  async classroomProfiles(
    c: PoolConnection,
    studentIds: string[],
  ): Promise<Map<string, Awaited<ReturnType<MysqlProgress['profile']>>>> {
    type Profile = Awaited<ReturnType<MysqlProgress['profile']>>;
    if (!studentIds.length) return new Map<string, Profile>();
    const placeholders = studentIds.map(() => '?').join(',');
    const [diagnostics] = await c.query<RowDataPacket[]>(
      `SELECT estudiante_id AS estudianteId,MAX(estado='FINALIZADO') AS completado
       FROM diagnostico_diagnostico WHERE estudiante_id IN (${placeholders}) AND tipo='INICIAL'
       GROUP BY estudiante_id`,
      studentIds,
    );
    const [masteries] = await c.query<RowDataPacket[]>(
      `SELECT estudiante_id AS estudianteId,habilidad,valor,items_contados AS itemsContados
       FROM progreso_maestria_habilidad WHERE estudiante_id IN (${placeholders})`,
      studentIds,
    );
    const [totals] = await c.query<RowDataPacket[]>(
      `SELECT s.estudiante_id AS estudianteId,
       COUNT(DISTINCT CASE WHEN s.estado='FINALIZADA' THEN v.lectura_id END) AS lecturasCompletadas,
       COUNT(DISTINCT CASE WHEN r.estado='PENDIENTE_REVISION' THEN r.id END) AS pendientesRevision
       FROM lectura_sesion_lectura s LEFT JOIN lectura_respuesta r ON r.sesion_id=s.id
       JOIN contenido_version_lectura v ON v.id=s.version_lectura_id
       WHERE s.estudiante_id IN (${placeholders}) GROUP BY s.estudiante_id`,
      studentIds,
    );
    const diagnosticByStudent = new Map(
      diagnostics.map((row) => [String(row.estudianteId), Number(row.completado) === 1]),
    );
    const masteryByStudent = new Map<string, RowDataPacket[]>();
    for (const row of masteries) {
      const id = String(row.estudianteId);
      masteryByStudent.set(id, [...(masteryByStudent.get(id) ?? []), row]);
    }
    const totalsByStudent = new Map(totals.map((row) => [String(row.estudianteId), row]));
    const result = new Map<string, Profile>();
    for (const id of studentIds) {
      const rows = masteryByStudent.get(id) ?? [];
      const skills = SKILLS.map((skill) => {
        const row = rows.find((item) => item.habilidad === skill);
        return skillProfile(
          skill,
          Number(row?.valor ?? 0),
          Number(row?.itemsContados ?? 0),
          diagnosticByStudent.get(id) ?? false,
        );
      });
      const total = totalsByStudent.get(id);
      result.set(id, {
        habilidades: skills,
        resumen: {
          lecturasCompletadas: Number(total?.lecturasCompletadas ?? 0),
          pendientesRevision: Number(total?.pendientesRevision ?? 0),
          actividadesValoradas: skills.reduce((sum, skill) => sum + skill.itemsContados, 0),
        },
      });
    }
    return result;
  }

  async recommendations(
    c: PoolConnection,
    studentId: string,
    skills: ReturnType<typeof skillProfile>[],
  ) {
    const weakest = [...skills].sort(
      (a, b) => a.valor - b.valor || SKILLS.indexOf(a.codigo) - SKILLS.indexOf(b.codigo),
    )[0]!;
    const [profiles] = await c.query<RowDataPacket[]>(
      `SELECT COALESCE(edad_registro,YEAR(CURDATE())-anio_nacimiento-(MONTH(CURDATE())<mes_nacimiento)) AS edad
       FROM iam_perfil_estudiante WHERE id=?`,
      [studentId],
    );
    const age = Number(profiles[0]?.edad ?? 8);
    const range = age <= 7 ? 'R1' : age <= 9 ? 'R2' : 'R3';
    // Las consultas eligen solo contenido publicado para la edad y sin claves privadas. Solo se recomiendan
    // cuentos que el niño puede abrir: de mundos abiertos, libres de la biblioteca o asignados por su docente.
    const [candidates] = await c.query<RowDataPacket[]>(
      `WITH candidates AS (SELECT v.id,v.titulo,v.dificultad,
       EXISTS (SELECT 1 FROM contenido_version_habilidad h WHERE h.version_id=v.id AND h.habilidad=?) AS practica,
       EXISTS (SELECT 1 FROM lectura_sesion_lectura s JOIN contenido_version_lectura completed ON completed.id=s.version_lectura_id
         WHERE s.estudiante_id=? AND completed.lectura_id=v.lectura_id AND s.estado='FINALIZADA') AS leida,
       EXISTS (SELECT 1 FROM escuela_asignacion a JOIN escuela_asignacion_destinatario d ON d.asignacion_id=a.id
         JOIN escuela_matricula ma ON ma.aula_id=a.aula_id AND ma.estudiante_id=d.estudiante_id AND ma.estado='ACTIVA'
         JOIN escuela_aula au ON au.id=a.aula_id AND au.estado='ACTIVA'
         WHERE d.estudiante_id=? AND d.estado<>'COMPLETADA' AND a.estado='ACTIVA' AND a.fecha_limite>=UTC_TIMESTAMP(6)
         AND (a.version_lectura_id=v.id OR EXISTS (SELECT 1 FROM aventura_mision_lectura ml WHERE ml.mision_id=a.mision_id AND ml.lectura_id=v.lectura_id))) AS asignada,
       EXISTS (SELECT 1 FROM aventura_mision_lectura ml JOIN aventura_progreso_mision pm ON pm.mision_id=ml.mision_id
         WHERE pm.estudiante_id=? AND pm.estado='EN_CURSO' AND ml.lectura_id=v.lectura_id) AS mision,
       (NOT EXISTS (SELECT 1 FROM aventura_mision_lectura ml WHERE ml.lectura_id=v.lectura_id)
        OR EXISTS (SELECT 1 FROM aventura_mision_lectura ml JOIN aventura_mision mi ON mi.id=ml.mision_id
          JOIN aventura_mundo mu ON mu.id=mi.mundo_id
          LEFT JOIN aventura_progreso_mundo pw ON pw.mundo_id=mu.id AND pw.estudiante_id=?
          WHERE ml.lectura_id=v.lectura_id AND (pw.estado IN ('DISPONIBLE','COMPLETADO') OR (pw.estado IS NULL AND mu.orden=1)))) AS disponible
       FROM contenido_version_lectura v WHERE v.estado='PUBLICADO' AND v.rango_edad=?
       AND EXISTS (SELECT 1 FROM contenido_item i WHERE i.version_id=v.id))
       SELECT * FROM (SELECT *, 'ASIGNADA' AS tipo FROM candidates WHERE asignada=1 ORDER BY leida,id LIMIT 1) assigned
       UNION ALL
       SELECT * FROM (SELECT *, 'PRACTICA' AS tipo FROM candidates WHERE practica=1 AND (disponible=1 OR asignada=1) ORDER BY ABS(CAST(dificultad AS SIGNED)-?),leida,id LIMIT 1) practice
       UNION ALL
       SELECT * FROM (SELECT *, 'MISION' AS tipo FROM candidates WHERE mision=1 AND (disponible=1 OR asignada=1) ORDER BY leida,id LIMIT 1) mission
       UNION ALL
       SELECT * FROM (SELECT *, 'GENERAL' AS tipo FROM candidates WHERE disponible=1 OR asignada=1 ORDER BY leida,ABS(CAST(dificultad AS SIGNED)-?),id LIMIT 1) general`,
      [
        weakest.codigo,
        studentId,
        studentId,
        studentId,
        studentId,
        range,
        practiceDifficulty(weakest.valor),
        practiceDifficulty(weakest.valor),
      ],
    );
    const selected: { row: RowDataPacket; motivo: string }[] = [];
    const choose = (row: RowDataPacket | undefined, reason: string) => {
      if (row && !selected.some((x) => x.row.id === row.id)) selected.push({ row, motivo: reason });
    };
    choose(
      candidates.find((x) => x.tipo === 'ASIGNADA'),
      'Tu docente te propone esta lectura.',
    );
    choose(
      candidates.find((x) => x.tipo === 'PRACTICA'),
      `Practica: ${weakest.nombre.toLowerCase()}.`,
    );
    choose(
      candidates.find((x) => x.tipo === 'MISION'),
      'Continúa la misión que empezaste.',
    );
    if (!selected.length)
      choose(
        candidates.find((x) => x.tipo === 'GENERAL'),
        'Sigue descubriendo historias para practicar tu lectura.',
      );

    const [existing] = await c.query<RowDataPacket[]>(
      "SELECT id,version_lectura_id FROM progreso_recomendacion WHERE estudiante_id=? AND estado='VIGENTE' ORDER BY creado_en,id",
      [studentId],
    );
    const keep = new Set<string>();
    const result = [];
    for (const [index, selection] of selected.entries()) {
      const old = existing.find(
        (x) => x.version_lectura_id === selection.row.id && !keep.has(String(x.id)),
      );
      const id = old ? String(old.id) : randomUUID();
      keep.add(id);
      if (old) {
        await c.query(
          'UPDATE progreso_recomendacion SET habilidad=?,prioridad=?,motivo=? WHERE id=?',
          [weakest.codigo, index + 1, selection.motivo, id],
        );
      } else {
        await c.query(
          'INSERT INTO progreso_recomendacion(id,estudiante_id,version_lectura_id,habilidad,prioridad,motivo) VALUES (?,?,?,?,?,?)',
          [id, studentId, selection.row.id, weakest.codigo, index + 1, selection.motivo],
        );
      }
      result.push({
        id,
        versionId: String(selection.row.id),
        titulo: String(selection.row.titulo),
        motivo: selection.motivo,
      });
    }
    for (const old of existing)
      if (!keep.has(String(old.id))) {
        await c.query("UPDATE progreso_recomendacion SET estado='DESCARTADA' WHERE id=?", [old.id]);
      }
    return result;
  }
}
