import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  GatewayTimeoutException,
  HttpException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import {
  AcaoRevisao,
  EtapaFalha,
  OperacaoIa,
  PapelUsuario,
  ResultadoExecucao,
} from "../generated/prisma/enums.js";
import {
  MODELO_PROVIDER,
  type ModeloProvider,
} from "../ia/providers/modelo.provider";
import { OperacaoCanceladaException } from "../ia/operacao-cancelada.exception";
import { BuscaService } from "../rag/busca.service";
import type { TrechoRecuperado } from "../rag/tipos";
import type { UsuarioAutenticado } from "../usuarios/usuario-autenticado";
import {
  processarAnexoChamado,
  type AnexoProcessado,
} from "./anexo-chamado";
import type {
  AnexoChamadoMeta,
  FonteResumo,
  RegistroChamadoResumo,
} from "./chamado-resumo.types";
import { isChamadoCategoria, type ChamadoCategoria } from "./chamado.categoria";
import { ChamadosRepository, type ResultadoFinal } from "./chamados.repository";
import { buildClassificacaoPrompt } from "./classificacao.prompt";
import { CorrigirResumoDto } from "./dto/corrigir-resumo.dto";
import { interpretarResumo, validarCamposResumo } from "./resumo.chamado";
import { buildResumoPrompt, RESUMO_PROMPT_VERSAO } from "./resumo.prompt";
import { assertPodeRevisar } from "./revisao.policy";

export type ResumirChamadoInput = {
  texto?: string;
  arquivo?: Express.Multer.File;
};

export interface ClassificacaoResultado {
  texto: string;
  categoria: ChamadoCategoria;
  modelo: string;
}

function resultadoDoErro(erro: unknown): ResultadoExecucao {
  if (erro instanceof OperacaoCanceladaException) {
    return ResultadoExecucao.CANCELADO;
  }
  if (erro instanceof GatewayTimeoutException) return ResultadoExecucao.TIMEOUT;
  if (erro instanceof ServiceUnavailableException) {
    return ResultadoExecucao.INDISPONIVEL;
  }
  return ResultadoExecucao.ERRO;
}

function nomeDoErro(erro: unknown): string {
  return erro instanceof Error ? erro.constructor.name : "desconhecido";
}

function metadadosAnexo(anexo: AnexoProcessado): AnexoChamadoMeta {
  return {
    nome: anexo.nome,
    mime: anexo.mime,
    tipo: anexo.tipo,
    descricaoAcessivel: anexo.descricaoAcessivel ?? null,
  };
}

@Injectable()
export class ChamadosService {
  private readonly logger = new Logger(ChamadosService.name);

  constructor(
    @Inject(MODELO_PROVIDER)
    private readonly modelo: ModeloProvider,
    private readonly repository: ChamadosRepository,
    private readonly busca: BuscaService,
  ) {}

  async classificar(textoOriginal: string): Promise<ClassificacaoResultado> {
    const texto = textoOriginal.trim();
    const prompt = buildClassificacaoPrompt(texto);
    const resultado = await this.modelo.gerar({ mensagem: prompt });
    const categoria = resultado.resposta.trim().toUpperCase();

    if (!isChamadoCategoria(categoria)) {
      throw new BadGatewayException("O modelo retornou uma categoria inválida");
    }

    return { texto, categoria, modelo: resultado.modelo };
  }

  async resumir(
    usuario: UsuarioAutenticado,
    entrada: ResumirChamadoInput | string,
    signal?: AbortSignal,
  ): Promise<RegistroChamadoResumo> {
    // Compatível com testes antigos que passam só a string do texto.
    const bruto =
      typeof entrada === "string"
        ? { texto: entrada }
        : { texto: entrada.texto, arquivo: entrada.arquivo };

    let processado: ReturnType<typeof processarAnexoChamado>;
    try {
      processado = processarAnexoChamado({
        texto: bruto.texto ?? "",
        arquivo: bruto.arquivo,
      });
    } catch (erro) {
      await this.repository.registrarExecucao({
        operacao: OperacaoIa.RESUMIR,
        promptVersao: RESUMO_PROMPT_VERSAO,
        resultado: ResultadoExecucao.ERRO,
        etapaFalha: EtapaFalha.ENTRADA,
        categoriaErro: nomeDoErro(erro),
      });
      throw erro;
    }

    const { textoChamado: texto, anexo, origens } = processado;

    const base = {
      operacao: OperacaoIa.RESUMIR,
      promptVersao: RESUMO_PROMPT_VERSAO,
    };

    // Consulta de RAG: usa texto + trecho do TXT (se houver). Imagem não entra no embedding.
    const consultaRag = [texto, anexo?.textoExtraido]
      .filter(Boolean)
      .join("\n")
      .slice(0, 2000);

    const inicioRecuperacao = Date.now();
    const trechos = await this.recuperarContexto(consultaRag, base, signal);
    const recuperacaoMs = Date.now() - inicioRecuperacao;

    const inicio = Date.now();

    const comImagem = anexo?.tipo === "IMAGEM";
    const formatoResumo: Record<string, unknown> = {
      type: "object",
      properties: {
        titulo: { type: "string" },
        resumo: { type: "string" },
        pontosImportantes: {
          type: "array",
          items: { type: "string" },
        },
        revisaoHumana: { type: "boolean" },
        ...(comImagem ? { descricaoAcessivel: { type: "string" } } : {}),
      },
      required: [
        "titulo",
        "resumo",
        "pontosImportantes",
        "revisaoHumana",
        ...(comImagem ? (["descricaoAcessivel"] as const) : []),
      ],
      additionalProperties: false,
    };

    let resultado;
    try {
      resultado = await this.modelo.gerar({
        mensagem: buildResumoPrompt(texto, trechos, anexo),
        signal,
        imagemBase64: anexo?.imagemBase64,
        formato: formatoResumo,
      });
    } catch (erro) {
      await this.repository.registrarExecucao({
        ...base,
        duracaoMs: Date.now() - inicio,
        resultado: resultadoDoErro(erro),
        etapaFalha: EtapaFalha.INFERENCIA,
        categoriaErro: nomeDoErro(erro),
      });
      throw erro;
    }

    const duracaoMs = Date.now() - inicio;
    const metricas = {
      ...base,
      modelo: resultado.modelo,
      duracaoMs,
      tokensEntrada: resultado.tokensEntrada,
      tokensSaida: resultado.tokensSaida,
    };

    // O cliente pode ter cancelado enquanto o modelo terminava a resposta.
    // Nesse caso nada é gravado: o usuário não vai ver nem revisar o resultado.
    if (signal?.aborted) {
      await this.repository.registrarExecucao({
        ...metricas,
        resultado: ResultadoExecucao.CANCELADO,
        etapaFalha: EtapaFalha.PERSISTENCIA,
        categoriaErro: "cancelado_antes_de_salvar",
      });
      throw new OperacaoCanceladaException();
    }

    const interpretado = interpretarResumo(resultado.resposta, {
      exigirDescricaoAcessivel: comImagem,
    });

    if (!interpretado) {
      await this.repository.registrarExecucao({
        ...metricas,
        resultado: ResultadoExecucao.FORA_DO_CONTRATO,
        etapaFalha: EtapaFalha.VALIDACAO,
        categoriaErro: "contrato_resumo",
      });
      throw new BadGatewayException(
        "O modelo retornou um resumo fora do contrato",
      );
    }

    // Imagem e comparação texto/anexo pedem revisão humana (visão é menos estável).
    const exigeRevisao =
      texto.length < 40 ||
      comImagem ||
      Boolean(anexo && bruto.texto?.trim()) ||
      interpretado.revisaoHumana;

    // Alternativa textual gerada pela visão: fica nos metadados, não o arquivo.
    if (anexo && comImagem && interpretado.descricaoAcessivel) {
      anexo.descricaoAcessivel = interpretado.descricaoAcessivel;
      if (!origens.includes("descricao_acessivel")) {
        origens.push("descricao_acessivel");
      }
    }

    const anexoMeta = anexo ? metadadosAnexo(anexo) : null;

    const proposta = {
      titulo: interpretado.titulo,
      resumo: interpretado.resumo,
      pontosImportantes: interpretado.pontosImportantes,
      revisaoHumana: exigeRevisao,
      // Só metadados da fonte: o texto do trecho não é copiado para o chamado.
      fontes: trechos.map(
        ({ trechoId, documento, titulo, similaridade }): FonteResumo => ({
          trechoId,
          documento,
          titulo,
          similaridade: Number(similaridade.toFixed(4)),
        }),
      ),
    };

    try {
      const registro = await this.repository.criarComProposta({
        solicitanteId: usuario.id,
        textoOriginal: texto,
        anexo: anexoMeta,
        origensEvidencia: origens,
        proposta,
        execucao: { ...metricas, resultado: ResultadoExecucao.VALIDO },
      });

      // Log operacional: metadados, nunca o texto do chamado nem o resumo.
      this.logger.log(
        JSON.stringify({
          evento: "resumo_gerado",
          modelo: resultado.modelo,
          promptVersao: RESUMO_PROMPT_VERSAO,
          duracaoMs,
          tokensEntrada: resultado.tokensEntrada,
          tokensSaida: resultado.tokensSaida,
          revisaoHumana: proposta.revisaoHumana,
          fontes: proposta.fontes.length,
          recuperacaoMs,
          anexoTipo: anexoMeta?.tipo ?? null,
          origensEvidencia: origens,
        }),
      );

      return registro;
    } catch (erro) {
      await this.repository.registrarExecucao({
        ...metricas,
        resultado: ResultadoExecucao.ERRO,
        etapaFalha: EtapaFalha.PERSISTENCIA,
        categoriaErro: nomeDoErro(erro),
      });
      this.logger.error(`Falha ao salvar o chamado: ${nomeDoErro(erro)}`);
      throw new ServiceUnavailableException(
        "Não foi possível salvar o chamado. Tente novamente.",
      );
    }
  }

  listar(usuario: UsuarioAutenticado): Promise<RegistroChamadoResumo[]> {
    // atendente vê todos; solicitante vê só os próprios
    const filtro =
      usuario.papel === PapelUsuario.ATENDENTE
        ? {}
        : { solicitanteId: usuario.id };
    return this.comBanco(() => this.repository.listar(filtro));
  }

  obter(
    usuario: UsuarioAutenticado,
    id: string,
  ): Promise<RegistroChamadoResumo> {
    return this.obterVisivel(usuario, id);
  }

  confirmar(usuario: UsuarioAutenticado, id: string) {
    return this.revisar(usuario, id, AcaoRevisao.CONFIRMAR, (registro) => ({
      final: {
        titulo: registro.propostaIa.titulo,
        resumo: registro.propostaIa.resumo,
        pontosImportantes: registro.propostaIa.pontosImportantes,
      },
      camposAlterados: [],
    }));
  }

  corrigir(usuario: UsuarioAutenticado, id: string, dto: CorrigirResumoDto) {
    const validado = validarCamposResumo({
      titulo: dto.titulo,
      resumo: dto.resumo,
      pontosImportantes: dto.pontosImportantes,
      revisaoHumana: false,
    });

    return this.revisar(usuario, id, AcaoRevisao.CORRIGIR, (registro) => {
      if (!validado) {
        throw new BadRequestException(
          "A correção humana está fora do contrato do resumo",
        );
      }
      const final: ResultadoFinal = {
        titulo: validado.titulo,
        resumo: validado.resumo,
        pontosImportantes: validado.pontosImportantes,
      };
      const proposta = registro.propostaIa;
      const camposAlterados = [
        final.titulo !== proposta.titulo && "titulo",
        final.resumo !== proposta.resumo && "resumo",
        JSON.stringify(final.pontosImportantes) !==
          JSON.stringify(proposta.pontosImportantes) && "pontosImportantes",
      ].filter((campo): campo is string => Boolean(campo));

      return { final, camposAlterados };
    });
  }

  rejeitar(usuario: UsuarioAutenticado, id: string, motivo?: string) {
    return this.revisar(usuario, id, AcaoRevisao.REJEITAR, () => ({
      motivo,
    }));
  }

  // ---------------------------------------------------------------- privados

  /**
   * Busca trechos da base de conhecimento. O RAG melhora o resumo, mas não é
   * requisito dele: se a busca falha, o resumo segue sem fontes e a falha
   * fica registrada em `execucoes_ia`. Cancelamento, ao contrário, interrompe
   * tudo.
   */
  private async recuperarContexto(
    texto: string,
    base: { operacao: OperacaoIa; promptVersao: string },
    signal?: AbortSignal,
  ): Promise<TrechoRecuperado[]> {
    try {
      return await this.busca.buscar(texto, signal);
    } catch (erro) {
      await this.repository.registrarExecucao({
        ...base,
        resultado: resultadoDoErro(erro),
        etapaFalha: EtapaFalha.RECUPERACAO,
        categoriaErro: nomeDoErro(erro),
      });

      if (erro instanceof OperacaoCanceladaException) throw erro;

      this.logger.warn(
        JSON.stringify({
          evento: "recuperacao_indisponivel",
          categoriaErro: nomeDoErro(erro),
        }),
      );
      return [];
    }
  }

  private async revisar(
    usuario: UsuarioAutenticado,
    id: string,
    acao: AcaoRevisao,
    montar: (registro: RegistroChamadoResumo) => {
      final?: ResultadoFinal;
      camposAlterados?: string[];
      motivo?: string;
    },
  ): Promise<RegistroChamadoResumo> {
    assertPodeRevisar(usuario);
    const registro = await this.obterVisivel(usuario, id);

    if (registro.status !== "proposto") {
      throw new ConflictException(
        "Somente propostas abertas podem ser revisadas",
      );
    }

    const atualizado = await this.comBanco(() =>
      this.repository.aplicarRevisao({
        chamadoId: id,
        revisorId: usuario.id,
        acao,
        ...montar(registro),
      }),
    );

    // null = outra revisão chegou primeiro
    if (!atualizado) {
      throw new ConflictException(
        "Somente propostas abertas podem ser revisadas",
      );
    }
    return atualizado;
  }

  private async obterVisivel(
    usuario: UsuarioAutenticado,
    id: string,
  ): Promise<RegistroChamadoResumo> {
    const registro = await this.comBanco(() => this.repository.buscar(id));
    const visivel =
      registro &&
      (usuario.papel === PapelUsuario.ATENDENTE ||
        registro.solicitanteId === usuario.id);

    // 404 também para chamado de outra pessoa: não revela que existe
    if (!registro || !visivel) {
      throw new NotFoundException("Registro de resumo não encontrado");
    }
    return registro;
  }

  private async comBanco<T>(operacao: () => Promise<T>): Promise<T> {
    try {
      return await operacao();
    } catch (erro) {
      if (erro instanceof HttpException) throw erro;
      this.logger.error(`Falha no banco de dados: ${nomeDoErro(erro)}`);
      throw new ServiceUnavailableException(
        "Banco de dados indisponível. Tente novamente.",
      );
    }
  }
}
