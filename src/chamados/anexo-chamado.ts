import {
  BadRequestException,
  PayloadTooLargeException,
  UnsupportedMediaTypeException,
} from "@nestjs/common";
import { TipoAnexoChamado } from "../generated/prisma/enums.js";

export const ANEXO_LIMITE_BYTES = 5 * 1024 * 1024;
export const ANEXO_TXT_LIMITE_CHARS = 8_000;
export const DESCRICAO_ACESSIVEL_LIMITE = 500;

const TIPOS_IMAGEM = new Set(["image/png", "image/jpeg", "image/webp"]);

export type OrigemEvidencia =
  | "texto_chamado"
  | "anexo_txt"
  | "anexo_imagem"
  | "descricao_acessivel";

export type AnexoProcessado = {
  tipo: TipoAnexoChamado;
  nome: string;
  mime: string;
  /** Texto extraído de TXT; nunca é persistido. */
  textoExtraido?: string;
  /** Base64 da imagem; nunca é persistido. */
  imagemBase64?: string;
  /**
   * Alternativa textual da imagem. Preenchida depois pela visão do modelo;
   * na entrada ainda vem vazia.
   */
  descricaoAcessivel?: string;
  origens: OrigemEvidencia[];
};

/**
 * Valida e normaliza o anexo opcional do chamado.
 * Não grava o arquivo: devolve só o que a inferência precisa e os metadados.
 * A descrição acessível de imagem é gerada pelo modelo, não pedida ao usuário.
 */
export function processarAnexoChamado(input: {
  texto: string;
  arquivo?: Express.Multer.File;
}): {
  textoChamado: string;
  anexo: AnexoProcessado | null;
  origens: OrigemEvidencia[];
} {
  const texto = input.texto.trim();
  const arquivo = input.arquivo;

  if (!texto && !arquivo) {
    throw new BadRequestException(
      "Informe o texto do chamado ou anexe um arquivo (TXT, PNG, JPEG ou WebP)",
    );
  }

  if (!arquivo) {
    if (!texto) {
      throw new BadRequestException("O texto do chamado é obrigatório");
    }
    return {
      textoChamado: texto,
      anexo: null,
      origens: ["texto_chamado"],
    };
  }

  if (arquivo.size > ANEXO_LIMITE_BYTES) {
    throw new PayloadTooLargeException(
      `O arquivo ultrapassa o limite de ${ANEXO_LIMITE_BYTES / (1024 * 1024)} MB`,
    );
  }

  const nome = (arquivo.originalname || "anexo").slice(0, 255);
  const mime = arquivo.mimetype;

  if (mime === "text/plain") {
    const textoExtraido = arquivo.buffer.toString("utf8").trim();
    if (!textoExtraido) {
      throw new BadRequestException("O documento de texto está vazio");
    }
    if (textoExtraido.length > ANEXO_TXT_LIMITE_CHARS) {
      throw new BadRequestException(
        `O documento ultrapassa o limite de ${ANEXO_TXT_LIMITE_CHARS} caracteres`,
      );
    }

    const textoChamado =
      texto ||
      `Chamado com documento anexo (${nome}). O conteúdo está no anexo.`;
    const origens: OrigemEvidencia[] = [];
    if (texto) origens.push("texto_chamado");
    origens.push("anexo_txt");

    return {
      textoChamado,
      anexo: {
        tipo: TipoAnexoChamado.TEXTO,
        nome,
        mime,
        textoExtraido,
        origens,
      },
      origens,
    };
  }

  if (TIPOS_IMAGEM.has(mime)) {
    const textoChamado =
      texto ||
      `Chamado com imagem anexa (${nome}). O conteúdo visual será descrito pelo modelo.`;
    const origens: OrigemEvidencia[] = [];
    if (texto) origens.push("texto_chamado");
    // descricao_acessivel entra depois, quando a visão do modelo responder.
    origens.push("anexo_imagem");

    return {
      textoChamado,
      anexo: {
        tipo: TipoAnexoChamado.IMAGEM,
        nome,
        mime,
        imagemBase64: arquivo.buffer.toString("base64"),
        origens,
      },
      origens,
    };
  }

  throw new UnsupportedMediaTypeException(
    "Envie um anexo TXT, PNG, JPEG ou WebP",
  );
}
