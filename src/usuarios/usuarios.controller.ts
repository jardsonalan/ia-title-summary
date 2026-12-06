import { Controller, Get, NotFoundException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PrismaService } from "../prisma/prisma.service.js";

@Controller("usuarios")
export class UsuariosController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  @Get("demo")
  async demo() {
    if (this.config.get<string>("SEED_DEMO_USERS") !== "true") {
      throw new NotFoundException();
    }
    return this.prisma.usuario.findMany({
      select: { id: true, nome: true, papel: true },
      orderBy: { nome: "asc" },
    });
  }
}
