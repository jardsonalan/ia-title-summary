import { Global, Module } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtModule } from "@nestjs/jwt";
import { PrismaModule } from "../prisma/prisma.module";
import { AuthController } from "./auth.controller";
import { AuthService } from "./auth.service";
import { PapeisGuard } from "./papeis.guard";

@Global()
@Module({
  imports: [
    PrismaModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        secret: config.getOrThrow<string>("JWT_SECRET"),
        signOptions: {
          expiresIn: Number(
            config.get<string>("JWT_EXPIRES_IN_SECONDS") ?? 28800,
          ),
        },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, PapeisGuard],
  exports: [JwtModule, PrismaModule, PapeisGuard],
})
export class AuthModule {}
