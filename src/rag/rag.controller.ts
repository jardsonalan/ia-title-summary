import {
  Controller,
  ForbiddenException,
  Get,
  Post,
  UseGuards,
} from "@nestjs/common";
import { PapelUsuario } from "../generated/prisma/enums.js";
import { UsuarioAtual } from "../usuarios/usuario-atual.decorator";
import { UsuarioAtualGuard } from "../usuarios/usuario-atual.guard";
import type { UsuarioAutenticado } from "../usuarios/usuario-autenticado";
import { IngestaoService } from "./ingestao.service";
import { VetorizacaoService } from "./vetorizacao.service";
import { ApiBearerAuth } from "@nestjs/swagger";

function exigirAtendente(usuario: UsuarioAutenticado): void {
  if (usuario.papel !== PapelUsuario.ATENDENTE) {
    throw new ForbiddenException(
      "Somente o papel atendente pode reindexar a base de conhecimento",
    );
  }
}

@UseGuards(UsuarioAtualGuard)
@Controller("rag")
export class RagController {
  constructor(
    private readonly ingestao: IngestaoService,
    private readonly vetorizacao: VetorizacaoService,
  ) {}

  @ApiBearerAuth()
  @Post("ingestao")
  executarIngestao(@UsuarioAtual() usuario: UsuarioAutenticado) {
    exigirAtendente(usuario);
    return this.ingestao.executar();
  }

  @ApiBearerAuth()
  @Get("ingestao/status")
  statusIngestao() {
    return this.ingestao.status();
  }

  @ApiBearerAuth()
  @Post("vetorizacao")
  executarVetorizacao(@UsuarioAtual() usuario: UsuarioAutenticado) {
    exigirAtendente(usuario);
    return this.vetorizacao.executar();
  }
}
