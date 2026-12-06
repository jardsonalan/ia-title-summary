import { SetMetadata } from "@nestjs/common";
import type { PapelUsuario } from "../generated/prisma/enums.js";

export const PAPEIS_CHAVE = "papeis";

export const Papeis = (...papeis: PapelUsuario[]) =>
  SetMetadata(PAPEIS_CHAVE, papeis);
