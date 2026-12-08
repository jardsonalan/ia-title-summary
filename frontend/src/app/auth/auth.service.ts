import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

export type Papel = 'SOLICITANTE' | 'ATENDENTE';

export interface UsuarioSessao {
  id: string;
  nome: string;
  papel: Papel;
}

const API = 'http://localhost:3000'; // mover para environment.ts
const CHAVE_TOKEN = 'accessToken';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly router = inject(Router);

  private readonly token = signal<string | null>(sessionStorage.getItem(CHAVE_TOKEN));
  readonly usuario = signal<UsuarioSessao | null>(null);
  /** true depois de tentar restaurar a sessão (evita piscar a tela de login). */
  readonly pronto = signal(false);

  readonly autenticado = computed(() => this.token() !== null && this.usuario() !== null);
  readonly papel = computed(() => this.usuario()?.papel ?? null);

  /** Rota inicial de cada papel. */
  rotaInicial(papel: Papel | null): string {
    return papel === 'ATENDENTE'
      ? '/atendente'
      : papel === 'SOLICITANTE'
        ? '/solicitante'
        : '/login';
  }

  async restaurar(): Promise<void> {
    if (this.token()) {
      try {
        const response = await fetch(`${API}/auth/me`, {
          headers: { Authorization: `Bearer ${this.token()}` },
        });
        if (response.ok) this.usuario.set((await response.json()) as UsuarioSessao);
        else this.limpar();
      } catch {
        this.limpar();
      }
    }
    this.pronto.set(true);
  }

  async login(email: string, senha: string): Promise<void> {
    const response = await fetch(`${API}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, senha }),
    });
    if (!response.ok) throw new Error(await mensagemDeErro(response));

    const sessao = (await response.json()) as { accessToken: string; usuario: UsuarioSessao };
    sessionStorage.setItem(CHAVE_TOKEN, sessao.accessToken);
    this.token.set(sessao.accessToken);
    this.usuario.set(sessao.usuario);
  }

  async sair(): Promise<void> {
    this.limpar();
    await this.router.navigateByUrl('/login');
  }

  async requisicao(url: string, init: RequestInit = {}): Promise<Response> {
    const headers = new Headers(init.headers);
    // FormData precisa do boundary do browser; não force application/json.
    if (
      !headers.has('Content-Type') &&
      init.body &&
      !(init.body instanceof FormData)
    ) {
      headers.set('Content-Type', 'application/json');
    }
    if (this.token()) headers.set('Authorization', `Bearer ${this.token()}`);

    const response = await fetch(url, { ...init, headers });
    if (response.status === 401) {
      await this.sair();
      throw new Error('Sessão expirada. Faça login novamente.');
    }
    return response;
  }

  private limpar(): void {
    sessionStorage.removeItem(CHAVE_TOKEN);
    this.token.set(null);
    this.usuario.set(null);
  }
}

export async function mensagemDeErro(response: Response): Promise<string> {
  const body = await response.json().catch(() => null);
  const message = body?.message;

  if (Array.isArray(message)) return message.join(' ');
  if (typeof message === 'string' && message.trim()) return message;

  return `Falha na API: HTTP ${response.status}`;
}
