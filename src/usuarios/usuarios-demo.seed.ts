import { Injectable, Logger, OnApplicationBootstrap } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { hashSenha } from "../auth/senha";
import { PrismaService } from "../prisma/prisma.service.js";

export const USUARIOS_DEMO = [
  {
    id: "00000000-0000-4000-8000-000000000001",
    nome: "Jardson Solicitante",
    email: "solicitante@exemplo.test",
    papel: "SOLICITANTE" as const,
  },
  {
    id: "00000000-0000-4000-8000-000000000002",
    nome: "Ian Atendente",
    email: "atendente@exemplo.test",
    papel: "ATENDENTE" as const,
  },
];

@Injectable()
export class UsuariosDemoSeed implements OnApplicationBootstrap {
  private readonly logger = new Logger(UsuariosDemoSeed.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    if (this.config.get<string>("SEED_DEMO_USERS") !== "true") return;

    // A senha vem do .env: nenhuma senha fica escrita no código nem no Git.
    const senha = this.config.get<string>("SEED_DEMO_PASSWORD");
    if (!senha || senha.length < 8) {
      this.logger.warn(
        "SEED_DEMO_PASSWORD ausente ou com menos de 8 caracteres: usuários de demonstração não criados.",
      );
      return;
    }

    const senhaHash = await hashSenha(senha);

    for (const usuario of USUARIOS_DEMO) {
      await this.prisma.usuario.upsert({
        where: { email: usuario.email },
        update: { nome: usuario.nome, papel: usuario.papel, senhaHash },
        create: { ...usuario, senhaHash },
      });
    }
    this.logger.log(
      `Usuários de demonstração garantidos: ${USUARIOS_DEMO.length}`,
    );
  }
}
