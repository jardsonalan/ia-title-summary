import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module";
import { UsuariosDemoSeed } from "./usuarios-demo.seed";

@Module({
  imports: [PrismaModule],
  providers: [UsuariosDemoSeed],
})
export class UsuariosModule {}
