export interface DocumentoCatalogado {
  id: string;
  titulo: string;
  origem: string;
  extensao: ".txt" | ".md";
  checksum: string;
  processadoEm: string;
  quantidadeTrechos: number;
}

export interface TrechoDocumento {
  id: string;
  documentoId: string;
  ordem: number;
  texto: string;
  origem: string;
  titulo: string;
}

export interface ResultadoIngestao {
  documentosProcessados: number;
  documentosIgnorados: number;
  trechosGerados: number;
  erros: Array<{
    origem: string;
    mensagem: string;
  }>;
}

export interface ResultadoVetorizacao {
  documentosProcessados: number;
  trechosProcessados: number;
  erros: Array<{ trechoId: string; mensagem: string }>;
}

/** Trecho devolvido pela busca vetorial, já acima do limiar de similaridade. */
export interface TrechoRecuperado {
  trechoId: string;
  /** Nome do arquivo de origem, ex.: `acesso.md`. */
  documento: string;
  titulo: string;
  texto: string;
  /** Similaridade de cosseno entre 0 e 1 (1 = idêntico). */
  similaridade: number;
}

export interface RespostaEmbeddingOllama {
  model: string;
  embeddings: number[][];
}