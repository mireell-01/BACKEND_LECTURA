DELIMITER $$
CREATE OR REPLACE TRIGGER tr_perfil_consentimiento_insert BEFORE INSERT ON iam_perfil_estudiante
FOR EACH ROW
BEGIN
  DECLARE valido INT DEFAULT 0;
  IF NEW.usuario IS NOT NULL THEN
    IF NEW.usuario NOT REGEXP '^[a-z0-9_]{3,30}$' OR NEW.password_hash IS NULL OR NEW.edad_registro IS NULL THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'La cuenta requiere usuario, contraseña y edad';
    END IF;
  ELSE
    SELECT COUNT(*) INTO valido FROM iam_consentimiento
      WHERE id=NEW.consentimiento_id AND revocado_en IS NULL AND otorgante_id=NEW.responsable_principal_id;
    IF valido=0 THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'El perfil requiere consentimiento vigente de su responsable';
    END IF;
    IF NEW.anio_nacimiento IS NULL OR NEW.mes_nacimiento IS NULL OR NEW.pin_hash IS NULL OR
      TIMESTAMPDIFF(MONTH, STR_TO_DATE(CONCAT(NEW.anio_nacimiento,'-',LPAD(NEW.mes_nacimiento,2,'0'),'-01'),'%Y-%m-%d'),CURRENT_DATE) NOT BETWEEN 60 AND 167 THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'El perfil anterior requiere nacimiento y PIN válidos';
    END IF;
  END IF;
END$$
CREATE OR REPLACE TRIGGER tr_perfil_consentimiento_update BEFORE UPDATE ON iam_perfil_estudiante
FOR EACH ROW
BEGIN
  DECLARE valido INT DEFAULT 0;
  IF NEW.usuario IS NOT NULL THEN
    IF NEW.usuario NOT REGEXP '^[a-z0-9_]{3,30}$' OR NEW.password_hash IS NULL OR NEW.edad_registro IS NULL THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'La cuenta requiere usuario, contraseña y edad';
    END IF;
  ELSEIF NEW.estado='ACTIVO' THEN
    SELECT COUNT(*) INTO valido FROM iam_consentimiento
      WHERE id=NEW.consentimiento_id AND revocado_en IS NULL AND otorgante_id=NEW.responsable_principal_id;
    IF valido=0 THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Un perfil activo requiere consentimiento vigente';
    END IF;
  END IF;
END$$
DELIMITER ;
