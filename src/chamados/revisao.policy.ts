import { ForbiddenException } from "@nestjs/common";

/** Único papel autorizado a confirmar, corrigir ou rejeitar. */
export const PAPEL_ATENDENTE = "atendente";

export function assertPodeRevisar(papel: string | undefined): void {
  if (papel !== PAPEL_ATENDENTE) {
    throw new ForbiddenException(
      "Somente o papel atendente pode confirmar, corrigir ou rejeitar o resumo",
    );
  }
}
