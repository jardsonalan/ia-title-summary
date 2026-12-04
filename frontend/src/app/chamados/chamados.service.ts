import { Injectable } from '@angular/core';

export interface ResumoChamado {
  titulo: string;
  resumo: string;
  pontosImportantes: string[];
  revisaoHumana: boolean;
  modelo: string;
}

export type StatusChamadoResumo = 'proposto' | 'aprovado' | 'rejeitado';

export interface RegistroChamadoResumo {
  id: string;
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

const BASE = 'http://localhost:3000/chamados';
const PAPEL_ATENDENTE = 'atendente';

@Injectable({ providedIn: 'root' })
export class ChamadosService {
  async resumir(
    texto: string,
    signal: AbortSignal,
  ): Promise<RegistroChamadoResumo> {
    const response = await fetch(`${BASE}/resumir`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ texto }),
      signal,
    });

    if (!response.ok) {
      throw new Error(await mensagemDeErro(response));
    }

    return (await response.json()) as RegistroChamadoResumo;
  }

  async listar(): Promise<RegistroChamadoResumo[]> {
    const response = await fetch(BASE);
    if (!response.ok) {
      throw new Error(await mensagemDeErro(response));
    }
    return (await response.json()) as RegistroChamadoResumo[];
  }

  async confirmar(id: string): Promise<RegistroChamadoResumo> {
    return this.patch(`${BASE}/${id}/confirmar`);
  }

  async corrigir(
    id: string,
    body: {
      titulo: string;
      resumo: string;
      pontosImportantes: string[];
    },
  ): Promise<RegistroChamadoResumo> {
    return this.patch(`${BASE}/${id}/corrigir`, body);
  }

  async rejeitar(id: string, motivo?: string): Promise<RegistroChamadoResumo> {
    return this.patch(`${BASE}/${id}/rejeitar`, { motivo });
  }

  private async patch(
    url: string,
    body?: unknown,
  ): Promise<RegistroChamadoResumo> {
    const response = await fetch(url, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'X-Papel': PAPEL_ATENDENTE,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });

    if (!response.ok) {
      throw new Error(await mensagemDeErro(response));
    }

    return (await response.json()) as RegistroChamadoResumo;
  }
}

async function mensagemDeErro(response: Response): Promise<string> {
  const body = await response.json().catch(() => null);
  const message = body?.message;

  if (Array.isArray(message)) {
    return message.join(' ');
  }

  if (typeof message === 'string' && message.trim()) {
    return message;
  }

  return `Falha na API de chamados: HTTP ${response.status}`;
}
