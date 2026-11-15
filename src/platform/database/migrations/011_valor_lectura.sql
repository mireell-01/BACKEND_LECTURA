-- Mensaje formativo de cada cuento: valor, moraleja y una pregunta para la vida del niño.
-- Se guarda por lectura (no por versión) para no modificar contenido publicado. Aditiva.
CREATE TABLE IF NOT EXISTS contenido_valor_lectura (
  lectura_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
  valor VARCHAR(60) NOT NULL,
  emoji VARCHAR(16) NOT NULL,
  moraleja VARCHAR(400) NOT NULL,
  pregunta VARCHAR(300) NOT NULL,
  actualizado_en DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
  CONSTRAINT fk_valor_lectura FOREIGN KEY (lectura_id) REFERENCES contenido_lectura (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
