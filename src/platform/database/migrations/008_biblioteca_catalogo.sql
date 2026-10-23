-- Campos editoriales aditivos de Biblioteca. No altera registros existentes.
ALTER TABLE contenido_version_lectura
  ADD COLUMN autor_credito VARCHAR(160) NOT NULL DEFAULT 'Equipo LectoAventura' AFTER titulo;

ALTER TABLE contenido_recurso
  ADD COLUMN uso ENUM('PORTADA','ILUSTRACION') NOT NULL DEFAULT 'ILUSTRACION' AFTER tipo;

CREATE INDEX ix_contenido_catalogo_publicado
  ON contenido_version_lectura (estado, rango_edad, dificultad, tematica, tipo_texto);
