import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { Response } from "express";
import { UsuarioAtual } from "../usuarios/usuario-atual.decorator";
import { UsuarioAtualGuard } from "../usuarios/usuario-atual.guard";
import type { UsuarioAutenticado } from "../usuarios/usuario-autenticado";
import { ChamadosService } from "./chamados.service";
import { ClassificarChamadoDto } from "./dto/classificar-chamado.dto";
import { CorrigirResumoDto } from "./dto/corrigir-resumo.dto";
import { RejeitarResumoDto } from "./dto/rejeitar-resumo.dto";
import { ResumirChamadoDto } from "./dto/resumir-chamado.dto";
import { PapeisGuard } from "../auth/papeis.guard";
import { Papeis } from "../auth/papeis.decorator";
import { PapelUsuario } from "../generated/prisma/enums";

@UseGuards(UsuarioAtualGuard, PapeisGuard)
@Controller("chamados")
export class ChamadosController {
  constructor(private readonly chamados: ChamadosService) {}

  @Post("classificar")
  classificar(@Body() dto: ClassificarChamadoDto) {
    return this.chamados.classificar(dto.texto);
  }

  @Papeis(PapelUsuario.SOLICITANTE)
  @Post("resumir")
  resumir(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Body() dto: ResumirChamadoDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    // Se a conexão fecha antes de a resposta terminar (o usuário clicou em
    // "Cancelar"), aborta a chamada ao modelo em vez de seguir até gravar.
    const cancelamento = new AbortController();
    response.on("close", () => {
      if (!response.writableFinished) cancelamento.abort();
    });

    return this.chamados.resumir(usuario, dto.texto, cancelamento.signal);
  }

  @Get()
  listar(@UsuarioAtual() usuario: UsuarioAutenticado) {
    return this.chamados.listar(usuario);
  }

  @Get(":id")
  obter(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.chamados.obter(usuario, id);
  }

  @Papeis(PapelUsuario.ATENDENTE)
  @Patch(":id/confirmar")
  confirmar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.chamados.confirmar(usuario, id);
  }

  @Papeis(PapelUsuario.ATENDENTE)
  @Patch(":id/corrigir")
  corrigir(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: CorrigirResumoDto,
  ) {
    return this.chamados.corrigir(usuario, id, dto);
  }

  @Papeis(PapelUsuario.ATENDENTE)
  @Patch(":id/rejeitar")
  rejeitar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: RejeitarResumoDto,
  ) {
    return this.chamados.rejeitar(usuario, id, dto.motivo);
  }
}
