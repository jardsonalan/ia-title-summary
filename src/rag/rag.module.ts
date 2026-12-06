import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module";
import { UsuarioAtualGuard } from "../usuarios/usuario-atual.guard";
import { BuscaService } from "./busca.service";
import { EmbeddingService } from "./embedding.service";
import { IngestaoService } from "./ingestao.service";
import { RagController } from "./rag.controller";
import { VetorizacaoService } from "./vetorizacao.service";

@Module({
  imports: [PrismaModule],
  controllers: [RagController],
  providers: [
    IngestaoService,
    VetorizacaoService,
    EmbeddingService,
    BuscaService,
    UsuarioAtualGuard,
  ],
  exports: [BuscaService],
})
export class RagModule {}
