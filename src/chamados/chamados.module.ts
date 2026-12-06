import { Module } from "@nestjs/common";
import { IaModule } from "../ia/ia.module";
import { PrismaModule } from "../prisma/prisma.module";
import { RagModule } from "../rag/rag.module";
import { UsuarioAtualGuard } from "../usuarios/usuario-atual.guard";
import { AvaliadorClassificacaoService } from "./avaliacao/avaliador-classificacao.service";
import { ChamadosController } from "./chamados.controller";
import { ChamadosRepository } from "./chamados.repository";
import { ChamadosService } from "./chamados.service";

@Module({
  imports: [IaModule, PrismaModule, RagModule],
  controllers: [ChamadosController],
  providers: [
    ChamadosService,
    ChamadosRepository,
    AvaliadorClassificacaoService,
    UsuarioAtualGuard,
  ],
  exports: [AvaliadorClassificacaoService],
})
export class ChamadosModule {}
