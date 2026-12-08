import { GatewayTimeoutException } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { PapelUsuario } from "../generated/prisma/enums.js";
import { OperacaoCanceladaException } from "../ia/operacao-cancelada.exception";
import { MODELO_PROVIDER } from "../ia/providers/modelo.provider";
import { BuscaService } from "../rag/busca.service";
import type { UsuarioAutenticado } from "../usuarios/usuario-autenticado";
import { ChamadosRepository } from "./chamados.repository";
import { ChamadosService } from "./chamados.service";

const solicitante: UsuarioAutenticado = {
  id: "00000000-0000-4000-8000-000000000001",
  nome: "Jardson Solicitante",
  papel: PapelUsuario.SOLICITANTE,
};
const atendente: UsuarioAutenticado = {
  id: "00000000-0000-4000-8000-000000000002",
  nome: "Ian Atendente",
  papel: PapelUsuario.ATENDENTE,
};

const RESPOSTA_VALIDA = JSON.stringify({
  titulo: "Segunda via do boleto indisponível",
  resumo:
    "O solicitante não consegue emitir a segunda via do boleto no portal do aluno.",
  pontosImportantes: ["Não consegue emitir a segunda via do boleto"],
  revisaoHumana: false,
});
const TEXTO = "Não consigo emitir a segunda via do boleto no portal do aluno.";

describe("ChamadosService", () => {
  const gerar = vi.fn();
  const buscar = vi.fn();
  const repository = {
    registrarExecucao: vi.fn(),
    criarComProposta: vi.fn(),
    buscar: vi.fn(),
    listar: vi.fn(),
    aplicarRevisao: vi.fn(),
  };
  let service: ChamadosService;

  beforeEach(async () => {
    vi.resetAllMocks();
    repository.registrarExecucao.mockResolvedValue(undefined);
    buscar.mockResolvedValue([]);
    repository.criarComProposta.mockImplementation(async (input) => ({
      id: "chamado-1",
      solicitanteId: input.solicitanteId,
      textoOriginal: input.textoOriginal,
      anexo: input.anexo ?? null,
      origensEvidencia: input.origensEvidencia ?? ["texto_chamado"],
      propostaIa: { ...input.proposta, modelo: input.execucao.modelo },
      resultadoFinal: null,
      status: "proposto",
      motivoRejeicao: null,
      revisadoPor: null,
      criadoEm: "2026-12-05T00:00:00.000Z",
      atualizadoEm: "2026-12-05T00:00:00.000Z",
    }));

    const moduleRef = await Test.createTestingModule({
      providers: [
        ChamadosService,
        { provide: ChamadosRepository, useValue: repository },
        { provide: MODELO_PROVIDER, useValue: { gerar } },
        { provide: BuscaService, useValue: { buscar } },
      ],
    }).compile();

    service = moduleRef.get(ChamadosService);
  });

  describe("classificar", () => {
    it("aceita uma categoria permitida", async () => {
      gerar.mockResolvedValue({ resposta: " acesso ", modelo: "m" });
      await expect(
        service.classificar("Minha senha foi bloqueada."),
      ).resolves.toMatchObject({ categoria: "ACESSO" });
    });

    it("rejeita categoria inventada", async () => {
      gerar.mockResolvedValue({ resposta: "SUPORTE_TECNICO", modelo: "m" });
      await expect(
        service.classificar("O computador está lento."),
      ).rejects.toThrow("categoria inválida");
    });
  });

  describe("resumir", () => {
    it("persiste a proposta com o solicitante e as métricas da execução", async () => {
      gerar.mockResolvedValue({
        resposta: RESPOSTA_VALIDA,
        modelo: "modelo-controlado",
        tokensEntrada: 120,
        tokensSaida: 40,
      });

      await expect(service.resumir(solicitante, TEXTO)).resolves.toMatchObject({
        status: "proposto",
        solicitanteId: solicitante.id,
        propostaIa: { revisaoHumana: false, modelo: "modelo-controlado" },
      });

      expect(repository.criarComProposta).toHaveBeenCalledWith(
        expect.objectContaining({
          solicitanteId: solicitante.id,
          execucao: expect.objectContaining({
            resultado: "VALIDO",
            tokensEntrada: 120,
            tokensSaida: 40,
          }),
        }),
      );
    });

    it("registra a execução e não cria chamado quando sai do contrato", async () => {
      gerar.mockResolvedValue({
        resposta: "texto livre sem JSON",
        modelo: "m",
      });

      await expect(service.resumir(solicitante, TEXTO)).rejects.toThrow(
        "resumo fora do contrato",
      );
      expect(repository.criarComProposta).not.toHaveBeenCalled();
      expect(repository.registrarExecucao).toHaveBeenCalledWith(
        expect.objectContaining({
          resultado: "FORA_DO_CONTRATO",
          etapaFalha: "VALIDACAO",
        }),
      );
    });

    it("registra TIMEOUT na etapa de inferência", async () => {
      gerar.mockRejectedValue(new GatewayTimeoutException("tempo"));

      await expect(service.resumir(solicitante, TEXTO)).rejects.toThrow(
        "tempo",
      );
      expect(repository.registrarExecucao).toHaveBeenCalledWith(
        expect.objectContaining({
          resultado: "TIMEOUT",
          etapaFalha: "INFERENCIA",
        }),
      );
    });

    it("responde 503 quando o banco falha ao salvar", async () => {
      gerar.mockResolvedValue({ resposta: RESPOSTA_VALIDA, modelo: "m" });
      repository.criarComProposta.mockRejectedValue(new Error("db fora"));

      await expect(service.resumir(solicitante, TEXTO)).rejects.toThrow(
        "Não foi possível salvar",
      );
      expect(repository.registrarExecucao).toHaveBeenCalledWith(
        expect.objectContaining({ etapaFalha: "PERSISTENCIA" }),
      );
    });

    it("exige revisão humana em texto curto mesmo se o modelo dispensar", async () => {
      gerar.mockResolvedValue({
        resposta: JSON.stringify({
          titulo: "Pedido de ajuda sem detalhe",
          resumo:
            "O chamado pede ajuda, mas não descreve qual é o problema relatado.",
          pontosImportantes: [],
          revisaoHumana: false,
        }),
        modelo: "m",
      });

      await expect(
        service.resumir(solicitante, "Preciso de ajuda."),
      ).resolves.toMatchObject({ propostaIa: { revisaoHumana: true } });
    });

    it("não consulta o modelo quando o texto fica vazio", async () => {
      await expect(service.resumir(solicitante, "   ")).rejects.toThrow(
        /texto do chamado ou anexe/i,
      );
      expect(gerar).not.toHaveBeenCalled();
      expect(repository.registrarExecucao).toHaveBeenCalledWith(
        expect.objectContaining({ etapaFalha: "ENTRADA" }),
      );
    });

    it("repassa o signal e o formato estruturado ao modelo", async () => {
      gerar.mockResolvedValue({ resposta: RESPOSTA_VALIDA, modelo: "m" });
      const cancelamento = new AbortController();

      await service.resumir(solicitante, TEXTO, cancelamento.signal);

      expect(gerar).toHaveBeenCalledWith(
        expect.objectContaining({
          signal: cancelamento.signal,
          formato: expect.objectContaining({ type: "object" }),
        }),
      );
    });

    describe("RAG", () => {
      const trecho = {
        trechoId: "abc-0",
        documento: "acesso.md",
        titulo: "acesso",
        texto: "O usuário deve utilizar a opção “Esqueci minha senha”.",
        similaridade: 0.71234567,
      };

      it("envia o contexto no prompt e grava só os metadados das fontes", async () => {
        buscar.mockResolvedValue([trecho]);
        gerar.mockResolvedValue({ resposta: RESPOSTA_VALIDA, modelo: "m" });

        const registro = await service.resumir(solicitante, TEXTO);

        const { mensagem } = gerar.mock.calls[0][0];
        expect(mensagem).toContain("<contexto>");
        expect(mensagem).toContain("[fonte: acesso.md]");

        const { proposta } = repository.criarComProposta.mock.calls[0][0];
        expect(proposta.fontes).toEqual([
          {
            trechoId: "abc-0",
            documento: "acesso.md",
            titulo: "acesso",
            similaridade: 0.7123,
          },
        ]);
        expect(JSON.stringify(proposta.fontes)).not.toContain("Esqueci");
        expect(registro.propostaIa.fontes).toHaveLength(1);
      });

      it("sem fonte recuperada, o prompt não traz contexto e fontes fica vazio", async () => {
        buscar.mockResolvedValue([]);
        gerar.mockResolvedValue({ resposta: RESPOSTA_VALIDA, modelo: "m" });

        await service.resumir(solicitante, TEXTO);

        expect(gerar.mock.calls[0][0].mensagem).not.toContain("<contexto>");
        expect(
          repository.criarComProposta.mock.calls[0][0].proposta.fontes,
        ).toEqual([]);
      });

      it("a falha da busca não derruba o resumo e fica registrada na etapa RECUPERACAO", async () => {
        buscar.mockRejectedValue(new Error("ollama fora"));
        gerar.mockResolvedValue({ resposta: RESPOSTA_VALIDA, modelo: "m" });

        await expect(service.resumir(solicitante, TEXTO)).resolves.toMatchObject(
          { status: "proposto" },
        );

        expect(repository.registrarExecucao).toHaveBeenCalledWith(
          expect.objectContaining({
            resultado: "ERRO",
            etapaFalha: "RECUPERACAO",
          }),
        );
        expect(
          repository.criarComProposta.mock.calls[0][0].proposta.fontes,
        ).toEqual([]);
      });

      it("cancelar durante a busca interrompe tudo e não consulta o modelo", async () => {
        buscar.mockRejectedValue(new OperacaoCanceladaException());

        await expect(service.resumir(solicitante, TEXTO)).rejects.toThrow(
          "cancelada",
        );

        expect(gerar).not.toHaveBeenCalled();
        expect(repository.criarComProposta).not.toHaveBeenCalled();
        expect(repository.registrarExecucao).toHaveBeenCalledWith(
          expect.objectContaining({
            resultado: "CANCELADO",
            etapaFalha: "RECUPERACAO",
          }),
        );
      });
    });

    describe("multimodal", () => {
      it("inclui TXT no prompt, grava só metadados e marca as origens", async () => {
        gerar.mockResolvedValue({ resposta: RESPOSTA_VALIDA, modelo: "m" });
        const arquivo = {
          fieldname: "arquivo",
          originalname: "erro.txt",
          encoding: "7bit",
          mimetype: "text/plain",
          size: 20,
          buffer: Buffer.from("Portal retornou HTTP 503"),
          destination: "",
          filename: "",
          path: "",
          stream: undefined as never,
        };

        const registro = await service.resumir(solicitante, {
          texto: "Segue o log do portal.",
          arquivo,
        });

        expect(gerar.mock.calls[0][0].mensagem).toContain("HTTP 503");
        expect(gerar.mock.calls[0][0].imagemBase64).toBeUndefined();
        expect(registro.anexo).toMatchObject({
          nome: "erro.txt",
          tipo: "TEXTO",
        });
        expect(registro.origensEvidencia).toEqual([
          "texto_chamado",
          "anexo_txt",
        ]);
        expect(registro.propostaIa.revisaoHumana).toBe(true);
        expect(JSON.stringify(repository.criarComProposta.mock.calls[0][0]))
          .not.toContain("HTTP 503");
      });

      it("envia imagem em base64, exige descricaoAcessivel do modelo e revisão humana", async () => {
        const respostaComDescricao = JSON.stringify({
          titulo: "Erro de senha no login",
          resumo:
            "A captura mostra a mensagem Senha inválida na tela de login do portal.",
          pontosImportantes: ["Mensagem Senha inválida na tela"],
          revisaoHumana: true,
          descricaoAcessivel:
            "Tela de login com faixa vermelha e o texto Senha inválida.",
        });
        gerar.mockResolvedValue({
          resposta: respostaComDescricao,
          modelo: "vision",
        });
        const arquivo = {
          fieldname: "arquivo",
          originalname: "tela.png",
          encoding: "7bit",
          mimetype: "image/png",
          size: 3,
          buffer: Buffer.from([1, 2, 3]),
          destination: "",
          filename: "",
          path: "",
          stream: undefined as never,
        };

        const registro = await service.resumir(solicitante, {
          texto: "Erro no login",
          arquivo,
        });

        expect(gerar.mock.calls[0][0].imagemBase64).toBe(
          Buffer.from([1, 2, 3]).toString("base64"),
        );
        expect(gerar.mock.calls[0][0].formato.required).toContain(
          "descricaoAcessivel",
        );
        expect(registro.anexo?.tipo).toBe("IMAGEM");
        expect(registro.anexo?.descricaoAcessivel).toContain("Senha inválida");
        expect(registro.propostaIa.revisaoHumana).toBe(true);
        expect(registro.origensEvidencia).toEqual([
          "texto_chamado",
          "anexo_imagem",
          "descricao_acessivel",
        ]);
      });

      it("rejeita imagem quando o modelo omite a descrição acessível", async () => {
        gerar.mockResolvedValue({ resposta: RESPOSTA_VALIDA, modelo: "vision" });

        await expect(
          service.resumir(solicitante, {
            texto: "Veja a captura",
            arquivo: {
              fieldname: "arquivo",
              originalname: "x.png",
              encoding: "7bit",
              mimetype: "image/png",
              size: 1,
              buffer: Buffer.from([1]),
              destination: "",
              filename: "",
              path: "",
              stream: undefined as never,
            },
          }),
        ).rejects.toThrow(/fora do contrato/i);

        expect(repository.criarComProposta).not.toHaveBeenCalled();
        expect(repository.registrarExecucao).toHaveBeenCalledWith(
          expect.objectContaining({
            resultado: "FORA_DO_CONTRATO",
            etapaFalha: "VALIDACAO",
          }),
        );
      });
    });

    it("registra CANCELADO e não cria chamado se o cliente cancela durante a inferência", async () => {
      gerar.mockRejectedValue(new OperacaoCanceladaException());

      await expect(service.resumir(solicitante, TEXTO)).rejects.toThrow(
        "cancelada",
      );
      expect(repository.criarComProposta).not.toHaveBeenCalled();
      expect(repository.registrarExecucao).toHaveBeenCalledWith(
        expect.objectContaining({
          resultado: "CANCELADO",
          etapaFalha: "INFERENCIA",
        }),
      );
    });

    it("não grava o chamado se o cliente cancela depois de o modelo responder", async () => {
      const cancelamento = new AbortController();
      gerar.mockImplementation(async () => {
        cancelamento.abort();
        return { resposta: RESPOSTA_VALIDA, modelo: "m" };
      });

      await expect(
        service.resumir(solicitante, TEXTO, cancelamento.signal),
      ).rejects.toThrow("cancelada");
      expect(repository.criarComProposta).not.toHaveBeenCalled();
      expect(repository.registrarExecucao).toHaveBeenCalledWith(
        expect.objectContaining({
          resultado: "CANCELADO",
          categoriaErro: "cancelado_antes_de_salvar",
        }),
      );
    });
  });

  describe("revisão humana", () => {
    const registroAberto = {
      id: "chamado-1",
      solicitanteId: solicitante.id,
      status: "proposto",
      propostaIa: {
        titulo: "Título",
        resumo:
          "Resumo com mais de quarenta caracteres para passar no contrato.",
        pontosImportantes: [],
        revisaoHumana: false,
        modelo: "m",
      },
    };

    it("nega confirmar para quem não é atendente", async () => {
      await expect(service.confirmar(solicitante, "chamado-1")).rejects.toThrow(
        "Somente o papel atendente",
      );
      expect(repository.aplicarRevisao).not.toHaveBeenCalled();
    });

    it("atendente confirma e a revisão é gravada", async () => {
      repository.buscar.mockResolvedValue(registroAberto);
      repository.aplicarRevisao.mockResolvedValue({
        ...registroAberto,
        status: "aprovado",
      });

      await expect(
        service.confirmar(atendente, "chamado-1"),
      ).resolves.toMatchObject({
        status: "aprovado",
      });
      expect(repository.aplicarRevisao).toHaveBeenCalledWith(
        expect.objectContaining({ revisorId: atendente.id, acao: "CONFIRMAR" }),
      );
    });

    it("responde 409 quando outra revisão chegou primeiro", async () => {
      repository.buscar.mockResolvedValue(registroAberto);
      repository.aplicarRevisao.mockResolvedValue(null);

      await expect(service.confirmar(atendente, "chamado-1")).rejects.toThrow(
        "propostas abertas",
      );
    });

    it("registra quais campos a correção alterou", async () => {
      repository.buscar.mockResolvedValue(registroAberto);
      repository.aplicarRevisao.mockResolvedValue({
        ...registroAberto,
        status: "aprovado",
      });

      await service.corrigir(atendente, "chamado-1", {
        titulo: "Título corrigido",
        resumo: registroAberto.propostaIa.resumo,
        pontosImportantes: [],
      });

      expect(repository.aplicarRevisao).toHaveBeenCalledWith(
        expect.objectContaining({
          acao: "CORRIGIR",
          camposAlterados: ["titulo"],
        }),
      );
    });

    it("solicitante não enxerga chamado de outra pessoa", async () => {
      repository.buscar.mockResolvedValue({
        ...registroAberto,
        solicitanteId: "outro",
      });

      await expect(service.obter(solicitante, "chamado-1")).rejects.toThrow(
        "não encontrado",
      );
    });
  });
});
