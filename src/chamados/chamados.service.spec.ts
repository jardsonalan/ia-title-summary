import { GatewayTimeoutException } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { PapelUsuario } from "../generated/prisma/enums.js";
import { MODELO_PROVIDER } from "../ia/providers/modelo.provider";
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
    repository.criarComProposta.mockImplementation(async (input) => ({
      id: "chamado-1",
      solicitanteId: input.solicitanteId,
      textoOriginal: input.textoOriginal,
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
        "obrigatório",
      );
      expect(gerar).not.toHaveBeenCalled();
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
