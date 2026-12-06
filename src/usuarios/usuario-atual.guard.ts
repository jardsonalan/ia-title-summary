import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import type { Request } from "express";
import { PrismaService } from "../prisma/prisma.service.js";
import { UsuarioAutenticado } from "./usuario-autenticado.js";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type RequisicaoComUsuario = Request & { usuario?: UsuarioAutenticado };

@Injectable()
export class UsuarioAtualGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<RequisicaoComUsuario>();
    const id = req.headers["x-usuario-id"];

    if (typeof id !== "string" || !UUID.test(id)) {
      throw new UnauthorizedException("Usuário não identificado");
    }

    const usuario = await this.prisma.usuario.findUnique({
      where: { id },
      select: { id: true, nome: true, papel: true },
    });

    if (!usuario) {
      throw new UnauthorizedException("Usuário não identificado");
    }

    req.usuario = usuario;
    return true;
  }
}