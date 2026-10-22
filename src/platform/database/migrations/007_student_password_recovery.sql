-- Tokens de recuperación de contraseña para estudiantes; nunca se almacena el token original.
CREATE TABLE IF NOT EXISTS iam_token_recuperacion_estudiante (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
  estudiante_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
  vence_en DATETIME(6) NOT NULL,
  usado_en DATETIME(6),
  creado_en DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  INDEX ix_token_recuperacion_estudiante_activo (estudiante_id, usado_en, vence_en),
  FOREIGN KEY (estudiante_id) REFERENCES iam_perfil_estudiante (id)
) ENGINE=InnoDB;
