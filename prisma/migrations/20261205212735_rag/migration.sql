CREATE EXTENSION IF NOT EXISTS vector;

-- CreateTable
CREATE TABLE "rag_documentos" (
    "id" VARCHAR(64) NOT NULL,
    "titulo" TEXT NOT NULL,
    "origem" TEXT NOT NULL,
    "checksum" VARCHAR(64),
    "processado_em" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rag_documentos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rag_trechos" (
    "id" VARCHAR(96) NOT NULL,
    "documento_id" VARCHAR(64) NOT NULL,
    "ordem" INTEGER NOT NULL,
    "texto" TEXT NOT NULL,
    "origem" TEXT NOT NULL,
    "modelo_embedding" TEXT NOT NULL,
    "embedding" vector(768) NOT NULL,
    "vetorizado_em" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rag_trechos_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "rag_documentos_origem_key" ON "rag_documentos"("origem");

-- CreateIndex
CREATE UNIQUE INDEX "rag_trechos_documento_id_ordem_key" ON "rag_trechos"("documento_id", "ordem");

-- AddForeignKey
ALTER TABLE "rag_trechos" ADD CONSTRAINT "rag_trechos_documento_id_fkey" FOREIGN KEY ("documento_id") REFERENCES "rag_documentos"("id") ON DELETE CASCADE ON UPDATE CASCADE;
