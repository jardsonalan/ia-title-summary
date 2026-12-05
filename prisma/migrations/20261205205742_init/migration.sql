-- CreateEnum
CREATE TYPE "PapelUsuario" AS ENUM ('SOLICITANTE', 'ATENDENTE');

-- CreateEnum
CREATE TYPE "StatusChamado" AS ENUM ('PROPOSTO', 'APROVADO', 'REJEITADO');

-- CreateEnum
CREATE TYPE "AcaoRevisao" AS ENUM ('CONFIRMAR', 'CORRIGIR', 'REJEITAR');

-- CreateEnum
CREATE TYPE "OperacaoIa" AS ENUM ('RESUMIR', 'CLASSIFICAR');

-- CreateEnum
CREATE TYPE "ResultadoExecucao" AS ENUM ('VALIDO', 'FORA_DO_CONTRATO', 'TIMEOUT', 'INDISPONIVEL', 'ERRO');

-- CreateEnum
CREATE TYPE "EtapaFalha" AS ENUM ('ENTRADA', 'INFERENCIA', 'VALIDACAO', 'PERSISTENCIA');

-- CreateTable
CREATE TABLE "usuarios" (
    "id" UUID NOT NULL,
    "nome" VARCHAR(120) NOT NULL,
    "email" VARCHAR(160) NOT NULL,
    "papel" "PapelUsuario" NOT NULL DEFAULT 'SOLICITANTE',
    "criadoEm" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "usuarios_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chamados" (
    "id" UUID NOT NULL,
    "solicitanteId" UUID NOT NULL,
    "textoOriginal" VARCHAR(2000) NOT NULL,
    "status" "StatusChamado" NOT NULL DEFAULT 'PROPOSTO',
    "tituloFinal" VARCHAR(80),
    "resumoFinal" VARCHAR(300),
    "pontosFinais" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "motivoRejeicao" VARCHAR(500),
    "criadoEm" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "chamados_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "propostas_ia" (
    "id" UUID NOT NULL,
    "chamadoId" UUID NOT NULL,
    "execucaoId" UUID NOT NULL,
    "titulo" VARCHAR(80) NOT NULL,
    "resumo" VARCHAR(300) NOT NULL,
    "pontosImportantes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "revisaoHumana" BOOLEAN NOT NULL,
    "criadoEm" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "propostas_ia_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "revisoes" (
    "id" UUID NOT NULL,
    "chamadoId" UUID NOT NULL,
    "propostaId" UUID NOT NULL,
    "revisorId" UUID NOT NULL,
    "acao" "AcaoRevisao" NOT NULL,
    "camposAlterados" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "motivo" VARCHAR(500),
    "criadoEm" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "revisoes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "execucoes_ia" (
    "id" UUID NOT NULL,
    "operacao" "OperacaoIa" NOT NULL,
    "modelo" VARCHAR(80),
    "promptVersao" VARCHAR(40) NOT NULL,
    "duracaoMs" INTEGER,
    "tokensEntrada" INTEGER,
    "tokensSaida" INTEGER,
    "resultado" "ResultadoExecucao" NOT NULL,
    "etapaFalha" "EtapaFalha",
    "categoriaErro" VARCHAR(60),
    "criadoEm" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "execucoes_ia_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "usuarios_email_key" ON "usuarios"("email");

-- CreateIndex
CREATE INDEX "chamados_solicitanteId_criadoEm_idx" ON "chamados"("solicitanteId", "criadoEm" DESC);

-- CreateIndex
CREATE INDEX "chamados_status_idx" ON "chamados"("status");

-- CreateIndex
CREATE UNIQUE INDEX "propostas_ia_execucaoId_key" ON "propostas_ia"("execucaoId");

-- CreateIndex
CREATE INDEX "propostas_ia_chamadoId_idx" ON "propostas_ia"("chamadoId");

-- CreateIndex
CREATE INDEX "revisoes_chamadoId_criadoEm_idx" ON "revisoes"("chamadoId", "criadoEm");

-- CreateIndex
CREATE INDEX "execucoes_ia_operacao_criadoEm_idx" ON "execucoes_ia"("operacao", "criadoEm");

-- CreateIndex
CREATE INDEX "execucoes_ia_resultado_idx" ON "execucoes_ia"("resultado");

-- AddForeignKey
ALTER TABLE "chamados" ADD CONSTRAINT "chamados_solicitanteId_fkey" FOREIGN KEY ("solicitanteId") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "propostas_ia" ADD CONSTRAINT "propostas_ia_chamadoId_fkey" FOREIGN KEY ("chamadoId") REFERENCES "chamados"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "propostas_ia" ADD CONSTRAINT "propostas_ia_execucaoId_fkey" FOREIGN KEY ("execucaoId") REFERENCES "execucoes_ia"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "revisoes" ADD CONSTRAINT "revisoes_chamadoId_fkey" FOREIGN KEY ("chamadoId") REFERENCES "chamados"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "revisoes" ADD CONSTRAINT "revisoes_propostaId_fkey" FOREIGN KEY ("propostaId") REFERENCES "propostas_ia"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "revisoes" ADD CONSTRAINT "revisoes_revisorId_fkey" FOREIGN KEY ("revisorId") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
