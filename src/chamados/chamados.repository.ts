import { Injectable } from "@nestjs/common";
import { Prisma } from "../generated/prisma/client.js";
import {
  AcaoRevisao,
  EtapaFalha,
  OperacaoIa,
  ResultadoExecucao,
  StatusChamado,
} from "../generated/prisma/enums.js";
import { PrismaService } from "../prisma/prisma.service.js";
import type { OrigemEvidencia } from "./anexo-chamado";
import type {
  AnexoChamadoMeta,
  FonteResumo,
  PropostaIa,
  RegistroChamadoResumo,
} from "./chamado-resumo.types";

function lerFontes(valor: unknown): FonteResumo[] {
  if (!Array.isArray(valor)) return [];

  return valor.filter(
    (item): item is FonteResumo =>
      typeof item === "object" &&
      item !== null &&
      typeof (item as FonteResumo).trechoId === "string" &&
      typeof (item as FonteResumo).documento === "string" &&
      typeof (item as FonteResumo).titulo === "string" &&
      typeof (item as FonteResumo).similaridade === "number",
  );
}

/** Última proposta (com a execução que a gerou) e última revisão de cada chamado. */
const INCLUDE = {
  propostas: {
    orderBy: { criadoEm: "desc" },
    take: 1,
    include: { execucao: true },
  },
  revisoes: {
    orderBy: { criadoEm: "desc" },
    take: 1,
    include: { revisor: true },
  },
  solicitante: { select: { nome: true } },
} satisfies Prisma.ChamadoInclude;

type ChamadoCompleto = Prisma.ChamadoGetPayload<{ include: typeof INCLUDE }>;

const STATUS_API = {
  [StatusChamado.PROPOSTO]: "proposto",
  [StatusChamado.APROVADO]: "aprovado",
  [StatusChamado.REJEITADO]: "rejeitado",
} as const;

/** Metadados técnicos de uma chamada ao modelo. Nunca recebe prompt nem resposta bruta. */
export interface DadosExecucao {
  operacao: OperacaoIa;
  modelo?: string | null;
  promptVersao: string;
  duracaoMs?: number;
  tokensEntrada?: number;
  tokensSaida?: number;
  resultado: ResultadoExecucao;
  etapaFalha?: EtapaFalha;
  categoriaErro?: string;
}

export interface ResultadoFinal {
  titulo: string;
  resumo: string;
  pontosImportantes: string[];
}

export interface AplicarRevisaoInput {
  chamadoId: string;
  revisorId: string;
  acao: AcaoRevisao;
  /** obrigatório para CONFIRMAR e CORRIGIR */
  final?: ResultadoFinal;
  camposAlterados?: string[];
  motivo?: string;
}

function lerAnexo(chamado: ChamadoCompleto): AnexoChamadoMeta | null {
  if (!chamado.anexoTipo || !chamado.anexoNome || !chamado.anexoMime) {
    return null;
  }
  return {
    nome: chamado.anexoNome,
    mime: chamado.anexoMime,
    tipo: chamado.anexoTipo,
    descricaoAcessivel: chamado.descricaoAcessivel,
  };
}

function lerOrigens(valores: string[]): OrigemEvidencia[] {
  const permitidas = new Set<OrigemEvidencia>([
    "texto_chamado",
    "anexo_txt",
    "anexo_imagem",
    "descricao_acessivel",
  ]);
  return valores.filter((v): v is OrigemEvidencia =>
    permitidas.has(v as OrigemEvidencia),
  );
}

function toRegistro(chamado: ChamadoCompleto): RegistroChamadoResumo {
  const proposta = chamado.propostas[0];
  const ultimaRevisao = chamado.revisoes[0];

  return {
    id: chamado.id,
    solicitanteId: chamado.solicitanteId,
    solicitanteNome: chamado.solicitante.nome,
    textoOriginal: chamado.textoOriginal,
    anexo: lerAnexo(chamado),
    origensEvidencia: lerOrigens(chamado.origensEvidencia),
    propostaIa: {
      titulo: proposta.titulo,
      resumo: proposta.resumo,
      pontosImportantes: proposta.pontosImportantes,
      revisaoHumana: proposta.revisaoHumana,
      modelo: proposta.execucao.modelo ?? "desconhecido",
      fontes: lerFontes(proposta.fontes),
    },
    resultadoFinal:
      chamado.tituloFinal && chamado.resumoFinal
        ? {
            titulo: chamado.tituloFinal,
            resumo: chamado.resumoFinal,
            pontosImportantes: chamado.pontosFinais,
          }
        : null,
    status: STATUS_API[chamado.status],
    motivoRejeicao: chamado.motivoRejeicao,
    revisadoPor: ultimaRevisao?.revisor.nome ?? null,
    criadoEm: chamado.criadoEm.toISOString(),
    atualizadoEm: chamado.atualizadoEm.toISOString(),
  };
}

@Injectable()
export class ChamadosRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Registra uma execução que falhou (não existe chamado nem proposta). Nunca lança. */
  async registrarExecucao(dados: DadosExecucao): Promise<void> {
    try {
      await this.prisma.execucaoIa.create({ data: dados });
    } catch {
      // observabilidade não pode derrubar a requisição
    }
  }

  /** Execução válida + chamado + proposta, ou nada. */
  async criarComProposta(input: {
    solicitanteId: string;
    textoOriginal: string;
    anexo?: AnexoChamadoMeta | null;
    origensEvidencia: OrigemEvidencia[];
    proposta: Omit<PropostaIa, "modelo">;
    execucao: DadosExecucao;
  }): Promise<RegistroChamadoResumo> {
    const criado = await this.prisma.$transaction(async (tx) => {
      const execucao = await tx.execucaoIa.create({ data: input.execucao });

      return tx.chamado.create({
        data: {
          solicitanteId: input.solicitanteId,
          textoOriginal: input.textoOriginal,
          anexoNome: input.anexo?.nome,
          anexoMime: input.anexo?.mime,
          anexoTipo: input.anexo?.tipo,
          descricaoAcessivel: input.anexo?.descricaoAcessivel,
          origensEvidencia: input.origensEvidencia,
          propostas: {
            create: {
              execucaoId: execucao.id,
              titulo: input.proposta.titulo,
              resumo: input.proposta.resumo,
              pontosImportantes: input.proposta.pontosImportantes,
              revisaoHumana: input.proposta.revisaoHumana,
              fontes: input.proposta.fontes,
            },
          },
        },
        include: INCLUDE,
      });
    });

    return toRegistro(criado);
  }

  async buscar(id: string): Promise<RegistroChamadoResumo | null> {
    const chamado = await this.prisma.chamado.findUnique({
      where: { id },
      include: INCLUDE,
    });
    return chamado ? toRegistro(chamado) : null;
  }

  async listar(
    filtro: { solicitanteId?: string } = {},
  ): Promise<RegistroChamadoResumo[]> {
    const chamados = await this.prisma.chamado.findMany({
      where: filtro.solicitanteId
        ? { solicitanteId: filtro.solicitanteId }
        : undefined,
      orderBy: { criadoEm: "desc" },
      take: 100,
      include: INCLUDE,
    });
    return chamados.map(toRegistro);
  }

  /**
   * Atualiza o chamado e grava a revisão na MESMA transação.
   * O `where status = PROPOSTO` impede duas revisões simultâneas:
   * quem chegar depois recebe `null` (o service responde 409).
   */
  async aplicarRevisao(
    input: AplicarRevisaoInput,
  ): Promise<RegistroChamadoResumo | null> {
    const rejeitar = input.acao === AcaoRevisao.REJEITAR;

    if (!rejeitar && !input.final) {
      throw new Error("Resultado final obrigatório para confirmar ou corrigir");
    }

    const atualizado = await this.prisma.$transaction(async (tx) => {
      const proposta = await tx.propostaIa.findFirst({
        where: { chamadoId: input.chamadoId },
        orderBy: { criadoEm: "desc" },
        select: { id: true },
      });
      if (!proposta) return null;

      const { count } = await tx.chamado.updateMany({
        where: { id: input.chamadoId, status: StatusChamado.PROPOSTO },
        data: rejeitar
          ? {
              status: StatusChamado.REJEITADO,
              motivoRejeicao:
                input.motivo?.trim() || "Rejeitado sem motivo informado",
            }
          : {
              status: StatusChamado.APROVADO,
              tituloFinal: input.final!.titulo,
              resumoFinal: input.final!.resumo,
              pontosFinais: input.final!.pontosImportantes,
              motivoRejeicao: null,
            },
      });
      if (count === 0) return null;

      await tx.revisao.create({
        data: {
          chamadoId: input.chamadoId,
          propostaId: proposta.id,
          revisorId: input.revisorId,
          acao: input.acao,
          camposAlterados: input.camposAlterados ?? [],
          motivo: input.motivo?.trim() || null,
        },
      });

      return tx.chamado.findUniqueOrThrow({
        where: { id: input.chamadoId },
        include: INCLUDE,
      });
    });

    return atualizado ? toRegistro(atualizado) : null;
  }
}
