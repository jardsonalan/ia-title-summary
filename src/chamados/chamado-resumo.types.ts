import type { ResumoChamado } from "./resumo.chamado";

export type StatusChamadoResumo =
  | "proposto"
  | "aprovado"
  | "rejeitado";

export interface PropostaIa extends ResumoChamado {
  modelo: string;
}

export interface RegistroChamadoResumo {
  id: string;
  solicitanteId: string;
  textoOriginal: string;
  propostaIa: PropostaIa;
  /** null enquanto ainda não houve confirmação/correção */
  resultadoFinal: Omit<ResumoChamado, "revisaoHumana"> | null;
  status: StatusChamadoResumo;
  motivoRejeicao: string | null;
  revisadoPor: string | null;
  criadoEm: string;
  atualizadoEm: string;
}
