import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { ChamadosModule } from "./chamados/chamados.module";
import { ConversasModule } from "./conversas/conversas.module";
import { IaModule } from "./ia/ia.module";
import { RagModule } from "./rag/rag.module";
import { PrismaModule } from "./prisma/prisma.module";
import { UsuariosModule } from "./usuarios/usuarios.module";
import { AuthModule } from "./auth/auth.module";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    AuthModule,
    PrismaModule,
    IaModule,
    ChamadosModule,
    ConversasModule,
    RagModule,
    UsuariosModule,
  ],
})
export class AppModule {}
