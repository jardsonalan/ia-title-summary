import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  MODELO_PROVIDER,
  type ModeloProvider,
} from "../ia/providers/modelo.provider";
import { isChamadoCategoria, type ChamadoCategoria } from "./chamado.categoria";
import { buildClassificacaoPrompt } from "./classificacao.prompt";
import { ChamadosRepository } from "./chamados.repository";
import { CorrigirResumoDto } from "./dto/corrigir-resumo.dto";
import { assertPodeRevisar } from "./revisao.policy";
import { interpretarResumo, validarCamposResumo } from "./resumo.chamado";
import { buildResumoPrompt } from "./resumo.prompt";

export interface ClassificacaoResultado {
  texto: string;
  categoria: ChamadoCategoria;
  modelo: string;
}

@Injectable()
export class ChamadosService {
  constructor(
    @Inject(MODELO_PROVIDER)
    private readonly modelo: ModeloProvider,
    private readonly repository: ChamadosRepository,
  ) {}

  async classificar(textoOriginal: string): Promise<ClassificacaoResultado> {
    const texto = textoOriginal.trim();
    const prompt = buildClassificacaoPrompt(texto);
    const resultado = await this.modelo.gerar({ mensagem: prompt });
    const categoria = resultado.resposta.trim().toUpperCase();

    if (!isChamadoCategoria(categoria)) {
      throw new BadGatewayException("O modelo retornou uma categoria inválida");
    }

    return {
      texto,
      categoria,
      modelo: resultado.modelo,
    };
  }

  async resumir(textoOriginal: string) {
    const texto = textoOriginal.trim();

    if (!texto) {
      throw new BadRequestException("O texto do chamado é obrigatório");
    }

    const prompt = buildResumoPrompt(texto);
    const resultado = await this.modelo.gerar({ mensagem: prompt });
    const interpretado = interpretarResumo(resultado.resposta);

    if (!interpretado) {
      throw new BadGatewayException(
        "O modelo retornou um resumo fora do contrato",
      );
    }

    const propostaIa = {
      ...interpretado,
      revisaoHumana: texto.length < 40 ? true : interpretado.revisaoHumana,
      modelo: resultado.modelo,
    };

    return this.repository.criar(texto, propostaIa);
  }

  listar() {
    return this.repository.listar();
  }

  obter(id: string) {
    const registro = this.repository.buscar(id);
    if (!registro) {
      throw new NotFoundException("Registro de resumo não encontrado");
    }
    return registro;
  }

  confirmar(id: string, papel: string | undefined) {
    assertPodeRevisar(papel);
    const registro = this.obter(id);

    if (registro.status !== "proposto") {
      throw new ConflictException(
        "Somente propostas abertas podem ser confirmadas",
      );
    }

    const { titulo, resumo, pontosImportantes } = registro.propostaIa;
    registro.resultadoFinal = { titulo, resumo, pontosImportantes };
    registro.status = "aprovado";
    registro.revisadoPor = "atendente";
    registro.motivoRejeicao = null;

    return this.repository.salvar(registro);
  }

  corrigir(id: string, dto: CorrigirResumoDto, papel: string | undefined) {
    assertPodeRevisar(papel);
    const registro = this.obter(id);

    if (registro.status !== "proposto") {
      throw new ConflictException(
        "Somente propostas abertas podem ser corrigidas",
      );
    }

    const validado = validarCamposResumo({
      titulo: dto.titulo,
      resumo: dto.resumo,
      pontosImportantes: dto.pontosImportantes,
      revisaoHumana: false,
    });

    if (!validado) {
      throw new BadRequestException(
        "A correção humana está fora do contrato do resumo",
      );
    }

    registro.resultadoFinal = {
      titulo: validado.titulo,
      resumo: validado.resumo,
      pontosImportantes: validado.pontosImportantes,
    };
    registro.status = "aprovado";
    registro.revisadoPor = "atendente";
    registro.motivoRejeicao = null;

    return this.repository.salvar(registro);
  }

  rejeitar(
    id: string,
    motivo: string | undefined,
    papel: string | undefined,
  ) {
    assertPodeRevisar(papel);
    const registro = this.obter(id);

    if (registro.status !== "proposto") {
      throw new ConflictException(
        "Somente propostas abertas podem ser rejeitadas",
      );
    }

    registro.resultadoFinal = null;
    registro.status = "rejeitado";
    registro.revisadoPor = "atendente";
    registro.motivoRejeicao =
      motivo?.trim() || "Rejeitado sem motivo informado";

    return this.repository.salvar(registro);
  }
}
