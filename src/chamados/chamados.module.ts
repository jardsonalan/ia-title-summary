import { Module } from "@nestjs/common";
import { IaModule } from "../ia/ia.module";
import { AvaliadorClassificacaoService } from "./avaliacao/avaliador-classificacao.service";
import { ChamadosController } from "./chamados.controller";
import { ChamadosRepository } from "./chamados.repository";
import { ChamadosService } from "./chamados.service";

@Module({
  imports: [IaModule],
  controllers: [ChamadosController],
  providers: [
    ChamadosService,
    ChamadosRepository,
    AvaliadorClassificacaoService,
  ],
  exports: [AvaliadorClassificacaoService],
})
export class ChamadosModule {}
