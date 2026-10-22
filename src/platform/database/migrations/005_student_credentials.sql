ALTER TABLE iam_perfil_estudiante
  MODIFY anio_nacimiento SMALLINT UNSIGNED NULL,
  MODIFY mes_nacimiento TINYINT UNSIGNED NULL,
  MODIFY pin_hash VARCHAR(255) NULL,
  MODIFY responsable_principal_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  MODIFY consentimiento_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  ADD COLUMN usuario VARCHAR(30) CHARACTER SET ascii COLLATE ascii_general_ci NULL UNIQUE,
  ADD COLUMN password_hash VARCHAR(255) NULL,
  ADD COLUMN edad_registro TINYINT UNSIGNED NULL,
  ADD CONSTRAINT chk_student_age CHECK (edad_registro IS NULL OR edad_registro BETWEEN 1 AND 120);
ALTER TABLE iam_refresh_token
  MODIFY contexto ENUM('ADULTO','FAMILIA','AULA','ESTUDIANTE') NOT NULL DEFAULT 'ADULTO';
