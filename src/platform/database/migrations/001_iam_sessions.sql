-- Aplicar una vez sobre bd_lectura en MariaDB. No borra registros.
USE bd_lectura;
ALTER TABLE iam_refresh_token
  ADD COLUMN ultima_actividad_en DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  ADD COLUMN contexto ENUM('ADULTO','FAMILIA','AULA') NOT NULL DEFAULT 'ADULTO',
  ADD COLUMN mfa_verificada BOOLEAN NOT NULL DEFAULT FALSE;
CREATE INDEX ix_iam_sesion_adulto ON iam_refresh_token (cuenta_id, revocado_en);
CREATE INDEX ix_iam_sesion_estudiante ON iam_refresh_token (estudiante_id, revocado_en);
