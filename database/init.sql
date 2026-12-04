CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS rag_documentos (
  id VARCHAR(64) PRIMARY KEY,
  titulo TEXT NOT NULL,
  origem TEXT NOT NULL UNIQUE,
  checksum VARCHAR(64),
  processado_em TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS rag_trechos (
  id VARCHAR(96) PRIMARY KEY,
  documento_id VARCHAR(64) NOT NULL
    REFERENCES rag_documentos(id) ON DELETE CASCADE,
  ordem INTEGER NOT NULL,
  texto TEXT NOT NULL,
  origem TEXT NOT NULL,
  modelo_embedding TEXT NOT NULL,
  embedding vector(768) NOT NULL,
  vetorizado_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (documento_id, ordem)
);