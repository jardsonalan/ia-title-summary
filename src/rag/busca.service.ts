import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PrismaService } from "../prisma/prisma.service.js";
import { EmbeddingService } from "./embedding.service";
import type { TrechoRecuperado } from "./tipos";

interface LinhaBusca {
  trechoId: string;
  documento: string;
  titulo: string;
  texto: string;
  similaridade: number | string;
}

@Injectable()
export class BuscaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly embeddings: EmbeddingService,
    private readonly config: ConfigService,
  ) {}

  /**
   * Devolve os trechos mais parecidos com a consulta, do mais para o menos
   * relevante. Trecho abaixo do limiar de similaridade é descartado: se nada
   * passa, a lista volta vazia e quem chama não deve tratar nada como fonte.
   */
  async buscar(
    consulta: string,
    signal?: AbortSignal,
  ): Promise<TrechoRecuperado[]> {
    const limite = this.inteiro("RAG_TOP_K", 3);
    const minimo = this.decimal("RAG_SIMILARIDADE_MINIMA", 0.7);

    const embedding = await this.embeddings.gerar(consulta, "consulta", signal);
    const vetor = `[${embedding.join(",")}]`;

    // `<=>` é a distância de cosseno do pgvector; similaridade = 1 - distância.
    const linhas = await this.prisma.$queryRaw<LinhaBusca[]>`
      SELECT t.id AS "trechoId",
             t.origem AS "documento",
             d.titulo AS "titulo",
             t.texto AS "texto",
             1 - (t.embedding <=> ${vetor}::vector) AS "similaridade"
        FROM rag_trechos t
        JOIN rag_documentos d ON d.id = t.documento_id
       ORDER BY t.embedding <=> ${vetor}::vector
       LIMIT ${limite}`;

    return linhas
      .map((linha) => ({
        ...linha,
        similaridade: Number(linha.similaridade),
      }))
      .filter((linha) => linha.similaridade >= minimo);
  }

  private inteiro(chave: string, padrao: number): number {
    const valor = Number(this.config.get<string>(chave));
    return Number.isInteger(valor) && valor > 0 ? valor : padrao;
  }

  private decimal(chave: string, padrao: number): number {
    const bruto = this.config.get<string>(chave);
    const valor = Number(bruto);
    return bruto !== undefined && bruto !== "" && Number.isFinite(valor)
      ? valor
      : padrao;
  }
}
