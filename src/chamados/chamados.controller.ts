import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from "@nestjs/common";
import { UsuarioAtual } from "../usuarios/usuario-atual.decorator";
import { UsuarioAtualGuard } from "../usuarios/usuario-atual.guard";
import type { UsuarioAutenticado } from "../usuarios/usuario-autenticado";
import { ChamadosService } from "./chamados.service";
import { ClassificarChamadoDto } from "./dto/classificar-chamado.dto";
import { CorrigirResumoDto } from "./dto/corrigir-resumo.dto";
import { RejeitarResumoDto } from "./dto/rejeitar-resumo.dto";
import { ResumirChamadoDto } from "./dto/resumir-chamado.dto";

@UseGuards(UsuarioAtualGuard)
@Controller("chamados")
export class ChamadosController {
  constructor(private readonly chamados: ChamadosService) {}

  @Post("classificar")
  classificar(@Body() dto: ClassificarChamadoDto) {
    return this.chamados.classificar(dto.texto);
  }

  @Post("resumir")
  resumir(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Body() dto: ResumirChamadoDto,
  ) {
    return this.chamados.resumir(usuario, dto.texto);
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

  @Patch(":id/confirmar")
  confirmar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.chamados.confirmar(usuario, id);
  }

  @Patch(":id/corrigir")
  corrigir(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: CorrigirResumoDto,
  ) {
    return this.chamados.corrigir(usuario, id, dto);
  }

  @Patch(":id/rejeitar")
  rejeitar(
    @UsuarioAtual() usuario: UsuarioAutenticado,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: RejeitarResumoDto,
  ) {
    return this.chamados.rejeitar(usuario, id, dto.motivo);
  }
}
