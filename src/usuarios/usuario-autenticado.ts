import type { PapelUsuario } from "../generated/prisma/enums.js";

export interface UsuarioAutenticado {
  id: string;
  nome: string;
  papel: PapelUsuario;
}
