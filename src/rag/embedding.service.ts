import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { OperacaoCanceladaException } from "../ia/operacao-cancelada.exception";
import { RespostaEmbeddingOllama } from "./tipos";

export type TipoEmbedding = "consulta" | "documento";

/** Gera embeddings no Ollama. Usado na vetorização dos documentos e na busca. */
@Injectable()
export class EmbeddingService {
  constructor(private readonly config: ConfigService) {}

  get modelo(): string {
    return this.config.get<string>("EMBEDDING_MODEL") ?? "nomic-embed-text";
  }

  /**
   * O nomic-embed-text foi treinado com prefixos de tarefa. Sem eles, textos
   * sem relação ficam com similaridade alta e o limiar deixa de separar o que
   * é relevante do que não é. Outros modelos de embedding não usam prefixo.
   */
  private prefixo(tipo: TipoEmbedding): string {
    if (!this.modelo.startsWith("nomic-embed-text")) return "";
    return tipo === "consulta" ? "search_query: " : "search_document: ";
  }

  async gerar(
    texto: string,
    tipo: TipoEmbedding,
    signal?: AbortSignal,
  ): Promise<number[]> {
    const baseUrl =
      this.config.get<string>("OLLAMA_BASE_URL") ??
      this.config.get<string>("OLLAMA_URL") ??
      "http://ollama:11434";
    const dimensoes = Number(
      this.config.get<string>("EMBEDDING_DIMENSIONS") ?? 768,
    );
    const timeoutMs = Number(
      this.config.get<string>("EMBEDDING_TIMEOUT_MS") ?? 60000,
    );

    // Cancelamento do cliente e timeout valem ao mesmo tempo.
    const limite = AbortSignal.timeout(timeoutMs);
    const abort = signal ? AbortSignal.any([signal, limite]) : limite;

    let resposta: Response;
    try {
      resposta = await fetch(`${baseUrl}/api/embed`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: this.modelo, input: this.prefixo(tipo) + texto,
        }),
        signal: abort,
      });
    } catch (erro: unknown) {
      if (signal?.aborted) throw new OperacaoCanceladaException();
      if (limite.aborted) {
        throw new Error(`Tempo limite do embedding excedido (${timeoutMs} ms)`);
      }
      throw erro;
    }

    if (!resposta.ok) {
      throw new Error(`Ollama respondeu com HTTP ${resposta.status}`);
    }

    const corpo = (await resposta.json()) as RespostaEmbeddingOllama;
    const embedding = corpo.embeddings?.[0];

    if (!Array.isArray(embedding)) {
      throw new Error("Ollama não retornou um embedding");
    }
    if (embedding.length !== dimensoes) {
      throw new Error(
        `Dimensão recebida: ${embedding.length}; esperada: ${dimensoes}`,
      );
    }
    if (!embedding.every(Number.isFinite)) {
      throw new Error("O embedding contém valores inválidos");
    }

    return embedding;
  }
}
