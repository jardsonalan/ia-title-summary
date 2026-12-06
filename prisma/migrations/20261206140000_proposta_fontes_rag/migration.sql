-- AlterEnum
ALTER TYPE "EtapaFalha" ADD VALUE 'RECUPERACAO';

-- AlterTable
ALTER TABLE "propostas_ia" ADD COLUMN "fontes" JSONB NOT NULL DEFAULT '[]';
