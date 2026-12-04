import { Controller, Get, Post } from "@nestjs/common";
import { IngestaoService } from "./ingestao.service";
import { VetorizacaoService } from "./vetorizacao.service";

@Controller("rag")
export class RagController {
  constructor(
    private readonly ingestao: IngestaoService,
    private readonly vetorizacao: VetorizacaoService,
  ) {}

  @Post("ingestao")
  executarIngestao() {
    return this.ingestao.executar();
  }

  @Get("ingestao/status")
  statusIngestao() {
    return this.ingestao.status();
  }

  @Post("vetorizacao")
  executarVetorizacao() {
    return this.vetorizacao.executar();
  }
}
