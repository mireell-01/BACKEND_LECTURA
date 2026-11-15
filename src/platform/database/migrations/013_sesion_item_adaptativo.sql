-- Preguntas elegidas para cada sesión según el nivel del niño (cuentos con más de 8 preguntas). Aditiva:
-- una sesión sin filas aquí usa todas las preguntas del cuento, como antes.
CREATE TABLE IF NOT EXISTS lectura_sesion_item (
  sesion_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  item_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  PRIMARY KEY (sesion_id, item_id),
  CONSTRAINT fk_sesion_item_sesion FOREIGN KEY (sesion_id) REFERENCES lectura_sesion_lectura (id),
  CONSTRAINT fk_sesion_item_item FOREIGN KEY (item_id) REFERENCES contenido_item (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
