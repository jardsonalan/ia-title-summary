import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { PapelUsuario } from "../generated/prisma/enums.js";
import type { UsuarioAutenticado } from "../usuarios/usuario-autenticado";
import { PAPEIS_CHAVE } from "./papeis.decorator";

@Injectable()
export class PapeisGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const exigidos = this.reflector.getAllAndOverride<
      PapelUsuario[] | undefined
    >(PAPEIS_CHAVE, [context.getHandler(), context.getClass()]);
    if (!exigidos || exigidos.length === 0) return true;

    const { usuario } = context
      .switchToHttp()
      .getRequest<{ usuario?: UsuarioAutenticado }>();

    if (!usuario || !exigidos.includes(usuario.papel)) {
      throw new ForbiddenException("Seu perfil não tem acesso a este recurso");
    }
    return true;
  }
}
