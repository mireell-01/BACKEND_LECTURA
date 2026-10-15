-- Conserva el comprobante del solicitante sin mantener el identificador del menor eliminado.
ALTER TABLE iam_solicitud_datos MODIFY estudiante_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL;
CREATE TABLE IF NOT EXISTS iam_estadistica_anonima (
  habilidad VARCHAR(3) NOT NULL PRIMARY KEY,
  perfiles BIGINT UNSIGNED NOT NULL DEFAULT 0,
  suma_valores DECIMAL(18,2) NOT NULL DEFAULT 0
) ENGINE=InnoDB;
DELIMITER $$
CREATE OR REPLACE PROCEDURE iam_exigir_eliminacion(IN estudiante CHAR(36))
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM iam_solicitud_datos s JOIN iam_perfil_estudiante p ON p.id=s.estudiante_id
    WHERE p.id=estudiante AND p.estado='PENDIENTE_ELIMINACION' AND s.tipo='ELIMINACION' AND s.estado='EN_PROCESO'
  ) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Registro inmutable: requiere eliminacion autorizada en proceso';
  END IF;
END$$
CREATE OR REPLACE TRIGGER tr_gamificacion_asiento_puntos_delete BEFORE DELETE ON gamificacion_asiento_puntos
FOR EACH ROW CALL iam_exigir_eliminacion(OLD.estudiante_id)$$
CREATE OR REPLACE TRIGGER tr_gamificacion_movimiento_moneda_delete BEFORE DELETE ON gamificacion_movimiento_moneda
FOR EACH ROW CALL iam_exigir_eliminacion(OLD.estudiante_id)$$
CREATE OR REPLACE TRIGGER tr_gamificacion_insignia_otorgada_delete BEFORE DELETE ON gamificacion_insignia_otorgada
FOR EACH ROW CALL iam_exigir_eliminacion(OLD.estudiante_id)$$
CREATE OR REPLACE TRIGGER tr_admin_auditoria_update BEFORE UPDATE ON admin_auditoria
FOR EACH ROW
BEGIN
  IF NOT (
    NEW.actor_id IS NULL AND NEW.entidad_id IS NULL AND NEW.metadatos IS NULL AND NEW.request_id IS NULL
    AND NEW.id=OLD.id AND NEW.actor_tipo=OLD.actor_tipo AND NEW.accion=OLD.accion AND NEW.entidad=OLD.entidad AND NEW.creado_en=OLD.creado_en
    AND EXISTS (SELECT 1 FROM iam_solicitud_datos s JOIN iam_perfil_estudiante p ON p.id=s.estudiante_id
      WHERE p.estado='PENDIENTE_ELIMINACION' AND s.tipo='ELIMINACION' AND s.estado='EN_PROCESO'
      AND ((OLD.actor_tipo='ESTUDIANTE' AND OLD.actor_id=p.id) OR OLD.entidad_id=p.id))
  ) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Auditoria inmutable: solo admite anonimizar una eliminacion autorizada';
  END IF;
END$$
DELIMITER ;
