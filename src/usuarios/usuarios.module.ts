import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module";
import { UsuariosController } from "./usuarios.controller";
import { UsuariosDemoSeed } from "./usuarios-demo.seed";

@Module({
  imports: [PrismaModule],
  controllers: [UsuariosController],
  providers: [UsuariosDemoSeed],
})
export class UsuariosModule {}
