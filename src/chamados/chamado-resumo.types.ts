import type { OrigemEvidencia } from "./anexo-chamado";
import type { ResumoChamado } from "./resumo.chamado";

export type StatusChamadoResumo =
  | "proposto"
  | "aprovado"
  | "rejeitado";

/**
 * Fonte da base de conhecimento usada na proposta. Guarda só metadados:
 * o texto do trecho fica em `rag_trechos`, não é copiado para o chamado.
 * (`type`, não `interface`: precisa ser aceito como JSON pelo Prisma.)
 */
export type FonteResumo = {
  trechoId: string;
  documento: string;
  titulo: string;
  similaridade: number;
};

/** Metadados do anexo. O conteúdo do arquivo nunca é persistido. */
export type AnexoChamadoMeta = {
  nome: string;
  mime: string;
  tipo: "TEXTO" | "IMAGEM";
  descricaoAcessivel: string | null;
};

export interface PropostaIa extends ResumoChamado {
  modelo: string;
  /** Vazia quando nenhuma fonte passou do limiar de similaridade. */
  fontes: FonteResumo[];
}

export interface RegistroChamadoResumo {
  id: string;
  solicitanteId: string;
  solicitanteNome?: string;
  textoOriginal: string;
  anexo: AnexoChamadoMeta | null;
  /** Origens usadas: texto_chamado, anexo_txt, anexo_imagem, descricao_acessivel. */
  origensEvidencia: OrigemEvidencia[];
  propostaIa: PropostaIa;
  /** null enquanto ainda não houve confirmação/correção */
  resultadoFinal: Omit<ResumoChamado, "revisaoHumana"> | null;
  status: StatusChamadoResumo;
  motivoRejeicao: string | null;
  revisadoPor: string | null;
  criadoEm: string;
  atualizadoEm: string;
}
