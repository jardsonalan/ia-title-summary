import { Module } from "@nestjs/common";
import { IngestaoService } from "./ingestao.service";
import { RagController } from "./rag.controller";
import { VetorizacaoService } from "./vetorizacao.service";

@Module({
  controllers: [RagController],
  providers: [IngestaoService, VetorizacaoService],
})
export class RagModule {}
