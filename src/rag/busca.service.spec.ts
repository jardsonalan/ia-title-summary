import { ConfigService } from "@nestjs/config";
import { BuscaService } from "./busca.service";

function criarServico(
  linhas: Array<{ similaridade: number | string } & Record<string, unknown>>,
  config: Record<string, string> = {},
) {
  const queryRaw = vi.fn().mockResolvedValue(linhas);
  const gerar = vi.fn().mockResolvedValue([0.1, 0.2, 0.3]);
  const servico = new BuscaService(
    { $queryRaw: queryRaw } as never,
    { gerar } as never,
    { get: (chave: string) => config[chave] } as unknown as ConfigService,
  );
  return { servico, queryRaw, gerar };
}

const linha = (id: string, similaridade: number | string) => ({
  trechoId: id,
  documento: `${id}.md`,
  titulo: id,
  texto: `texto ${id}`,
  similaridade,
});

describe("BuscaService", () => {
  it("devolve os trechos acima do limiar, convertendo a similaridade em número", async () => {
    const { servico } = criarServico([
      linha("a", "0.82"),
      linha("b", 0.72),
      linha("c", 0.66),
    ]);

    const trechos = await servico.buscar("não consigo acessar o portal");

    expect(trechos.map((t) => t.trechoId)).toEqual(["a", "b"]);
    expect(trechos[0].similaridade).toBe(0.82);
  });

  it("devolve lista vazia quando nada passa do limiar", async () => {
    const { servico } = criarServico([linha("a", 0.2), linha("b", 0.1)]);

    await expect(servico.buscar("lâmpada queimada")).resolves.toEqual([]);
  });

  it("respeita o limiar configurado por RAG_SIMILARIDADE_MINIMA", async () => {
    const { servico } = criarServico([linha("a", 0.4)], {
      RAG_SIMILARIDADE_MINIMA: "0.3",
    });

    await expect(servico.buscar("texto")).resolves.toHaveLength(1);
  });

  it("gera o embedding da consulta repassando o signal", async () => {
    const { servico, gerar } = criarServico([]);
    const cancelamento = new AbortController();

    await servico.buscar("consulta", cancelamento.signal);

    expect(gerar).toHaveBeenCalledWith(
      "consulta",
      "consulta",
      cancelamento.signal,
    );
  });

  it("propaga a falha do embedding para quem chamou decidir", async () => {
    const { servico, gerar } = criarServico([]);
    gerar.mockRejectedValue(new Error("ollama fora"));

    await expect(servico.buscar("consulta")).rejects.toThrow("ollama fora");
  });
});
