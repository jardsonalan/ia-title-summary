import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import type { Response } from "express";
import { memoryStorage } from "multer";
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
import { ANEXO_LIMITE_BYTES } from "./anexo-chamado";
import { ApiBearerAuth, ApiBody, ApiConsumes } from "@nestjs/swagger";

@UseGuards(UsuarioAtualGuard, PapeisGuard)
@Controller("chamados")
export class ChamadosController {
  constructor(private readonly chamados: ChamadosService) {}

  @ApiBearerAuth()
  @Post("classificar")
  classificar(@Body() dto: ClassificarChamadoDto) {
    return this.chamados.classificar(dto.texto);
  }

  @ApiBearerAuth()
  @ApiConsumes("multipart/form-data")
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        arquivo: {
          type: 'string',
          format: 'binary',
        },
      },
    },
  })
  @Papeis(PapelUsuario.SOLICITANTE)
  @Post("resumir")
  @UseInterceptors(
    FileInterceptor("arquivo", {
      storage: memoryStorage(),
      limits: {
        fileSize: ANEXO_LIMITE_BYTES,
        files: 1,
      },
    }),
  )
  resumir(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Body() dto: ResumirChamadoDto,
    @UploadedFile() arquivo: Express.Multer.File | undefined,
    @Res({ passthrough: true }) response: Response,
  ) {
    // Se a conexão fecha antes de a resposta terminar (o usuário clicou em
    // "Cancelar"), aborta a chamada ao modelo em vez de seguir até gravar.
    const cancelamento = new AbortController();
    response.on("close", () => {
      if (!response.writableFinished) cancelamento.abort();
    });

    return this.chamados.resumir(
      usuario,
      { texto: dto.texto, arquivo },
      cancelamento.signal,
    );
  }

  @ApiBearerAuth()
  @Get()
  listar(@UsuarioAtual() usuario: UsuarioAutenticado) {
    return this.chamados.listar(usuario);
  }

  @ApiBearerAuth()
  @Get(":id")
  obter(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.chamados.obter(usuario, id);
  }

  @ApiBearerAuth()
  @Papeis(PapelUsuario.ATENDENTE)
  @Patch(":id/confirmar")
  confirmar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.chamados.confirmar(usuario, id);
  }

  @ApiBearerAuth()
  @Papeis(PapelUsuario.ATENDENTE)
  @Patch(":id/corrigir")
  corrigir(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: CorrigirResumoDto,
  ) {
    return this.chamados.corrigir(usuario, id, dto);
  }

  @ApiBearerAuth()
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
