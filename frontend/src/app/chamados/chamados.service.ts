import { Injectable, inject } from '@angular/core';
import { AuthService, mensagemDeErro } from '../auth/auth.service';

export interface FonteResumo {
  trechoId: string;
  documento: string;
  titulo: string;
  similaridade: number;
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

const BASE = 'http://localhost:3000/chamados'; // mover para environment.ts

@Injectable({ providedIn: 'root' })
export class ChamadosService {
  private readonly auth = inject(AuthService);

  async resumir(texto: string, signal: AbortSignal): Promise<RegistroChamadoResumo> {
    return this.ler(
      await this.auth.requisicao(`${BASE}/resumir`, {
        method: 'POST',
        body: JSON.stringify({ texto }),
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
