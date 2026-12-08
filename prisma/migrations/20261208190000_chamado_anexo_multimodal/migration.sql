-- CreateEnum
CREATE TYPE "TipoAnexoChamado" AS ENUM ('TEXTO', 'IMAGEM');

-- AlterTable
ALTER TABLE "chamados"
  ADD COLUMN "anexoNome" VARCHAR(255),
  ADD COLUMN "anexoMime" VARCHAR(100),
  ADD COLUMN "anexoTipo" "TipoAnexoChamado",
  ADD COLUMN "descricaoAcessivel" VARCHAR(500),
  ADD COLUMN "origensEvidencia" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
