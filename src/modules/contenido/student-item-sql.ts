/** Filtro defensivo para fixtures históricas. Requiere los alias i (ítem) y a (actividad).
 * No certifica calidad pedagógica: impide mostrar contenido marcado explícitamente para pruebas.
 */
export const STUDENT_ITEM_SQL = `
  i.enunciado NOT LIKE 'Ítem de integración %'
  AND i.enunciado NOT LIKE 'Ítem técnico %'
  AND COALESCE(a.instrucciones,'') NOT LIKE '%no usar con estudiantes%'
  AND COALESCE(a.instrucciones,'') NOT LIKE '%exclusiva del banco de pruebas%'
  AND COALESCE(i.explicacion_modelada,'') NOT LIKE '%no es material pedagógico%'
  AND COALESCE(i.explicacion_modelada,'') NOT LIKE '%no es contenido pedagógico%'
  AND NOT EXISTS(SELECT 1 FROM contenido_opcion_item technical_option
    WHERE technical_option.item_id=i.id AND technical_option.texto LIKE 'Opción técnica marcada%')`;
