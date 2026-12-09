import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  UseGuards,
} from "@nestjs/common";
import { UsuarioAtual } from "../usuarios/usuario-atual.decorator";
import { UsuarioAtualGuard } from "../usuarios/usuario-atual.guard";
import type { UsuarioAutenticado } from "../usuarios/usuario-autenticado";
import { AuthService } from "./auth.service";
import { LoginDto } from "./dto/login.dto";
import { ApiBearerAuth } from "@nestjs/swagger";

@Controller("auth")
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post("login")
  @HttpCode(200)
  login(@Body() dto: LoginDto) {
    return this.auth.login(dto.email, dto.senha);
  }

  @ApiBearerAuth()
  @UseGuards(UsuarioAtualGuard)
  @Get("me")
  me(@UsuarioAtual() usuario: UsuarioAutenticado) {
    return usuario;
  }
}
