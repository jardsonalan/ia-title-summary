import { Injectable, InternalServerErrorException } from "@nestjs/common";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { Pool, PoolClient } from "pg";
import { EmbeddingService } from "./embedding.service";
import {
  DocumentoCatalogado,
  ResultadoVetorizacao,
  TrechoDocumento,
} from "./tipos";

@Injectable()
export class VetorizacaoService {
  private readonly pool = new Pool({
    connectionString: process.env.DATABASE_URL,
  });
  private readonly diretorio = process.env.RAG_OUTPUT_DIR ?? "/app/data/rag";

  constructor(private readonly embeddings: EmbeddingService) {}

  private get modelo(): string {
    return this.embeddings.modelo;
  }

  async executar(): Promise<ResultadoVetorizacao> {
    const documentos = await this.lerDocumentos();
    const trechos = await this.lerTrechos();
    const client = await this.pool.connect();
    const erros: ResultadoVetorizacao["erros"] = [];
    let processados = 0;

    try {
      await client.query("BEGIN");

      for (const documento of documentos) {
        await this.salvarDocumento(client, documento);
      }

      for (const trecho of trechos) {
        try {
          const embedding = await this.embeddings.gerar(trecho.texto, "documento");
          await this.salvarTrecho(client, trecho, embedding);
          processados += 1;
        } catch (error: unknown) {
          erros.push({
            trechoId: trecho.id,
            mensagem:
              error instanceof Error ? error.message : "Falha desconhecida",
          });
        }
      }

      await client.query("COMMIT");
    } catch (error: unknown) {
      await client.query("ROLLBACK");
      throw new InternalServerErrorException(
        error instanceof Error
          ? error.message
          : "Não foi possível executar a vetorização",
      );
    } finally {
      client.release();
    }

    return {
      documentosProcessados: documentos.length,
      trechosProcessados: processados,
      erros,
    };
  }

  private async salvarDocumento(
    client: PoolClient,
    documento: DocumentoCatalogado,
  ): Promise<void> {
    await client.query(
      `INSERT INTO rag_documentos
        (id, titulo, origem, checksum, processado_em)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (id) DO UPDATE SET
         titulo = EXCLUDED.titulo,
         origem = EXCLUDED.origem,
         checksum = EXCLUDED.checksum,
         processado_em = EXCLUDED.processado_em`,
      [
        documento.id,
        documento.titulo,
        documento.origem,
        documento.checksum,
        documento.processadoEm,
      ],
    );
  }

  private async salvarTrecho(
    client: PoolClient,
    trecho: TrechoDocumento,
    embedding: number[],
  ): Promise<void> {
    const vetor = `[${embedding.join(",")}]`;

    await client.query(
      `INSERT INTO rag_trechos
        (id, documento_id, ordem, texto, origem,
         modelo_embedding, embedding)
       VALUES ($1, $2, $3, $4, $5, $6, $7::vector)
       ON CONFLICT (id) DO UPDATE SET
         texto = EXCLUDED.texto,
         origem = EXCLUDED.origem,
         modelo_embedding = EXCLUDED.modelo_embedding,
         embedding = EXCLUDED.embedding,
         vetorizado_em = NOW()`,
      [
        trecho.id,
        trecho.documentoId,
        trecho.ordem,
        trecho.texto,
        trecho.origem,
        this.modelo,
        vetor,
      ],
    );
  }

  private async lerDocumentos(): Promise<DocumentoCatalogado[]> {
    const conteudo = await readFile(
      join(this.diretorio, "documentos.json"),
      "utf8",
    );
    return JSON.parse(conteudo) as DocumentoCatalogado[];
  }

  private async lerTrechos(): Promise<TrechoDocumento[]> {
    const conteudo = await readFile(
      join(this.diretorio, "trechos.jsonl"),
      "utf8",
    );
    return conteudo
      .split("\n")
      .filter((linha) => linha.trim())
      .map((linha) => JSON.parse(linha) as TrechoDocumento);
  }
}
