import { ForbiddenException } from "@nestjs/common";
import { PapelUsuario } from "../generated/prisma/enums.js";
import { UsuarioAutenticado } from "../usuarios/usuario-autenticado.js";

export function assertPodeRevisar(usuario: UsuarioAutenticado): void {
  if (usuario.papel !== PapelUsuario.ATENDENTE) {
    throw new ForbiddenException(
      "Somente o papel atendente pode confirmar, corrigir ou rejeitar o resumo",
    );
  }
}