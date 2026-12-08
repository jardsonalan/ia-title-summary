import { DecimalPipe } from '@angular/common';
import { Component, ElementRef, inject, OnInit, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ChamadosService, RegistroChamadoResumo } from '../chamados.service';

interface Turno {
  id: number;
  texto: string;
  anexoNome?: string;
  status: 'loading' | 'done' | 'error' | 'cancelled';
  registro?: RegistroChamadoResumo;
  erro?: string;
}

interface Exemplo {
  rotulo: string;
  texto: string;
}

const ANEXO_TIPOS =
  'text/plain,image/png,image/jpeg,image/webp,.txt,.png,.jpg,.jpeg,.webp';

/** Área do SOLICITANTE: abre chamados e acompanha os próprios. A revisão fica na fila do atendente. */
@Component({
  selector: 'app-chat-resumo',
  standalone: true,
  imports: [FormsModule, DecimalPipe],
  templateUrl: './chat-resumo.component.html',
  styleUrl: './chat-resumo.component.css',
})
export class ChatResumoComponent implements OnInit {
  private readonly chamados = inject(ChamadosService);
  private readonly fim = viewChild<ElementRef<HTMLElement>>('fim');
  private readonly campo = viewChild<ElementRef<HTMLTextAreaElement>>('campo');
  private readonly inputArquivo = viewChild<ElementRef<HTMLInputElement>>('arquivo');
  private abortController?: AbortController;
  private proximoId = 1;

  readonly tiposAceitos = ANEXO_TIPOS;
  readonly exemplos: Exemplo[] = [
    {
      rotulo: 'Chamado objetivo',
      texto: 'Não consigo emitir a segunda via do boleto no portal do aluno.',
    },
    {
      rotulo: 'Com uma negação',
      texto:
        'Não consigo acessar o portal do aluno. A senha está correta e o sistema não mostra mensagem de erro.',
    },
    {
      rotulo: 'Texto curto demais',
      texto: 'Preciso de ajuda.',
    },
  ];

  texto = '';
  arquivo: File | null = null;
  readonly turnos = signal<Turno[]>([]);
  readonly enviando = signal(false);
  readonly historico = signal<RegistroChamadoResumo[]>([]);
  readonly erroHistorico = signal<string | null>(null);

  get podeEnviar(): boolean {
    if (this.enviando()) return false;
    return Boolean(this.texto.trim() || this.arquivo);
  }

  async ngOnInit() {
    await this.carregarHistorico();
  }

  async carregarHistorico(): Promise<void> {
    try {
      this.historico.set(await this.chamados.listar());
      this.erroHistorico.set(null);
    } catch (error) {
      this.erroHistorico.set(error instanceof Error ? error.message : 'Falha ao listar registros');
    }
  }

  aoEscolherArquivo(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.arquivo = input.files?.[0] ?? null;
  }

  limparArquivo(): void {
    this.arquivo = null;
    const el = this.inputArquivo()?.nativeElement;
    if (el) el.value = '';
  }

  rotuloOrigem = (origem: Parameters<ChamadosService['rotuloOrigem']>[0]) =>
    this.chamados.rotuloOrigem(origem);

  async enviar(): Promise<void> {
    const texto = this.texto.trim();
    const arquivo = this.arquivo;
    if (!this.podeEnviar) return;

    const id = this.proximoId++;
    this.abortController = new AbortController();
    this.texto = '';
    this.arquivo = null;
    const el = this.inputArquivo()?.nativeElement;
    if (el) el.value = '';
    this.enviando.set(true);
    this.turnos.update((atual) => [
      ...atual,
      {
        id,
        texto: texto || '(somente anexo)',
        anexoNome: arquivo?.name,
        status: 'loading',
      },
    ]);
    this.rolarParaOFim();

    try {
      const registro = await this.chamados.resumir(
        { texto, arquivo },
        this.abortController.signal,
      );
      this.atualizar(id, { status: 'done', registro });
      await this.carregarHistorico();
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        this.atualizar(id, { status: 'cancelled' });
      } else {
        const mensagem =
          error instanceof Error ? error.message : 'Não foi possível resumir o chamado.';
        this.atualizar(id, { status: 'error', erro: mensagem });
      }
    } finally {
      this.abortController = undefined;
      this.enviando.set(false);
      this.rolarParaOFim();
    }
  }

  cancelar(): void {
    this.abortController?.abort();
  }

  preencher(exemplo: string): void {
    if (this.enviando()) return;
    this.texto = exemplo;
    queueMicrotask(() => this.campo()?.nativeElement.focus());
  }

  aoTeclar(event: KeyboardEvent): void {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      void this.enviar();
    }
  }

  private atualizar(id: number, patch: Partial<Turno>): void {
    this.turnos.update((atual) =>
      atual.map((turno) => (turno.id === id ? { ...turno, ...patch } : turno)),
    );
  }

  private rolarParaOFim(): void {
    queueMicrotask(() => {
      this.fim()?.nativeElement.scrollIntoView({ block: 'end' });
    });
  }
}
