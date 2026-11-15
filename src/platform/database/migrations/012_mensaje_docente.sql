-- Mensajes cortos de ánimo de la docente para un estudiante de su aula («¡Muy bien, Luna! ⭐»). Aditiva.
CREATE TABLE IF NOT EXISTS escuela_mensaje_docente (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
  aula_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  docente_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  estudiante_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  texto VARCHAR(140) NOT NULL,
  creado_en DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  leido_en DATETIME(6) NULL,
  KEY idx_mensaje_estudiante (estudiante_id, creado_en),
  CONSTRAINT fk_mensaje_aula FOREIGN KEY (aula_id) REFERENCES escuela_aula (id),
  CONSTRAINT fk_mensaje_estudiante FOREIGN KEY (estudiante_id) REFERENCES iam_perfil_estudiante (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
