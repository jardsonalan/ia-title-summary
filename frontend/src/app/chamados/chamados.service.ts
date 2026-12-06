import { Injectable, computed, signal } from '@angular/core';

/** Trecho da base institucional usado como contexto (só metadados). */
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

export interface UsuarioDemo {
  id: string;
  nome: string;
  papel: 'SOLICITANTE' | 'ATENDENTE';
}

const API = 'http://localhost:3000'; // mover para environment.ts
const BASE = `${API}/chamados`;
const CHAVE_USUARIO = 'usuarioId';

@Injectable({ providedIn: 'root' })
export class ChamadosService {
  readonly usuarios = signal<UsuarioDemo[]>([]);
  readonly usuarioId = signal<string | null>(localStorage.getItem(CHAVE_USUARIO));
  readonly usuario = computed(() => this.usuarios().find((u) => u.id === this.usuarioId()) ?? null);
  /** Só controla a interface; quem decide é o backend. */
  readonly ehAtendente = computed(() => this.usuario()?.papel === 'ATENDENTE');

  async carregarUsuarios(): Promise<void> {
    const response = await fetch(`${API}/usuarios/demo`);
    if (!response.ok) throw new Error(await mensagemDeErro(response));

    const usuarios = (await response.json()) as UsuarioDemo[];
    this.usuarios.set(usuarios);

    if (!usuarios.some((u) => u.id === this.usuarioId())) {
      this.selecionarUsuario(usuarios[0]?.id ?? null);
    }
  }

  selecionarUsuario(id: string | null): void {
    this.usuarioId.set(id);
    if (id) localStorage.setItem(CHAVE_USUARIO, id);
    else localStorage.removeItem(CHAVE_USUARIO);
  }

  async resumir(texto: string, signal: AbortSignal): Promise<RegistroChamadoResumo> {
    const response = await fetch(`${BASE}/resumir`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify({ texto }),
      signal,
    });
    return this.lerRegistro(response);
  }

  async listar(): Promise<RegistroChamadoResumo[]> {
    const response = await fetch(BASE, { headers: this.headers() });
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

  private headers(): Record<string, string> {
    return {
      'Content-Type': 'application/json',
      'X-Usuario-Id': this.usuarioId() ?? '',
    };
  }

  private async patch(url: string, body?: unknown): Promise<RegistroChamadoResumo> {
    const response = await fetch(url, {
      method: 'PATCH',
      headers: this.headers(),
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return this.lerRegistro(response);
  }

  private async lerRegistro(response: Response): Promise<RegistroChamadoResumo> {
    if (!response.ok) throw new Error(await mensagemDeErro(response));
    return (await response.json()) as RegistroChamadoResumo;
  }
}

async function mensagemDeErro(response: Response): Promise<string> {
  const body = await response.json().catch(() => null);
  const message = body?.message;

  if (Array.isArray(message)) return message.join(' ');
  if (typeof message === 'string' && message.trim()) return message;

  return `Falha na API de chamados: HTTP ${response.status}`;
}
