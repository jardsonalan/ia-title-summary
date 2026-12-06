import { Injectable, UnauthorizedException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { PrismaService } from "../prisma/prisma.service.js";
import { hashSenha, verificarSenha } from "./senha";

export interface SessaoResposta {
  accessToken: string;
  usuario: { id: string; nome: string; papel: "SOLICITANTE" | "ATENDENTE" };
}

const MENSAGEM = "E-mail ou senha inválidos";

@Injectable()
export class AuthService {
  private hashFalso?: Promise<string>;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async login(email: string, senha: string): Promise<SessaoResposta> {
    const usuario = await this.prisma.usuario.findUnique({
      where: { email: email.trim().toLowerCase() },
      select: { id: true, nome: true, papel: true, senhaHash: true },
    });

    this.hashFalso ??= hashSenha(`falso-${Math.random()}`);
    const hash = usuario?.senhaHash ?? (await this.hashFalso);
    const confere = await verificarSenha(senha, hash);

    if (!usuario || !usuario.senhaHash || !confere) {
      throw new UnauthorizedException(MENSAGEM);
    }

    const accessToken = await this.jwt.signAsync({ sub: usuario.id });

    return {
      accessToken,
      usuario: { id: usuario.id, nome: usuario.nome, papel: usuario.papel },
    };
  }
}
