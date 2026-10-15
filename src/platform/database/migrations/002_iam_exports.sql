CREATE TABLE IF NOT EXISTS iam_exportacion (
  solicitud_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
  json_datos MEDIUMBLOB NOT NULL,
  pdf_datos MEDIUMBLOB NOT NULL,
  vence_en DATETIME(6) NOT NULL,
  FOREIGN KEY (solicitud_id) REFERENCES iam_solicitud_datos (id),
  INDEX ix_exportacion_vence (vence_en)
) ENGINE=InnoDB;
