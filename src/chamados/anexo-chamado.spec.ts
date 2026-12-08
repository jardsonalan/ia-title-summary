import {
  BadRequestException,
  PayloadTooLargeException,
  UnsupportedMediaTypeException,
} from "@nestjs/common";
import {
  ANEXO_LIMITE_BYTES,
  ANEXO_TXT_LIMITE_CHARS,
  processarAnexoChamado,
} from "./anexo-chamado";

function arquivo(
  parcial: Partial<Express.Multer.File> &
    Pick<Express.Multer.File, "mimetype" | "buffer">,
): Express.Multer.File {
  return {
    fieldname: "arquivo",
    originalname: parcial.originalname ?? "anexo.bin",
    encoding: "7bit",
    mimetype: parcial.mimetype,
    size: parcial.size ?? parcial.buffer.byteLength,
    buffer: parcial.buffer,
    destination: "",
    filename: "",
    path: "",
    stream: undefined as never,
  };
}

describe("processarAnexoChamado", () => {
  it("aceita só texto sem anexo", () => {
    const r = processarAnexoChamado({
      texto: "Não consigo emitir o boleto.",
    });
    expect(r.anexo).toBeNull();
    expect(r.origens).toEqual(["texto_chamado"]);
  });

  it("rejeita entrada vazia", () => {
    expect(() => processarAnexoChamado({ texto: "  " })).toThrow(
      BadRequestException,
    );
  });

  it("extrai TXT e marca origem anexo_txt", () => {
    const r = processarAnexoChamado({
      texto: "Segue o log.",
      arquivo: arquivo({
        originalname: "log.txt",
        mimetype: "text/plain",
        buffer: Buffer.from("Erro 503 no portal"),
      }),
    });
    expect(r.anexo?.tipo).toBe("TEXTO");
    expect(r.anexo?.textoExtraido).toBe("Erro 503 no portal");
    expect(r.origens).toEqual(["texto_chamado", "anexo_txt"]);
  });

  it("aceita imagem sem descrição do usuário (a visão do modelo gera depois)", () => {
    const r = processarAnexoChamado({
      texto: "Erro no login",
      arquivo: arquivo({
        originalname: "erro.png",
        mimetype: "image/png",
        buffer: Buffer.from([1, 2, 3]),
      }),
    });
    expect(r.anexo?.tipo).toBe("IMAGEM");
    expect(r.anexo?.imagemBase64).toBeTruthy();
    expect(r.anexo?.descricaoAcessivel).toBeUndefined();
    expect(r.origens).toEqual(["texto_chamado", "anexo_imagem"]);
  });

  it("rejeita arquivo acima do limite", () => {
    expect(() =>
      processarAnexoChamado({
        texto: "x",
        arquivo: arquivo({
          mimetype: "text/plain",
          buffer: Buffer.alloc(10),
          size: ANEXO_LIMITE_BYTES + 1,
        }),
      }),
    ).toThrow(PayloadTooLargeException);
  });

  it("rejeita TXT acima do limite de caracteres", () => {
    expect(() =>
      processarAnexoChamado({
        texto: "x",
        arquivo: arquivo({
          mimetype: "text/plain",
          buffer: Buffer.from("a".repeat(ANEXO_TXT_LIMITE_CHARS + 1)),
        }),
      }),
    ).toThrow(BadRequestException);
  });

  it("rejeita mime não suportado", () => {
    expect(() =>
      processarAnexoChamado({
        texto: "x",
        arquivo: arquivo({
          mimetype: "application/pdf",
          buffer: Buffer.from("%PDF"),
        }),
      }),
    ).toThrow(UnsupportedMediaTypeException);
  });
});
