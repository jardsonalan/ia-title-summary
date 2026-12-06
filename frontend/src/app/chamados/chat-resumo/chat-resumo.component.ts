import { DecimalPipe } from '@angular/common';
import { Component, ElementRef, inject, OnInit, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ChamadosService, RegistroChamadoResumo } from '../chamados.service';

interface Turno {
  id: number;
  texto: string;
  status: 'loading' | 'done' | 'error' | 'cancelled';
  registro?: RegistroChamadoResumo;
  erro?: string;
  editando: boolean;
  rascunhoTitulo: string;
  rascunhoResumo: string;
  rascunhoPontos: string;
  revisando: boolean;
}

interface Exemplo {
  rotulo: string;
  texto: string;
}

@Component({
  selector: 'app-chat-resumo',
  standalone: true,
  imports: [FormsModule, DecimalPipe],
  templateUrl: './chat-resumo.component.html',
  styleUrl: './chat-resumo.component.css',
})
export class ChatResumoComponent implements OnInit {
  protected readonly chamados = inject(ChamadosService);
  private readonly fim = viewChild<ElementRef<HTMLElement>>('fim');
  private readonly campo = viewChild<ElementRef<HTMLTextAreaElement>>('campo');
  private abortController?: AbortController;
  private proximoId = 1;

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
  readonly turnos = signal<Turno[]>([]);
  readonly enviando = signal(false);
  readonly historico = signal<RegistroChamadoResumo[]>([]);
  readonly erroHistorico = signal<string | null>(null);

  async ngOnInit() {
    try {
      await this.chamados.carregarUsuarios();
    } catch (error) {
      // Sem usuário não há como identificar quem age: avisa e não segue.
      this.erroHistorico.set(
        error instanceof TypeError
          ? 'Não foi possível conectar ao servidor. Verifique se o backend está no ar.'
          : error instanceof Error
            ? error.message
            : 'Não foi possível carregar os usuários.',
      );
      return;
    }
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

  async enviar(): Promise<void> {
    const texto = this.texto.trim();
    if (!texto || this.enviando()) return;

    const id = this.proximoId++;
    this.abortController = new AbortController();
    this.texto = '';
    this.enviando.set(true);
    this.turnos.update((atual) => [
      ...atual,
      {
        id,
        texto,
        status: 'loading',
        editando: false,
        rascunhoTitulo: '',
        rascunhoResumo: '',
        rascunhoPontos: '',
        revisando: false,
      },
    ]);
    this.rolarParaOFim();

    try {
      const registro = await this.chamados.resumir(texto, this.abortController.signal);
      this.atualizar(id, {
        status: 'done',
        registro,
        editando: false,
        rascunhoTitulo: registro.propostaIa.titulo,
        rascunhoResumo: registro.propostaIa.resumo,
        rascunhoPontos: registro.propostaIa.pontosImportantes.join('\n'),
      });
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

  abrirEdicao(turnoId: number): void {
    this.atualizar(turnoId, { editando: true });
  }

  cancelarEdicao(turnoId: number): void {
    const turno = this.turnos().find((item) => item.id === turnoId);
    if (!turno?.registro) return;

    this.atualizar(turnoId, {
      editando: false,
      rascunhoTitulo: turno.registro.propostaIa.titulo,
      rascunhoResumo: turno.registro.propostaIa.resumo,
      rascunhoPontos: turno.registro.propostaIa.pontosImportantes.join('\n'),
    });
  }

  async confirmar(turnoId: number): Promise<void> {
    const turno = this.turnos().find((item) => item.id === turnoId);
    if (!turno?.registro || turno.revisando) return;

    this.atualizar(turnoId, { revisando: true, erro: undefined });
    try {
      const registro = await this.chamados.confirmar(turno.registro.id);
      this.atualizar(turnoId, { registro, editando: false });
      await this.carregarHistorico();
    } catch (error) {
      this.atualizar(turnoId, {
        erro: error instanceof Error ? error.message : 'Falha ao confirmar',
      });
    } finally {
      this.atualizar(turnoId, { revisando: false });
    }
  }

  async salvarCorrecao(turnoId: number): Promise<void> {
    const turno = this.turnos().find((item) => item.id === turnoId);
    if (!turno?.registro || turno.revisando) return;

    const pontosImportantes = (turno.rascunhoPontos ?? '')
      .split('\n')
      .map((linha) => linha.trim())
      .filter(Boolean);

    this.atualizar(turnoId, { revisando: true, erro: undefined });
    try {
      const registro = await this.chamados.corrigir(turno.registro.id, {
        titulo: (turno.rascunhoTitulo ?? '').trim(),
        resumo: (turno.rascunhoResumo ?? '').trim(),
        pontosImportantes,
      });
      this.atualizar(turnoId, { registro, editando: false });
      await this.carregarHistorico();
    } catch (error) {
      this.atualizar(turnoId, {
        erro: error instanceof Error ? error.message : 'Falha ao corrigir',
      });
    } finally {
      this.atualizar(turnoId, { revisando: false });
    }
  }

  async rejeitar(turnoId: number): Promise<void> {
    const turno = this.turnos().find((item) => item.id === turnoId);
    if (!turno?.registro || turno.revisando) return;

    const motivo = window.prompt('Motivo da rejeição (opcional):') ?? undefined;

    this.atualizar(turnoId, { revisando: true, erro: undefined });
    try {
      const registro = await this.chamados.rejeitar(turno.registro.id, motivo);
      this.atualizar(turnoId, { registro, editando: false });
      await this.carregarHistorico();
    } catch (error) {
      this.atualizar(turnoId, {
        erro: error instanceof Error ? error.message : 'Falha ao rejeitar',
      });
    } finally {
      this.atualizar(turnoId, { revisando: false });
    }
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
