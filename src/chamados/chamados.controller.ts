import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Patch,
  Post,
} from "@nestjs/common";
import { ClassificarChamadoDto } from "./dto/classificar-chamado.dto";
import { CorrigirResumoDto } from "./dto/corrigir-resumo.dto";
import { RejeitarResumoDto } from "./dto/rejeitar-resumo.dto";
import { ResumirChamadoDto } from "./dto/resumir-chamado.dto";
import { ChamadosService } from "./chamados.service";

@Controller("chamados")
export class ChamadosController {
  constructor(private readonly chamados: ChamadosService) {}

  @Post("classificar")
  classificar(@Body() dto: ClassificarChamadoDto) {
    return this.chamados.classificar(dto.texto);
  }

  @Post("resumir")
  resumir(@Body() dto: ResumirChamadoDto) {
    return this.chamados.resumir(dto.texto);
  }

  @Get()
  listar() {
    return this.chamados.listar();
  }

  @Get(":id")
  obter(@Param("id") id: string) {
    return this.chamados.obter(id);
  }

  @Patch(":id/confirmar")
  confirmar(
    @Param("id") id: string,
    @Headers("x-papel") papel: string | undefined,
  ) {
    return this.chamados.confirmar(id, papel);
  }

  @Patch(":id/corrigir")
  corrigir(
    @Param("id") id: string,
    @Body() dto: CorrigirResumoDto,
    @Headers("x-papel") papel: string | undefined,
  ) {
    return this.chamados.corrigir(id, dto, papel);
  }

  @Patch(":id/rejeitar")
  rejeitar(
    @Param("id") id: string,
    @Body() dto: RejeitarResumoDto,
    @Headers("x-papel") papel: string | undefined,
  ) {
    return this.chamados.rejeitar(id, dto.motivo, papel);
  }
}
