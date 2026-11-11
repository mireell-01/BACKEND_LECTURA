-- Módulo 8: asistente de lectura (RF-072 a RF-074). Aditiva: no modifica datos existentes.
CREATE TABLE IF NOT EXISTS asistente_conversacion (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
  estudiante_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  sesion_lectura_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  limite_turnos TINYINT UNSIGNED NOT NULL DEFAULT 10,
  creado_en DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  vence_en DATETIME(6) NOT NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS asistente_turno (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
  conversacion_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  numero SMALLINT UNSIGNED NOT NULL,
  emisor ENUM('ESTUDIANTE','ASISTENTE') NOT NULL,
  contenido_filtrado TEXT NOT NULL,
  bloqueado BOOLEAN NOT NULL DEFAULT FALSE,
  motivo_bloqueo VARCHAR(255),
  creado_en DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  UNIQUE (conversacion_id, numero),
  FOREIGN KEY (conversacion_id) REFERENCES asistente_conversacion (id)
) ENGINE=InnoDB;

-- Una conversación por sesión de lectura; la retención de 30 días se consulta por vencimiento.
CREATE UNIQUE INDEX IF NOT EXISTS ux_asistente_conversacion_sesion ON asistente_conversacion (sesion_lectura_id);
CREATE INDEX IF NOT EXISTS ix_asistente_conversacion_vence ON asistente_conversacion (vence_en);

-- RF-072: activación por estudiante, decidida por su familia o su docente. Gana el último cambio.
CREATE TABLE IF NOT EXISTS asistente_activacion (
  estudiante_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
  activo BOOLEAN NOT NULL,
  cambiado_por CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  rol ENUM('FAMILIAR','DOCENTE') NOT NULL,
  actualizado_en DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  FOREIGN KEY (estudiante_id) REFERENCES iam_perfil_estudiante (id)
) ENGINE=InnoDB;

INSERT IGNORE INTO admin_feature_flag (codigo,habilitado,descripcion)
VALUES ('ASISTENTE_IA',FALSE,'V1.0: activar después de validar filtros y límites');
