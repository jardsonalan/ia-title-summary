import { createParamDecorator, ExecutionContext } from "@nestjs/common";
import { UsuarioAutenticado } from "./usuario-autenticado";

export const UsuarioAtual = createParamDecorator(
  (_dados: unknown, context: ExecutionContext): UsuarioAutenticado =>
    context.switchToHttp().getRequest<{ usuario: UsuarioAutenticado }>()
      .usuario,
);
