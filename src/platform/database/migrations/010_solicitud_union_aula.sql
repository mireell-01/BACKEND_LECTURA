-- Solicitudes para unirse a un aula: un estudiante con cuenta propia escribe el código que le dio su docente
-- y ella acepta o rechaza. Aditiva: no modifica datos existentes.
CREATE TABLE IF NOT EXISTS escuela_solicitud_union (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
  aula_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  estudiante_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  estado ENUM('PENDIENTE','ACEPTADA','RECHAZADA') NOT NULL DEFAULT 'PENDIENTE',
  creado_en DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  resuelto_en DATETIME(6) NULL,
  resuelto_por CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  UNIQUE KEY uq_solicitud_union_aula_estudiante (aula_id, estudiante_id),
  KEY ix_solicitud_union_aula_estado (aula_id, estado),
  CONSTRAINT fk_solicitud_union_aula FOREIGN KEY (aula_id) REFERENCES escuela_aula (id),
  CONSTRAINT fk_solicitud_union_estudiante FOREIGN KEY (estudiante_id) REFERENCES iam_perfil_estudiante (id)
) ENGINE=InnoDB;
