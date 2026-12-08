import { Injectable, inject } from '@angular/core';
import { AuthService, mensagemDeErro } from '../auth/auth.service';

export interface FonteResumo {
  trechoId: string;
  documento: string;
  titulo: string;
  similaridade: number;
}

export type OrigemEvidencia =
  | 'texto_chamado'
  | 'anexo_txt'
  | 'anexo_imagem'
  | 'descricao_acessivel';

export interface AnexoChamadoMeta {
  nome: string;
  mime: string;
  tipo: 'TEXTO' | 'IMAGEM';
  descricaoAcessivel: string | null;
}

export interface ResumoChamado {
  titulo: string;
  resumo: string;
  pontosImportantes: string[];
  revisaoHumana: boolean;
  modelo: string;
  fontes?: FonteResumo[];
}

export type StatusChamadoResumo = 'proposto' | 'aprovado' | 'rejeitado';

export interface RegistroChamadoResumo {
  id: string;
  solicitanteId: string;
  solicitanteNome?: string;
  textoOriginal: string;
  anexo: AnexoChamadoMeta | null;
  origensEvidencia: OrigemEvidencia[];
  propostaIa: ResumoChamado;
  resultadoFinal: {
    titulo: string;
    resumo: string;
    pontosImportantes: string[];
  } | null;
  status: StatusChamadoResumo;
  motivoRejeicao: string | null;
  revisadoPor: string | null;
  criadoEm: string;
  atualizadoEm: string;
}

export type ResumirEntrada = {
  texto: string;
  arquivo?: File | null;
};

const BASE = 'http://localhost:3000/chamados'; // mover para environment.ts

const ROTULO_ORIGEM: Record<OrigemEvidencia, string> = {
  texto_chamado: 'Texto do chamado',
  anexo_txt: 'Documento TXT',
  anexo_imagem: 'Imagem anexa',
  descricao_acessivel: 'Descrição acessível',
};

@Injectable({ providedIn: 'root' })
export class ChamadosService {
  private readonly auth = inject(AuthService);

  rotuloOrigem(origem: OrigemEvidencia): string {
    return ROTULO_ORIGEM[origem] ?? origem;
  }

  async resumir(entrada: ResumirEntrada, signal: AbortSignal): Promise<RegistroChamadoResumo> {
    const form = new FormData();
    if (entrada.texto.trim()) form.append('texto', entrada.texto.trim());
    if (entrada.arquivo) form.append('arquivo', entrada.arquivo, entrada.arquivo.name);

    return this.ler(
      await this.auth.requisicao(`${BASE}/resumir`, {
        method: 'POST',
        body: form,
        signal,
      }),
    );
  }

  /** Solicitante recebe só os próprios; atendente recebe todos (regra do backend). */
  async listar(): Promise<RegistroChamadoResumo[]> {
    const response = await this.auth.requisicao(BASE);
    if (!response.ok) throw new Error(await mensagemDeErro(response));
    return (await response.json()) as RegistroChamadoResumo[];
  }

  confirmar(id: string): Promise<RegistroChamadoResumo> {
    return this.patch(`${BASE}/${id}/confirmar`);
  }

  corrigir(
    id: string,
    body: { titulo: string; resumo: string; pontosImportantes: string[] },
  ): Promise<RegistroChamadoResumo> {
    return this.patch(`${BASE}/${id}/corrigir`, body);
  }

  rejeitar(id: string, motivo?: string): Promise<RegistroChamadoResumo> {
    return this.patch(`${BASE}/${id}/rejeitar`, { motivo });
  }

  private async patch(url: string, body?: unknown): Promise<RegistroChamadoResumo> {
    return this.ler(
      await this.auth.requisicao(url, {
        method: 'PATCH',
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
    );
  }

  private async ler(response: Response): Promise<RegistroChamadoResumo> {
    if (!response.ok) throw new Error(await mensagemDeErro(response));
    return (await response.json()) as RegistroChamadoResumo;
  }
}
