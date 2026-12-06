import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import type { Request } from "express";
import { PrismaService } from "../prisma/prisma.service.js";
import type { UsuarioAutenticado } from "./usuario-autenticado";

type RequisicaoComUsuario = Request & { usuario?: UsuarioAutenticado };

@Injectable()
export class UsuarioAtualGuard implements CanActivate {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<RequisicaoComUsuario>();
    const [tipo, token] = (req.headers.authorization ?? "").split(" ");

    if (tipo !== "Bearer" || !token) {
      throw new UnauthorizedException("Sessão ausente. Faça login.");
    }

    let id: string;
    try {
      const payload = await this.jwt.verifyAsync<{ sub?: string }>(token);
      if (!payload.sub) throw new Error("sem sub");
      id = payload.sub;
    } catch {
      throw new UnauthorizedException(
        "Sessão inválida ou expirada. Faça login.",
      );
    }

    const usuario = await this.prisma.usuario.findUnique({
      where: { id },
      select: { id: true, nome: true, papel: true },
    });

    if (!usuario) {
      throw new UnauthorizedException(
        "Sessão inválida ou expirada. Faça login.",
      );
    }

    req.usuario = usuario;
    return true;
  }
}
