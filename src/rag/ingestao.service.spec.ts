import { ServiceUnavailableException } from "@nestjs/common";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { IngestaoService } from "./ingestao.service";

describe("IngestaoService", () => {
  let base: string;
  let fontes: string;
  const fonteOriginal = process.env.RAG_SOURCE_DIR;
  const saidaOriginal = process.env.RAG_OUTPUT_DIR;

  beforeEach(async () => {
    base = await mkdtemp(join(tmpdir(), "rag-"));
    fontes = join(base, "fontes");
    process.env.RAG_SOURCE_DIR = fontes;
    process.env.RAG_OUTPUT_DIR = join(base, "saida");
  });

  afterEach(async () => {
    restaurar("RAG_SOURCE_DIR", fonteOriginal);
    restaurar("RAG_OUTPUT_DIR", saidaOriginal);
    await rm(base, { recursive: true, force: true });
  });

  it("rejeita diretório de fontes ausente sem expor o caminho", async () => {
    const service = new IngestaoService();

    await expect(service.executar()).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    await expect(service.executar()).rejects.toThrow(
      "Diretório de fontes indisponível",
    );
    await expect(service.executar()).rejects.not.toThrow(fontes);
  });

  it("ignora extensão não suportada", async () => {
    await mkdir(fontes);
    await writeFile(join(fontes, "anexo.pdf"), "conteudo");

    const resultado = await new IngestaoService().executar();
    const status = await new IngestaoService().status();

    expect(resultado.documentosProcessados).toBe(0);
    expect(resultado.trechosGerados).toBe(0);
    expect(status.fontes).toEqual([]);
  });

  it("cataloga arquivo vazio sem trechos", async () => {
    await mkdir(fontes);
    await writeFile(join(fontes, "vazio.md"), "   \n");

    const resultado = await new IngestaoService().executar();
    const status = await new IngestaoService().status();

    expect(resultado.trechosGerados).toBe(0);
    expect(status.fontes).toEqual([
      expect.objectContaining({
        origem: "vazio.md",
        quantidadeTrechos: 0,
      }),
    ]);
  });

  it("divide parágrafo acima do limite em mais de um trecho", async () => {
    await mkdir(fontes);
    await writeFile(
      join(fontes, "longo.md"),
      Array.from({ length: 400 }, () => "palavra").join(" "),
    );

    const resultado = await new IngestaoService().executar();

    expect(resultado.trechosGerados).toBeGreaterThan(1);
  });

  it("reconhece checksum igual na segunda execução", async () => {
    await mkdir(fontes);
    await writeFile(join(fontes, "guia.md"), "Portal do aluno.\n\nSegunda via.");

    const service = new IngestaoService();
    await service.executar();
    const repetido = await service.executar();

    expect(repetido.documentosIgnorados).toBe(1);
    expect(repetido.documentosProcessados).toBe(0);
  });
});

function restaurar(nome: string, valor: string | undefined): void {
  if (valor === undefined) {
    delete process.env[nome];
    return;
  }

  process.env[nome] = valor;
}
